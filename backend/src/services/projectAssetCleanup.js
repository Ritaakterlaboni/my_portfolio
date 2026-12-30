import { randomUUID } from 'node:crypto';
import ApiError from '../utils/ApiError.js';
import Project from '../models/Project.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { PROJECT_ASSET_FOLDER } from './cloudinaryService.js';
import { hashUploadOwnershipProof } from './projectAssetLifecycle.js';

const MAX_GRACE_HOURS = 24 * 30;
const MAX_BATCH_SIZE = 200;
const CLEANUP_LEASE_MS = 15 * 60 * 1000;
const MAX_RETRY_DELAY_MS = 24 * 60 * 60 * 1000;

function readBoundedInteger(env, key, fallback, minimum, maximum) {
  const raw = env[key];
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new ApiError(500, 'INVALID_PROJECT_UPLOAD_CLEANUP_CONFIG', 'Project upload cleanup configuration is invalid.');
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new ApiError(500, 'INVALID_PROJECT_UPLOAD_CLEANUP_CONFIG', 'Project upload cleanup configuration is invalid.');
  }
  return value;
}

export function getProjectAssetCleanupConfig(env = process.env, { requireEnabled = false } = {}) {
  if (requireEnabled && (env.NODE_ENV !== 'production' || env.PROJECT_UPLOAD_CLEANUP_ENABLED !== 'true')) {
    throw new ApiError(500, 'PROJECT_UPLOAD_CLEANUP_DISABLED', 'Project upload cleanup is not enabled for this process.');
  }
  return {
    graceHours: readBoundedInteger(env, 'PROJECT_UPLOAD_CLEANUP_GRACE_HOURS', 24, 1, MAX_GRACE_HOURS),
    batchSize: readBoundedInteger(env, 'PROJECT_UPLOAD_CLEANUP_BATCH_SIZE', 50, 1, MAX_BATCH_SIZE),
  };
}

function applyLean(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

function projectReferenceFilter(publicId) {
  return { $or: [{ 'thumbnail.publicId': publicId }, { 'galleryImages.publicId': publicId }] };
}

function summarize() {
  return { examined: 0, claimed: 0, deleted: 0, pending: 0, preserved: 0, alreadyMissing: 0, skipped: 0 };
}

async function setRecordCommitted(record, { assetModel, now }) {
  const result = await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    {
      $set: { state: 'committed', committedAt: record.committedAt ?? now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' },
      $unset: { uploadProofHash: 1 },
    }
  );
  return result?.matchedCount === undefined || result.matchedCount === 1;
}

async function setRecordDeleted(record, { assetModel, now, identity = {} }) {
  const result = await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    {
      $set: {
        state: 'deleted',
        deletedAt: now(),
        leaseToken: '',
        leaseUntil: null,
        nextAttemptAt: now(),
        lastErrorCode: '',
        ...(identity.assetId ? { assetId: identity.assetId } : {}),
        ...(identity.version ? { version: identity.version } : {}),
      },
      $unset: { uploadProofHash: 1 },
    }
  );
  if (result?.matchedCount !== undefined && result.matchedCount !== 1) {
    throw new Error('Project asset cleanup state changed after provider deletion.');
  }
}

async function setRecordPending(record, { assetModel, now, errorCode, identity = {} }) {
  const attempts = Math.min((record.cleanupAttempts ?? 0) + 1, 100000);
  const delay = Math.min(MAX_RETRY_DELAY_MS, 60_000 * (2 ** Math.min(attempts - 1, 10)));
  const result = await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    {
      $set: {
        state: 'pendingCleanup',
        cleanupAttempts: attempts,
        nextAttemptAt: new Date(now().getTime() + delay),
        lastErrorCode: errorCode,
        leaseToken: '',
        leaseUntil: null,
        ...(identity.assetId ? { assetId: identity.assetId } : {}),
        ...(identity.version ? { version: identity.version } : {}),
      },
    }
  );
  if (result?.matchedCount !== undefined && result.matchedCount !== 1) {
    throw new Error('Project asset cleanup state changed while recording a retry.');
  }
}

async function claimRecord(candidate, { assetModel, now, graceCutoff }) {
  const leaseToken = randomUUID();
  const eligibility = candidate.state === 'staged'
    ? { createdAt: { $lte: graceCutoff } }
    : candidate.state === 'pendingCleanup'
      ? { nextAttemptAt: { $lte: now() } }
      : candidate.state === 'committing'
        ? { updatedAt: { $lte: graceCutoff }, leaseUntil: { $lte: now() } }
        : { leaseUntil: { $lte: now() } };
  const record = await applyLean(assetModel.findOneAndUpdate(
    { _id: candidate._id, state: candidate.state, ...eligibility },
    {
      $set: {
        state: 'cleaning',
        leaseToken,
        leaseUntil: new Date(now().getTime() + CLEANUP_LEASE_MS),
      },
    },
    { returnDocument: 'after' }
  ));
  return record ? { ...record, leaseToken } : null;
}

