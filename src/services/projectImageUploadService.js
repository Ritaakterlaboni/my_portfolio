import { apiClient } from './apiClient.js';

export const PROJECT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const PROJECT_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const uploadMessages = {
  CLOUDINARY_UNAVAILABLE: 'Image uploads are temporarily unavailable. You can still enter an image URL.',
  CLOUDINARY_UPLOAD_PROOF_INVALID: 'This upload has expired. Upload the image again before saving.',
  CLOUDINARY_CLEANUP_UNAVAILABLE: 'The uploaded image could not be removed yet. Try again.',
  CLOUDINARY_ASSET_IN_USE: 'This image is still used by a saved project.',
};

export class ProjectImageUploadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ProjectImageUploadError';
    this.code = code;
  }
}

export function validateProjectImageFile(file) {
  if (!file || typeof file !== 'object' || typeof file.type !== 'string' || !Number.isSafeInteger(file.size)) {
    return 'Choose a valid image file.';
  }
  if (!PROJECT_IMAGE_MIME_TYPES.includes(file.type.toLowerCase())) {
    return 'Choose a JPEG, PNG, WebP, or AVIF image.';
  }
  if (file.size < 1 || file.size > PROJECT_IMAGE_MAX_BYTES) {
    return 'Images must be larger than 0 bytes and no larger than 10 MiB.';
  }
  return '';
}

export function getSafeProjectImageUploadError(error) {
  if (uploadMessages[error?.code]) return uploadMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'Image upload service is temporarily unavailable. Try again or enter an image URL.';
  }
  return 'The image could not be uploaded. Try again or enter an image URL.';
}

export function createProjectImageUploadService({
  client = apiClient,
  xhrFactory = () => new XMLHttpRequest(),
  formDataFactory = () => new FormData(),
} = {}) {
  function uploadToCloudinary(file, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
      const signatureRequest = client.request('/api/admin/projects/upload-signature', {
        method: 'POST',
        body: { purpose: 'project-image' },
      });

      signatureRequest.then((signatureResponse) => {
        const signature = signatureResponse?.data;
        if (
          !signature
          || typeof signature.cloudName !== 'string'
          || !/^[a-z\d_-]{1,128}$/i.test(signature.cloudName)
          || typeof signature.apiKey !== 'string'
          || typeof signature.signature !== 'string'
          || typeof signature.folder !== 'string'
          || signature.folder !== 'portfolio/projects'
          || typeof signature.publicId !== 'string'
          || !signature.publicId.startsWith(`${signature.folder}/`)
          || !/^portfolio\/projects\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(signature.publicId)
          || typeof signature.uploadToken !== 'string'
          || signature.resourceType !== 'image'
          || !Array.isArray(signature.allowedFormats)
          || !Number.isSafeInteger(signature.timestamp)
        ) {
          reject(new ProjectImageUploadError('INVALID_UPLOAD_SIGNATURE', 'The image upload could not be started.'));
          return;
        }

        let xhr;
        try {
          xhr = xhrFactory();
          const formData = formDataFactory();
          formData.append('file', file);
          formData.append('api_key', signature.apiKey);
          formData.append('timestamp', String(signature.timestamp));
          formData.append('signature', signature.signature);
          formData.append('folder', signature.folder);
          formData.append('public_id', signature.publicId.slice(signature.folder.length + 1));
          formData.append('allowed_formats', signature.allowedFormats.join(','));
          formData.append('overwrite', 'false');

          xhr.open(
            'POST',
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`
          );
          xhr.withCredentials = false;
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable && event.total > 0) {
              onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
            }
          };
          xhr.onerror = () => reject(new ProjectImageUploadError('CLOUDINARY_UPLOAD_FAILED', 'The image upload failed.'));
          xhr.onabort = () => reject(new ProjectImageUploadError('CLOUDINARY_UPLOAD_ABORTED', 'The image upload was cancelled.'));
          xhr.onload = () => {
            let uploaded;
            try {
              uploaded = JSON.parse(xhr.responseText);
            } catch {
              reject(new ProjectImageUploadError('CLOUDINARY_UPLOAD_FAILED', 'The image upload failed.'));
              return;
            }
            if (
              xhr.status < 200
              || xhr.status >= 300
              || typeof uploaded.secure_url !== 'string'
              || !uploaded.secure_url.startsWith('https://res.cloudinary.com/')
              || uploaded.public_id !== signature.publicId
            ) {
              reject(new ProjectImageUploadError('CLOUDINARY_UPLOAD_FAILED', 'The image upload failed.'));
              return;
            }
            resolve({
              url: uploaded.secure_url,
              publicId: uploaded.public_id,
              uploadToken: signature.uploadToken,
              altText: '',
            });
          };
          xhr.send(formData);
        } catch {
          reject(new ProjectImageUploadError('CLOUDINARY_UPLOAD_FAILED', 'The image upload failed.'));
        }
      }).catch((error) => {
        reject(new ProjectImageUploadError(error?.code ?? 'CLOUDINARY_UNAVAILABLE', getSafeProjectImageUploadError(error)));
      });
    });
  }

  async function cleanupStagedImage(image) {
    if (!image?.publicId || !image?.uploadToken) return { skipped: true };
    try {
      return await client.request('/api/admin/projects/upload-cleanup', {
        method: 'POST',
        body: { publicId: image.publicId, uploadToken: image.uploadToken },
      });
    } catch (error) {
      throw new ProjectImageUploadError(
        error?.code ?? 'CLOUDINARY_CLEANUP_UNAVAILABLE',
        getSafeProjectImageUploadError(error)
      );
    }
  }

  return { uploadToCloudinary, cleanupStagedImage };
}

export const projectImageUploadService = createProjectImageUploadService();

export async function cleanupStagedProjectImages(images, service = projectImageUploadService) {
  const staged = [...new Map(
    images
      .filter((image) => image?.publicId && image?.uploadToken)
      .map((image) => [image.publicId, image])
  ).values()];
  const results = await Promise.allSettled(staged.map((image) => service.cleanupStagedImage(image)));
  return results.every((result) => result.status === 'fulfilled');
}
