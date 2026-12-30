import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

export const BLOG_DEFAULT_PAGE_SIZE = 6;
const BLOG_VIEW_STORAGE_PREFIX = 'portfolio:blog-viewed:';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

const sessionViewedSlugs = new Set();
const inFlightViewSlugs = new Set();

export const blogSanitizeSchema = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code || []).filter(
        (entry) => !(Array.isArray(entry) && entry[0] === 'className')
      ),
      ['className', 'hljs', /^language-[a-z0-9_+-]+$/i],
    ],
    span: [
      ...(defaultSchema.attributes?.span || []).filter(
        (entry) => !(Array.isArray(entry) && entry[0] === 'className')
      ),
      ['className', /^hljs-[a-z0-9_-]+$/i, 'class_', 'inherited__', 'function_', 'language_', 'escape_'],
    ],
  },
};

export const blogRemarkPlugins = [remarkGfm];
export const blogRehypePlugins = [
  rehypeHighlight,
  [rehypeSanitize, blogSanitizeSchema],
];

function hasControlOrBackslash(value) {
  return /[\u0000-\u001f\u007f\\]/.test(value);
}

export function normalizeBlogTags(tagsInput) {
  const rawList = Array.isArray(tagsInput)
    ? tagsInput
    : String(tagsInput ?? '').split(',');
  const result = [];
  const seen = new Set();
  let totalLength = 0;

  for (const entry of rawList) {
    const tag = String(entry ?? '').trim().toLowerCase();
    if (!tag || [...tag].length > 50 || seen.has(tag)) continue;
    const addedLength = result.length > 0 ? tag.length + 1 : tag.length;
    if (result.length >= 20 || totalLength + addedLength > 1200) break;
    seen.add(tag);
    result.push(tag);
    totalLength += addedLength;
  }

  return result;
}

export function normalizeBlogFilters(filters = {}) {
  return {
    search: String(filters?.search ?? '').trim().slice(0, 100),
    category: String(filters?.category ?? '').trim().toLowerCase().slice(0, 80),
    tags: normalizeBlogTags(filters?.tags),
  };
}

export function hasActiveBlogFilters(filters = {}) {
  const normalized = normalizeBlogFilters(filters);
  return Boolean(normalized.search || normalized.category || normalized.tags.length > 0);
}

export function parseBlogSearchParams(searchParams) {
  const params = searchParams instanceof URLSearchParams
    ? searchParams
    : new URLSearchParams(searchParams ?? '');

  const rawPage = params.get('page') ?? '';
  const parsedPage = /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  const page = Number.isSafeInteger(parsedPage) && parsedPage <= 1_000_000 ? parsedPage : 1;

  return {
    page,
    filters: normalizeBlogFilters({
      search: params.get('search') ?? '',
      category: params.get('category') ?? '',
      tags: params.get('tags') ?? '',
    }),
  };
}

export function buildBlogSearchParams(filters = {}, page = 1) {
  const normalized = normalizeBlogFilters(filters);
  const params = new URLSearchParams();
  if (normalized.search) params.set('search', normalized.search);
  if (normalized.category) params.set('category', normalized.category);
  if (normalized.tags.length) params.set('tags', normalized.tags.join(','));
  if (Number.isSafeInteger(page) && page > 1) params.set('page', String(page));
  return params;
}

