import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SKILL_LIMITS,
  createSkillFormValues,
  createSkillStatusTransitionPayload,
  normalizeCategorySlug,
  serializeSkillForm,
  validateSkillForm,
} from './skillAdminFormState.js';

const validValues = {
  name: 'React.js',
  category: 'frontend',
  proficiency: '90',
  displayOrder: '0',
  active: true,
  description: 'Components, Hooks, State Management & SPA Routing',
  iconKey: 'react',
  color: '#61dafb',
  progressColor: '#38bdf8',
};

test('createSkillFormValues starts clean for create and round-trips existing skill fields on edit', () => {
  const defaults = createSkillFormValues();
  assert.equal(defaults.name, '');
  assert.equal(defaults.category, '');
  assert.equal(defaults.proficiency, '');
  assert.equal(defaults.displayOrder, '0');
  assert.equal(defaults.active, true);
  assert.equal(defaults.color, '#6366f1');
  assert.equal(defaults.progressColor, '#6366f1');

  const edited = createSkillFormValues({
    name: 'Node.js',
    category: 'backend',
    proficiency: 82,
    displayOrder: 6,
    active: false,
    description: 'Event-Driven Server Runtime & REST Microservices',
    iconKey: 'nodejs',
    color: '#68a063',
    progressColor: '#22c55e',
  });
  assert.equal(edited.proficiency, '82');
  assert.equal(edited.displayOrder, '6');
  assert.equal(edited.active, false);
});

test('validateSkillForm enforces proficiency 0-100 integers, slugs, hex colors, and lengths', () => {
  assert.deepEqual(validateSkillForm(validValues), {});
  assert.deepEqual(validateSkillForm({ ...validValues, proficiency: '0' }), {});
  assert.deepEqual(validateSkillForm({ ...validValues, proficiency: '100' }), {});

  for (const badProficiency of ['', '-1', '101', '85.5', 'abc']) {
    const errs = validateSkillForm({ ...validValues, proficiency: badProficiency });
    assert.ok(errs.proficiency, `Expected error for proficiency ${badProficiency}`);
  }

  const invalid = validateSkillForm({
    name: ' ',
    category: 'Frontend & Tools',
    proficiency: '90',
    displayOrder: '-1',
    active: 'yes',
    description: 'x'.repeat(SKILL_LIMITS.description + 1),
    iconKey: 'Bad Icon!',
    color: 'blue',
    progressColor: '#123',
  });
  assert.ok(invalid.name);
  assert.ok(invalid.category);
  assert.ok(invalid.displayOrder);
  assert.ok(invalid.active);
  assert.ok(invalid.description);
  assert.ok(invalid.iconKey);
  assert.ok(invalid.color);
  assert.ok(invalid.progressColor);
});

test('serializeSkillForm outputs exact API payload without server-managed fields and handles active transitions', () => {
  const payload = serializeSkillForm({
    ...validValues,
    name: '  TypeScript  ',
    category: ' Frontend ',
    iconKey: ' TypeScript ',
    color: ' #3178C6 ',
    progressColor: ' #2563EB ',
  });

  assert.deepEqual(payload, {
    name: 'TypeScript',
    category: 'frontend',
    proficiency: 90,
    displayOrder: 0,
    active: true,
    description: 'Components, Hooks, State Management & SPA Routing',
    iconKey: 'typescript',
    color: '#3178c6',
    progressColor: '#2563eb',
  });
  assert.equal(Object.hasOwn(payload, 'id'), false);
  assert.equal(Object.hasOwn(payload, 'createdAt'), false);
  assert.equal(Object.hasOwn(payload, 'updatedAt'), false);

  assert.deepEqual(createSkillStatusTransitionPayload(true), { active: false });
  assert.deepEqual(createSkillStatusTransitionPayload(false), { active: true });
  assert.equal(normalizeCategorySlug('  Cloud Native '), 'cloud-native');
});
