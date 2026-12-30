import mongoose from 'mongoose';

export const BLOG_ASSET_FOLDER = 'portfolio/blog-covers';
export const BLOG_ASSET_STATES = Object.freeze([
  'staged', 'committing', 'committed', 'cleaning', 'pendingCleanup', 'deleted',
]);

const blogAssetPublicIdPattern = /^portfolio\/blog-covers\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const safeErrorCodePattern = /^[A-Z0-9_]{1,48}$/;

const blogAssetSchema = new mongoose.Schema({
  publicId: { type: String, required: true, trim: true, maxlength: 255, match: blogAssetPublicIdPattern, unique: true },
  folder: { type: String, required: true, enum: [BLOG_ASSET_FOLDER], default: BLOG_ASSET_FOLDER, immutable: true },
  resourceType: { type: String, required: true, enum: ['image'], default: 'image', immutable: true },
  cloudName: { type: String, trim: true, default: '', maxlength: 128 },
  ownerAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  uploadProofHash: { type: String, required: false, select: false, match: /^[a-f\d]{64}$/i },
  state: { type: String, required: true, enum: BLOG_ASSET_STATES, default: 'staged' },
  assetId: { type: String, trim: true, default: '', maxlength: 128 },
  version: { type: Number, min: 1, default: null },
  secureUrl: { type: String, trim: true, default: '', maxlength: 2048 },
  format: { type: String, trim: true, default: '', enum: ['', 'jpg', 'png', 'webp', 'avif'] },
  bytes: { type: Number, min: 1, default: null },
  leaseToken: { type: String, default: '', select: false, maxlength: 64 },
  leaseUntil: { type: Date, default: null },
  cleanupAttempts: { type: Number, default: 0, min: 0, max: 100000 },
  nextAttemptAt: { type: Date, default: Date.now },
  lastErrorCode: { type: String, default: '', maxlength: 48, validate: { validator: (value) => value === '' || safeErrorCodePattern.test(value) } },
  committedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

blogAssetSchema.index({ state: 1, createdAt: 1, nextAttemptAt: 1 }, { name: 'blog_asset_cleanup_due' });
blogAssetSchema.index({ state: 1, leaseUntil: 1 }, { name: 'blog_asset_cleanup_lease' });

const BlogAsset = mongoose.models.BlogAsset || mongoose.model('BlogAsset', blogAssetSchema);

export { blogAssetPublicIdPattern };
export default BlogAsset;
