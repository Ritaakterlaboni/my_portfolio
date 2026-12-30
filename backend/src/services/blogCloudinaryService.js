import { randomUUID } from 'node:crypto';
import { v2 as defaultCloudinary } from 'cloudinary';
import jwt from 'jsonwebtoken';
import ApiError from '../utils/ApiError.js';
import { getAuthConfig } from '../config/auth.js';
import { BLOG_ASSET_FOLDER, blogAssetPublicIdPattern } from '../models/BlogAsset.js';

export const BLOG_IMAGE_FORMATS = Object.freeze(['jpg', 'png', 'webp', 'avif']);
export const MAX_BLOG_IMAGE_BYTES = 10 * 1024 * 1024;
const UPLOAD_TOKEN_ISSUER = 'my-portfolio-api';
const UPLOAD_TOKEN_AUDIENCE = 'my-portfolio-blog-upload';

export function getBlogCloudinaryConfig(env = process.env) {
  const cloudName = typeof env.CLOUDINARY_CLOUD_NAME === 'string' ? env.CLOUDINARY_CLOUD_NAME.trim() : '';
  const apiKey = typeof env.CLOUDINARY_API_KEY === 'string' ? env.CLOUDINARY_API_KEY.trim() : '';
  const apiSecret = typeof env.CLOUDINARY_API_SECRET === 'string' ? env.CLOUDINARY_API_SECRET.trim() : '';
  if (
    !cloudName || !apiKey || !apiSecret
    || !/^[a-z\d_-]{1,128}$/i.test(cloudName)
    || !/^[a-z\d_-]{1,128}$/i.test(apiKey)
    || /\s/.test(apiSecret)
  ) {
    throw new ApiError(503, 'BLOG_CLOUDINARY_UNAVAILABLE', 'Blog image uploads are temporarily unavailable.');
  }
  return { cloudName, apiKey, apiSecret };
}

function isManagedResource(resource, publicId, cloudName) {
  if (!resource || resource.public_id !== publicId) return false;
  if (resource.resource_type !== 'image' || resource.type !== 'upload') return false;
  if (resource.folder !== BLOG_ASSET_FOLDER && resource.asset_folder !== BLOG_ASSET_FOLDER) return false;
  try {
    const parsed = new URL(resource.secure_url);
    return parsed.protocol === 'https:'
      && parsed.hostname === 'res.cloudinary.com'
      && parsed.pathname.startsWith(`/${cloudName}/image/upload/`);
  } catch {
    return false;
  }
}

function isNotFound(error) {
  return error?.http_code === 404 || error?.error?.http_code === 404;
}