async function processClaimedRecord(record, { assetModel, projectModel, cloudinaryService, now }) {
  if (
    !/^[a-f\d]{24}$/i.test(String(record.ownerAdminId ?? ''))
    || record.folder !== PROJECT_ASSET_FOLDER
    || record.resourceType !== 'image'
    || !/^portfolio\/projects\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(record.publicId ?? '')
  ) {
    await setRecordPending(record, { assetModel, now, errorCode: 'ASSET_RECORD_INVALID' });
    return 'pending';
  }

  const isReferenced = await projectModel.exists(projectReferenceFilter(record.publicId));
  if (isReferenced) {
    await setRecordCommitted(record, { assetModel, now });
    return 'preserved';
  }

  let providerResult;
  try {
    providerResult = await cloudinaryService.deleteManagedAsset(record.publicId, {
      expectedAssetId: record.assetId ?? '',
      expectedVersion: record.version ?? null,
      expectedCloudName: record.cloudName ?? '',
    });
  } catch {
    await setRecordPending(record, { assetModel, now, errorCode: 'CLOUDINARY_UNAVAILABLE' });
    return 'pending';
  }

  if (providerResult?.deleted) {
    await setRecordDeleted(record, { assetModel, now, identity: providerResult });
    return 'deleted';
  }
  if (providerResult?.alreadyMissing) {
    await setRecordDeleted(record, { assetModel, now, identity: providerResult });
    return 'alreadyMissing';
  }

  await setRecordPending(record, {
    assetModel,
    now,
    errorCode: providerResult?.skipped ? 'ASSET_IDENTITY_MISMATCH' : 'CLOUDINARY_CLEANUP_PENDING',
    identity: providerResult,
  });
  return 'pending';
}

function getEligibilityFilter(now, graceCutoff) {
  return {
    $or: [
      { state: 'staged', createdAt: { $lte: graceCutoff } },
      { state: 'pendingCleanup', nextAttemptAt: { $lte: now } },
      { state: 'committing', updatedAt: { $lte: graceCutoff }, leaseUntil: { $lte: now } },
      { state: 'cleaning', leaseUntil: { $lte: now } },
    ],
  };
}

export async function runProjectAssetCleanup({
  config = getProjectAssetCleanupConfig(),
  assetModel = ProjectAsset,
  projectModel = Project,
  cloudinaryService,
  now = () => new Date(),
  publicIds = null,
} = {}) {
  const currentTime = now();
  const graceCutoff = new Date(currentTime.getTime() - config.graceHours * 60 * 60 * 1000);
  const filter = publicIds
    ? { publicId: { $in: [...new Set(publicIds)] }, state: 'pendingCleanup', nextAttemptAt: { $lte: currentTime } }
    : getEligibilityFilter(currentTime, graceCutoff);
  const candidates = await assetModel.find(filter)
    .sort({ nextAttemptAt: 1, createdAt: 1 })
    .limit(config.batchSize)
    .lean();
  const summary = summarize();
  summary.examined = candidates.length;

  for (const candidate of candidates) {
    const claimed = await claimRecord(candidate, { assetModel, now, graceCutoff });
    if (!claimed) {
      summary.skipped += 1;
      continue;
    }
    summary.claimed += 1;
    const result = await processClaimedRecord(claimed, { assetModel, projectModel, cloudinaryService, now });
    summary[result] += 1;
  }
  return summary;
}

export async function cleanupStagedProjectAsset({ publicId, uploadToken, adminId }, dependencies = {}) {
  const assetModel = dependencies.assetModel ?? ProjectAsset;
  const projectModel = dependencies.projectModel ?? Project;
  const cloudinaryService = dependencies.cloudinaryService;
  const now = dependencies.now ?? (() => new Date());
  cloudinaryService.verifyUploadProof(uploadToken, publicId, adminId);
  const proofHash = hashUploadOwnershipProof(uploadToken);
  const existing = await applyLean(assetModel.findOne({ publicId, ownerAdminId: adminId }).select('+uploadProofHash +leaseToken'));
  if (!existing || existing.uploadProofHash !== proofHash) {
    throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
  }
  if (existing.state === 'deleted') return { deleted: false, alreadyMissing: true, pending: false, preserved: false };
  if (existing.state === 'committed') {
    throw new ApiError(409, 'CLOUDINARY_ASSET_IN_USE', 'This image is already committed to a project.');
  }
  if (!['staged', 'pendingCleanup'].includes(existing.state)) {
    return { deleted: false, alreadyMissing: false, pending: true, preserved: false };
  }

  const leaseToken = randomUUID();
  const claimed = await applyLean(assetModel.findOneAndUpdate(
    { _id: existing._id, ownerAdminId: adminId, uploadProofHash: proofHash, state: existing.state },
    { $set: { state: 'cleaning', leaseToken, leaseUntil: new Date(now().getTime() + CLEANUP_LEASE_MS) } },
    { returnDocument: 'after' }
  ));
  if (!claimed) return { deleted: false, alreadyMissing: false, pending: true, preserved: false };

  const result = await processClaimedRecord({ ...claimed, leaseToken }, {
    assetModel, projectModel, cloudinaryService, now,
  });
  return {
    deleted: result === 'deleted',
    alreadyMissing: result === 'alreadyMissing',
    pending: result === 'pending',
    preserved: result === 'preserved',
  };
}

export async function getProjectAssetCleanupStatus({
  assetModel = ProjectAsset,
  now = () => new Date(),
  config = getProjectAssetCleanupConfig(),
} = {}) {
  const currentTime = now();
  const pendingFilter = {
    $or: [
      { state: { $in: ['pendingCleanup', 'cleaning', 'committing'] } },
      { state: 'staged', createdAt: { $lte: new Date(currentTime.getTime() - config.graceHours * 60 * 60 * 1000) } },
    ],
  };
  const [pendingCount, successfulCleanupCount, oldest] = await Promise.all([
    assetModel.countDocuments(pendingFilter),
    assetModel.countDocuments({ state: 'deleted' }),
    assetModel.findOne(pendingFilter).sort({ createdAt: 1 }).select('createdAt').lean(),
  ]);
  return {
    pendingCleanupCount: pendingCount,
    oldestPendingCleanupAgeMs: oldest?.createdAt ? Math.max(0, currentTime.getTime() - new Date(oldest.createdAt).getTime()) : null,
    successfulCleanupCount,
  };
}
