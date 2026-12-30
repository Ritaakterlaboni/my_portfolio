import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import BlogAsset from '../models/BlogAsset.js';
import BlogPost from '../models/BlogPost.js';
import User from '../models/User.js';
import { blogCloudinaryService } from '../services/blogCloudinaryService.js';
import { runBlogAssetCleanup } from '../services/blogAssetLifecycle.js';
import {
  calculateReadingTime,
  normalizeBlogSlug,
  validateBlogContent,
  validateBlogCoverImage,
} from '../services/blogContent.js';
import {
  inspectBlogCover,
  markBlogAssetsCommitted,
  queueRemovedBlogAssets,
  reserveBlogAssetForMutation,
} from '../services/blogAssetLifecycle.js';

const BLOG_FIELDS = 'title slug excerpt content coverImage category tags author readingTimeMinutes viewCount featured status publishedAt createdAt updatedAt';
const BLOG_SUMMARY_FIELDS = 'title slug excerpt coverImage category tags author readingTimeMinutes viewCount featured status publishedAt createdAt updatedAt';
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;
const BLOG_FIELDS_ALLOWED = new Set(['title', 'slug', 'excerpt', 'content', 'coverImage', 'category', 'tags', 'featured', 'status']);
const STRING_LIMITS = Object.freeze({ title: 160, slug: 180, excerpt: 320, category: 80 });

