import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import Project from '../models/Project.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { cloudinaryService } from '../services/cloudinaryService.js';
import { runProjectAssetCleanup } from '../services/projectAssetCleanup.js';
import {
  inspectNewProjectImages,
  markProjectAssetsCommitted,
  queueRemovedProjectAssets,
  reserveProjectAssetsForMutation,
} from '../services/projectAssetLifecycle.js';

const PROJECT_FIELDS =
  'title slug shortDescription description category tags technologies thumbnail galleryImages architectureNotes challenges liveUrl githubUrl featured displayOrder status createdAt updatedAt';
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;
const PROJECT_FIELDS_ALLOWED = new Set([
  'title', 'slug', 'shortDescription', 'description', 'category', 'tags', 'technologies',
  'thumbnail', 'galleryImages', 'architectureNotes', 'challenges', 'liveUrl', 'githubUrl',
  'featured', 'displayOrder', 'status',
]);
const STRING_FIELDS = new Set([
  'title', 'slug', 'shortDescription', 'description', 'category', 'architectureNotes', 'liveUrl', 'githubUrl',
]);
const ARRAY_FIELDS = new Set(['tags', 'technologies', 'galleryImages', 'challenges']);
const IMAGE_FIELDS = new Set(['url', 'altText', 'publicId', 'uploadToken']);

