import assert from 'node:assert/strict';
import test from 'node:test';
import { LEGACY_SKILL_CATEGORIES, PRESERVED_LEGACY_SKILLS } from '../data/preservedSkills.js';
import {
  derivePublicSkillCategories,
  formatSkillCategoryLabel,
  getAdminSkillViewState,
  getSkillIconLightContrastClass,
  getSkillPaginationState,
  isLightHexColor,
  isValidHexColor,
  normalizeHexColor,
  resolvePublicSkillsView,
} from './skillUiState.js';

test('preserved legacy skills retain all 14 exact portfolio entries without invention', () => {
  assert.equal(PRESERVED_LEGACY_SKILLS.length, 14);
  assert.deepEqual(PRESERVED_LEGACY_SKILLS.map((skill) => skill.name), [
    'React.js',
    'JavaScript (ES6+)',
    'Tailwind CSS',
    'HTML5',
    'CSS3',
    'Bootstrap',
    'Node.js',
    'Express.js',
    'MongoDB',
    'Firebase',
    'Git',
    'GitHub',
    'Vite',
    'Postman',
  ]);
  assert.deepEqual(LEGACY_SKILL_CATEGORIES.map((cat) => cat.id), ['all', 'frontend', 'backend', 'tools']);

  for (const [index, skill] of PRESERVED_LEGACY_SKILLS.entries()) {
    assert.equal(skill.displayOrder, index);
    assert.equal(skill.active, true);
    assert.equal(Number.isInteger(skill.proficiency) && skill.proficiency >= 80 && skill.proficiency <= 95, true);
    assert.equal(isValidHexColor(skill.color), true);
    assert.equal(isValidHexColor(skill.progressColor), true);
  }
});

test('public skills view handles loading, error, empty, active-only filtering, ordering, and category selection', () => {
  assert.equal(resolvePublicSkillsView({ status: 'loading' }).view, 'loading');
  assert.equal(resolvePublicSkillsView({ status: 'error' }).view, 'error');

  const apiSkills = [
    { id: '2', name: 'Docker', category: 'tools', proficiency: 75, displayOrder: 2, active: true, color: '#2496ed', progressColor: '#2496ed' },
    { id: '3', name: 'Hidden Legacy Tool', category: 'frontend', proficiency: 50, displayOrder: 0, active: false },
    { id: '1', name: 'React.js', category: 'frontend', proficiency: 90, displayOrder: 0, active: true, color: '#61dafb', progressColor: '#38bdf8' },
  ];

  const allView = resolvePublicSkillsView({
    status: 'success',
    apiSkills,
    activeCategory: 'all',
  });
  assert.equal(allView.view, 'list');
  assert.equal(allView.source, 'api');
  assert.deepEqual(allView.filteredSkills.map((s) => s.name), ['React.js', 'Docker']);
  assert.equal(allView.skills.some((s) => s.name === 'Hidden Legacy Tool'), false);
  assert.deepEqual(allView.categories.map((c) => c.label), ['All Skills', 'Frontend', 'Tools & DevOps']);

  const emptyCategoryView = resolvePublicSkillsView({
    status: 'success',
    apiSkills,
    activeCategory: 'backend',
  });
  assert.equal(emptyCategoryView.view, 'empty');
  assert.equal(emptyCategoryView.skills.length, 2);

  // Empty API data remains empty; static preserved data is not a runtime fallback.
  const emptyApi = resolvePublicSkillsView({
    status: 'success',
    apiSkills: [],
  });
  assert.equal(emptyApi.view, 'empty');
  assert.equal(emptyApi.source, 'api');
  assert.deepEqual(emptyApi.skills, []);

  const failedApi = resolvePublicSkillsView({ status: 'error', apiSkills: [] });
  assert.equal(failedApi.view, 'error');
  assert.equal(failedApi.source, 'none');
  assert.deepEqual(failedApi.skills, []);
});

test('category formatting, light-contrast icon classes, color helpers, pagination, and admin view states work accurately', () => {
  assert.equal(formatSkillCategoryLabel('frontend'), 'Frontend');
  assert.equal(formatSkillCategoryLabel('backend'), 'Backend & DB');
  assert.equal(formatSkillCategoryLabel('tools'), 'Tools & DevOps');
  assert.equal(formatSkillCategoryLabel('cloud-native'), 'Cloud Native');

  assert.equal(isLightHexColor('#ffffff'), true);
  assert.equal(isLightHexColor('#c9d1d9'), true);
  assert.equal(isLightHexColor('#61dafb'), false);
  assert.equal(isLightHexColor('#f7df1e'), false);
  assert.equal(isLightHexColor('#1572b6'), false);
  assert.equal(normalizeHexColor(' #ABCDEF ', '#000000'), '#abcdef');
  assert.equal(normalizeHexColor('not-a-hex', '#6366f1'), '#6366f1');

  assert.equal(getSkillIconLightContrastClass({ iconKey: 'express', color: '#ffffff' }), 'express-card-icon');
  assert.equal(getSkillIconLightContrastClass({ iconKey: 'github', color: '#c9d1d9' }), 'github-skill-icon');
  assert.equal(getSkillIconLightContrastClass({ iconKey: 'nextjs', color: '#ffffff' }), 'skill-light-safe-icon');

  const categories = derivePublicSkillCategories([
    { category: 'custom-ai' },
    { category: 'tools' },
    { category: 'frontend' },
  ]);
  assert.deepEqual(categories.map((c) => c.id), ['all', 'frontend', 'tools', 'custom-ai']);

  assert.deepEqual(getSkillPaginationState({ page: 5, total: 100, totalPages: 2 }), {
    page: 2,
    total: 100,
    totalPages: 2,
    canPrevious: true,
    canNext: false,
  });

  assert.equal(getAdminSkillViewState({ isLoading: true, error: 'ignored', skills: [{ id: '1' }] }), 'loading');
  assert.equal(getAdminSkillViewState({ isLoading: false, error: 'Failed', skills: [] }), 'error');
  assert.equal(getAdminSkillViewState({ isLoading: false, error: '', skills: [] }), 'empty');
  assert.equal(getAdminSkillViewState({ isLoading: false, error: '', skills: [{ id: '1' }] }), 'list');
});