export function createBlogCloudinaryService({
  env = process.env,
  clientFactory = (config) => {
    defaultCloudinary.config({ cloud_name: config.cloudName, api_key: config.apiKey, api_secret: config.apiSecret, secure: true });
    return defaultCloudinary;
  },
  accessSecret = () => getAuthConfig().accessSecret,
  uuid = randomUUID,
  now = () => Math.floor(Date.now() / 1000),
} = {}) {
  const getClient = () => {
    const config = getBlogCloudinaryConfig(env);
    return { config, client: clientFactory(config) };
  };

  function createUploadProof(publicId, adminId) {
    return jwt.sign(
      { tokenUse: 'cloudinary-blog-upload', publicId, folder: BLOG_ASSET_FOLDER },
      accessSecret(),
      { algorithm: 'HS256', audience: UPLOAD_TOKEN_AUDIENCE, expiresIn: '1h', issuer: UPLOAD_TOKEN_ISSUER, subject: String(adminId) }
    );
  }

  function verifyUploadProof(uploadToken, publicId, adminId) {
    try {
      const payload = jwt.verify(uploadToken, accessSecret(), {
        algorithms: ['HS256'], audience: UPLOAD_TOKEN_AUDIENCE, issuer: UPLOAD_TOKEN_ISSUER,
      });
      if (
        payload.tokenUse !== 'cloudinary-blog-upload'
        || payload.publicId !== publicId
        || payload.folder !== BLOG_ASSET_FOLDER
        || payload.sub !== String(adminId)
      ) throw new Error('Invalid blog upload proof.');
      return true;
    } catch {
      throw new ApiError(403, 'BLOG_UPLOAD_PROOF_INVALID', 'The uploaded blog cover could not be verified. Upload it again.');
    }
  }

  async function createUploadSignature(adminId) {
    if (!adminId) throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.');
    const { config, client } = getClient();
    if (typeof client?.utils?.api_sign_request !== 'function') {
      throw new ApiError(503, 'BLOG_CLOUDINARY_UNAVAILABLE', 'Blog image uploads are temporarily unavailable.');
    }
    const timestamp = now();
    const generatedName = uuid();
    const publicId = `${BLOG_ASSET_FOLDER}/${generatedName}`;
    const signedParams = {
      allowed_formats: BLOG_IMAGE_FORMATS.join(','),
      folder: BLOG_ASSET_FOLDER,
      overwrite: false,
      public_id: generatedName,
      timestamp,
    };
    let signature;
    try {
      signature = client.utils.api_sign_request(signedParams, config.apiSecret);
    } catch {
      throw new ApiError(503, 'BLOG_CLOUDINARY_UNAVAILABLE', 'Blog image uploads are temporarily unavailable.');
    }
    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      folder: BLOG_ASSET_FOLDER,
      publicId,
      allowedFormats: [...BLOG_IMAGE_FORMATS],
      maxBytes: MAX_BLOG_IMAGE_BYTES,
      resourceType: 'image',
      uploadToken: createUploadProof(publicId, adminId),
    };
  }

  async function inspectManagedImage({ url, publicId, expectedAssetId = '' }) {
    if (typeof publicId !== 'string' || !blogAssetPublicIdPattern.test(publicId)) {
      throw new ApiError(400, 'INVALID_BLOG_IMAGE', 'The blog cover image reference is invalid.');
    }
    const { config, client } = getClient();
    let resource;
    try {
      resource = await client.api.resource(publicId, { resource_type: 'image', type: 'upload' });
    } catch (error) {
      if (!isNotFound(error)) throw new ApiError(503, 'BLOG_CLOUDINARY_UNAVAILABLE', 'Blog image verification is temporarily unavailable.');
      throw new ApiError(400, 'INVALID_BLOG_IMAGE', 'The uploaded blog cover could not be verified. Upload it again.');
    }
    const format = String(resource?.format ?? '').toLowerCase();
    const bytes = Number(resource?.bytes);
    const assetId = typeof resource?.asset_id === 'string' ? resource.asset_id : '';
    const version = Number(resource?.version);
    if (
      !isManagedResource(resource, publicId, config.cloudName)
      || (url !== undefined && resource.secure_url !== url)
      || (expectedAssetId && assetId !== expectedAssetId)
      || !BLOG_IMAGE_FORMATS.includes(format)
      || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_BLOG_IMAGE_BYTES
      || !/^[a-f\d]{16,128}$/i.test(assetId)
      || !Number.isSafeInteger(version) || version < 1
    ) {
      throw new ApiError(400, 'INVALID_BLOG_IMAGE', 'The uploaded blog cover does not meet image requirements.');
    }
    return {
      publicId, folder: BLOG_ASSET_FOLDER, resourceType: 'image', cloudName: config.cloudName,
      assetId, version, secureUrl: resource.secure_url, format, bytes,
    };
  }

  async function deleteManagedAsset(publicId, { expectedAssetId = '', expectedVersion = null, expectedCloudName = '' } = {}) {
    if (typeof publicId !== 'string' || !blogAssetPublicIdPattern.test(publicId)) return { deleted: false, skipped: true };
    const { config, client } = getClient();
    let resource;
    try {
      resource = await client.api.resource(publicId, { resource_type: 'image', type: 'upload' });
    } catch (error) {
      if (isNotFound(error)) return { deleted: false, alreadyMissing: true };
      return { deleted: false, pending: true };
    }
    if (
      !isManagedResource(resource, publicId, config.cloudName)
      || (expectedAssetId && resource.asset_id !== expectedAssetId)
      || (expectedVersion !== null && Number(resource.version) !== expectedVersion)
      || (expectedCloudName && config.cloudName !== expectedCloudName)
      || typeof resource.asset_id !== 'string' || !/^[a-f\d]{16,128}$/i.test(resource.asset_id)
    ) return { deleted: false, skipped: true };
    const identity = { assetId: resource.asset_id, version: Number(resource.version) };
    if (!Number.isSafeInteger(identity.version) || identity.version < 1) return { deleted: false, skipped: true };
    try {
      const result = await client.uploader.destroy(publicId, { resource_type: 'image', type: 'upload', invalidate: true });
      if (result?.result === 'ok' || result?.result === 'not found') {
        return { deleted: result.result === 'ok', alreadyMissing: result.result === 'not found', ...identity };
      }
      return { deleted: false, pending: true, ...identity };
    } catch {
      return { deleted: false, pending: true, ...identity };
    }
  }

  return { createUploadSignature, verifyUploadProof, inspectManagedImage, deleteManagedAsset };
}

export const blogCloudinaryService = createBlogCloudinaryService();
