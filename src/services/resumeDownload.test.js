test('resume link opens the PDF in a new tab', () => {
  assert.equal(RESUME_FILENAME, 'Rita_Akter_Laboni_Resume.pdf');
  assert.equal(RESUME_PUBLIC_PATH, '/resume/Rita_Akter_Laboni_Resume.pdf');

  assert.deepEqual(RESUME_DOWNLOAD_LINK_PROPS, {
    href: '/resume/Rita_Akter_Laboni_Resume.pdf',
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': 'View Resume (PDF)',
  });

  const publicAssetPath = path.resolve(
    process.cwd(),
    'public',
    'resume',
    RESUME_FILENAME
  );

  assert.equal(fs.existsSync(publicAssetPath), true);

  const pdfBuffer = fs.readFileSync(publicAssetPath);

  assert.equal(
    pdfBuffer.subarray(0, 5).toString('ascii'),
    '%PDF-'
  );

  assert.ok(pdfBuffer.length > 1000, 'PDF file appears too small');
});