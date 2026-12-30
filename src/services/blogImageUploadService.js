import { apiClient } from './apiClient.js';

export const BLOG_COVER_MAX_BYTES = 10 * 1024 * 1024;
export const BLOG_COVER_FOLDER = 'portfolio/blog-covers';
export const BLOG_COVER_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const BLOG_COVER_PUBLIC_ID_PATTERN = /^portfolio\/blog-covers\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

const uploadMessages = {
  BLOG_CLOUDINARY_UNAVAILABLE: 'Blog cover uploads are temporarily unavailable. You can still enter an HTTPS or local image URL.',
  BLOG_UPLOAD_TRACKING_UNAVAILABLE: 'Blog cover uploads are temporarily unavailable. Try again shortly.',
  BLOG_UPLOAD_PROOF_INVALID: 'This cover upload has expired. Upload the cover image again before saving.',
  BLOG_CLOUDINARY_CLEANUP_UNAVAILABLE: 'The uploaded blog cover could not be removed yet. Try again.',
  BLOG_ASSET_IN_USE: 'This blog cover is still used by a saved article.',
  BLOG_UPLOAD_RATE_LIMITED: 'Too many blog cover upload requests. Wait a little and try again.',
  INVALID_BLOG_UPLOAD_REQUEST: 'The blog cover upload request is invalid.',
  BLOG_UPLOAD_ABORTED: 'Cover image upload was cancelled.',
};

export class BlogImageUploadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BlogImageUploadError';
    this.code = code;
  }
}

export function validateBlogCoverFile(file) {
  if (!file || typeof file !== 'object' || typeof file.type !== 'string' || !Number.isSafeInteger(file.size)) {
    return 'Choose a valid image file.';
  }
  if (!BLOG_COVER_MIME_TYPES.includes(file.type.toLowerCase())) {
    return 'Choose a JPEG, PNG, WebP, or AVIF image.';
  }
  if (file.size < 1 || file.size > BLOG_COVER_MAX_BYTES) {
    return 'Cover images must be larger than 0 bytes and no larger than 10 MiB.';
  }
  return '';
}

export function getSafeBlogCoverUploadError(error) {
  if (uploadMessages[error?.code]) return uploadMessages[error.code];
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'Blog cover upload service is temporarily unavailable. Try again or enter an HTTPS image URL.';
  }
  return 'The blog cover image could not be uploaded. Try again or enter an HTTPS image URL.';
}

export function createBlogImageUploadService({
  client = apiClient,
  xhrFactory = () => new XMLHttpRequest(),
  formDataFactory = () => new FormData(),
} = {}) {
  function uploadCoverToCloudinary(file, onProgress = () => {}, onXhrReady = () => {}) {
    return new Promise((resolve, reject) => {
      let abortedBeforeSend = false;
      onXhrReady({
        abort() {
          abortedBeforeSend = true;
          reject(new BlogImageUploadError('BLOG_UPLOAD_ABORTED', uploadMessages.BLOG_UPLOAD_ABORTED));
        },
      });

      const signatureRequest = client.request('/api/admin/blog/upload-signature', {
        method: 'POST',
        body: { purpose: 'blog-cover' },
      });

      signatureRequest.then((signatureResponse) => {
        if (abortedBeforeSend) return;
        const signature = signatureResponse?.data;
        if (
          !signature
          || typeof signature.cloudName !== 'string'
          || !/^[a-z\d_-]{1,128}$/i.test(signature.cloudName)
          || typeof signature.apiKey !== 'string'
          || typeof signature.signature !== 'string'
          || signature.folder !== BLOG_COVER_FOLDER
          || typeof signature.publicId !== 'string'
          || !BLOG_COVER_PUBLIC_ID_PATTERN.test(signature.publicId)
          || typeof signature.uploadToken !== 'string'
          || signature.resourceType !== 'image'
          || !Array.isArray(signature.allowedFormats)
          || !Number.isSafeInteger(signature.timestamp)
        ) {
          reject(new BlogImageUploadError('INVALID_BLOG_UPLOAD_SIGNATURE', 'The blog cover upload could not be started.'));
          return;
        }

        let xhr;
        try {
          xhr = xhrFactory();
          onXhrReady(xhr);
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
          xhr.onerror = () => reject(new BlogImageUploadError('BLOG_CLOUDINARY_UPLOAD_FAILED', 'The blog cover upload failed.'));
          xhr.onabort = () => reject(new BlogImageUploadError('BLOG_UPLOAD_ABORTED', uploadMessages.BLOG_UPLOAD_ABORTED));
          xhr.onload = () => {
            let uploaded;
            try {
              uploaded = JSON.parse(xhr.responseText);
            } catch {
              reject(new BlogImageUploadError('BLOG_CLOUDINARY_UPLOAD_FAILED', 'The blog cover upload failed.'));
              return;
            }
            if (
              xhr.status < 200
              || xhr.status >= 300
              || typeof uploaded.secure_url !== 'string'
              || !uploaded.secure_url.startsWith('https://res.cloudinary.com/')
              || uploaded.public_id !== signature.publicId
            ) {
              reject(new BlogImageUploadError('BLOG_CLOUDINARY_UPLOAD_FAILED', 'The blog cover upload failed.'));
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
          reject(new BlogImageUploadError('BLOG_CLOUDINARY_UPLOAD_FAILED', 'The blog cover upload failed.'));
        }
      }).catch((error) => {
        if (abortedBeforeSend) return;
        reject(new BlogImageUploadError(
          error?.code ?? 'BLOG_CLOUDINARY_UNAVAILABLE',
          getSafeBlogCoverUploadError(error)
        ));
      });
    });
  }

  async function cleanupStagedCover(cover) {
    if (!cover?.publicId || !cover?.uploadToken) return { skipped: true };
    try {
      return await client.request('/api/admin/blog/upload-cleanup', {
        method: 'POST',
        body: { publicId: cover.publicId, uploadToken: cover.uploadToken },
      });
    } catch (error) {
      throw new BlogImageUploadError(
        error?.code ?? 'BLOG_CLOUDINARY_CLEANUP_UNAVAILABLE',
        getSafeBlogCoverUploadError(error)
      );
    }
  }

  return { uploadCoverToCloudinary, cleanupStagedCover };
}

export const blogImageUploadService = createBlogImageUploadService();

export async function cleanupStagedBlogCovers(covers, service = blogImageUploadService) {
  const staged = [...new Map(
    (Array.isArray(covers) ? covers : [])
      .filter((cover) => cover?.publicId && cover?.uploadToken)
      .map((cover) => [cover.publicId, cover])
  ).values()];
  if (!staged.length) return true;
  const results = await Promise.allSettled(staged.map((cover) => service.cleanupStagedCover(cover)));
  return results.every((result) => result.status === 'fulfilled');
}