export function getBlogPaginationState(pagination = {}) {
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

export function mergeDiscoveredBlogFacets(current = { categories: [], tags: [] }, posts = [], activeFilters = {}) {
  const categories = new Set(Array.isArray(current?.categories) ? current.categories : []);
  const tags = new Set(Array.isArray(current?.tags) ? current.tags : []);

  if (Array.isArray(posts)) {
    for (const post of posts) {
      const category = typeof post?.category === 'string' ? post.category.trim().toLowerCase() : '';
      if (category) categories.add(category);
      if (Array.isArray(post?.tags)) {
        for (const tag of post.tags) {
          const normalized = typeof tag === 'string' ? tag.trim().toLowerCase() : '';
          if (normalized) tags.add(normalized);
        }
      }
    }
  }

  const activeCategory = String(activeFilters?.category ?? '').trim().toLowerCase();
  if (activeCategory) categories.add(activeCategory);

  for (const tag of normalizeBlogTags(activeFilters?.tags)) {
    tags.add(tag);
  }

  return {
    categories: [...categories].sort((a, b) => a.localeCompare(b)),
    tags: [...tags].sort((a, b) => a.localeCompare(b)),
  };
}

export function splitFeaturedBlogPost(posts = [], { page = 1, activeFilters = {} } = {}) {
  if (!Array.isArray(posts) || posts.length === 0) {
    return { featuredPost: null, gridPosts: [] };
  }
  if (page !== 1 || hasActiveBlogFilters(activeFilters)) {
    return { featuredPost: null, gridPosts: posts };
  }
  const featuredIndex = posts.findIndex((post) => post?.featured === true);
  if (featuredIndex === -1) {
    return { featuredPost: null, gridPosts: posts };
  }
  const featuredPost = posts[featuredIndex];
  const gridPosts = posts.filter((_, idx) => idx !== featuredIndex);
  return { featuredPost, gridPosts };
}

export function formatBlogCategoryLabel(category) {
  const clean = String(category ?? '').trim();
  if (!clean) return 'General';
  return clean.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

export function formatBlogDate(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatReadingTime(minutes) {
  const count = Number.isSafeInteger(minutes) && minutes >= 1 ? minutes : 1;
  return `${count} min read`;
}

export function getSafeArticleViewCount(viewCount) {
  return Number.isSafeInteger(viewCount) && viewCount >= 0 ? viewCount : null;
}

export function getBlogPostAvailabilityError(error) {
  if (error?.status === 404 || error?.code === 'BLOG_POST_NOT_FOUND' || error?.code === 'INVALID_BLOG_SLUG') {
    return 'not-found';
  }
  return 'error';
}

export function getSafeBlogImage(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || hasControlOrBackslash(trimmed)) return '';

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return '';
    const pathname = trimmed.split(/[?#]/, 1)[0];
    let decodedPath = pathname;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      return '';
    }
    if (hasControlOrBackslash(decodedPath) || decodedPath.startsWith('//') || decodedPath.split('/').includes('..')) {
      return '';
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

export function getSafeMarkdownHref(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || hasControlOrBackslash(trimmed)) return '';

  if (trimmed.startsWith('#')) {
    return trimmed.length > 1 ? trimmed : '#';
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return '';
    const pathname = trimmed.split(/[?#]/, 1)[0];
    let decodedPath = pathname;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      return '';
    }
    if (hasControlOrBackslash(decodedPath) || decodedPath.startsWith('//') || decodedPath.split('/').includes('..')) {
      return '';
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'mailto:') {
      return parsed.pathname && !hasControlOrBackslash(parsed.href) ? parsed.href : '';
    }
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

export function classifyMarkdownLink(value) {
  const safeHref = getSafeMarkdownHref(value);
  if (!safeHref) return { href: '', external: false };
  const external = /^https?:\/\//i.test(safeHref);
  return { href: safeHref, external };
}

export function safeMarkdownUrlTransform(url, keyName = '') {
  if (keyName === 'src') return getSafeBlogImage(url);
  if (keyName === 'href') return getSafeMarkdownHref(url);
  return getSafeMarkdownHref(url) || getSafeBlogImage(url);
}

export function getMarkdownAnchorProps(href) {
  const { href: safeHref, external } = classifyMarkdownLink(href);
  if (!safeHref) return null;
  if (external) {
    return {
      href: safeHref,
      target: '_blank',
      rel: 'noopener noreferrer',
    };
  }
  return { href: safeHref };
}

export function getMarkdownImageProps(src, alt = '') {
  const safeSrc = getSafeBlogImage(src);
  if (!safeSrc) return null;
  return {
    src: safeSrc,
    alt: typeof alt === 'string' ? alt : '',
    loading: 'lazy',
    decoding: 'async',
  };
}

function getStorageSafely(providedStorage) {
  if (providedStorage !== undefined) return providedStorage;
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function safeReadStorage(storage, key) {
  try {
    return storage?.getItem?.(key) ?? null;
  } catch {
    return null;
  }
}

function safeWriteStorage(storage, key, value) {
  try {
    storage?.setItem?.(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function trackArticleViewOnce({
  slug,
  storage,
  memoryCache = sessionViewedSlugs,
  activeCache = inFlightViewSlugs,
  sendView,
} = {}) {
  const normalizedSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!normalizedSlug || !SLUG_PATTERN.test(normalizedSlug) || typeof sendView !== 'function') {
    return { attempted: false, viewCount: null };
  }

  const resolvedStorage = getStorageSafely(storage);
  const storageKey = `${BLOG_VIEW_STORAGE_PREFIX}${normalizedSlug}`;

  if (memoryCache.has(normalizedSlug) || activeCache.has(normalizedSlug)) {
    return { attempted: false, viewCount: null };
  }
  if (safeReadStorage(resolvedStorage, storageKey) === '1') {
    memoryCache.add(normalizedSlug);
    return { attempted: false, viewCount: null };
  }

  activeCache.add(normalizedSlug);
  memoryCache.add(normalizedSlug);
  safeWriteStorage(resolvedStorage, storageKey, '1');

  try {
    const response = await sendView(normalizedSlug);
    const viewCount = getSafeArticleViewCount(response?.data?.viewCount);
    return { attempted: true, viewCount };
  } catch {
    return { attempted: true, viewCount: null };
  } finally {
    activeCache.delete(normalizedSlug);
  }
}
