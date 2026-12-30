import { isValidHexColor } from './skillUiState.js';

export const SKILL_LIMITS = Object.freeze({
  name: 100,
  category: 60,
  description: 240,
  iconKey: 60,
  proficiencyMin: 0,
  proficiencyMax: 100,
});

export const SKILL_CATEGORY_SUGGESTIONS = Object.freeze([
  'frontend',
  'backend',
  'tools',
]);

const CATEGORY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ICON_KEY_PATTERN = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

export function countCodePoints(value) {
  return [...String(value ?? '')].length;
}

export function normalizeCategorySlug(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export function createSkillFormValues(skill = null) {
  return {
    name: skill?.name ?? '',
    category: skill?.category ?? '',
    proficiency: skill && Number.isInteger(skill.proficiency) ? String(skill.proficiency) : '',
    displayOrder: skill && Number.isInteger(skill.displayOrder) ? String(skill.displayOrder) : '0',
    active: skill ? Boolean(skill.active) : true,
    description: skill?.description ?? '',
    iconKey: skill?.iconKey ?? '',
    color: skill?.color ?? '#6366f1',
    progressColor: skill?.progressColor ?? '#6366f1',
  };
}

export function validateSkillForm(values) {
  const errors = {};

  const name = String(values.name ?? '').trim();
  const category = String(values.category ?? '').trim().toLowerCase();
  const rawProficiency = String(values.proficiency ?? '').trim();
  const rawDisplayOrder = String(values.displayOrder ?? '').trim();
  const description = String(values.description ?? '').trim();
  const iconKey = String(values.iconKey ?? '').trim().toLowerCase();
  const color = String(values.color ?? '').trim();
  const progressColor = String(values.progressColor ?? '').trim();

  if (!name) {
    errors.name = 'Skill name is required.';
  } else if (countCodePoints(name) > SKILL_LIMITS.name) {
    errors.name = `Skill name must be ${SKILL_LIMITS.name} characters or fewer.`;
  }

  if (!category) {
    errors.category = 'Category is required.';
  } else if (countCodePoints(category) > SKILL_LIMITS.category) {
    errors.category = `Category must be ${SKILL_LIMITS.category} characters or fewer.`;
  } else if (!CATEGORY_PATTERN.test(category)) {
    errors.category = 'Use lowercase letters, numbers, and single hyphens (e.g. frontend, backend, tools).';
  }

  if (!rawProficiency) {
    errors.proficiency = 'Proficiency is required (0–100).';
  } else if (!/^\d+$/.test(rawProficiency)) {
    errors.proficiency = 'Proficiency must be a whole integer from 0 to 100.';
  } else {
    const parsedProficiency = Number(rawProficiency);
    if (!Number.isInteger(parsedProficiency) || parsedProficiency < 0 || parsedProficiency > 100) {
      errors.proficiency = 'Proficiency must be between 0 and 100.';
    }
  }

  if (!rawDisplayOrder) {
    errors.displayOrder = 'Display order is required.';
  } else if (!/^\d+$/.test(rawDisplayOrder) || !Number.isSafeInteger(Number(rawDisplayOrder))) {
    errors.displayOrder = 'Display order must be a whole number of 0 or greater.';
  }

  if (countCodePoints(description) > SKILL_LIMITS.description) {
    errors.description = `Description must be ${SKILL_LIMITS.description} characters or fewer.`;
  }

  if (countCodePoints(iconKey) > SKILL_LIMITS.iconKey) {
    errors.iconKey = `Icon key must be ${SKILL_LIMITS.iconKey} characters or fewer.`;
  } else if (iconKey && !ICON_KEY_PATTERN.test(iconKey)) {
    errors.iconKey = 'Use lowercase letters, numbers, and single hyphens (e.g. react, tailwind-css).';
  }

  if (!isValidHexColor(color)) {
    errors.color = 'Icon color must be a 6-digit hex color (e.g. #61dafb).';
  }

  if (!isValidHexColor(progressColor)) {
    errors.progressColor = 'Progress color must be a 6-digit hex color (e.g. #38bdf8).';
  }

  if (typeof values.active !== 'boolean') {
    errors.active = 'Active state must be true or false.';
  }

  return errors;
}

export function serializeSkillForm(values) {
  return {
    name: String(values.name ?? '').trim(),
    category: String(values.category ?? '').trim().toLowerCase(),
    proficiency: Number(String(values.proficiency ?? '').trim()),
    displayOrder: Number(String(values.displayOrder ?? '0').trim()),
    active: Boolean(values.active),
    description: String(values.description ?? '').trim(),
    iconKey: String(values.iconKey ?? '').trim().toLowerCase(),
    color: String(values.color ?? '#6366f1').trim().toLowerCase(),
    progressColor: String(values.progressColor ?? '#6366f1').trim().toLowerCase(),
  };
}

export function createSkillStatusTransitionPayload(currentActive) {
  return { active: !Boolean(currentActive) };
}
