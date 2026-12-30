import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  RESUME_DOWNLOAD_LINK_PROPS,
  RESUME_FILENAME,
  RESUME_PUBLIC_PATH,
} from './resumeDownload.js';

test('resume download metadata points to exact public PDF path and filename', () => {
  assert.equal(RESUME_FILENAME, 'Rita_Akter_Laboni_Resume.pdf');
  assert.equal(RESUME_PUBLIC_PATH, '/resume/Rita_Akter_Laboni_Resume.pdf');
  assert.deepEqual(RESUME_DOWNLOAD_LINK_PROPS, {
    href: '/resume/Rita_Akter_Laboni_Resume.pdf',
    download: 'Rita_Akter_Laboni_Resume.pdf',
    'aria-label': 'Download Resume (PDF)',
  });

  const publicAssetPath = path.resolve(process.cwd(), 'public', 'resume', RESUME_FILENAME);
  assert.equal(fs.existsSync(publicAssetPath), true);
  const header = fs.readFileSync(publicAssetPath).subarray(0, 5).toString('ascii');
  assert.equal(header, '%PDF-');
});
