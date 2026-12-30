import { randomUUID } from 'node:crypto';
import { v2 as defaultCloudinary } from 'cloudinary';
import jwt from 'jsonwebtoken';
import ApiError from '../utils/ApiError.js';
import { getAuthConfig } from '../config/auth.js';

export const PROJECT_ASSET_FOLDER = 'portfolio/projects';
export const PROJECT_IMAGE_FORMATS = Object.freeze(['jpg', 'png', 'webp', 'avif']);
export const MAX_PROJECT_IMAGE_BYTES = 10 * 1024 * 1024;
const UPLOAD_TOKEN_ISSUER = 'my-portfolio-api';
const UPLOAD_TOKEN_AUDIENCE = 'my-portfolio-cloudinary-upload';
const PUBLIC_ID_PATTERN = /^portfolio\/projects\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

export function getCloudinaryConfig(env = process.env) {
  const cloudName = typeof env.CLOUDINARY_CLOUD_NAME === 'string' ? env.CLOUDINARY_CLOUD_NAME.trim() : '';
  const apiKey = typeof env.CLOUDINARY_API_KEY === 'string' ? env.CLOUDINARY_API_KEY.trim() : '';
  const apiSecret = typeof env.CLOUDINARY_API_SECRET === 'string' ? env.CLOUDINARY_API_SECRET.trim() : '';

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(503, 'CLOUDINARY_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
  }
  if (!/^[a-z\d_-]{1,128}$/i.test(cloudName) || !/^[a-z\d_-]{1,128}$/i.test(apiKey) || /\s/.test(apiSecret)) {
    throw new ApiError(503, 'CLOUDINARY_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
  }

  return { cloudName, apiKey, apiSecret };
}

function isManagedResource(resource, publicId, cloudName) {
  if (!resource || resource.public_id !== publicId) return false;
  if (resource.resource_type !== 'image' || resource.type !== 'upload') return false;
  if (resource.folder !== PROJECT_ASSET_FOLDER && resource.asset_folder !== PROJECT_ASSET_FOLDER) return false;
  const secureUrl = typeof resource.secure_url === 'string' ? resource.secure_url : '';
  try {
    const parsed = new URL(secureUrl);
    return parsed.protocol === 'https:'
      && parsed.hostname === 'res.cloudinary.com'
      && parsed.pathname.startsWith(`/${cloudName}/image/upload/`);
  } catch {
    return false;
  }
}

function isCloudinaryNotFound(error) {
  return error?.http_code === 404 || error?.error?.http_code === 404;
}

export function createCloudinaryService({
  env = process.env,
  clientFactory = (config) => {
    defaultCloudinary.config({
      cloud_name: config.cloudName,
      api_key: config.apiKey,
      api_secret: config.apiSecret,
      secure: true,
    });
    return defaultCloudinary;
  },
  accessSecret = () => getAuthConfig().accessSecret,
  uuid = randomUUID,
  now = () => Math.floor(Date.now() / 1000),
} = {}) {
  const getClient = () => {
    const config = getCloudinaryConfig(env);
    return { config, client: clientFactory(config) };
  };

  function createUploadProof(publicId, adminId) {
    return jwt.sign(
      { tokenUse: 'cloudinary-project-upload', publicId, folder: PROJECT_ASSET_FOLDER },
      accessSecret(),
      {
        algorithm: 'HS256',
        audience: UPLOAD_TOKEN_AUDIENCE,
        expiresIn: '1h',
        issuer: UPLOAD_TOKEN_ISSUER,
        subject: String(adminId),
      }
    );
  }

  function verifyUploadProof(uploadToken, publicId, adminId) {
    try {
      const payload = jwt.verify(uploadToken, accessSecret(), {
        algorithms: ['HS256'],
        audience: UPLOAD_TOKEN_AUDIENCE,
        issuer: UPLOAD_TOKEN_ISSUER,
      });
      if (
        payload.tokenUse !== 'cloudinary-project-upload'
        || payload.publicId !== publicId
        || payload.folder !== PROJECT_ASSET_FOLDER
        || payload.sub !== String(adminId)
      ) {
        throw new Error('Invalid upload proof.');
      }
      return true;
    } catch {
      throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
    }
  }

  async function createUploadSignature(adminId) {
    if (!adminId) throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.');
    const { config, client } = getClient();
    if (typeof client?.utils?.api_sign_request !== 'function') {
      throw new ApiError(503, 'CLOUDINARY_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
    }

    const timestamp = now();
    const generatedName = uuid();
    const publicId = `${PROJECT_ASSET_FOLDER}/${generatedName}`;
    const signedParams = {
      allowed_formats: PROJECT_IMAGE_FORMATS.join(','),
      folder: PROJECT_ASSET_FOLDER,
      overwrite: false,
      public_id: generatedName,
      timestamp,
    };
    let signature;
    try {
      signature = client.utils.api_sign_request(signedParams, config.apiSecret);
    } catch {
      throw new ApiError(503, 'CLOUDINARY_UNAVAILABLE', 'Image uploads are temporarily unavailable.');
    }

    return {
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      folder: PROJECT_ASSET_FOLDER,
      publicId,
      allowedFormats: [...PROJECT_IMAGE_FORMATS],
      resourceType: 'image',
      uploadToken: createUploadProof(publicId, adminId),
    };
  }

  async function inspectManagedImage({ url, publicId, expectedAssetId = '' }) {
    if (typeof publicId !== 'string' || !PUBLIC_ID_PATTERN.test(publicId)) {
      throw new ApiError(400, 'INVALID_PROJECT_IMAGE', 'The uploaded image reference is invalid.');
    }
    const { config, client } = getClient();
    let resource;
    try {
      resource = await client.api.resource(publicId, { resource_type: 'image', type: 'upload' });
    } catch (error) {
      if (!isCloudinaryNotFound(error)) {
        throw new ApiError(503, 'CLOUDINARY_UNAVAILABLE', 'Image verification is temporarily unavailable.');
      }
      throw new ApiError(400, 'INVALID_PROJECT_IMAGE', 'The uploaded image could not be verified. Upload it again.');
    }
    const format = String(resource?.format ?? '').toLowerCase();
    const bytes = Number(resource?.bytes);
    const assetId = typeof resource?.asset_id === 'string' ? resource.asset_id : '';
    const version = Number(resource?.version);
    if (
      !isManagedResource(resource, publicId, config.cloudName)
      || (url !== undefined && resource.secure_url !== url)
      || (expectedAssetId && assetId !== expectedAssetId)
      || !PROJECT_IMAGE_FORMATS.includes(format)
      || !Number.isSafeInteger(bytes)
      || bytes < 1
      || bytes > MAX_PROJECT_IMAGE_BYTES
      || !/^[a-f\d]{16,128}$/i.test(assetId)
      || !Number.isSafeInteger(version)
      || version < 1
    ) {
      throw new ApiError(400, 'INVALID_PROJECT_IMAGE', 'The uploaded image does not meet the project image requirements.');
    }
    return {
      publicId,
      folder: PROJECT_ASSET_FOLDER,
      resourceType: 'image',
      cloudName: config.cloudName,
      assetId,
      version,
      secureUrl: resource.secure_url,
      format,
      bytes,
    };
  }

  async function verifyManagedImage({ url, publicId, uploadToken, adminId, requireUploadProof = false }) {
    if (requireUploadProof || uploadToken) verifyUploadProof(uploadToken, publicId, adminId);
    return inspectManagedImage({ url, publicId });
  }

  async function deleteManagedAsset(publicId, {
    expectedAssetId = '',
    expectedVersion = null,
    expectedCloudName = '',
  } = {}) {
    if (typeof publicId !== 'string' || !PUBLIC_ID_PATTERN.test(publicId)) return { deleted: false, skipped: true };
    const { config, client } = getClient();
    let resource;
    try {
      resource = await client.api.resource(publicId, { resource_type: 'image', type: 'upload' });
    } catch (error) {
      if (isCloudinaryNotFound(error)) return { deleted: false, alreadyMissing: true };
      return { deleted: false, pending: true };
    }
    if (
      !isManagedResource(resource, publicId, config.cloudName)
      || (expectedAssetId && resource.asset_id !== expectedAssetId)
      || (expectedVersion !== null && Number(resource.version) !== expectedVersion)
      || (expectedCloudName && config.cloudName !== expectedCloudName)
      || typeof resource.asset_id !== 'string'
      || !/^[a-f\d]{16,128}$/i.test(resource.asset_id)
    ) return { deleted: false, skipped: true };

    const identity = { assetId: resource.asset_id, version: Number(resource.version) };
    if (!Number.isSafeInteger(identity.version) || identity.version < 1) return { deleted: false, skipped: true };

    try {
      const result = await client.uploader.destroy(publicId, {
        resource_type: 'image',
        type: 'upload',
        invalidate: true,
      });
      if (result?.result === 'ok' || result?.result === 'not found') {
        return { deleted: result.result === 'ok', alreadyMissing: result.result === 'not found', ...identity };
      }
      return { deleted: false, pending: true, ...identity };
    } catch {
      return { deleted: false, pending: true, ...identity };
    }
  }

  return { createUploadSignature, verifyUploadProof, verifyManagedImage, inspectManagedImage, deleteManagedAsset };
}

export const cloudinaryService = createCloudinaryService();