function parsePositiveInteger(value, field, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new ApiError(400, 'INVALID_PROJECT_QUERY', `${field} must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new ApiError(400, 'INVALID_PROJECT_QUERY', `${field} is outside the supported range.`);
  }
  return parsed;
}

function readQueryString(query, field, maximumLength) {
  const value = query[field];
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.trim().length > maximumLength) {
    throw new ApiError(400, 'INVALID_PROJECT_QUERY', `${field} is invalid.`);
  }
  return value.trim();
}

function parseTags(value) {
  if (!value) return [];
  const tags = value.split(',').map((tag) => tag.trim().toLowerCase());
  if (tags.some((tag) => !tag || tag.length > 50) || tags.length > 20) {
    throw new ApiError(400, 'INVALID_PROJECT_QUERY', 'tags must be a comma-separated list of up to 20 non-empty values.');
  }
  return [...new Set(tags)];
}

export function parseProjectQuery(query, { admin = false } = {}) {
  const allowed = new Set(['page', 'limit', 'search', 'category', 'tags', ...(admin ? ['status'] : [])]);
  if (Object.keys(query).some((key) => !allowed.has(key))) {
    throw new ApiError(400, 'INVALID_PROJECT_QUERY', 'The project query contains an unsupported field.');
  }

  const page = parsePositiveInteger(query.page, 'page', DEFAULT_PAGE, MAX_PAGE);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT, MAX_LIMIT);
  const search = readQueryString(query, 'search', 100);
  const category = readQueryString(query, 'category', 80).toLowerCase();
  const tags = parseTags(readQueryString(query, 'tags', 1200));
  let status;

  if (admin && query.status !== undefined) {
    status = readQueryString(query, 'status', 16);
    if (!['draft', 'published'].includes(status)) {
      throw new ApiError(400, 'INVALID_PROJECT_QUERY', 'status must be draft or published.');
    }
  }

  const filter = {};
  if (admin) {
    if (status) filter.status = status;
  } else {
    filter.status = 'published';
  }
  if (category) filter.category = category;
  if (tags.length) filter.tags = { $in: tags };
  if (search) filter.$text = { $search: search };

  return { page, limit, search, filter };
}

function validateImagePayload(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'INVALID_PROJECT', `${field} must be an image object.`);
  }
  if (Object.keys(value).some((key) => !IMAGE_FIELDS.has(key))) {
    throw new ApiError(400, 'INVALID_PROJECT', `${field} contains an unsupported field.`);
  }
  if (typeof value.url !== 'string' || (value.altText !== undefined && typeof value.altText !== 'string')) {
    throw new ApiError(400, 'INVALID_PROJECT', `${field} must contain a string URL and optional string altText.`);
  }
  if (
    (value.publicId !== undefined && (typeof value.publicId !== 'string' || !value.publicId.trim()))
    || (value.uploadToken !== undefined && (typeof value.uploadToken !== 'string' || !value.uploadToken.trim()))
    || (value.uploadToken !== undefined && value.publicId === undefined)
  ) {
    throw new ApiError(400, 'INVALID_PROJECT', `${field} contains an invalid Cloudinary reference.`);
  }
}

export function validateProjectPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_PROJECT', 'Project data must be a JSON object.');
  }

  const keys = Object.keys(body);
  if (keys.some((key) => !PROJECT_FIELDS_ALLOWED.has(key))) {
    throw new ApiError(400, 'INVALID_PROJECT', 'Project data contains an unsupported field.');
  }
  if (partial && keys.length === 0) {
    throw new ApiError(400, 'INVALID_PROJECT', 'At least one project field is required.');
  }
  if (!partial) {
    for (const required of ['title', 'slug', 'shortDescription', 'description', 'category', 'thumbnail']) {
      if (!Object.hasOwn(body, required)) {
        throw new ApiError(400, 'INVALID_PROJECT', `${required} is required.`);
      }
    }
  }

  for (const field of STRING_FIELDS) {
    if (Object.hasOwn(body, field) && typeof body[field] !== 'string') {
      throw new ApiError(400, 'INVALID_PROJECT', `${field} must be a string.`);
    }
  }
  for (const field of ARRAY_FIELDS) {
    if (Object.hasOwn(body, field) && !Array.isArray(body[field])) {
      throw new ApiError(400, 'INVALID_PROJECT', `${field} must be an array.`);
    }
  }
  for (const field of ['tags', 'technologies', 'challenges']) {
    if (body[field]?.some((value) => typeof value !== 'string')) {
      throw new ApiError(400, 'INVALID_PROJECT', `${field} must contain only strings.`);
    }
  }
  if (Object.hasOwn(body, 'thumbnail')) validateImagePayload(body.thumbnail, 'thumbnail');
  if (Object.hasOwn(body, 'galleryImages')) {
    body.galleryImages.forEach((image, index) => validateImagePayload(image, `galleryImages[${index}]`));
  }
  if (Object.hasOwn(body, 'featured') && typeof body.featured !== 'boolean') {
    throw new ApiError(400, 'INVALID_PROJECT', 'featured must be a boolean.');
  }
  if (Object.hasOwn(body, 'displayOrder') && (!Number.isInteger(body.displayOrder) || body.displayOrder < 0)) {
    throw new ApiError(400, 'INVALID_PROJECT', 'displayOrder must be a non-negative integer.');
  }
  if (Object.hasOwn(body, 'status') && !['draft', 'published'].includes(body.status)) {
    throw new ApiError(400, 'INVALID_PROJECT', 'status must be draft or published.');
  }

  return body;
}

function validateProjectId(id) {
  if (!/^[a-f\d]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_PROJECT_ID', 'Project ID is invalid.');
  }
  return id;
}

function validateSlug(slug) {
  if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) {
    throw new ApiError(400, 'INVALID_PROJECT_SLUG', 'Project slug is invalid.');
  }
  return slug.toLowerCase();
}

function toProjectDto(project) {
  return {
    id: String(project._id ?? project.id),
    title: project.title,
    slug: project.slug,
    shortDescription: project.shortDescription,
    description: project.description,
    category: project.category,
    tags: project.tags,
    technologies: project.technologies,
    thumbnail: project.thumbnail,
    galleryImages: project.galleryImages,
    architectureNotes: project.architectureNotes,
    challenges: project.challenges,
    liveUrl: project.liveUrl,
    githubUrl: project.githubUrl,
    featured: project.featured,
    displayOrder: project.displayOrder,
    status: project.status,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

function projectSort(search) {
  return search
    ? { score: { $meta: 'textScore' }, featured: -1, displayOrder: 1, createdAt: -1, _id: -1 }
    : { featured: -1, displayOrder: 1, createdAt: -1, _id: -1 };
}

async function listProjects(request, response, { admin }) {
  const { page, limit, search, filter } = parseProjectQuery(request.query, { admin });
  const skip = (page - 1) * limit;
  const [projects, total] = await Promise.all([
    Project.find(filter)
      .select(PROJECT_FIELDS)
      .sort(projectSort(search))
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  response.status(200).json({
    success: true,
    data: {
      projects: projects.map(toProjectDto),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
}

export async function listPublicProjects(request, response) {
  await listProjects(request, response, { admin: false });
}

export async function getPublicProjectBySlug(request, response) {
  const slug = validateSlug(request.params.slug);
  const project = await Project.findOne({ slug, status: 'published' }).select(PROJECT_FIELDS).lean();
  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
  response.status(200).json({ success: true, data: { project: toProjectDto(project) } });
}

export async function recordPublishedProjectView(request, response) {
  const slug = validateSlug(request.params.slug);
  const project = await Project.findOneAndUpdate(
    { slug, status: 'published' },
    { $inc: { viewCount: 1 } },
    { returnDocument: 'after', projection: '_id', timestamps: false }
  ).lean();

  if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
  response.status(202).json({ success: true });
}

export async function listAdminProjects(request, response) {
  await listProjects(request, response, { admin: true });
}

function translateProjectWriteError(error) {
  if (error instanceof ApiError) throw error;
  if (error?.code === 11000 && (error.keyPattern?.slug || error.keyValue?.slug)) {
    throw new ApiError(409, 'PROJECT_SLUG_EXISTS', 'A project with this slug already exists.');
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    throw new ApiError(400, 'INVALID_PROJECT', 'Project data is invalid.');
  }
  throw error;
}

function getProjectImageIds(project) {
  return new Set([
    project?.thumbnail?.publicId,
    ...(Array.isArray(project?.galleryImages) ? project.galleryImages.map((image) => image?.publicId) : []),
  ].filter((publicId) => typeof publicId === 'string' && publicId));
}

function getPayloadImages(payload) {
  return [
    ...(payload.thumbnail ? [payload.thumbnail] : []),
    ...(Array.isArray(payload.galleryImages) ? payload.galleryImages : []),
  ];
}

function stripUploadTokens(payload) {
  const clean = { ...payload };
  if (clean.thumbnail) {
    clean.thumbnail = { ...clean.thumbnail };
    delete clean.thumbnail.uploadToken;
  }
  if (Array.isArray(clean.galleryImages)) {
    clean.galleryImages = clean.galleryImages.map((image) => {
      const result = { ...image };
      delete result.uploadToken;
      return result;
    });
  }
  return clean;
}

async function withDatabaseTransaction(work) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function getMutationImages(payload) {
  return getPayloadImages(payload).filter((image) => image?.publicId && image?.uploadToken);
}

function validateExistingCloudinaryReferences(payload, currentProject) {
  const existingIds = getProjectImageIds(currentProject);
  for (const image of getPayloadImages(payload)) {
    if (image.publicId && !image.uploadToken && !existingIds.has(image.publicId)) {
      throw new ApiError(403, 'CLOUDINARY_UPLOAD_PROOF_INVALID', 'The uploaded image could not be verified. Upload it again.');
    }
  }
}

async function processQueuedAssetCleanup(queueResult) {
  const queued = queueResult.queued;
  const summary = { deleted: 0, pending: queueResult.pending, preserved: queueResult.preserved, alreadyMissing: queueResult.alreadyMissing };
  if (!queued.length) return summary;
  try {
    const cleanup = await runProjectAssetCleanup({
      config: { graceHours: 24, batchSize: Math.min(200, Math.max(1, queued.length)) },
      publicIds: queued,
      cloudinaryService,
    });
    summary.deleted += cleanup.deleted;
    summary.pending += cleanup.pending + cleanup.skipped + Math.max(0, queued.length - cleanup.examined);
    summary.preserved += cleanup.preserved;
    summary.alreadyMissing += cleanup.alreadyMissing;
  } catch {
    summary.pending += queued.length;
  }
  return summary;
}

export async function createProject(request, response) {
  const input = validateProjectPayload(request.body);
  try {
    const adminId = request.auth?.sub;
    const identities = await inspectNewProjectImages(input, { adminId, cloudinaryService });
    const project = await withDatabaseTransaction(async (session) => {
      const reservations = await reserveProjectAssetsForMutation(getMutationImages(input), identities, {
        adminId, session, assetModel: ProjectAsset,
      });
      const [created] = await Project.create([stripUploadTokens(input)], { session });
      await markProjectAssetsCommitted(reservations, { session, assetModel: ProjectAsset });
      return created;
    });
    response.status(201).json({
      success: true,
      message: 'Project created successfully.',
      data: { project: toProjectDto(project) },
    });
  } catch (error) {
    translateProjectWriteError(error);
  }
}

export async function updateProject(request, response) {
  const id = validateProjectId(request.params.id);
  const updates = validateProjectPayload(request.body, { partial: true });
  try {
    const currentProject = await Project.findById(id).lean();
    if (!currentProject) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
    const adminId = request.auth?.sub;
    const identities = await inspectNewProjectImages(updates, {
      existingProject: currentProject,
      adminId,
      cloudinaryService,
    });
    const result = await withDatabaseTransaction(async (session) => {
      const current = await Project.findById(id).session(session).lean();
      if (!current) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
      validateExistingCloudinaryReferences(updates, current);
      const reservations = await reserveProjectAssetsForMutation(getMutationImages(updates), identities, {
        adminId, session, assetModel: ProjectAsset,
      });
      const project = await Project.findByIdAndUpdate(
        id,
        { $set: stripUploadTokens(updates) },
        { returnDocument: 'after', runValidators: true, session }
      ).select(PROJECT_FIELDS).lean();
      if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
      await markProjectAssetsCommitted(reservations, { session, assetModel: ProjectAsset });
      const previousIds = getProjectImageIds(current);
      const currentIds = getProjectImageIds(project);
      const cleanupQueue = await queueRemovedProjectAssets(
        [...previousIds].filter((publicId) => !currentIds.has(publicId)),
        { session, adminId, projectModel: Project, assetModel: ProjectAsset }
      );
      return { project, cleanupQueue };
    });
    const assetCleanup = await processQueuedAssetCleanup(result.cleanupQueue);
    response.status(200).json({ success: true, data: { project: toProjectDto(result.project), assetCleanup } });
  } catch (error) {
    translateProjectWriteError(error);
  }
}

export async function deleteProject(request, response) {
  const id = validateProjectId(request.params.id);
  const adminId = request.auth?.sub;
  const result = await withDatabaseTransaction(async (session) => {
    const project = await Project.findById(id).session(session).select('_id thumbnail galleryImages').lean();
    if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'Project was not found.');
    await Project.deleteOne({ _id: id }, { session });
    const cleanupQueue = await queueRemovedProjectAssets(
      [...getProjectImageIds(project)],
      { session, adminId, projectModel: Project, assetModel: ProjectAsset }
    );
    return { project, cleanupQueue };
  });
  const assetCleanup = await processQueuedAssetCleanup(result.cleanupQueue);
  response.status(200).json({ success: true, data: { id: String(result.project._id), assetCleanup } });
}

export { toProjectDto, validateProjectId, validateSlug };
