import dotenv from 'dotenv';

dotenv.config();

import { connectDB, disconnectDB } from '../config/db.js';
import ProjectAsset from '../models/ProjectAsset.js';
import { cloudinaryService } from '../services/cloudinaryService.js';
import { getProjectAssetCleanupConfig, runProjectAssetCleanup } from '../services/projectAssetCleanup.js';

let failed = false;

try {
  const config = getProjectAssetCleanupConfig(process.env, { requireEnabled: true });
  await connectDB();
  await ProjectAsset.init();
  const summary = await runProjectAssetCleanup({ config, cloudinaryService });
  console.info(JSON.stringify({ event: 'project_upload_cleanup_completed', ...summary }));
  if (summary.pending > 0) failed = true;
} catch (error) {
  const errorCode = /^[A-Z0-9_]{1,48}$/.test(error?.code ?? '') ? error.code : 'CLEANUP_RUN_FAILED';
  console.error(JSON.stringify({ event: 'project_upload_cleanup_failed', errorCode }));
  failed = true;
} finally {
  try {
    await disconnectDB();
  } catch {
    console.error(JSON.stringify({ event: 'project_upload_cleanup_disconnect_failed' }));
    failed = true;
  }
}

if (failed) process.exitCode = 1;
