import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import Skill from '../models/Skill.js';

const ALLOWED_FIELDS = new Set(['name', 'category', 'proficiency', 'displayOrder', 'active', 'description', 'iconKey', 'color', 'progressColor']);
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;

function parsePositiveInteger(value, field, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new ApiError(400, 'INVALID_SKILL_QUERY', `${field} must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new ApiError(400, 'INVALID_SKILL_QUERY', `${field} is outside the supported range.`);
  }
  return parsed;
}

function readQueryText(query, field, maxLength) {
  const value = query[field];
  if (value === undefined) return '';
  if (typeof value !== 'string' || [...value.trim()].length > maxLength) {
    throw new ApiError(400, 'INVALID_SKILL_QUERY', `${field} is invalid.`);
  }
  return value.trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseSkillQuery(query, { admin = false } = {}) {
  const allowed = new Set(['category', ...(admin ? ['page', 'limit', 'active', 'search'] : [])]);
  if (Object.keys(query).some((field) => !allowed.has(field))) {
    throw new ApiError(400, 'INVALID_SKILL_QUERY', 'The skills query contains an unsupported field.');
  }
  const category = readQueryText(query, 'category', 60).toLowerCase();
  const filter = admin ? {} : { active: true };
  if (category) filter.category = category;
  if (!admin) return { filter, sort: { displayOrder: 1, category: 1, name: 1, _id: 1 } };

  const page = parsePositiveInteger(query.page, 'page', DEFAULT_PAGE, MAX_PAGE);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT, MAX_LIMIT);
  if (query.active !== undefined) {
    if (query.active !== 'true' && query.active !== 'false') {
      throw new ApiError(400, 'INVALID_SKILL_QUERY', 'active must be true or false.');
    }
    filter.active = query.active === 'true';
  }
  const search = readQueryText(query, 'search', 100);
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: pattern }, { description: pattern }, { category: pattern }];
  }
  return { filter, page, limit, sort: { displayOrder: 1, category: 1, name: 1, _id: 1 } };
}

export function validateSkillPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_SKILL', 'Skill data must be a JSON object.');
  }
  const keys = Object.keys(body);
  if (keys.some((key) => !ALLOWED_FIELDS.has(key))) {
    throw new ApiError(400, 'INVALID_SKILL', 'Skill data contains an unsupported or server-managed field.');
  }
  if (partial && keys.length === 0) throw new ApiError(400, 'INVALID_SKILL', 'At least one skill field is required.');
  if (!partial) {
    for (const field of ['name', 'category', 'proficiency']) {
      if (!Object.hasOwn(body, field)) throw new ApiError(400, 'INVALID_SKILL', `${field} is required.`);
    }
  }

  const payload = { ...body };
  for (const [field, maximum] of [['name', 100], ['category', 60], ['description', 240], ['iconKey', 60]]) {
    if (!Object.hasOwn(payload, field)) continue;
    if (typeof payload[field] !== 'string') throw new ApiError(400, 'INVALID_SKILL', `${field} must be a string.`);
    payload[field] = payload[field].trim();
    if (['name', 'category'].includes(field) && !payload[field]) throw new ApiError(400, 'INVALID_SKILL', `${field} is required.`);
    if ([...payload[field]].length > maximum) throw new ApiError(400, 'INVALID_SKILL', `${field} exceeds its maximum length.`);
  }
  if (Object.hasOwn(payload, 'category')) payload.category = payload.category.toLowerCase();
  if (Object.hasOwn(payload, 'iconKey')) payload.iconKey = payload.iconKey.toLowerCase();
  if (Object.hasOwn(payload, 'proficiency') && (!Number.isInteger(payload.proficiency) || payload.proficiency < 0 || payload.proficiency > 100)) {
    throw new ApiError(400, 'INVALID_SKILL', 'proficiency must be an integer from 0 to 100.');
  }
  if (Object.hasOwn(payload, 'displayOrder') && (!Number.isInteger(payload.displayOrder) || payload.displayOrder < 0)) {
    throw new ApiError(400, 'INVALID_SKILL', 'displayOrder must be a non-negative integer.');
  }
  if (Object.hasOwn(payload, 'active') && typeof payload.active !== 'boolean') {
    throw new ApiError(400, 'INVALID_SKILL', 'active must be a boolean.');
  }
  for (const field of ['color', 'progressColor']) {
    if (Object.hasOwn(payload, field) && (typeof payload[field] !== 'string' || !/^#[a-f\d]{6}$/i.test(payload[field].trim()))) {
      throw new ApiError(400, 'INVALID_SKILL', `${field} must be a six-digit hexadecimal color.`);
    }
    if (Object.hasOwn(payload, field)) payload[field] = payload[field].trim().toLowerCase();
  }
  return payload;
}

function validateSkillId(id) {
  if (!/^[a-f\d]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_SKILL_ID', 'Skill ID is invalid.');
  }
  return id;
}

function toSkillDto(skill) {
  return {
    id: String(skill._id ?? skill.id),
    name: skill.name,
    category: skill.category,
    proficiency: skill.proficiency,
    displayOrder: skill.displayOrder,
    active: skill.active,
    description: skill.description,
    iconKey: skill.iconKey,
    color: skill.color,
    progressColor: skill.progressColor,
    createdAt: skill.createdAt,
    updatedAt: skill.updatedAt,
  };
}

function translateWriteError(error) {
  if (error instanceof ApiError) throw error;
  if (error?.code === 11000 && (error.keyPattern?.name || error.keyValue?.name)) {
    throw new ApiError(409, 'SKILL_NAME_EXISTS', 'A skill with this name already exists.');
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    throw new ApiError(400, 'INVALID_SKILL', 'Skill data is invalid.');
  }
  throw error;
}

export async function listPublicSkills(request, response) {
  const { filter, sort } = parseSkillQuery(request.query);
  const skills = await Skill.find(filter)
    .select('name category proficiency displayOrder active description iconKey color progressColor createdAt updatedAt')
    .sort(sort)
    .lean();
  response.status(200).json({ success: true, data: { skills: skills.map(toSkillDto) } });
}

export async function listAdminSkills(request, response) {
  const { filter, page, limit, sort } = parseSkillQuery(request.query, { admin: true });
  const skip = (page - 1) * limit;
  const [skills, total] = await Promise.all([
    Skill.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Skill.countDocuments(filter),
  ]);
  response.status(200).json({ success: true, data: { skills: skills.map(toSkillDto), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } } });
}

export async function getAdminSkill(request, response) {
  const id = validateSkillId(request.params.id);
  const skill = await Skill.findById(id).lean();
  if (!skill) throw new ApiError(404, 'SKILL_NOT_FOUND', 'Skill was not found.');
  response.status(200).json({ success: true, data: { skill: toSkillDto(skill) } });
}

export async function createSkill(request, response) {
  const payload = validateSkillPayload(request.body);
  try {
    const skill = await Skill.create(payload);
    response.status(201).json({ success: true, message: 'Skill created successfully.', data: { skill: toSkillDto(skill) } });
  } catch (error) {
    translateWriteError(error);
  }
}

export async function updateSkill(request, response) {
  const id = validateSkillId(request.params.id);
  const payload = validateSkillPayload(request.body, { partial: true });
  try {
    const skill = await Skill.findByIdAndUpdate(id, { $set: payload }, { returnDocument: 'after', runValidators: true }).lean();
    if (!skill) throw new ApiError(404, 'SKILL_NOT_FOUND', 'Skill was not found.');
    response.status(200).json({ success: true, data: { skill: toSkillDto(skill) } });
  } catch (error) {
    translateWriteError(error);
  }
}

export async function deleteSkill(request, response) {
  const id = validateSkillId(request.params.id);
  const skill = await Skill.findByIdAndDelete(id).select('_id').lean();
  if (!skill) throw new ApiError(404, 'SKILL_NOT_FOUND', 'Skill was not found.');
  response.status(200).json({ success: true, message: 'Skill deleted successfully.', data: { id: String(skill._id) } });
}

export { parseSkillQuery, toSkillDto, validateSkillId };
