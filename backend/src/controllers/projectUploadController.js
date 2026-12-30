import ApiError from '../utils/ApiError.js';
import {
  cleanupStagedProjectAsset,
  getProjectAssetCleanupStatus,
} from '../services/projectAssetCleanup.js';
import { cloudinaryService } from '../services/cloudinaryService.js';
import { persistStagedProjectAsset } from '../services/projectAssetLifecycle.js';

export async function createProjectUploadSignature(request, response) {
  const body = request.body;
  if (
    !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some((key) => key !== 'purpose')
    || body.purpose !== 'project-image'
  ) {
    throw new ApiError(400, 'INVALID_UPLOAD_REQUEST', 'The image upload request is invalid.');
  }

  const data = await cloudinaryService.createUploadSignature(request.auth?.sub);
  await persistStagedProjectAsset(data, request.auth?.sub);
  response.status(200).json({ success: true, data });
}

export async function cleanupStagedProjectUpload(request, response) {
  const body = request.body;
  if (
    !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).length !== 2
    || typeof body.publicId !== 'string'
    || typeof body.uploadToken !== 'string'
  ) {
    throw new ApiError(400, 'INVALID_UPLOAD_REQUEST', 'The image cleanup request is invalid.');
  }

  const result = await cleanupStagedProjectAsset({
    publicId: body.publicId,
    uploadToken: body.uploadToken,
    adminId: request.auth?.sub,
  }, { cloudinaryService });
  if (result.preserved) {
    throw new ApiError(409, 'CLOUDINARY_ASSET_IN_USE', 'This image is still used by a project.');
  }
  if (result.pending) {
    throw new ApiError(503, 'CLOUDINARY_CLEANUP_UNAVAILABLE', 'The uploaded image could not be removed yet. Try again.');
  }
  response.status(200).json({
    success: true,
    message: result.deleted ? 'Staged image removed.' : 'Staged image was already absent.',
    data: {
      assetCleanup: {
        deleted: result.deleted ? 1 : 0,
        pending: 0,
        preserved: result.preserved ? 1 : 0,
        alreadyMissing: result.alreadyMissing ? 1 : 0,
      },
    },
  });
}

export async function getProjectUploadCleanupStatus(_request, response) {
  const data = await getProjectAssetCleanupStatus();
  response.status(200).json({ success: true, data });
}
