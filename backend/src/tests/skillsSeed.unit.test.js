import assert from 'node:assert/strict';
import { test } from 'node:test';
import Skill from '../models/Skill.js';
import { PRESERVED_LEGACY_SKILLS } from '../../../src/data/preservedSkills.js';
import { assertSafeSkillSeedTarget, getConfiguredDatabaseName, parseSkillSeedArguments } from '../scripts/skillSeedConfig.js';
import { SKILL_SEED_RECORDS } from '../scripts/skillSeedData.js';
import { buildSkillSeedPlan, validateSkillSeedRecords } from '../scripts/skillSeedPlan.js';

test('skills migration exactly preserves all 14 legacy skill fields and validates them against Skill', async () => {
  assert.deepEqual(SKILL_SEED_RECORDS, PRESERVED_LEGACY_SKILLS);
  assert.equal(validateSkillSeedRecords(SKILL_SEED_RECORDS), 14);
  await Promise.all(SKILL_SEED_RECORDS.map((record) => new Skill(record).validate()));
});

test('skills migration plans inserts and skips exact matches without overwriting', () => {
  const emptyPlan = buildSkillSeedPlan(SKILL_SEED_RECORDS, []);
  assert.equal(emptyPlan.creates.length, 14);
  assert.equal(emptyPlan.skips.length, 0);
  assert.equal(emptyPlan.conflicts.length, 0);

  const exactPlan = buildSkillSeedPlan(SKILL_SEED_RECORDS, SKILL_SEED_RECORDS.map((record) => ({ ...record })));
  assert.equal(exactPlan.creates.length, 0);
  assert.equal(exactPlan.skips.length, 14);
  assert.equal(exactPlan.conflicts.length, 0);
});

test('skills migration reports edits and duplicate case-insensitive matches as conflicts', () => {
  const editedRecords = SKILL_SEED_RECORDS.map((record) => ({ ...record }));
  editedRecords[0].proficiency = 77;
  const editedPlan = buildSkillSeedPlan(SKILL_SEED_RECORDS, editedRecords);
  assert.equal(editedPlan.conflicts.length, 1);
  assert.deepEqual(editedPlan.conflicts[0], { name: 'React.js', fields: ['proficiency'] });
  assert.equal(editedPlan.creates.length, 0);

  const duplicatePlan = buildSkillSeedPlan(SKILL_SEED_RECORDS, [
    { ...SKILL_SEED_RECORDS[0] },
    { ...SKILL_SEED_RECORDS[0], name: 'react.js' },
  ]);
  assert.deepEqual(duplicatePlan.conflicts[0], {
    name: 'React.js',
    fields: ['duplicate-existing-matches'],
  });
});

test('skills migration refuses a changed source count or duplicate seed names', () => {
  assert.throws(() => validateSkillSeedRecords(SKILL_SEED_RECORDS.slice(1)), /exactly 14/);
  const duplicateNames = [...SKILL_SEED_RECORDS];
  duplicateNames[1] = { ...duplicateNames[1], name: duplicateNames[0].name };
  assert.throws(() => validateSkillSeedRecords(duplicateNames), /empty or duplicate/);
});

test('skills migration requires an explicit development database target and guarded command mode', () => {
  const dummyUri = 'mongodb+srv://dummy-user:dummy-password@cluster.example.test/portfolio_dev';
  assert.equal(getConfiguredDatabaseName(dummyUri), 'portfolio_dev');
  assert.equal(assertSafeSkillSeedTarget({
    uri: dummyUri,
    targetDatabase: 'portfolio_dev',
    nodeEnv: 'development',
  }), 'portfolio_dev');

  assert.throws(() => assertSafeSkillSeedTarget({ uri: dummyUri, targetDatabase: 'portfolio_test', nodeEnv: 'development' }), /exactly match/);
  assert.throws(() => assertSafeSkillSeedTarget({ uri: dummyUri.replace('portfolio_dev', 'portfolio_production'), targetDatabase: 'portfolio_production', nodeEnv: 'development' }), /not an allowed/);
  assert.throws(() => assertSafeSkillSeedTarget({ uri: dummyUri, targetDatabase: 'portfolio_dev', nodeEnv: 'production' }), /NODE_ENV=development/);
  assert.throws(() => assertSafeSkillSeedTarget({ uri: dummyUri, targetDatabase: 'portfolio_dev', nodeEnv: 'test' }), /NODE_ENV=development/);

  assert.deepEqual(parseSkillSeedArguments(['--plan-only']), { mode: 'plan-only' });
  assert.deepEqual(parseSkillSeedArguments(['--dry-run', '--target-database', 'portfolio_dev']), {
    mode: 'dry-run', targetDatabase: 'portfolio_dev',
  });
  assert.deepEqual(parseSkillSeedArguments(['--apply', '--target-database', 'portfolio_dev', '--confirm-seed-skills']), {
    mode: 'apply', targetDatabase: 'portfolio_dev',
  });
  assert.throws(() => parseSkillSeedArguments(['--apply', '--target-database', 'portfolio_dev']), /requires --confirm/);
});
