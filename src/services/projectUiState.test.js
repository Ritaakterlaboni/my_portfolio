import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getProjectDetailContent,
  getProjectPaginationState,
  getProjectSliderSettings,
  getProjectSliderTier,
  getProjectThumbnail,
  getSafeProjectImage,
  getSafeProjectLink,
} from './projectUiState.js';

test('project pagination state exposes previous and next actions from backend metadata', () => {
  assert.deepEqual(getProjectPaginationState({ page: 2, total: 13, totalPages: 3 }), {
    page: 2, total: 13, totalPages: 3, canPrevious: true, canNext: true,
  });
  assert.deepEqual(getProjectPaginationState({ page: 9, total: 2, totalPages: 1 }), {
    page: 1, total: 2, totalPages: 1, canPrevious: false, canNext: false,
  });
  assert.deepEqual(getProjectPaginationState({ page: 1, total: 0, totalPages: 0 }), {
    page: 1, total: 0, totalPages: 0, canPrevious: false, canNext: false,
  });
});

test('detail content omits empty optional sections and preserves available CMS fields', () => {
  assert.deepEqual(getProjectDetailContent({
    description: 'Full project details',
    architectureNotes: 'React frontend with an API',
    challenges: ['Caching', 'Accessibility'],
    tags: ['portfolio'],
    technologies: ['React'],
    galleryImages: [{ url: '/images/shot.png', altText: 'Project screen' }],
    liveUrl: 'https://example.test/demo',
    githubUrl: '',
  }), {
    description: 'Full project details',
    architectureNotes: 'React frontend with an API',
    challenges: ['Caching', 'Accessibility'],
    tags: ['portfolio'],
    technologies: ['React'],
    galleryImages: [{ url: '/images/shot.png', altText: 'Project screen' }],
    liveUrl: 'https://example.test/demo',
  });
  assert.deepEqual(getProjectDetailContent({ description: '  ', challenges: [], tags: [] }), {});
});

test('project links and images reject unsafe URL schemes and path traversal', () => {
  assert.equal(getSafeProjectLink('javascript:alert(1)'), '');
  assert.equal(getSafeProjectLink('https://user:pass@example.test'), '');
  assert.equal(getSafeProjectLink('https://example.test/demo'), 'https://example.test/demo');
  assert.equal(getSafeProjectImage('/images/project.png'), '/images/project.png');
  assert.equal(getSafeProjectImage('//example.test/project.png'), '');
  assert.equal(getSafeProjectImage('/images/../secret.png'), '');
});

test('known existing portfolio screenshots remain mapped by project title', () => {
  assert.equal(
    getProjectThumbnail({ title: 'Orebi E-Commerce Platform', thumbnail: { url: '' } }),
    '/images/Screenshot (46).png'
  );
  assert.equal(
    getProjectThumbnail({ title: 'New CMS Project', thumbnail: { url: '/images/new-project.png' } }),
    '/images/new-project.png'
  );
});

test('project slider adapts cleanly at 375px, 390px, 768px, 1024px, and 1366px without cramping', () => {
  assert.equal(getProjectSliderTier(375), 'mobile');
  assert.equal(getProjectSliderTier(390), 'mobile');
  assert.equal(getProjectSliderTier(767), 'mobile');
  assert.equal(getProjectSliderTier(768), 'tablet-single');
  assert.equal(getProjectSliderTier(899), 'tablet-single');
  assert.equal(getProjectSliderTier(900), 'tablet-two');
  assert.equal(getProjectSliderTier(1024), 'tablet-two');
  assert.equal(getProjectSliderTier(1180), 'tablet-two');
  assert.equal(getProjectSliderTier(1181), 'desktop');
  assert.equal(getProjectSliderTier(1366), 'desktop');

  const mobile375 = getProjectSliderSettings({ viewportWidth: 375, projectCount: 6 });
  assert.equal(mobile375.slidesToShow, 1);
  assert.equal(mobile375.arrows, false);
  assert.equal(mobile375.dots, true);

  const mobile390 = getProjectSliderSettings({ viewportWidth: 390, projectCount: 6 });
  assert.equal(mobile390.slidesToShow, 1);
  assert.equal(mobile390.arrows, false);
  assert.equal(mobile390.dots, true);

  const tablet768 = getProjectSliderSettings({ viewportWidth: 768, projectCount: 6 });
  assert.equal(tablet768.tier, 'tablet-single');
  assert.equal(tablet768.slidesToShow, 1);
  assert.equal(tablet768.arrows, true);
  assert.equal(tablet768.dots, true);
  assert.equal(tablet768.infinite, true);

  const tablet1024 = getProjectSliderSettings({ viewportWidth: 1024, projectCount: 6 });
  assert.equal(tablet1024.tier, 'tablet-two');
  assert.equal(tablet1024.slidesToShow, 2);
  assert.equal(tablet1024.arrows, true);
  assert.equal(tablet1024.dots, true);

  const desktop1366 = getProjectSliderSettings({ viewportWidth: 1366, projectCount: 6 });
  assert.equal(desktop1366.tier, 'desktop');
  assert.equal(desktop1366.slidesToShow, 3);
  assert.equal(desktop1366.arrows, true);
  assert.equal(desktop1366.dots, true);

  const reducedSingle = getProjectSliderSettings({ viewportWidth: 768, projectCount: 1, prefersReducedMotion: true });
  assert.equal(reducedSingle.speed, 0);
  assert.equal(reducedSingle.arrows, false);
  assert.equal(reducedSingle.dots, false);
  assert.equal(reducedSingle.autoplay, false);
});
