import { apiClient } from './apiClient.js';

export function buildPublicSkillQuery({ category = '' } = {}) {
  const normalizedCategory = String(category ?? '').trim().toLowerCase().slice(0, 60);
  if (!normalizedCategory) return '';
  const params = new URLSearchParams({ category: normalizedCategory });
  return params.toString();
}

export function buildAdminSkillQuery({
  page = 1,
  limit = 50,
  search = '',
  category = '',
  active = '',
} = {}) {
  const safePage = Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 && limit <= 100 ? limit : 50;
  const params = new URLSearchParams({
    page: String(safePage),
    limit: String(safeLimit),
  });

  const normalizedSearch = String(search ?? '').trim().slice(0, 100);
  const normalizedCategory = String(category ?? '').trim().toLowerCase().slice(0, 60);
  const normalizedActive = active === true || active === 'true'
    ? 'true'
    : active === false || active === 'false'
      ? 'false'
      : '';

  if (normalizedSearch) params.set('search', normalizedSearch);
  if (normalizedCategory) params.set('category', normalizedCategory);
  if (normalizedActive) params.set('active', normalizedActive);

  return params.toString();
}

const skillErrorMessages = {
  INVALID_SKILL_QUERY: 'The skill filters are invalid. Clear the filters and try again.',
  INVALID_SKILL: 'Review the skill fields and correct the highlighted values.',
  INVALID_SKILL_ID: 'That skill could not be identified. Reload the list and try again.',
  SKILL_NOT_FOUND: 'This skill no longer exists. Refresh the list.',
  SKILL_NAME_EXISTS: 'A skill with this name already exists. Choose a different name.',
  ADMIN_REQUIRED: 'Administrator access is required. Sign in again.',
  AUTH_REQUIRED: 'Your administrator session is no longer active. Sign in again.',
  INTERNAL_ERROR: 'The skills service could not complete the request. Try again shortly.',
};

export function getSafeSkillError(error, fallback = 'Skills could not be loaded. Try again shortly.') {
  if (skillErrorMessages[error?.code]) return skillErrorMessages[error.code];
  if (error?.status === 404) return skillErrorMessages.SKILL_NOT_FOUND;
  if (error?.transient || error?.status >= 500 || error?.status === 429) {
    return 'The skills service is temporarily unavailable. Try again shortly.';
  }
  return fallback;
}

export function createSkillService(client = apiClient) {
  const inFlightPublic = new Map();
  const inFlightAdminLists = new Map();

  return {
    getPublicSkills(options = {}) {
      const query = buildPublicSkillQuery(options);
      const path = query ? `/api/skills?${query}` : '/api/skills';
      if (inFlightPublic.has(path)) return inFlightPublic.get(path);

      const request = client.request(path, { retryAuth: false }).finally(() => {
        inFlightPublic.delete(path);
      });
      inFlightPublic.set(path, request);
      return request;
    },

    getAdminSkills(options = {}) {
      const query = buildAdminSkillQuery(options);
      const path = `/api/admin/skills?${query}`;
      if (inFlightAdminLists.has(path)) return inFlightAdminLists.get(path);

      const request = client.request(path).finally(() => {
        inFlightAdminLists.delete(path);
      });
      inFlightAdminLists.set(path, request);
      return request;
    },

    getAdminSkillById(id) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/skills/${encodeURIComponent(normalized)}`);
    },

    createAdminSkill(skill) {
      return client.request('/api/admin/skills', {
        method: 'POST',
        body: skill,
      });
    },

    updateAdminSkill(id, updates) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/skills/${encodeURIComponent(normalized)}`, {
        method: 'PATCH',
        body: updates,
      });
    },

    deleteAdminSkill(id) {
      const normalized = String(id ?? '').trim();
      return client.request(`/api/admin/skills/${encodeURIComponent(normalized)}`, {
        method: 'DELETE',
      });
    },
  };
}

export const skillService = createSkillService();
export const getPublicSkills = (options) => skillService.getPublicSkills(options);
export const getAdminSkills = (options) => skillService.getAdminSkills(options);
export const getAdminSkillById = (id) => skillService.getAdminSkillById(id);
export const createAdminSkill = (skill) => skillService.createAdminSkill(skill);
export const updateAdminSkill = (id, updates) => skillService.updateAdminSkill(id, updates);
export const deleteAdminSkill = (id) => skillService.deleteAdminSkill(id);
