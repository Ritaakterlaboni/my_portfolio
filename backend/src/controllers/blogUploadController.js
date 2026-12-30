import ApiError from '../utils/ApiError.js';
import { blogCloudinaryService } from '../services/blogCloudinaryService.js';
import {
  cleanupStagedBlogAsset,
  getBlogAssetCleanupStatus,
  persistStagedBlogAsset,
} from '../services/blogAssetLifecycle.js';
import BlogPost from '../models/BlogPost.js';
import BlogAsset from '../models/BlogAsset.js';

export async function createBlogUploadSignature(request, response) {
  const body = request.body;
  if (
    !body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).length !== 1
    || body.purpose !== 'blog-cover'
  ) {
    throw new ApiError(400, 'INVALID_BLOG_UPLOAD_REQUEST', 'The blog image upload request is invalid.');
  }
  const signature = await blogCloudinaryService.createUploadSignature(request.auth?.sub);
  await persistStagedBlogAsset(signature, request.auth?.sub);
  response.status(200).json({ success: true, data: signature });
}

export async function cleanupStagedBlogUpload(request, response) {
  const body = request.body;
  if (
    !body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).length !== 2
    || typeof body.publicId !== 'string'
    || typeof body.uploadToken !== 'string'
  ) {
    throw new ApiError(400, 'INVALID_BLOG_UPLOAD_REQUEST', 'The blog image cleanup request is invalid.');
  }
  const result = await cleanupStagedBlogAsset({
    publicId: body.publicId,
    uploadToken: body.uploadToken,
    adminId: request.auth?.sub,
  }, {
    blogPostModel: BlogPost,
    assetModel: BlogAsset,
    cloudinaryService: blogCloudinaryService,
  });
  if (result.preserved) throw new ApiError(409, 'BLOG_ASSET_IN_USE', 'This image is still used by a blog post.');
  if (result.pending) throw new ApiError(503, 'BLOG_CLOUDINARY_CLEANUP_UNAVAILABLE', 'The uploaded blog cover could not be removed yet. Try again.');
  response.status(200).json({
    success: true,
    message: result.deleted ? 'Staged blog cover removed.' : 'Staged blog cover was already absent.',
    data: { assetCleanup: { deleted: result.deleted ? 1 : 0, pending: 0, preserved: 0, alreadyMissing: result.alreadyMissing ? 1 : 0 } },
  });
}

export async function getBlogUploadCleanupStatus(_request, response) {
  const data = await getBlogAssetCleanupStatus({ assetModel: BlogAsset });
  response.status(200).json({ success: true, data });
}
