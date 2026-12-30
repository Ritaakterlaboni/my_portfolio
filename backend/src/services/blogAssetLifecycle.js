import { createHash, randomUUID } from 'node:crypto';
import ApiError from '../utils/ApiError.js';
import BlogAsset, { BLOG_ASSET_FOLDER, blogAssetPublicIdPattern } from '../models/BlogAsset.js';

const RESERVATION_LEASE_MS = 15 * 60 * 1000;
const CLEANUP_LEASE_MS = 15 * 60 * 1000;
const MAX_RETRY_DELAY_MS = 24 * 60 * 60 * 1000;
const UPLOAD_PROOF_ERROR = 'BLOG_UPLOAD_PROOF_INVALID';

export function hashBlogUploadProof(proof) {
  if (typeof proof !== 'string' || proof.length < 1 || proof.length > 4096) {
    throw new ApiError(403, UPLOAD_PROOF_ERROR, 'The uploaded blog cover could not be verified. Upload it again.');
  }
  return createHash('sha256').update(proof, 'utf8').digest('hex');
}

function applyLean(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

function withSession(query, session) {
  return session && typeof query?.session === 'function' ? query.session(session) : query;
}

export async function persistStagedBlogAsset(signature, adminId, {
  assetModel = BlogAsset,
  now = () => new Date(),
} = {}) {
  if (
    !adminId
    || signature?.folder !== BLOG_ASSET_FOLDER
    || signature?.resourceType !== 'image'
    || typeof signature.publicId !== 'string'
    || !blogAssetPublicIdPattern.test(signature.publicId)
    || typeof signature.cloudName !== 'string'
    || typeof signature.uploadToken !== 'string'
  ) {
    throw new ApiError(503, 'BLOG_UPLOAD_TRACKING_UNAVAILABLE', 'Blog image uploads are temporarily unavailable.');
  }
  await assetModel.create({
    publicId: signature.publicId,
    folder: BLOG_ASSET_FOLDER,
    resourceType: 'image',
    cloudName: signature.cloudName,
    ownerAdminId: adminId,
    uploadProofHash: hashBlogUploadProof(signature.uploadToken),
    state: 'staged',
    createdAt: now(),
    nextAttemptAt: now(),
  });
  return signature;
}

export async function inspectBlogCover(coverImage, {
  existingPost = null,
  adminId,
  cloudinaryService,
} = {}) {
  if (!coverImage?.publicId) {
    if (coverImage?.uploadToken) throw new ApiError(400, 'INVALID_BLOG_POST', 'An upload proof requires a Cloudinary public ID.');
    return new Map();
  }

  const existingId = existingPost?.coverImage?.publicId;
  if (coverImage.publicId === existingId && !coverImage.uploadToken) return new Map();
  if (!coverImage.uploadToken) {
    throw new ApiError(403, UPLOAD_PROOF_ERROR, 'The uploaded blog cover could not be verified. Upload it again.');
  }
  cloudinaryService.verifyUploadProof(coverImage.uploadToken, coverImage.publicId, adminId);
  const identity = await cloudinaryService.inspectManagedImage({ url: coverImage.url, publicId: coverImage.publicId });
  return new Map([[coverImage.publicId, identity]]);
}

export async function reserveBlogAssetForMutation(coverImage, identities, {
  adminId,
  session,
  assetModel = BlogAsset,
  now = () => new Date(),
} = {}) {
  if (!coverImage?.publicId || !coverImage.uploadToken) return [];
  const identity = identities.get(coverImage.publicId);
  if (!identity) throw new ApiError(403, UPLOAD_PROOF_ERROR, 'The uploaded blog cover could not be verified. Upload it again.');
  const leaseToken = randomUUID();
  const reserved = await applyLean(assetModel.findOneAndUpdate(
    {
      publicId: coverImage.publicId,
      folder: BLOG_ASSET_FOLDER,
      resourceType: 'image',
      ownerAdminId: adminId,
      uploadProofHash: hashBlogUploadProof(coverImage.uploadToken),
      state: 'staged',
    },
    {
      $set: {
        state: 'committing',
        leaseToken,
        leaseUntil: new Date(now().getTime() + RESERVATION_LEASE_MS),
        assetId: identity.assetId,
        version: identity.version,
        secureUrl: identity.secureUrl,
        format: identity.format,
        bytes: identity.bytes,
        lastErrorCode: '',
      },
    },
    { returnDocument: 'after', session }
  ));
  if (!reserved) throw new ApiError(403, UPLOAD_PROOF_ERROR, 'The uploaded blog cover could not be verified. Upload it again.');
  return [{ id: reserved._id, leaseToken, publicId: coverImage.publicId }];
}

export async function markBlogAssetsCommitted(reservations, {
  session,
  assetModel = BlogAsset,
  now = () => new Date(),
} = {}) {
  for (const reservation of reservations) {
    const result = await assetModel.updateOne(
      { _id: reservation.id, state: 'committing', leaseToken: reservation.leaseToken },
      {
        $set: { state: 'committed', committedAt: now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' },
        $unset: { uploadProofHash: 1 },
      },
      { session }
    );
    if (result?.matchedCount !== undefined && result.matchedCount !== 1) {
      throw new ApiError(409, 'BLOG_ASSET_STATE_CONFLICT', 'The uploaded blog cover changed during this save. Retry the save.');
    }
  }
}

export async function queueRemovedBlogAssets(publicIds, {
  session,
  adminId,
  blogPostModel,
  assetModel = BlogAsset,
  now = () => new Date(),
} = {}) {
  const summary = { queued: [], preserved: 0, alreadyMissing: 0, pending: 0 };
  for (const publicId of [...new Set(publicIds)]) {
    if (!blogAssetPublicIdPattern.test(publicId)) {
      summary.preserved += 1;
      continue;
    }
    const referenceQuery = blogPostModel.findOne({ 'coverImage.publicId': publicId }).select('_id');
    if (await withSession(referenceQuery, session)) {
      const recordQuery = assetModel.findOne({ publicId }).select('_id state');
      const record = await withSession(recordQuery, session);
      if (record && ['pendingCleanup', 'staged'].includes(record.state)) {
        await assetModel.updateOne(
          { _id: record._id, state: record.state },
          { $set: { state: 'committed', committedAt: now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' }, $unset: { uploadProofHash: 1 } },
          { session }
        );
      }
      summary.preserved += 1;
      continue;
    }

    const recordQuery = assetModel.findOne({ publicId }).select('_id state folder resourceType ownerAdminId');
    const record = await withSession(recordQuery, session);
    // No BlogAsset record means this is a legacy/untracked provider asset. Keep it.
    if (!record) {
      summary.preserved += 1;
      continue;
    }
    if (record.folder !== BLOG_ASSET_FOLDER || record.resourceType !== 'image' || String(record.ownerAdminId) !== String(adminId)) {
      summary.preserved += 1;
      continue;
    }
    if (record.state === 'deleted') {
      summary.alreadyMissing += 1;
      continue;
    }
    if (['cleaning', 'committing'].includes(record.state)) {
      summary.pending += 1;
      continue;
    }
    const updated = await assetModel.updateOne(
      { _id: record._id, state: record.state, folder: BLOG_ASSET_FOLDER, resourceType: 'image', ownerAdminId: adminId },
      { $set: { state: 'pendingCleanup', nextAttemptAt: now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' } },
      { session }
    );
    if (updated?.matchedCount !== undefined && updated.matchedCount !== 1) {
      summary.pending += 1;
      continue;
    }
    summary.queued.push(publicId);
  }
  return summary;
}

async function setCommitted(record, { assetModel, now }) {
  await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    { $set: { state: 'committed', committedAt: record.committedAt ?? now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' }, $unset: { uploadProofHash: 1 } }
  );
}

async function setDeleted(record, { assetModel, now, identity = {} }) {
  const result = await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    { $set: { state: 'deleted', deletedAt: now(), leaseToken: '', leaseUntil: null, lastErrorCode: '', ...(identity.assetId ? { assetId: identity.assetId } : {}), ...(identity.version ? { version: identity.version } : {}) }, $unset: { uploadProofHash: 1 } }
  );
  if (result?.matchedCount !== undefined && result.matchedCount !== 1) throw new Error('Blog asset cleanup state changed after provider deletion.');
}

async function setPending(record, { assetModel, now, errorCode, identity = {} }) {
  const attempts = Math.min((record.cleanupAttempts ?? 0) + 1, 100000);
  const delay = Math.min(MAX_RETRY_DELAY_MS, 60_000 * (2 ** Math.min(attempts - 1, 10)));
  const result = await assetModel.updateOne(
    { _id: record._id, state: 'cleaning', leaseToken: record.leaseToken },
    { $set: { state: 'pendingCleanup', cleanupAttempts: attempts, nextAttemptAt: new Date(now().getTime() + delay), lastErrorCode: errorCode, leaseToken: '', leaseUntil: null, ...(identity.assetId ? { assetId: identity.assetId } : {}), ...(identity.version ? { version: identity.version } : {}) } }
  );
  if (result?.matchedCount !== undefined && result.matchedCount !== 1) throw new Error('Blog asset cleanup state changed while recording a retry.');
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
    { $set: { state: 'cleaning', leaseToken, leaseUntil: new Date(now().getTime() + CLEANUP_LEASE_MS) } },
    { returnDocument: 'after' }
  ));
  return record ? { ...record, leaseToken } : null;
}

async function processClaimedRecord(record, { assetModel, blogPostModel, cloudinaryService, now }) {
  if (
    !/^[a-f\d]{24}$/i.test(String(record.ownerAdminId ?? ''))
    || record.folder !== BLOG_ASSET_FOLDER
    || record.resourceType !== 'image'
    || !blogAssetPublicIdPattern.test(record.publicId ?? '')
  ) {
    await setPending(record, { assetModel, now, errorCode: 'ASSET_RECORD_INVALID' });
    return 'pending';
  }

  let referenced;
  try {
    referenced = await blogPostModel.exists({ 'coverImage.publicId': record.publicId });
  } catch {
    await setPending(record, { assetModel, now, errorCode: 'DATABASE_VERIFY_FAILED' });
    return 'pending';
  }
  if (referenced) {
    await setCommitted(record, { assetModel, now });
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
    await setPending(record, { assetModel, now, errorCode: 'CLOUDINARY_UNAVAILABLE' });
    return 'pending';
  }
  if (providerResult?.deleted || providerResult?.alreadyMissing) {
    await setDeleted(record, { assetModel, now, identity: providerResult });
    return providerResult.deleted ? 'deleted' : 'alreadyMissing';
  }
  await setPending(record, {
    assetModel,
    now,
    errorCode: providerResult?.skipped ? 'ASSET_IDENTITY_MISMATCH' : 'CLOUDINARY_CLEANUP_PENDING',
    identity: providerResult,
  });
  return 'pending';
}

function emptySummary() {
  return { examined: 0, claimed: 0, deleted: 0, pending: 0, preserved: 0, alreadyMissing: 0, skipped: 0 };
}

export async function runBlogAssetCleanup({
  config = { graceHours: 24, batchSize: 50 },
  assetModel = BlogAsset,
  blogPostModel,
  cloudinaryService,
  now = () => new Date(),
  publicIds = null,
} = {}) {
  const currentTime = now();
  const graceCutoff = new Date(currentTime.getTime() - config.graceHours * 60 * 60 * 1000);
  const filter = publicIds
    ? { publicId: { $in: [...new Set(publicIds)] }, state: 'pendingCleanup', nextAttemptAt: { $lte: currentTime } }
    : { $or: [
      { state: 'staged', createdAt: { $lte: graceCutoff } },
      { state: 'pendingCleanup', nextAttemptAt: { $lte: currentTime } },
      { state: 'committing', updatedAt: { $lte: graceCutoff }, leaseUntil: { $lte: currentTime } },
      { state: 'cleaning', leaseUntil: { $lte: currentTime } },
    ] };
  const candidates = await assetModel.find(filter).sort({ nextAttemptAt: 1, createdAt: 1 }).limit(config.batchSize).lean();
  const summary = emptySummary();
  summary.examined = candidates.length;
  for (const candidate of candidates) {
    const claimed = await claimRecord(candidate, { assetModel, now, graceCutoff });
    if (!claimed) {
      summary.skipped += 1;
      continue;
    }
    summary.claimed += 1;
    const outcome = await processClaimedRecord(claimed, { assetModel, blogPostModel, cloudinaryService, now });
    summary[outcome] += 1;
  }
  return summary;
}

export async function cleanupStagedBlogAsset({ publicId, uploadToken, adminId }, {
  assetModel = BlogAsset,
  blogPostModel,
  cloudinaryService,
  now = () => new Date(),
} = {}) {
  cloudinaryService.verifyUploadProof(uploadToken, publicId, adminId);
  const proofHash = hashBlogUploadProof(uploadToken);
  const existing = await applyLean(assetModel.findOne({ publicId, ownerAdminId: adminId }).select('+uploadProofHash +leaseToken'));
  if (!existing || existing.uploadProofHash !== proofHash || existing.folder !== BLOG_ASSET_FOLDER || existing.resourceType !== 'image') {
    throw new ApiError(403, UPLOAD_PROOF_ERROR, 'The uploaded blog cover could not be verified. Upload it again.');
  }
  if (existing.state === 'deleted') return { deleted: false, alreadyMissing: true, pending: false, preserved: false };
  if (existing.state === 'committed') throw new ApiError(409, 'BLOG_ASSET_IN_USE', 'This blog cover is already saved to a post.');
  if (!['staged', 'pendingCleanup'].includes(existing.state)) return { deleted: false, alreadyMissing: false, pending: true, preserved: false };

  const leaseToken = randomUUID();
  const claimed = await applyLean(assetModel.findOneAndUpdate(
    { _id: existing._id, ownerAdminId: adminId, uploadProofHash: proofHash, state: existing.state },
    { $set: { state: 'cleaning', leaseToken, leaseUntil: new Date(now().getTime() + CLEANUP_LEASE_MS) } },
    { returnDocument: 'after' }
  ));
  if (!claimed) return { deleted: false, alreadyMissing: false, pending: true, preserved: false };
  const outcome = await processClaimedRecord({ ...claimed, leaseToken }, { assetModel, blogPostModel, cloudinaryService, now });
  return { deleted: outcome === 'deleted', alreadyMissing: outcome === 'alreadyMissing', pending: outcome === 'pending', preserved: outcome === 'preserved' };
}

export async function getBlogAssetCleanupStatus({ assetModel = BlogAsset, now = () => new Date(), graceHours = 24 } = {}) {
  const currentTime = now();
  const pendingFilter = {
    $or: [
      { state: { $in: ['pendingCleanup', 'cleaning', 'committing'] } },
      { state: 'staged', createdAt: { $lte: new Date(currentTime.getTime() - graceHours * 60 * 60 * 1000) } },
    ],
  };
  const [pendingCleanupCount, successfulCleanupCount, oldest] = await Promise.all([
    assetModel.countDocuments(pendingFilter),
    assetModel.countDocuments({ state: 'deleted' }),
    assetModel.findOne(pendingFilter).sort({ createdAt: 1 }).select('createdAt').lean(),
  ]);
  return {
    pendingCleanupCount,
    oldestPendingCleanupAgeMs: oldest?.createdAt ? Math.max(0, currentTime.getTime() - new Date(oldest.createdAt).getTime()) : null,
    successfulCleanupCount,
  };
}
