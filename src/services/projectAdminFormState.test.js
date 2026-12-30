import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGalleryFormImage,
  createProjectFormValues,
  removeGalleryFormImage,
  parseGalleryFormValue,
  replaceGalleryFormImage,
  serializeProjectForm,
  slugifyProjectTitle,
  updateGalleryFormImage,
  validateProjectForm,
} from './projectAdminFormState.js';

const validValues = {
  title: 'A portfolio project',
  slug: 'a-portfolio-project',
  shortDescription: 'A short summary.',
  description: 'A complete project description.',
  category: 'Web App',
  thumbnailUrl: '/images/project.png',
  thumbnailAltText: 'Project preview',
  tags: 'portfolio, cms',
  technologies: 'React, Node.js',
  featured: false,
  displayOrder: '0',
  status: 'draft',
  liveUrl: '',
  githubUrl: 'https://github.com/example/project',
  architectureNotes: '',
  challenges: '',
  galleryImages: '/images/screen.png | Project screen',
};

test('create form defaults are empty and draft without inventing project content', () => {
  const values = createProjectFormValues();
  assert.equal(values.title, '');
  assert.equal(values.thumbnailUrl, '');
  assert.equal(values.status, 'draft');
  assert.equal(values.featured, false);
  assert.equal(values.displayOrder, '0');
  assert.deepEqual(values.galleryImages, []);
});

test('title slug generation produces a stable lowercase slug', () => {
  assert.equal(slugifyProjectTitle('  Café Project: One  '), 'cafe-project-one');
});

test('form validation enforces required fields, safe URLs, unique lists, and valid status', () => {
  assert.deepEqual(validateProjectForm(validValues), {});
  const invalid = {
    ...validValues,
    title: ' ',
    slug: 'Bad slug',
    liveUrl: 'javascript:alert(1)',
    tags: 'React, react',
    status: 'public',
  };
  const errors = validateProjectForm(invalid);
  assert.ok(errors.title);
  assert.ok(errors.slug);
  assert.ok(errors.liveUrl);
  assert.match(errors.tags, /unique/i);
  assert.ok(errors.status);
});

test('draft and published values serialize into the exact Project API fields', () => {
  const draft = serializeProjectForm(validValues);
  assert.equal(draft.status, 'draft');
  assert.deepEqual(draft.thumbnail, { url: '/images/project.png', altText: 'Project preview' });
  assert.deepEqual(draft.tags, ['portfolio', 'cms']);
  assert.deepEqual(draft.technologies, ['React', 'Node.js']);
  assert.deepEqual(draft.galleryImages, [{ url: '/images/screen.png', altText: 'Project screen' }]);
  assert.equal(Object.hasOwn(draft, 'createdAt'), false);
  assert.equal(Object.hasOwn(draft, 'updatedAt'), false);

  assert.equal(serializeProjectForm({ ...validValues, status: 'published' }).status, 'published');
});

