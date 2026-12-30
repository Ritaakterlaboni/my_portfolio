import assert from 'node:assert/strict';
import { test } from 'node:test';
import BlogPost from '../models/BlogPost.js';
import BlogAsset from '../models/BlogAsset.js';
import { parseBlogQuery, validateBlogPayload } from '../controllers/blogController.js';

const validPost = {
  title: 'Practical Blog CMS',
  slug: 'practical-blog-cms',
  excerpt: 'A concise blog CMS summary.',
  content: '# Article\n\nUseful content.',
  category: 'Engineering',
  tags: ['MongoDB', 'React'],
  author: 'Public Author',
};

test('BlogPost validates and normalizes fields while using safe defaults', async () => {
  const post = new BlogPost(validPost);
  await post.validate();
  assert.equal(post.category, 'engineering');
  assert.deepEqual(post.tags, ['mongodb', 'react']);
  assert.equal(post.status, 'draft');
  assert.equal(post.viewCount, 0);
  assert.equal(post.readingTimeMinutes, 1);
  assert.equal(post.publishedAt, null);
});

test('BlogPost requires content fields and rejects invalid status, tags, URLs, and slug', async () => {
  await assert.rejects(new BlogPost().validate(), (error) => {
    assert.equal(error.name, 'ValidationError');
    for (const field of ['title', 'slug', 'excerpt', 'content', 'category', 'author']) assert.ok(error.errors[field]);
    return true;
  });
  await assert.rejects(new BlogPost({ ...validPost, status: 'scheduled' }).validate(), (error) => Boolean(error.errors.status));
  await assert.rejects(new BlogPost({ ...validPost, slug: 'bad slug' }).validate(), (error) => Boolean(error.errors.slug));
  await assert.rejects(new BlogPost({ ...validPost, tags: ['React', 'react'] }).validate(), (error) => Boolean(error.errors.tags));
  await assert.rejects(new BlogPost({ ...validPost, coverImage: { url: 'javascript:alert(1)', altText: 'Cover' } }).validate(), (error) => Boolean(error.errors['coverImage.url']));
  await assert.rejects(new BlogPost({ ...validPost, coverImage: { url: '/images/cover.jpg', altText: '' } }).validate(), (error) => Boolean(error.errors['coverImage.altText']));
});

test('BlogPost indexes enforce unique slugs and support public, category, tags, and search queries', () => {
  const indexes = BlogPost.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.slug === 1 && options.unique === true));
  assert.ok(indexes.some(([fields]) => fields.status === 1 && fields.featured === -1 && fields.publishedAt === -1));
  assert.ok(indexes.some(([fields]) => fields.status === 1 && fields.category === 1));
  assert.ok(indexes.some(([fields]) => fields.status === 1 && fields.tags === 1));
  assert.ok(indexes.some(([fields]) => fields.title === 'text' && fields.content === 'text'));
});

test('BlogPost limits content, title, excerpt, category, and tag fields', async () => {
  for (const overrides of [
    { title: 't'.repeat(161) },
    { excerpt: 'e'.repeat(321) },
    { content: 'c'.repeat(60_001) },
    { category: 'c'.repeat(81) },
    { tags: ['t'.repeat(51)] },
  ]) {
    await assert.rejects(new BlogPost({ ...validPost, ...overrides }).validate(), (error) => error.name === 'ValidationError');
  }
});

test('BlogAsset is a separate fixed-folder model with a unique public ID and lease indexes', () => {
  assert.equal(BlogAsset.collection.collectionName, 'blogassets');
  const indexes = BlogAsset.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.publicId === 1 && options.unique === true));
  assert.ok(indexes.some(([fields]) => fields.state === 1 && fields.leaseUntil === 1));
  assert.deepEqual(BlogAsset.schema.path('folder').enumValues, ['portfolio/blog-covers']);
});

test('blog request validation rejects server-owned fields and invalid input types', () => {
  assert.throws(() => validateBlogPayload({ ...validPost, viewCount: 99 }), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogPayload({ ...validPost, publishedAt: new Date() }), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogPayload({ ...validPost, author: 'Spoofed author' }), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogPayload({ ...validPost, tags: 'react' }), (error) => error.code === 'INVALID_BLOG_POST');
  assert.throws(() => validateBlogPayload({ ...validPost, featured: 'true' }), (error) => error.code === 'INVALID_BLOG_POST');
});

test('blog query validation supports any-match tags and rejects invalid public status filters', () => {
  const parsed = parseBlogQuery({ page: '2', limit: '5', category: 'Engineering', tags: 'React,node', search: 'query' });
  assert.equal(parsed.page, 2);
  assert.equal(parsed.limit, 5);
  assert.deepEqual(parsed.filter.tags, { $in: ['react', 'node'] });
  assert.equal(parsed.filter.status, 'published');
  assert.throws(() => parseBlogQuery({ status: 'draft' }), (error) => error.code === 'INVALID_BLOG_QUERY');
  assert.throws(() => parseBlogQuery({ limit: '0' }), (error) => error.code === 'INVALID_BLOG_QUERY');
  assert.equal(parseBlogQuery({ status: 'draft' }, { admin: true }).filter.status, 'draft');
});
