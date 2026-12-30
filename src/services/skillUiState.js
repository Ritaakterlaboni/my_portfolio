export const SKILL_CATEGORY_META = Object.freeze({
  frontend: { id: 'frontend', label: 'Frontend', order: 0 },
  backend: { id: 'backend', label: 'Backend & DB', order: 1 },
  tools: { id: 'tools', label: 'Tools & DevOps', order: 2 },
});

export const SKILL_ICON_OPTIONS = Object.freeze([
  { key: 'react', label: 'React' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'typescript', label: 'TypeScript' },
  { key: 'tailwind-css', label: 'Tailwind CSS' },
  { key: 'html5', label: 'HTML5' },
  { key: 'css3', label: 'CSS3' },
  { key: 'bootstrap', label: 'Bootstrap' },
  { key: 'nextjs', label: 'Next.js' },
  { key: 'redux', label: 'Redux' },
  { key: 'nodejs', label: 'Node.js' },
  { key: 'express', label: 'Express.js' },
  { key: 'mongodb', label: 'MongoDB' },
  { key: 'firebase', label: 'Firebase' },
  { key: 'postgresql', label: 'PostgreSQL' },
  { key: 'graphql', label: 'GraphQL' },
  { key: 'python', label: 'Python' },
  { key: 'git', label: 'Git' },
  { key: 'github', label: 'GitHub' },
  { key: 'vite', label: 'Vite' },
  { key: 'postman', label: 'Postman' },
  { key: 'docker', label: 'Docker' },
  { key: 'figma', label: 'Figma' },
  { key: 'linux', label: 'Linux' },
  { key: 'code', label: 'Generic Frontend / Code' },
  { key: 'database', label: 'Generic Database' },
  { key: 'server', label: 'Generic Server' },
  { key: 'tools', label: 'Generic Tools' },
  { key: 'globe', label: 'Web / API' },
]);

const HEX_COLOR_PATTERN = /^#[a-f\d]{6}$/i;

export function isValidHexColor(value) {
  return typeof value === 'string' && HEX_COLOR_PATTERN.test(value.trim());
}

export function normalizeHexColor(value, fallback = '#6366f1') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function isLightHexColor(value) {
  const hex = normalizeHexColor(value, '');
  if (!hex) return false;
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  // Target white/near-white neutral icons (e.g. #ffffff, #c9d1d9) without stripping brand hues like cyan/yellow.
  return luminance >= 0.94 || (luminance >= 0.78 && (max - min) <= 32);
}

export function getSkillIconLightContrastClass(skill) {
  const key = String(skill?.iconKey ?? '').trim().toLowerCase();
  const name = String(skill?.name ?? '').trim().toLowerCase();
  if (key === 'express' || key === 'expressjs' || name === 'express.js') {
    return 'express-card-icon';
  }
  if (key === 'github' || name === 'github') {
    return 'github-skill-icon';
  }
  if (isLightHexColor(skill?.color)) {
    return 'skill-light-safe-icon';
  }
  return '';
}

export function formatSkillCategoryLabel(category) {
  const normalized = String(category ?? '').trim().toLowerCase();
  if (!normalized) return 'Other';
  if (SKILL_CATEGORY_META[normalized]) return SKILL_CATEGORY_META[normalized].label;
  return normalized
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function normalizePublicSkill(skill) {
  if (!skill || typeof skill !== 'object') return null;
  const proficiency = Number.isInteger(skill.proficiency)
    ? Math.max(0, Math.min(100, skill.proficiency))
    : 0;
  const displayOrder = Number.isInteger(skill.displayOrder) && skill.displayOrder >= 0
    ? skill.displayOrder
    : 0;

  return {
    id: skill.id ? String(skill.id) : String(skill.name ?? ''),
    name: String(skill.name ?? '').trim(),
    category: String(skill.category ?? '').trim().toLowerCase(),
    proficiency,
    displayOrder,
    active: skill.active === true,
    description: typeof skill.description === 'string' ? skill.description.trim() : '',
    iconKey: typeof skill.iconKey === 'string' ? skill.iconKey.trim().toLowerCase() : '',
    color: normalizeHexColor(skill.color, '#6366f1'),
    progressColor: normalizeHexColor(skill.progressColor, '#6366f1'),
  };
}

export function sortPublicSkills(skills) {
  return [...skills].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) return a.displayOrder - b.displayOrder;
    const catCmp = a.category.localeCompare(b.category);
    if (catCmp !== 0) return catCmp;
    return a.name.localeCompare(b.name);
  });
}

export function derivePublicSkillCategories(skills) {
  const uniqueCategories = new Set();
  for (const skill of skills) {
    if (skill?.category) uniqueCategories.add(skill.category);
  }

  const orderedCategories = [...uniqueCategories].sort((a, b) => {
    const orderA = SKILL_CATEGORY_META[a]?.order ?? Number.MAX_SAFE_INTEGER;
    const orderB = SKILL_CATEGORY_META[b]?.order ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b);
  });

  return [
    { id: 'all', label: 'All Skills' },
    ...orderedCategories.map((id) => ({
      id,
      label: formatSkillCategoryLabel(id),
    })),
  ];
}

export function resolvePublicSkillsView({
  status,
  apiSkills = [],
  activeCategory = 'all',
} = {}) {
  if (status === 'loading') {
    return {
      view: 'loading',
      source: 'none',
      skills: [],
      filteredSkills: [],
      categories: [{ id: 'all', label: 'All Skills' }],
    };
  }

  if (status === 'error') {
    return {
      view: 'error',
      source: 'none',
      skills: [],
      filteredSkills: [],
      categories: [{ id: 'all', label: 'All Skills' }],
    };
  }

  const normalizedApiSkills = sortPublicSkills(
    (Array.isArray(apiSkills) ? apiSkills : [])
      .map(normalizePublicSkill)
      .filter((skill) => skill && skill.name && skill.active === true)
  );

  const source = 'api';
  const activeSkills = normalizedApiSkills;

  const categories = derivePublicSkillCategories(activeSkills);
  const selectedCategory = String(activeCategory ?? 'all').trim().toLowerCase() || 'all';
  const filteredSkills = selectedCategory === 'all'
    ? activeSkills
    : activeSkills.filter((skill) => skill.category === selectedCategory);

  return {
    view: filteredSkills.length > 0 ? 'list' : 'empty',
    source,
    skills: activeSkills,
    filteredSkills,
    categories,
  };
}

export function getSkillPaginationState(pagination = {}) {
  const total = Number.isSafeInteger(pagination.total) && pagination.total >= 0 ? pagination.total : 0;
  const totalPages = Number.isSafeInteger(pagination.totalPages) && pagination.totalPages >= 0
    ? pagination.totalPages
    : 0;
  const requestedPage = Number.isSafeInteger(pagination.page) && pagination.page > 0 ? pagination.page : 1;
  const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);

  return {
    page,
    total,
    totalPages,
    canPrevious: page > 1,
    canNext: totalPages > 0 && page < totalPages,
  };
}

export function getAdminSkillViewState({ isLoading, error, skills }) {
  if (isLoading) return 'loading';
  if (error) return 'error';
  if (!Array.isArray(skills) || skills.length === 0) return 'empty';
  return 'list';
}