function parsePositiveInteger(value, field, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new ApiError(400, 'INVALID_BLOG_QUERY', `${field} must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new ApiError(400, 'INVALID_BLOG_QUERY', `${field} is outside the supported range.`);
  }
  return parsed;
}

function readQueryString(query, field, maxLength) {
  const value = query[field];
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.trim().length > maxLength) {
    throw new ApiError(400, 'INVALID_BLOG_QUERY', `${field} is invalid.`);
  }
  return value.trim();
}

function parseTags(value) {
  if (!value) return [];
  const tags = value.split(',').map((tag) => tag.trim().toLowerCase());
  if (tags.length > 20 || tags.some((tag) => !tag || tag.length > 50)) {
    throw new ApiError(400, 'INVALID_BLOG_QUERY', 'tags must contain up to 20 non-empty values.');
  }
  return [...new Set(tags)];
}

export function parseBlogQuery(query, { admin = false } = {}) {
  const allowed = new Set(['page', 'limit', 'search', 'category', 'tags', ...(admin ? ['status'] : [])]);
  if (Object.keys(query).some((key) => !allowed.has(key))) {
    throw new ApiError(400, 'INVALID_BLOG_QUERY', 'The blog query contains an unsupported field.');
  }
  const page = parsePositiveInteger(query.page, 'page', DEFAULT_PAGE, MAX_PAGE);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT, MAX_LIMIT);
  const search = readQueryString(query, 'search', 100);
  const category = readQueryString(query, 'category', 80).toLowerCase();
  const tags = parseTags(readQueryString(query, 'tags', 1200));
  let status = '';
  if (admin && query.status !== undefined) {
    status = readQueryString(query, 'status', 16);
    if (!['draft', 'published'].includes(status)) {
      throw new ApiError(400, 'INVALID_BLOG_QUERY', 'status must be draft or published.');
    }
  }
  const filter = admin ? {} : { status: 'published' };
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (tags.length) filter.tags = { $in: tags };
  if (search) filter.$text = { $search: search };
  return { page, limit, search, filter };
}

function validateBlogPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'Blog post data must be a JSON object.');
  }
  const fields = Object.keys(body);
  if (fields.some((field) => !BLOG_FIELDS_ALLOWED.has(field))) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'Blog post data contains an unsupported or server-owned field.');
  }
  if (partial && fields.length === 0) throw new ApiError(400, 'INVALID_BLOG_POST', 'At least one blog post field is required.');
  if (!partial) {
    for (const field of ['title', 'excerpt', 'content', 'category']) {
      if (!Object.hasOwn(body, field)) throw new ApiError(400, 'INVALID_BLOG_POST', `${field} is required.`);
    }
  }

  const value = { ...body };
  for (const [field, maxLength] of Object.entries(STRING_LIMITS)) {
    if (Object.hasOwn(value, field)) {
      if (typeof value[field] !== 'string') throw new ApiError(400, 'INVALID_BLOG_POST', `${field} must be a string.`);
      value[field] = value[field].trim();
      if (field !== 'slug' && !value[field]) throw new ApiError(400, 'INVALID_BLOG_POST', `${field} is required.`);
      if ([...value[field]].length > maxLength) throw new ApiError(400, 'INVALID_BLOG_POST', `${field} exceeds its maximum length.`);
    }
  }
  if (Object.hasOwn(value, 'content')) value.content = validateBlogContent(value.content);
  if (Object.hasOwn(value, 'slug')) {
    value.slug = normalizeBlogSlug(value.slug);
    if (!value.slug) throw new ApiError(400, 'INVALID_BLOG_POST', 'slug must contain letters or numbers.');
  }
  if (Object.hasOwn(value, 'tags')) {
    if (!Array.isArray(value.tags) || value.tags.length > 20 || value.tags.some((tag) => typeof tag !== 'string')) {
      throw new ApiError(400, 'INVALID_BLOG_POST', 'tags must be an array of up to 20 strings.');
    }
    value.tags = value.tags.map((tag) => tag.trim().toLowerCase());
    if (value.tags.some((tag) => !tag || [...tag].length > 50) || new Set(value.tags).size !== value.tags.length) {
      throw new ApiError(400, 'INVALID_BLOG_POST', 'tags must be unique non-empty values of at most 50 characters.');
    }
  }
  if (Object.hasOwn(value, 'coverImage')) value.coverImage = validateBlogCoverImage(value.coverImage);
  if (Object.hasOwn(value, 'featured') && typeof value.featured !== 'boolean') {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'featured must be a boolean.');
  }
  if (Object.hasOwn(value, 'status') && !['draft', 'published'].includes(value.status)) {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'status must be draft or published.');
  }
  return value;
}

function validateBlogId(id) {
  if (!/^[a-f\d]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_BLOG_ID', 'Blog post ID is invalid.');
  }
  return id;
}

function validateBlogSlug(slug) {
  if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) {
    throw new ApiError(400, 'INVALID_BLOG_SLUG', 'Blog post slug is invalid.');
  }
  return slug.toLowerCase();
}

function toBlogDto(post, { includeContent = true } = {}) {
  const result = {
    id: String(post._id ?? post.id),
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImage: post.coverImage ?? null,
    category: post.category,
    tags: post.tags ?? [],
    author: post.author,
    readingTimeMinutes: post.readingTimeMinutes,
    viewCount: post.viewCount,
    featured: post.featured,
    status: post.status,
    publishedAt: post.publishedAt,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
  if (includeContent) result.content = post.content;
  return result;
}

function removeUploadToken(post) {
  if (!post?.coverImage || typeof post.coverImage !== 'object') return post;
  const clean = { ...post, coverImage: { ...post.coverImage } };
  delete clean.coverImage.uploadToken;
  return clean;
}

function translateWriteError(error) {
  if (error instanceof ApiError) throw error;
  if (error?.code === 11000 && (error.keyPattern?.slug || error.keyValue?.slug)) {
    throw new ApiError(409, 'BLOG_SLUG_EXISTS', 'A blog post with this slug already exists. Choose another slug.');
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    throw new ApiError(400, 'INVALID_BLOG_POST', 'Blog post data is invalid.');
  }
  throw error;
}

async function withDatabaseTransaction(work) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}

function cleanupResponse(queue) {
  return { deleted: 0, pending: queue.pending, preserved: queue.preserved, alreadyMissing: queue.alreadyMissing };
}

async function processQueuedAssetCleanup(queue) {
  const summary = cleanupResponse(queue);
  if (!queue.queued.length) return summary;
  try {
    const result = await runBlogAssetCleanup({
      config: { graceHours: 24, batchSize: Math.min(200, Math.max(1, queue.queued.length)) },
      publicIds: queue.queued,
      blogPostModel: BlogPost,
      assetModel: BlogAsset,
      cloudinaryService: blogCloudinaryService,
    });
    summary.deleted = result.deleted;
    summary.pending += result.pending + result.skipped + Math.max(0, queue.queued.length - result.examined);
    summary.preserved += result.preserved;
    summary.alreadyMissing += result.alreadyMissing;
  } catch {
    summary.pending += queue.queued.length;
  }
  return summary;
}

async function getPublicAuthor(adminId) {
  const user = await User.findOne({ _id: adminId, role: 'admin' }).select('name').lean();
  if (!user?.name) throw new ApiError(401, 'AUTH_REQUIRED', 'The administrator account is no longer available.');
  return user.name;
}

export async function listPublicBlogPosts(request, response) {
  const { page, limit, search, filter } = parseBlogQuery(request.query);
  const skip = (page - 1) * limit;
  const projection = search ? `${BLOG_SUMMARY_FIELDS} score` : BLOG_SUMMARY_FIELDS;
  const sort = { featured: -1, publishedAt: -1, _id: -1 };
  const [posts, total] = await Promise.all([
    BlogPost.find(filter).select(projection).sort(sort).skip(skip).limit(limit).lean(),
    BlogPost.countDocuments(filter),
  ]);
  response.status(200).json({
    success: true,
    data: {
      posts: posts.map((post) => toBlogDto(post, { includeContent: false })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
}

export async function getPublicBlogPostBySlug(request, response) {
  const slug = validateBlogSlug(request.params.slug);
  const post = await BlogPost.findOne({ slug, status: 'published' }).select(BLOG_FIELDS).lean();
  if (!post) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
  response.status(200).json({ success: true, data: { post: toBlogDto(post) } });
}

export async function incrementPublicBlogView(request, response) {
  const slug = validateBlogSlug(request.params.slug);
  const post = await BlogPost.findOneAndUpdate(
    { slug, status: 'published' },
    { $inc: { viewCount: 1 } },
    { returnDocument: 'after', projection: { viewCount: 1 } }
  ).lean();
  if (!post) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
  response.status(200).json({ success: true, data: { viewCount: post.viewCount } });
}

export async function listAdminBlogPosts(request, response) {
  const { page, limit, search, filter } = parseBlogQuery(request.query, { admin: true });
  const skip = (page - 1) * limit;
  const projection = search ? `${BLOG_SUMMARY_FIELDS} score` : BLOG_SUMMARY_FIELDS;
  const [posts, total] = await Promise.all([
    BlogPost.find(filter).select(projection).sort({ featured: -1, updatedAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    BlogPost.countDocuments(filter),
  ]);
  response.status(200).json({ success: true, data: { posts: posts.map((post) => toBlogDto(post, { includeContent: false })), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } } });
}

export async function getAdminBlogPost(request, response) {
  const id = validateBlogId(request.params.id);
  const post = await BlogPost.findById(id).select(BLOG_FIELDS).lean();
  if (!post) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
  response.status(200).json({ success: true, data: { post: toBlogDto(post) } });
}

export async function createBlogPost(request, response) {
  const input = validateBlogPayload(request.body);
  input.slug = input.slug || normalizeBlogSlug(input.title);
  if (!input.slug) throw new ApiError(400, 'INVALID_BLOG_POST', 'A valid slug could not be generated from the title.');
  input.readingTimeMinutes = calculateReadingTime(input.content);
  input.publishedAt = input.status === 'published' ? new Date() : null;
  input.author = await getPublicAuthor(request.auth?.sub);
  const identities = await inspectBlogCover(input.coverImage, { adminId: request.auth?.sub, cloudinaryService: blogCloudinaryService });
  try {
    const result = await withDatabaseTransaction(async (session) => {
      const reservations = await reserveBlogAssetForMutation(input.coverImage, identities, {
        adminId: request.auth?.sub, session, assetModel: BlogAsset,
      });
      const [post] = await BlogPost.create([removeUploadToken(input)], { session });
      await markBlogAssetsCommitted(reservations, { session, assetModel: BlogAsset });
      return post;
    });
    response.status(201).json({ success: true, message: 'Blog post created successfully.', data: { post: toBlogDto(result) } });
  } catch (error) {
    translateWriteError(error);
  }
}

export async function updateBlogPost(request, response) {
  const id = validateBlogId(request.params.id);
  const updates = validateBlogPayload(request.body, { partial: true });
  if (Object.hasOwn(updates, 'slug') && !updates.slug) throw new ApiError(400, 'INVALID_BLOG_POST', 'slug must contain letters or numbers.');
  const before = await BlogPost.findById(id).lean();
  if (!before) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
  const identities = Object.hasOwn(updates, 'coverImage') && updates.coverImage
    ? await inspectBlogCover(updates.coverImage, { existingPost: before, adminId: request.auth?.sub, cloudinaryService: blogCloudinaryService })
    : new Map();

  try {
    const result = await withDatabaseTransaction(async (session) => {
      const current = await BlogPost.findById(id).session(session).lean();
      if (!current) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
      if (
        updates.coverImage?.publicId
        && !updates.coverImage.uploadToken
        && (
          updates.coverImage.publicId !== current.coverImage?.publicId
          || updates.coverImage.url !== current.coverImage?.url
        )
      ) throw new ApiError(403, 'BLOG_UPLOAD_PROOF_INVALID', 'The uploaded blog cover could not be verified. Upload it again.');

      const clean = removeUploadToken(updates);
      if (Object.hasOwn(updates, 'content')) clean.readingTimeMinutes = calculateReadingTime(updates.content);
      if (Object.hasOwn(updates, 'status')) {
        if (current.status !== updates.status) {
          clean.publishedAt = updates.status === 'published' ? new Date() : null;
        }
      }
      const reservations = await reserveBlogAssetForMutation(updates.coverImage, identities, {
        adminId: request.auth?.sub, session, assetModel: BlogAsset,
      });
      const post = await BlogPost.findByIdAndUpdate(id, { $set: clean }, {
        returnDocument: 'after', runValidators: true, session,
      }).select(BLOG_FIELDS).lean();
      if (!post) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
      await markBlogAssetsCommitted(reservations, { session, assetModel: BlogAsset });
      const oldPublicId = current.coverImage?.publicId;
      const newPublicId = post.coverImage?.publicId;
      const queue = oldPublicId && oldPublicId !== newPublicId
        ? await queueRemovedBlogAssets([oldPublicId], { session, adminId: request.auth?.sub, blogPostModel: BlogPost, assetModel: BlogAsset })
        : { queued: [], pending: 0, preserved: 0, alreadyMissing: 0 };
      return { post, queue };
    });
    const assetCleanup = await processQueuedAssetCleanup(result.queue);
    response.status(200).json({ success: true, data: { post: toBlogDto(result.post), assetCleanup } });
  } catch (error) {
    translateWriteError(error);
  }
}

export async function deleteBlogPost(request, response) {
  const id = validateBlogId(request.params.id);
  const result = await withDatabaseTransaction(async (session) => {
    const post = await BlogPost.findById(id).session(session).select('_id coverImage').lean();
    if (!post) throw new ApiError(404, 'BLOG_POST_NOT_FOUND', 'Blog post was not found.');
    await BlogPost.deleteOne({ _id: id }, { session });
    const queue = post.coverImage?.publicId
      ? await queueRemovedBlogAssets([post.coverImage.publicId], { session, adminId: request.auth?.sub, blogPostModel: BlogPost, assetModel: BlogAsset })
      : { queued: [], pending: 0, preserved: 0, alreadyMissing: 0 };
    return { id: String(post._id), queue };
  });
  const assetCleanup = await processQueuedAssetCleanup(result.queue);
  response.status(200).json({ success: true, data: { id: result.id, assetCleanup } });
}

export {
  toBlogDto,
  validateBlogId,
  validateBlogPayload,
  validateBlogSlug,
};
