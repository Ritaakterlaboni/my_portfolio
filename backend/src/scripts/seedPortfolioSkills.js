import mongoose from 'mongoose';
import { configureLocalDnsWorkaround } from '../config/dns.js';
import Skill from '../models/Skill.js';
import { assertSafeSkillSeedTarget, parseSkillSeedArguments } from './skillSeedConfig.js';
import { SKILL_SEED_RECORDS } from './skillSeedData.js';
import { buildSkillSeedPlan, validateSkillSeedRecords } from './skillSeedPlan.js';

let currentStage = 'argument validation';

function printPlan(plan, mode) {
  console.info(`Skills migration ${mode}: ${SKILL_SEED_RECORDS.length} source records validated.`);
  console.info(`Planned inserts: ${plan.creates.length}; exact existing matches: ${plan.skips.length}; conflicts: ${plan.conflicts.length}.`);
  if (plan.conflicts.length > 0) {
    for (const conflict of plan.conflicts) {
      console.info(`Conflict: ${conflict.name}; differing fields: ${conflict.fields.join(', ')}.`);
    }
  }
}

async function validateSourceRecords() {
  validateSkillSeedRecords(SKILL_SEED_RECORDS);
  await Promise.all(SKILL_SEED_RECORDS.map((record) => new Skill(record).validate()));
}

async function runDatabaseMode({ mode, targetDatabase }) {
  currentStage = 'environment loading';
  const dotenv = await import('dotenv');
  dotenv.config({ quiet: true });
  configureLocalDnsWorkaround();

  currentStage = 'environment and target validation';
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('The existing MONGODB_URI configuration is unavailable.');
  const verifiedDatabase = assertSafeSkillSeedTarget({ uri, targetDatabase, nodeEnv: process.env.NODE_ENV });
  const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10_000 });

  try {
    currentStage = 'MongoDB connection';
    await connection.asPromise();

    currentStage = 'database identity verification';
    if (connection.name !== verifiedDatabase || connection.db?.databaseName !== verifiedDatabase) {
      throw new Error('Connected database identity does not match the explicit target.');
    }

    currentStage = 'Skill model initialization';
    const SeedSkill = connection.model('Skill', Skill.schema);
    if (mode === 'apply') await SeedSkill.init();

    currentStage = 'read-only existing-skill lookup';
    const existing = await SeedSkill.find({ name: { $in: SKILL_SEED_RECORDS.map(({ name }) => name) } })
      .collation({ locale: 'en', strength: 2 })
      .select('name category proficiency displayOrder description iconKey color progressColor active')
      .lean();
    const plan = buildSkillSeedPlan(SKILL_SEED_RECORDS, existing);
    printPlan(plan, mode);

    if (plan.conflicts.length > 0) {
      currentStage = 'conflict protection';
      throw new Error('Conflicts were found; no skill records were written. Resolve or review them before applying.');
    }
    if (mode === 'dry-run') {
      console.info('Dry-run complete. Database reads only; no skill records were written.');
      return;
    }

    currentStage = 'skill inserts';
    let inserted = 0;
    for (const record of plan.creates) {
      try {
        await SeedSkill.create(record);
        inserted += 1;
      } catch (error) {
        if (error?.code === 11000) {
          throw new Error('A skill name appeared during migration; stopped without replacing existing records.');
        }
        throw error;
      }
    }
    console.info(`Skills migration complete: ${inserted} inserted, ${plan.skips.length} already matching.`);
  } finally {
    if (connection.readyState !== 0) await connection.close();
  }
}

async function main() {
  currentStage = 'argument validation';
  const options = parseSkillSeedArguments(process.argv.slice(2));
  currentStage = 'source mapping validation';
  await validateSourceRecords();

  if (options.mode === 'plan-only') {
    console.info('Skills migration plan-only: 14 source records validated against the Skill schema.');
    console.info('Database inspected: no. Database writes: 0.');
    return;
  }

  await runDatabaseMode(options);
}

try {
  await main();
} catch (error) {
  const safeErrorName = /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error?.name ?? '') ? error.name : 'Error';
  const stageMessages = {
    'argument validation': 'Review the migration command options.',
    'source mapping validation': 'The preserved skill mapping failed validation.',
    'environment loading': 'Environment configuration could not be loaded.',
    'environment and target validation': 'The configured development target did not pass validation.',
    'MongoDB connection': 'MongoDB connection failed before the migration read or wrote skill data.',
    'database identity verification': 'The connected database did not match the explicit target; no skill data was changed.',
    'Skill model initialization': 'Skill index initialization failed; no skill records were inserted.',
    'read-only existing-skill lookup': 'The read-only skill lookup failed; no skill records were inserted.',
    'conflict protection': 'Existing skill conflicts were detected; no skill records were written.',
    'skill inserts': 'A skill insert failed; existing records were not updated.',
  };
  const safeMessage = stageMessages[currentStage] ?? 'Unexpected failure; details suppressed.';
  const safeCode = /^[A-Z][A-Z0-9_]{0,39}$/.test(error?.code ?? '') ? `, code ${error.code}` : '';
  console.error(`Skills migration stopped during ${currentStage} (${safeErrorName}${safeCode}): ${safeMessage}`);
  process.exitCode = 1;
}