test('edit values round-trip supported image, list, and optional fields', () => {
  const values = createProjectFormValues({
    title: 'Existing', slug: 'existing', shortDescription: 'Short', description: 'Full', category: 'web',
    thumbnail: { url: '/images/main.png', altText: 'Main image' },
    tags: ['cms', 'portfolio'], technologies: ['React'], featured: true, displayOrder: 3,
    status: 'published', liveUrl: 'https://example.test', githubUrl: '', architectureNotes: 'Notes',
    challenges: ['One', 'Two'], galleryImages: [{ url: '/images/gallery.png', altText: 'Gallery', publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012' }],
  });
  assert.equal(values.status, 'published');
  assert.equal(values.featured, true);
  assert.deepEqual(values.galleryImages, [{
    clientId: values.galleryImages[0].clientId,
    url: '/images/gallery.png',
    altText: 'Gallery',
    publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
    uploadToken: '',
  }]);
  assert.deepEqual(serializeProjectForm(values).challenges, ['One', 'Two']);
  assert.equal(serializeProjectForm(values).galleryImages[0].publicId, 'portfolio/projects/12345678-1234-4234-8234-123456789012');
});

test('gallery rows keep stable unique client IDs while one URL or alt text changes', () => {
  const original = [
    createGalleryFormImage({ url: '/images/one.png', altText: 'One' }),
    createGalleryFormImage({ url: '/images/two.png', altText: 'Two' }),
  ];
  const ids = original.map((image) => image.clientId);
  assert.notEqual(ids[0], ids[1]);

  const afterUrlTyping = updateGalleryFormImage(original, ids[0], 'url', '/images/one-new.png');
  const afterAltTyping = updateGalleryFormImage(afterUrlTyping, ids[0], 'altText', 'Updated one');
  assert.deepEqual(afterAltTyping.map((image) => image.clientId), ids);
  assert.equal(afterAltTyping[0].url, '/images/one-new.png');
  assert.equal(afterAltTyping[0].altText, 'Updated one');
  assert.equal(afterAltTyping[1].altText, 'Two');
});

test('gallery upload replacement preserves the exact position and alt text, then removal targets that stable row', () => {
  const original = [
    createGalleryFormImage({ url: '/images/first.png', altText: 'First' }),
    createGalleryFormImage({ url: '/images/second.png', altText: 'Keep this alt text' }),
    createGalleryFormImage({ url: '/images/third.png', altText: 'Third' }),
  ];
  const replacedId = original[1].clientId;
  const replaced = replaceGalleryFormImage(original, replacedId, {
    url: 'https://res.cloudinary.com/demo/image/upload/portfolio/projects/new.jpg',
    publicId: 'portfolio/projects/new',
    uploadToken: 'temporary-proof',
  });

  assert.deepEqual(replaced.map((image) => image.clientId), original.map((image) => image.clientId));
  assert.deepEqual(replaced.map((image) => image.url), [
    '/images/first.png',
    'https://res.cloudinary.com/demo/image/upload/portfolio/projects/new.jpg',
    '/images/third.png',
  ]);
  assert.equal(replaced[1].altText, 'Keep this alt text');
  assert.deepEqual(removeGalleryFormImage(replaced, replacedId).map((image) => image.url), [
    '/images/first.png', '/images/third.png',
  ]);
});

test('new gallery URL entries append with their own stable ID and client IDs are not serialized', () => {
  const first = createGalleryFormImage({ url: '/images/first.png' });
  const added = createGalleryFormImage({ url: '/images/added.png' });
  const values = { ...validValues, galleryImages: [first, added] };
  const payload = serializeProjectForm(values);
  assert.deepEqual(payload.galleryImages, [
    { url: '/images/first.png', altText: '' },
    { url: '/images/added.png', altText: '' },
  ]);
  assert.equal(Object.hasOwn(payload.galleryImages[0], 'clientId'), false);
});

test('uploaded image proof is sent with the image but local URL fallback has no provider fields', () => {
  const payload = serializeProjectForm({
    ...validValues,
    thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/portfolio/projects/12345678-1234-4234-8234-123456789012.jpg',
    thumbnailPublicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
    thumbnailUploadToken: 'synthetic-proof',
    galleryImages: [{
      url: '/images/local.png',
      altText: 'Local image',
      publicId: '',
      uploadToken: '',
    }],
  });
  assert.equal(payload.thumbnail.publicId, 'portfolio/projects/12345678-1234-4234-8234-123456789012');
  assert.equal(payload.thumbnail.uploadToken, 'synthetic-proof');
  assert.deepEqual(payload.galleryImages, [{ url: '/images/local.png', altText: 'Local image' }]);
});

test('gallery validation rejects unsafe and oversized entries', () => {
  const errors = validateProjectForm({
    ...validValues,
    galleryImages: `javascript:alert(1)\n/${'a'.repeat(2049)}`,
  });
  assert.match(errors.galleryImages, /safe URL/i);
});
