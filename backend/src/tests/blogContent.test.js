import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateReadingTime,
  MAX_BLOG_CONTENT_LENGTH,
  normalizeBlogSlug,
  validateBlogContent,
  validateBlogCoverImage,
} from '../services/blogContent.js';

test('blog slug normalization is deterministic and produces URL-safe slugs', () => {
  assert.equal(normalizeBlogSlug('  Café & Portfolio: A Guide!  '), 'cafe-and-portfolio-a-guide');
  assert.equal(normalizeBlogSlug('---'), '');
});

test('reading time counts Markdown text deterministically and has a one-minute minimum', () => {
  assert.equal(calculateReadingTime(''), 1);
  assert.equal(calculateReadingTime('# Header\n\n[Visible words](https://example.test) and `inline code`.'), 1);
  const longText = Array.from({ length: 401 }, (_, index) => `word${index}`).join(' ');
  assert.equal(calculateReadingTime(longText), 3);
});

test('content validator trims and rejects empty, non-string, and oversized content', () => {
  assert.equal(validateBlogContent('  # Hello  '), '# Hello');
  assert.throws(() => validateBlogContent('  '), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogContent({ body: 'bad' }), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogContent('x'.repeat(MAX_BLOG_CONTENT_LENGTH + 1)), (error) => error.code === 'INVALID_BLOG_POST');
});

test('cover images allow HTTPS and safe local paths but reject unsafe protocols and traversal', () => {
  assert.deepEqual(validateBlogCoverImage({ url: '/images/cover.jpg', altText: 'Cover' }), { url: '/images/cover.jpg', altText: 'Cover' });
  assert.equal(validateBlogCoverImage({ url: 'https://images.example.test/cover.jpg', altText: 'Cover' }).url, 'https://images.example.test/cover.jpg');
  for (const url of ['javascript:alert(1)', 'data:image/png,abc', '//example.test/cover.jpg', '/images/../secret.jpg', '/images/%2e%2e/secret.jpg', 'http://user:pass@example.test/cover.jpg']) {
    assert.throws(() => validateBlogCoverImage({ url, altText: 'Cover' }), (error) => error.code === 'INVALID_BLOG_POST');
  }
});
