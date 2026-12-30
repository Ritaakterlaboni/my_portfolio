import mongoose from 'mongoose';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const managedProjectPublicIdPattern = /^portfolio\/projects\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

function isSafeImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !trimmed.includes('\\') && !trimmed.split(/[?#]/, 1)[0].split('/').includes('..');
  }

  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function isSafeExternalUrl(value) {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
      validate: {
        validator: isSafeImageUrl,
        message: 'Image URL must be an HTTP(S) URL or a safe root-relative path.',
      },
    },
    altText: { type: String, trim: true, default: '', maxlength: 240 },
    publicId: {
      type: String,
      trim: true,
      maxlength: 255,
      validate: {
        validator: (value) => value === undefined || value === '' || managedProjectPublicIdPattern.test(value),
        message: 'Cloudinary public ID is not a managed portfolio project image.',
      },
    },
  },
  { _id: false }
);

function hasUniqueValues(values) {
  return values.length === new Set(values.map((value) => value.toLowerCase())).size;
}

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 140,
      match: slugPattern,
    },
    shortDescription: { type: String, required: true, trim: true, minlength: 1, maxlength: 280 },
    description: { type: String, required: true, trim: true, minlength: 1, maxlength: 10000 },
    category: { type: String, required: true, trim: true, lowercase: true, minlength: 1, maxlength: 80 },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, minlength: 1, maxlength: 50 }],
      default: [],
      validate: [
        { validator: (values) => values.length <= 20, message: 'Projects may have at most 20 tags.' },
        { validator: hasUniqueValues, message: 'Project tags must be unique.' },
      ],
    },
    technologies: {
      type: [{ type: String, trim: true, minlength: 1, maxlength: 60 }],
      default: [],
      validate: [
        { validator: (values) => values.length <= 30, message: 'Projects may have at most 30 technologies.' },
        { validator: hasUniqueValues, message: 'Project technologies must be unique.' },
      ],
    },
    thumbnail: { type: imageSchema, required: true },
    galleryImages: {
      type: [imageSchema],
      default: [],
      validate: {
        validator: (values) => values.length <= 12,
        message: 'Projects may have at most 12 gallery images.',
      },
    },
    architectureNotes: { type: String, trim: true, default: '', maxlength: 5000 },
    challenges: {
      type: [{ type: String, trim: true, minlength: 1, maxlength: 1000 }],
      default: [],
      validate: {
        validator: (values) => values.length <= 20,
        message: 'Projects may have at most 20 challenge notes.',
      },
    },
    liveUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2048,
      validate: { validator: isSafeExternalUrl, message: 'Live URL must use HTTP or HTTPS.' },
    },
    githubUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2048,
      validate: { validator: isSafeExternalUrl, message: 'GitHub URL must use HTTP or HTTPS.' },
    },
    featured: { type: Boolean, default: false },
    viewCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isSafeInteger, message: 'Project view count must be a non-negative integer.' },
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Display order must be an integer.' },
    },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', required: true },
  },
  { timestamps: true }
);

projectSchema.index({ slug: 1 }, { unique: true, name: 'project_slug_unique' });
projectSchema.index(
  { status: 1, featured: -1, displayOrder: 1, createdAt: -1 },
  { name: 'project_public_order' }
);
projectSchema.index(
  { status: 1, category: 1, featured: -1, displayOrder: 1, createdAt: -1 },
  { name: 'project_category_order' }
);
projectSchema.index({ status: 1, tags: 1 }, { name: 'project_status_tags' });
projectSchema.index({ status: 1, viewCount: -1, _id: 1 }, { name: 'project_published_views' });
projectSchema.index(
  { title: 'text', shortDescription: 'text', description: 'text', category: 'text' },
  { name: 'project_content_search' }
);

const Project = mongoose.models.Project || mongoose.model('Project', projectSchema);

export default Project;
