import assert from 'node:assert/strict';
import { test } from 'node:test';
import Project from '../models/Project.js';
import { parseProjectQuery, validateProjectPayload } from '../controllers/projectController.js';

const validProject = {
  title: '  Portfolio CMS  ',
  slug: '  portfolio-cms  ',
  shortDescription: ' A database-backed project portfolio. ',
  description: 'Project details and implementation notes.',
  category: ' Full Stack ',
  tags: ['React', 'CMS'],
  technologies: ['React', 'Express'],
  thumbnail: { url: '/images/portfolio-cms.png', altText: 'Portfolio CMS screenshot' },
  galleryImages: [],
  architectureNotes: 'React frontend and Express API.',
  challenges: ['Keeping draft content private.'],
  liveUrl: 'https://portfolio.example.test',
  githubUrl: 'https://github.com/example/portfolio-cms',
  featured: false,
  displayOrder: 0,
  status: 'draft',
};

test('Project schema validates required fields and normalizes slugs, categories, and tags', async () => {
  const project = new Project(validProject);
  await project.validate();

  assert.equal(project.title, 'Portfolio CMS');
  assert.equal(project.slug, 'portfolio-cms');
  assert.equal(project.category, 'full stack');
  assert.deepEqual(project.tags, ['react', 'cms']);
  assert.equal(project.status, 'draft');
  assert.equal(project.featured, false);
  assert.equal(project.displayOrder, 0);

  const missing = new Project();
  await assert.rejects(missing.validate(), (error) => {
    assert.equal(error.name, 'ValidationError');
    for (const field of ['title', 'slug', 'shortDescription', 'description', 'category', 'thumbnail']) {
      assert.ok(error.errors[field]);
    }
    return true;
  });
});

test('Project image schema keeps legacy local URLs valid and accepts only managed Cloudinary public IDs', async () => {
  const legacyProject = new Project(validProject);
  await legacyProject.validate();
  assert.equal(legacyProject.thumbnail.publicId, undefined);
  assert.equal(legacyProject.thumbnail.url, '/images/portfolio-cms.png');

  const managedProject = new Project({
    ...validProject,
    thumbnail: {
      url: 'https://res.cloudinary.com/example-cloud/image/upload/portfolio/projects/12345678-1234-4234-8234-123456789012.jpg',
      altText: 'Project preview',
      publicId: 'portfolio/projects/12345678-1234-4234-8234-123456789012',
    },
  });
  await managedProject.validate();
  assert.equal(managedProject.thumbnail.publicId, 'portfolio/projects/12345678-1234-4234-8234-123456789012');

  const invalidProject = new Project({
    ...validProject,
    thumbnail: { url: '/images/local.png', publicId: 'unrelated/asset-id' },
  });
  await assert.rejects(invalidProject.validate(), (error) => error.errors['thumbnail.publicId'] !== undefined);
});

test('Project schema declares unique slug and query-supporting indexes', () => {
  const indexes = Project.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.slug === 1 && options.unique === true));
  assert.ok(indexes.some(([fields]) => fields.status === 1 && fields.tags === 1));
  assert.ok(indexes.some(([fields]) => fields.title === 'text' && fields.description === 'text'));
});

test('project payload validation rejects unknown fields and incorrect value types', () => {
  assert.throws(
    () => validateProjectPayload({ ...validProject, createdAt: new Date() }),
    (error) => error.code === 'INVALID_PROJECT'
  );
  assert.throws(
    () => validateProjectPayload({ ...validProject, tags: 'react' }),
    (error) => error.code === 'INVALID_PROJECT'
  );
  assert.throws(
    () => validateProjectPayload({ ...validProject, thumbnail: { url: '/image.png', provider: 'local' } }),
    (error) => error.code === 'INVALID_PROJECT'
  );
  assert.throws(
    () => validateProjectPayload({ ...validProject, thumbnail: { url: '/image.png', publicId: '', uploadToken: 'proof' } }),
    (error) => error.code === 'INVALID_PROJECT'
  );
  assert.throws(
    () => validateProjectPayload({ ...validProject, featured: 'true' }),
    (error) => error.code === 'INVALID_PROJECT'
  );
  assert.throws(
    () => validateProjectPayload({}, { partial: true }),
    (error) => error.code === 'INVALID_PROJECT'
  );
});

test('project query parser enforces public status, search, category, multiple tags, and pagination', () => {
  const parsed = parseProjectQuery({
    page: '2',
    limit: '5',
    search: 'React CMS',
    category: 'Full Stack',
    tags: 'React, Node',
  });

  assert.equal(parsed.page, 2);
  assert.equal(parsed.limit, 5);
  assert.deepEqual(parsed.filter, {
    status: 'published',
    category: 'full stack',
    tags: { $in: ['react', 'node'] },
    $text: { $search: 'React CMS' },
  });
  assert.throws(
    () => parseProjectQuery({ status: 'draft' }),
    (error) => error.code === 'INVALID_PROJECT_QUERY'
  );
  assert.throws(
    () => parseProjectQuery({ limit: '0' }),
    (error) => error.code === 'INVALID_PROJECT_QUERY'
  );
  assert.throws(
    () => parseProjectQuery({ unexpected: 'value' }, { admin: true }),
    (error) => error.code === 'INVALID_PROJECT_QUERY'
  );
  assert.equal(parseProjectQuery({ status: 'draft' }, { admin: true }).filter.status, 'draft');
});
