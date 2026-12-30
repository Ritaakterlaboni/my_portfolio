import dotenv from 'dotenv';

dotenv.config();

import { connectDB, disconnectDB } from '../config/db.js';
import BlogPost from '../models/BlogPost.js';
import BlogAsset from '../models/BlogAsset.js';
import { blogCloudinaryService } from '../services/blogCloudinaryService.js';
import { getBlogAssetCleanupConfig } from '../services/blogAssetCleanup.js';
import { runBlogAssetCleanup } from '../services/blogAssetLifecycle.js';

let failed = false;
try {
  const config = getBlogAssetCleanupConfig(process.env, { requireEnabled: true });
  await connectDB();
  await Promise.all([BlogPost.init(), BlogAsset.init()]);
  const summary = await runBlogAssetCleanup({ config, blogPostModel: BlogPost, assetModel: BlogAsset, cloudinaryService: blogCloudinaryService });
  console.info(JSON.stringify({ event: 'blog_upload_cleanup_completed', ...summary }));
  if (summary.pending > 0) failed = true;
} catch (error) {
  const errorCode = /^[A-Z0-9_]{1,48}$/.test(error?.code ?? '') ? error.code : 'CLEANUP_RUN_FAILED';
  console.error(JSON.stringify({ event: 'blog_upload_cleanup_failed', errorCode }));
  failed = true;
} finally {
  try {
    await disconnectDB();
  } catch {
    console.error(JSON.stringify({ event: 'blog_upload_cleanup_disconnect_failed' }));
    failed = true;
  }
}

if (failed) process.exitCode = 1;
