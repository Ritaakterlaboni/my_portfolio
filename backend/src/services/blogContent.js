import ApiError from '../utils/ApiError.js';
import { isSafeImageUrl } from '../models/BlogPost.js';

// Stay below Express' existing 80 KB JSON body limit while leaving room for
// JSON escaping and the other post fields.
export const MAX_BLOG_CONTENT_LENGTH = 60_000;
export const BLOG_WORDS_PER_MINUTE = 200;

export function normalizeBlogSlug(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180)
    .replace(/-+$/g, '');
}

export function validateBlogContent(value) {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'content must be a Markdown string.');
  }
  const content = value.trim();
  if (!content) throw new ApiError(400, 'INVALID_BLOG_POST', 'content is required.');
  if ([...content].length > MAX_BLOG_CONTENT_LENGTH) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'content exceeds its maximum length.');
  }
  return content;
}

export function calculateReadingTime(markdown) {
  const source = typeof markdown === 'string' ? markdown : '';
  const visibleText = source
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/~~~[^\n]*\n?/g, ' ')
    .replace(/!?(\[([^\]]*)\])\([^)]*\)/g, '$2')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, ' ')
    .replace(/^\s{0,3}(?:[-*+]\s+|\d+[.)]\s+)/gm, ' ')
    .replace(/[*_~`>#|]/g, ' ');
  const words = visibleText.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? [];
  return Math.max(1, Math.ceil(words.length / BLOG_WORDS_PER_MINUTE));
}

export function validateBlogCoverImage(value) {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'coverImage must be an image object.');
  }
  const allowed = new Set(['url', 'altText', 'publicId', 'uploadToken']);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'coverImage contains an unsupported field.');
  }
  const url = typeof value.url === 'string' ? value.url.trim() : '';
  const altText = typeof value.altText === 'string' ? value.altText.trim() : '';
  if (!isSafeImageUrl(url) || !altText || [...altText].length > 240) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'coverImage requires a safe URL and descriptive alt text.');
  }
  if (
    (value.publicId !== undefined && (typeof value.publicId !== 'string' || !value.publicId.trim()))
    || (value.uploadToken !== undefined && (typeof value.uploadToken !== 'string' || !value.uploadToken.trim()))
    || (value.uploadToken !== undefined && value.publicId === undefined)
  ) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'coverImage contains an invalid managed upload reference.');
  }
  return { ...value, url, altText };
}
