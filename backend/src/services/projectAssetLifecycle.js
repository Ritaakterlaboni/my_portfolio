import { createHash, randomUUID } from 'node:crypto';
import ApiError from '../utils/ApiError.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { PROJECT_ASSET_FOLDER } from './cloudinaryService.js';

const RESERVATION_LEASE_MS = 15 * 60 * 1000;

export function hashUploadOwnershipProof(proof) {
  if (typeof proof !== 'string' || proof.length < 1 || proof.length > 4096) {
    throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
  }
  return createHash('sha256').update(proof, 'utf8').digest('hex');
}

function applyLean(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

function sessionQuery(query, session) {
  return session && typeof query?.session === 'function' ? query.session(session) : query;
}

export async function persistStagedProjectAsset(signature, adminId, {
  assetModel = ProjectAsset,
  now = () => new Date(),
} = {}) {
  if (
    !adminId
    || signature?.folder !== PROJECT_ASSET_FOLDER
    || signature?.resourceType !== 'image'
    || typeof signature.publicId !== 'string'
    || typeof signature.cloudName !== 'string'
  ) {
    throw new ApiError(503, 'PROJECT_UPLOAD_TRACKING_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
  }

  await assetModel.create({
    publicId: signature.publicId,
    folder: PROJECT_ASSET_FOLDER,
    resourceType: 'image',
    cloudName: signature.cloudName,
    ownerAdminId: adminId,
    uploadProofHash: hashUploadOwnershipProof(signature.uploadToken),
    state: 'staged',
    createdAt: now(),
    nextAttemptAt: now(),
  });
  return signature;
}

export async function inspectNewProjectImages(payload, {
  existingProject = null,
  adminId,
  cloudinaryService,
} = {}) {
  const existingIds = new Set([
    existingProject?.thumbnail?.publicId,
    ...(Array.isArray(existingProject?.galleryImages) ? existingProject.galleryImages.map((image) => image?.publicId) : []),
  ].filter(Boolean));
  const identities = new Map();
  const images = [
    ...(payload.thumbnail ? [payload.thumbnail] : []),
    ...(Array.isArray(payload.galleryImages) ? payload.galleryImages : []),
  ];

  for (const image of images) {
    if (!image.publicId) {
      if (image.uploadToken) throw new ApiError(400, 'INVALID_PROJECT', 'An upload proof requires a Cloudinary public ID.');
      continue;
    }
    if (existingIds.has(image.publicId) && !image.uploadToken) continue;
    if (!image.uploadToken) {
      throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
    }
    cloudinaryService.verifyUploadProof(image.uploadToken, image.publicId, adminId);
    const identity = await cloudinaryService.inspectManagedImage({ url: image.url, publicId: image.publicId });
    identities.set(image.publicId, identity);
  }
  return identities;
}

export async function reserveProjectAssetsForMutation(images, identities, {
  adminId,
  session,
  assetModel = ProjectAsset,
  now = () => new Date(),
} = {}) {
  const reservations = [];
  const seen = new Set();
  for (const image of images) {
    if (!image?.publicId || !image?.uploadToken || seen.has(image.publicId)) continue;
    seen.add(image.publicId);
    const identity = identities.get(image.publicId);
    if (!identity) {
      throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
    }

    const leaseToken = randomUUID();
    const reserved = await applyLean(assetModel.findOneAndUpdate(
      {
        publicId: image.publicId,
        folder: PROJECT_ASSET_FOLDER,
        resourceType: 'image',
        ownerAdminId: adminId,
        uploadProofHash: hashUploadOwnershipProof(image.uploadToken),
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
    if (!reserved) {
      throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
    }
    reservations.push({ id: reserved._id, leaseToken, publicId: image.publicId });
  }
  return reservations;
}

export async function markProjectAssetsCommitted(reservations, {
  session,
  assetModel = ProjectAsset,
  now = () => new Date(),
} = {}) {
  for (const reservation of reservations) {
    const result = await assetModel.updateOne(
      { _id: reservation.id, state: 'committing', leaseToken: reservation.leaseToken },
      {
        $set: {
          state: 'committed',
          committedAt: now(),
          leaseToken: '',
          leaseUntil: null,
          lastErrorCode: '',
        },
        $unset: { uploadProofHash: 1 },
      },
      { session }
    );
    if (result?.matchedCount !== undefined && result.matchedCount !== 1) {
      throw new ApiError(409, 'PROJECT_ASSET_STATE_CONFLICT', 'The uploaded project image changed during this save. Retry the save.');
    }
  }
}

export async function queueRemovedProjectAssets(publicIds, {
  session,
  adminId,
  projectModel,
  assetModel = ProjectAsset,
  now = () => new Date(),
} = {}) {
  const summary = { queued: [], preserved: 0, alreadyMissing: 0, pending: 0 };
  for (const publicId of [...new Set(publicIds)]) {
    const projectQuery = projectModel.findOne({
      $or: [{ 'thumbnail.publicId': publicId }, { 'galleryImages.publicId': publicId }],
    }).select('_id');
    if (await sessionQuery(projectQuery, session)) {
      const recordQuery = assetModel.findOne({ publicId }).select('_id state');
      const record = await sessionQuery(recordQuery, session);
      if (record && ['pendingCleanup', 'staged'].includes(record.state)) {
        await assetModel.updateOne(
          { _id: record._id, state: record.state },
          {
            $set: { state: 'committed', committedAt: now(), leaseToken: '', leaseUntil: null, lastErrorCode: '' },
            $unset: { uploadProofHash: 1 },
          },
          { session }
        );
      }
      summary.preserved += 1;
      continue;
    }

    const existingQuery = assetModel.findOne({ publicId }).select('_id state');
    const existing = await sessionQuery(existingQuery, session);
    if (existing?.state === 'deleted') {
      summary.alreadyMissing += 1;
      continue;
    }
    if (existing?.state === 'cleaning') {
      summary.pending += 1;
      continue;
    }
    if (existing?.state === 'committing') {
      summary.pending += 1;
      continue;
    }

    if (existing) {
      const updated = await assetModel.updateOne(
        { _id: existing._id, state: existing.state },
        {
          $set: {
            state: 'pendingCleanup',
            nextAttemptAt: now(),
            leaseToken: '',
            leaseUntil: null,
            lastErrorCode: '',
          },
        },
        { session }
      );
      if (updated?.matchedCount !== undefined && updated.matchedCount !== 1) {
        summary.pending += 1;
        continue;
      }
    } else {
      await assetModel.create([{
        publicId,
        folder: PROJECT_ASSET_FOLDER,
        resourceType: 'image',
        ownerAdminId: adminId,
        state: 'pendingCleanup',
        nextAttemptAt: now(),
      }], { session });
    }
    summary.queued.push(publicId);
  }
  return summary;
}
