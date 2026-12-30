export const BLOG_LIMITS = Object.freeze({
  title: 160,
  slug: 180,
  excerpt: 320,
  content: 60_000,
  category: 80,
  tagsMaxCount: 20,
  tagMaxLength: 50,
  coverUrl: 2048,
  coverAltText: 240,
});

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BLOG_COVER_PUBLIC_ID_PATTERN = /^portfolio\/blog-covers\/[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const BLOG_WORDS_PER_MINUTE = 200;

export function countCodePoints(value) {
  return [...String(value ?? '')].length;
}

export function slugifyBlogTitle(title) {
  if (typeof title !== 'string') return '';
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BLOG_LIMITS.slug)
    .replace(/-+$/g, '');
}

export function isSafeAdminBlogCoverUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return false;
    const pathname = trimmed.split(/[?#]/, 1)[0];
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      return false;
    }
    return !/[\u0000-\u001f\\]/.test(decodedPath)
      && !decodedPath.startsWith('//')
      && !decodedPath.split('/').includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function estimateMarkdownReadingTime(markdown) {
  const source = typeof markdown === 'string' ? markdown : '';
  const visibleText = source
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/~~~[^\n]*\n?/g, ' ')
    .replace(/!?(\[([^\]]*)\])\([^)]*\)/g, '$2')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, ' ')
    .replace(/^\s{0,3}(?:[-*+]\s+|\d+[.)]\s+)/gm, ' ')
    .replace(/[*_~`>#|]/g, ' ');
  const words = visibleText.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? [];
  return Math.max(1, Math.ceil(words.length / BLOG_WORDS_PER_MINUTE));
}

function parseTagInput(value) {
  return String(value ?? '')
    .split(/[\n,]/)
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
}

export function createBlogFormValues(post = null) {
  return {
    title: post?.title ?? '',
    slug: post?.slug ?? '',
    excerpt: post?.excerpt ?? '',
    content: post?.content ?? '',
    category: post?.category ?? '',
    tags: Array.isArray(post?.tags) ? post.tags.join(', ') : '',
    featured: Boolean(post?.featured),
    status: post?.status === 'published' ? 'published' : 'draft',
    coverUrl: post?.coverImage?.url ?? '',
    coverAltText: post?.coverImage?.altText ?? '',
    coverPublicId: post?.coverImage?.publicId ?? '',
    coverUploadToken: '',
  };
}

export function validateBlogForm(values) {
  const errors = {};

  const title = String(values.title ?? '').trim();
  const slug = String(values.slug ?? '').trim().toLowerCase();
  const excerpt = String(values.excerpt ?? '').trim();
  const content = String(values.content ?? '').trim();
  const category = String(values.category ?? '').trim();
  const coverUrl = String(values.coverUrl ?? '').trim();
  const coverAltText = String(values.coverAltText ?? '').trim();
  const coverPublicId = String(values.coverPublicId ?? '').trim();
  const coverUploadToken = String(values.coverUploadToken ?? '').trim();

  if (!title) errors.title = 'Title is required.';
  else if (countCodePoints(title) > BLOG_LIMITS.title) errors.title = `Title must be ${BLOG_LIMITS.title} characters or fewer.`;

  if (!slug) errors.slug = 'Slug is required.';
  else if (countCodePoints(slug) > BLOG_LIMITS.slug) errors.slug = `Slug must be ${BLOG_LIMITS.slug} characters or fewer.`;
  else if (!SLUG_PATTERN.test(slug)) errors.slug = 'Use lowercase letters, numbers, and single hyphens only.';

  if (!excerpt) errors.excerpt = 'Excerpt is required.';
  else if (countCodePoints(excerpt) > BLOG_LIMITS.excerpt) errors.excerpt = `Excerpt must be ${BLOG_LIMITS.excerpt} characters or fewer.`;

  if (!content) errors.content = 'Markdown content is required.';
  else if (countCodePoints(content) > BLOG_LIMITS.content) errors.content = `Content must be ${BLOG_LIMITS.content.toLocaleString('en-US')} characters or fewer.`;

  if (!category) errors.category = 'Category is required.';
  else if (countCodePoints(category) > BLOG_LIMITS.category) errors.category = `Category must be ${BLOG_LIMITS.category} characters or fewer.`;

  const tags = parseTagInput(values.tags);
  if (tags.length > BLOG_LIMITS.tagsMaxCount) {
    errors.tags = `Use ${BLOG_LIMITS.tagsMaxCount} tags or fewer.`;
  } else if (tags.some((tag) => countCodePoints(tag) > BLOG_LIMITS.tagMaxLength)) {
    errors.tags = `Each tag must be ${BLOG_LIMITS.tagMaxLength} characters or fewer.`;
  } else if (new Set(tags).size !== tags.length) {
    errors.tags = 'Tags must be unique.';
  }

  if (!['draft', 'published'].includes(values.status)) {
    errors.status = 'Choose Draft or Published.';
  }

  if (coverUrl) {
    if (coverUrl.length > BLOG_LIMITS.coverUrl) {
      errors.coverUrl = `Cover URL must be ${BLOG_LIMITS.coverUrl} characters or fewer.`;
    } else if (!isSafeAdminBlogCoverUrl(coverUrl)) {
      errors.coverUrl = 'Use an HTTPS URL without credentials or a safe root-relative path (/images/...).';
    }
    if (coverUploadToken && (!coverPublicId || !BLOG_COVER_PUBLIC_ID_PATTERN.test(coverPublicId))) {
      errors.coverUrl = 'The uploaded cover reference is incomplete. Upload it again.';
    }
    if (!coverAltText) {
      errors.coverAltText = 'Descriptive alt text is required whenever a cover image is set.';
    } else if (countCodePoints(coverAltText) > BLOG_LIMITS.coverAltText) {
      errors.coverAltText = `Alt text must be ${BLOG_LIMITS.coverAltText} characters or fewer.`;
    }
  } else {
    if (coverUploadToken || coverPublicId) {
      errors.coverUrl = 'The cover image reference is incomplete. Upload it again or clear it.';
    }
    if (coverAltText) {
      errors.coverAltText = 'Add a cover image URL/upload or clear the alt text.';
    }
  }

  return errors;
}

export function serializeBlogForm(values, { hadCover = false } = {}) {
  const coverUrl = String(values.coverUrl ?? '').trim();
  const coverAltText = String(values.coverAltText ?? '').trim();
  const coverPublicId = String(values.coverPublicId ?? '').trim();
  const coverUploadToken = String(values.coverUploadToken ?? '').trim();

  const payload = {
    title: String(values.title ?? '').trim(),
    slug: String(values.slug ?? '').trim().toLowerCase(),
    excerpt: String(values.excerpt ?? '').trim(),
    content: String(values.content ?? '').trim(),
    category: String(values.category ?? '').trim(),
    tags: parseTagInput(values.tags),
    featured: Boolean(values.featured),
    status: values.status === 'published' ? 'published' : 'draft',
  };

  if (coverUrl) {
    payload.coverImage = {
      url: coverUrl,
      altText: coverAltText,
      ...(coverPublicId ? { publicId: coverPublicId } : {}),
      ...(coverUploadToken ? { uploadToken: coverUploadToken } : {}),
    };
  } else if (hadCover) {
    payload.coverImage = null;
  }

  return payload;
}

export function applyMarkdownToolbarAction({ content = '', selectionStart = 0, selectionEnd = 0, action }) {
  const text = String(content);
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const selected = text.slice(start, end);
  const lineStartPrefix = start > 0 && text[start - 1] !== '\n' ? '\n' : '';

  const templates = {
    h2: () => ({ insert: `${lineStartPrefix}## ${selected || 'Section heading'}`, selectOffset: `${lineStartPrefix}## `.length, selectLength: (selected || 'Section heading').length }),
    h3: () => ({ insert: `${lineStartPrefix}### ${selected || 'Subheading'}`, selectOffset: `${lineStartPrefix}### `.length, selectLength: (selected || 'Subheading').length }),
    bold: () => ({ insert: `**${selected || 'bold text'}**`, selectOffset: 2, selectLength: (selected || 'bold text').length }),
    italic: () => ({ insert: `*${selected || 'italic text'}*`, selectOffset: 1, selectLength: (selected || 'italic text').length }),
    code: () => ({ insert: `\`${selected || 'inlineCode'}\``, selectOffset: 1, selectLength: (selected || 'inlineCode').length }),
    codeblock: () => {
      const snippet = selected || "const example = 'ready';";
      const prefix = `${lineStartPrefix}\`\`\`js\n`;
      const insert = `${prefix}${snippet}\n\`\`\``;
      return { insert, selectOffset: prefix.length, selectLength: snippet.length };
    },
    link: () => {
      const label = selected || 'link text';
      const insert = `[${label}](https://example.com)`;
      return { insert, selectOffset: label.length + 3, selectLength: 'https://example.com'.length };
    },
    quote: () => ({ insert: `${lineStartPrefix}> ${selected || 'Quoted takeaway'}`, selectOffset: `${lineStartPrefix}> `.length, selectLength: (selected || 'Quoted takeaway').length }),
    list: () => ({ insert: `${lineStartPrefix}- ${selected || 'List item'}`, selectOffset: `${lineStartPrefix}- `.length, selectLength: (selected || 'List item').length }),
    table: () => {
      const block = `${lineStartPrefix}| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |`;
      return { insert: block, selectOffset: block.length, selectLength: 0 };
    },
  };

  const builder = templates[action];
  if (!builder) {
    return { content: text, nextSelectionStart: start, nextSelectionEnd: end };
  }

  const { insert, selectOffset, selectLength } = builder();
  const nextContent = `${text.slice(0, start)}${insert}${text.slice(end)}`;
  return {
    content: nextContent,
    nextSelectionStart: start + selectOffset,
    nextSelectionEnd: start + selectOffset + selectLength,
  };
}

export function getAdminBlogViewState({ isLoading, error, posts }) {
  if (isLoading) return 'loading';
  if (error) return 'error';
  if (!Array.isArray(posts) || posts.length === 0) return 'empty';
  return 'list';
}

export function createBlogStatusTransitionPayload(currentStatus) {
  return { status: currentStatus === 'published' ? 'draft' : 'published' };
}

