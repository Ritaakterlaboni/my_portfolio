import { SKILL_SEED_FIELDS } from './skillSeedData.js';

function normalizedName(name) {
  return typeof name === 'string' ? name.trim().normalize('NFKC').toLocaleLowerCase('en') : '';
}

export function buildSkillSeedPlan(seedRecords, existingRecords) {
  const creates = [];
  const skips = [];
  const conflicts = [];

  for (const seed of seedRecords) {
    const matches = existingRecords.filter(
      (record) => normalizedName(record.name) === normalizedName(seed.name)
    );

    if (matches.length === 0) {
      creates.push(seed);
      continue;
    }

    if (matches.length > 1) {
      conflicts.push({ name: seed.name, fields: ['duplicate-existing-matches'] });
      continue;
    }

    const existing = matches[0];
    const differingFields = SKILL_SEED_FIELDS.filter((field) => existing[field] !== seed[field]);
    if (differingFields.length > 0) {
      conflicts.push({ name: seed.name, fields: differingFields });
      continue;
    }

    skips.push(seed);
  }

  return { creates, skips, conflicts };
}

export function validateSkillSeedRecords(seedRecords) {
  if (!Array.isArray(seedRecords) || seedRecords.length !== 14) {
    throw new Error('The preserved skills migration must contain exactly 14 records.');
  }

  const names = seedRecords.map((record) => normalizedName(record.name));
  if (names.some((name) => !name) || new Set(names).size !== seedRecords.length) {
    throw new Error('The preserved skills migration contains an empty or duplicate skill name.');
  }

  for (const record of seedRecords) {
    const keys = Object.keys(record).sort();
    const expectedKeys = [...SKILL_SEED_FIELDS].sort();
    if (keys.length !== expectedKeys.length || keys.some((key, index) => key !== expectedKeys[index])) {
      throw new Error('A preserved skill record does not match the expected migration fields.');
    }
  }

  return seedRecords.length;
}
