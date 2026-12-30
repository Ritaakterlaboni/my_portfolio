import assert from 'node:assert/strict';
import { test } from 'node:test';
import Skill from '../models/Skill.js';
import { parseSkillQuery, validateSkillPayload } from '../controllers/skillController.js';

const validSkill = {
  name: 'React.js',
  category: 'Frontend',
  proficiency: 90,
  displayOrder: 0,
  active: true,
  description: 'Components, Hooks, State Management & SPA Routing',
  iconKey: 'react',
  color: '#61dafb',
  progressColor: '#38bdf8',
};

test('Skill schema validates and normalizes category while preserving presentation metadata', async () => {
  const skill = new Skill(validSkill);
  await skill.validate();
  assert.equal(skill.name, 'React.js');
  assert.equal(skill.category, 'frontend');
  assert.equal(skill.proficiency, 90);
  assert.equal(skill.description, validSkill.description);
  assert.equal(skill.iconKey, 'react');
  assert.equal(skill.color, '#61dafb');
  assert.equal(skill.progressColor, '#38bdf8');
  assert.equal(skill.active, true);
});

test('Skill proficiency accepts the inclusive 0-100 boundary and rejects out-of-range values', async () => {
  for (const proficiency of [0, 100]) {
    await new Skill({ ...validSkill, proficiency }).validate();
  }
  for (const proficiency of [-1, 101, 45.5, 'invalid']) {
    await assert.rejects(new Skill({ ...validSkill, proficiency }).validate(), (error) => Boolean(error.errors.proficiency));
  }
});

test('Skill validates required fields, category, order, active state, and colors', async () => {
  await assert.rejects(new Skill().validate(), (error) => {
    assert.equal(error.name, 'ValidationError');
    for (const field of ['name', 'category', 'proficiency']) assert.ok(error.errors[field]);
    return true;
  });
  await assert.rejects(new Skill({ ...validSkill, category: 'Frontend & Tools' }).validate(), (error) => Boolean(error.errors.category));
  await assert.rejects(new Skill({ ...validSkill, displayOrder: -1 }).validate(), (error) => Boolean(error.errors.displayOrder));
  await assert.rejects(new Skill({ ...validSkill, color: 'red' }).validate(), (error) => Boolean(error.errors.color));
});

test('Skill declares case-insensitive unique names and ordered category indexes', () => {
  const indexes = Skill.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.name === 1 && options.unique === true && options.collation.strength === 2));
  assert.ok(indexes.some(([fields]) => fields.active === 1 && fields.displayOrder === 1 && fields.category === 1));
  assert.ok(indexes.some(([fields]) => fields.category === 1 && fields.displayOrder === 1));
});

test('skill payload validation rejects server-managed fields and non-boolean active values', () => {
  assert.throws(() => validateSkillPayload({ ...validSkill, createdAt: new Date() }), (error) => error.code === 'INVALID_SKILL');
  assert.throws(() => validateSkillPayload({ ...validSkill, updatedAt: new Date() }), (error) => error.code === 'INVALID_SKILL');
  assert.throws(() => validateSkillPayload({ ...validSkill, active: 'false' }), (error) => error.code === 'INVALID_SKILL');
  assert.throws(() => validateSkillPayload({ ...validSkill, proficiency: 101 }), (error) => error.code === 'INVALID_SKILL');
  assert.throws(() => validateSkillPayload({ ...validSkill, proficiency: '90' }), (error) => error.code === 'INVALID_SKILL');
  assert.deepEqual(validateSkillPayload({ name: 'Only name' }, { partial: true }), { name: 'Only name' });
  assert.throws(() => validateSkillPayload({}, { partial: true }), (error) => error.code === 'INVALID_SKILL');
});

test('skill query supports category, admin active filter, pagination, and escaped search', () => {
  const publicQuery = parseSkillQuery({ category: 'Frontend' });
  assert.deepEqual(publicQuery.filter, { active: true, category: 'frontend' });
  assert.deepEqual(publicQuery.sort, { displayOrder: 1, category: 1, name: 1, _id: 1 });
  const adminQuery = parseSkillQuery({ active: 'false', page: '2', limit: '10', search: 'C++' }, { admin: true });
  assert.equal(adminQuery.filter.active, false);
  assert.equal(adminQuery.page, 2);
  assert.equal(adminQuery.limit, 10);
  assert.equal(adminQuery.filter.$or[0].name.source.includes('\\+'), true);
  assert.throws(() => parseSkillQuery({ active: 'false' }), (error) => error.code === 'INVALID_SKILL_QUERY');
  assert.throws(() => parseSkillQuery({ limit: '0' }, { admin: true }), (error) => error.code === 'INVALID_SKILL_QUERY');
});
