import mongoose from 'mongoose';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const blogCoverPublicIdPattern = /^portfolio\/blog-covers\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

function isSafeImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const pathname = trimmed.split(/[?#]/, 1)[0];
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      return false;
    }
    return !/[\u0000-\u001f\\]/.test(decodedPath)
      && !decodedPath.startsWith('//')
      && !decodedPath.split('/').includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function uniqueCaseInsensitive(values) {
  return values.length === new Set(values.map((value) => value.toLowerCase())).size;
}

const coverImageSchema = new mongoose.Schema({
  url: { type: String, required: true, trim: true, maxlength: 2048, validate: { validator: isSafeImageUrl, message: 'Cover image URL must be HTTPS or a safe root-relative path.' } },
  altText: { type: String, required: true, trim: true, minlength: 1, maxlength: 240 },
  publicId: {
    type: String,
    trim: true,
    maxlength: 255,
    validate: {
      validator: (value) => value === undefined || value === '' || blogCoverPublicIdPattern.test(value),
      message: 'Cloudinary public ID is not a managed blog cover image.',
    },
  },
  uploadToken: { type: String, select: false },
}, { _id: false });

const blogPostSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    minlength: 1,
    maxlength: 180,
    match: slugPattern,
  },
  excerpt: { type: String, required: true, trim: true, minlength: 1, maxlength: 320 },
  content: { type: String, required: true, trim: true, minlength: 1, maxlength: 60_000 },
  coverImage: { type: coverImageSchema, default: undefined },
  category: { type: String, required: true, trim: true, lowercase: true, minlength: 1, maxlength: 80 },
  tags: {
    type: [{ type: String, trim: true, lowercase: true, minlength: 1, maxlength: 50 }],
    default: [],
    validate: [
      { validator: (values) => values.length <= 20, message: 'Posts may have at most 20 tags.' },
      { validator: uniqueCaseInsensitive, message: 'Post tags must be unique.' },
    ],
  },
  author: { type: String, required: true, trim: true, minlength: 1, maxlength: 100, immutable: true },
  readingTimeMinutes: { type: Number, required: true, default: 1, min: 1, validate: Number.isInteger },
  viewCount: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
  featured: { type: Boolean, default: false },
  status: { type: String, enum: ['draft', 'published'], default: 'draft', required: true },
  publishedAt: { type: Date, default: null },
}, { timestamps: true });

blogPostSchema.index({ slug: 1 }, { unique: true, name: 'blog_slug_unique' });
blogPostSchema.index({ status: 1, featured: -1, publishedAt: -1, _id: -1 }, { name: 'blog_public_order' });
blogPostSchema.index({ status: 1, category: 1, featured: -1, publishedAt: -1, _id: -1 }, { name: 'blog_category_order' });
blogPostSchema.index({ status: 1, tags: 1, publishedAt: -1 }, { name: 'blog_status_tags' });
blogPostSchema.index(
  { title: 'text', excerpt: 'text', content: 'text', category: 'text', tags: 'text' },
  { name: 'blog_content_search', weights: { title: 8, excerpt: 5, category: 3, tags: 2, content: 1 } }
);

const BlogPost = mongoose.models.BlogPost || mongoose.model('BlogPost', blogPostSchema);

export { blogCoverPublicIdPattern, isSafeImageUrl };
export default BlogPost;
