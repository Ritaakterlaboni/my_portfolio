import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOG_LIMITS,
  applyMarkdownToolbarAction,
  countCodePoints,
  createBlogFormValues,
  createBlogStatusTransitionPayload,
  estimateMarkdownReadingTime,
  getAdminBlogViewState,
  isSafeAdminBlogCoverUrl,
  serializeBlogForm,
  slugifyBlogTitle,
  validateBlogForm,
} from './blogAdminFormState.js';
import { requiresSessionInitialization } from '../context/authRouting.js';

const validValues = {
  title: 'Designing Resilient Blog CMS UIs',
  slug: 'designing-resilient-blog-cms-uis',
  excerpt: 'Practical notes on Markdown security, staged uploads, and state boundaries.',
  content: '## Architecture\n\nWrite deterministic frontend state helpers.',
  category: 'Architecture',
  tags: 'react, markdown, security',
  featured: true,
  status: 'draft',
  coverUrl: 'https://res.cloudinary.com/demo/image/upload/portfolio/blog-covers/12345678-1234-4234-8234-123456789012.jpg',
  coverAltText: 'Diagram of blog publishing state transitions',
  coverPublicId: 'portfolio/blog-covers/12345678-1234-4234-8234-123456789012',
  coverUploadToken: 'synthetic-proof',
};

test('create form defaults start empty as draft without exposing server-derived fields', () => {
  const defaults = createBlogFormValues();
  assert.equal(defaults.title, '');
  assert.equal(defaults.slug, '');
  assert.equal(defaults.status, 'draft');
  assert.equal(defaults.featured, false);
  assert.equal(defaults.coverUrl, '');
  assert.equal(defaults.coverUploadToken, '');
  assert.equal(Object.hasOwn(defaults, 'author'), false);
  assert.equal(Object.hasOwn(defaults, 'viewCount'), false);
  assert.equal(Object.hasOwn(defaults, 'publishedAt'), false);
});

test('slugifyBlogTitle normalizes accents, ampersands, punctuation, and length consistently with backend', () => {
  assert.equal(slugifyBlogTitle('  Café & React: Clean Patterns!  '), 'cafe-and-react-clean-patterns');
  assert.equal(slugifyBlogTitle('---'), '');
  assert.ok(slugifyBlogTitle('a '.repeat(120)).length <= BLOG_LIMITS.slug);
});

test('validateBlogForm enforces required fields, code-point limits, safe covers, and unique tags', () => {
  assert.deepEqual(validateBlogForm(validValues), {});

  const emptyErrors = validateBlogForm(createBlogFormValues());
  assert.ok(emptyErrors.title);
  assert.ok(emptyErrors.slug);
  assert.ok(emptyErrors.excerpt);
  assert.ok(emptyErrors.content);
  assert.ok(emptyErrors.category);
  assert.equal(emptyErrors.coverUrl, undefined);

  const invalid = {
    ...validValues,
    title: 'x'.repeat(BLOG_LIMITS.title + 1),
    slug: 'Bad Slug!',
    tags: 'React, react',
    status: 'archived',
    coverUrl: 'http://insecure.example.test/cover.jpg',
    coverAltText: '',
  };
  const errors = validateBlogForm(invalid);
  assert.ok(errors.title);
  assert.ok(errors.slug);
  assert.match(errors.tags, /unique/i);
  assert.ok(errors.status);
  assert.ok(errors.coverUrl);
  assert.ok(errors.coverAltText);

  assert.equal(isSafeAdminBlogCoverUrl('/images/cover.png'), true);
  assert.equal(isSafeAdminBlogCoverUrl('https://images.example.test/cover.webp'), true);
  assert.equal(isSafeAdminBlogCoverUrl('http://example.test/cover.webp'), false);
  assert.equal(isSafeAdminBlogCoverUrl('/images/../secret.png'), false);
  assert.equal(isSafeAdminBlogCoverUrl('javascript:alert(1)'), false);
});

test('serializeBlogForm omits server-owned fields and handles cover creation, preservation, and removal', () => {
  const createdWithUpload = serializeBlogForm(validValues);
  assert.deepEqual(createdWithUpload.tags, ['react', 'markdown', 'security']);
  assert.equal(createdWithUpload.status, 'draft');
  assert.deepEqual(createdWithUpload.coverImage, {
    url: validValues.coverUrl,
    altText: validValues.coverAltText,
    publicId: validValues.coverPublicId,
    uploadToken: validValues.coverUploadToken,
  });
  for (const serverOwned of ['author', 'viewCount', 'publishedAt', 'readingTimeMinutes', 'createdAt', 'updatedAt']) {
    assert.equal(Object.hasOwn(createdWithUpload, serverOwned), false);
  }

  const createdNoCover = serializeBlogForm({
    ...validValues,
    coverUrl: '',
    coverAltText: '',
    coverPublicId: '',
    coverUploadToken: '',
    status: 'published',
  });
  assert.equal(createdNoCover.status, 'published');
  assert.equal(Object.hasOwn(createdNoCover, 'coverImage'), false);

  const editedRemovedCover = serializeBlogForm({
    ...validValues,
    coverUrl: '',
    coverAltText: '',
    coverPublicId: '',
    coverUploadToken: '',
  }, { hadCover: true });
  assert.equal(editedRemovedCover.coverImage, null);

  const editedRoundTrip = createBlogFormValues({
    title: 'Saved article',
    slug: 'saved-article',
    excerpt: 'Summary',
    content: '# Body',
    category: 'react',
    tags: ['react'],
    status: 'published',
    coverImage: {
      url: '/images/local-cover.png',
      altText: 'Local cover',
      publicId: validValues.coverPublicId,
    },
  });
  assert.equal(editedRoundTrip.coverUploadToken, '');
  assert.equal(editedRoundTrip.coverPublicId, validValues.coverPublicId);
});

test('draft/publish transitions, admin view states, reading-time estimate, and Markdown toolbar work accurately', () => {
  assert.deepEqual(createBlogStatusTransitionPayload('draft'), { status: 'published' });
  assert.deepEqual(createBlogStatusTransitionPayload('published'), { status: 'draft' });

  assert.equal(getAdminBlogViewState({ isLoading: true, error: 'ignored', posts: [{ id: '1' }] }), 'loading');
  assert.equal(getAdminBlogViewState({ isLoading: false, error: 'Load failed', posts: [{ id: '1' }] }), 'error');
  assert.equal(getAdminBlogViewState({ isLoading: false, error: '', posts: [] }), 'empty');
  assert.equal(getAdminBlogViewState({ isLoading: false, error: '', posts: [{ id: '1' }] }), 'list');

  assert.equal(countCodePoints('😀a'), 2);
  assert.equal(estimateMarkdownReadingTime(''), 1);
  assert.equal(estimateMarkdownReadingTime(Array.from({ length: 410 }, (_, idx) => `w${idx}`).join(' ')), 3);

  const bold = applyMarkdownToolbarAction({ content: 'Hello world', selectionStart: 6, selectionEnd: 11, action: 'bold' });
  assert.equal(bold.content, 'Hello **world**');
  const codeBlock = applyMarkdownToolbarAction({ content: 'Intro', selectionStart: 5, selectionEnd: 5, action: 'codeblock' });
  assert.ok(codeBlock.content.includes('\n```js\n'));

  assert.equal(requiresSessionInitialization('/admin/blog'), true);
});
