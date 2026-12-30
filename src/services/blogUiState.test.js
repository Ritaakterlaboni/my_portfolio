import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import Markdown from 'react-markdown';
import { AuthApiError } from './apiClient.js';
import {
  blogRehypePlugins,
  blogRemarkPlugins,
  buildBlogSearchParams,
  classifyMarkdownLink,
  formatBlogDate,
  formatReadingTime,
  getBlogPaginationState,
  getBlogPostAvailabilityError,
  getMarkdownAnchorProps,
  getMarkdownImageProps,
  getSafeArticleViewCount,
  getSafeBlogImage,
  getSafeMarkdownHref,
  mergeDiscoveredBlogFacets,
  parseBlogSearchParams,
  safeMarkdownUrlTransform,
  splitFeaturedBlogPost,
  trackArticleViewOnce,
} from './blogUiState.js';
import {
  resetCapturedBaselineForTests,
  restoreDefaultMetadata,
  setDocumentMetadata,
} from './documentMetadata.js';

test('URL search params parser sanitizes query values and clamps invalid pages', () => {
  const parsed = parseBlogSearchParams('?page=3&search=%20React%20&category=Engineering&tags=React,node,react');
  assert.equal(parsed.page, 3);
  assert.deepEqual(parsed.filters, {
    search: 'React',
    category: 'engineering',
    tags: ['react', 'node'],
  });

  const invalid = parseBlogSearchParams('?page=-2&limit=999&tags=,,,');
  assert.equal(invalid.page, 1);
  assert.deepEqual(invalid.filters, { search: '', category: '', tags: [] });

  assert.equal(
    buildBlogSearchParams({ search: 'hooks', category: 'Frontend', tags: ['react', 'vite'] }, 2).toString(),
    'search=hooks&category=frontend&tags=react%2Cvite&page=2'
  );
  assert.equal(buildBlogSearchParams({}, 1).toString(), '');
});

test('pagination, dynamic facets, and featured split helpers behave consistently', () => {
  assert.deepEqual(getBlogPaginationState({ page: 5, total: 9, totalPages: 2 }), {
    page: 2,
    total: 9,
    totalPages: 2,
    canPrevious: true,
    canNext: false,
  });

  const facets = mergeDiscoveredBlogFacets(
    { categories: ['architecture'], tags: ['api'] },
    [{ category: 'React', tags: ['Hooks', 'Testing'] }],
    { category: 'security', tags: ['csp'] }
  );
  assert.deepEqual(facets.categories, ['architecture', 'react', 'security']);
  assert.deepEqual(facets.tags, ['api', 'csp', 'hooks', 'testing']);

  const posts = [
    { id: '1', slug: 'lead', featured: true },
    { id: '2', slug: 'second', featured: false },
  ];
  assert.deepEqual(splitFeaturedBlogPost(posts, { page: 1, activeFilters: {} }), {
    featuredPost: posts[0],
    gridPosts: [posts[1]],
  });
  assert.deepEqual(splitFeaturedBlogPost(posts, { page: 2, activeFilters: {} }), {
    featuredPost: null,
    gridPosts: posts,
  });
  assert.deepEqual(splitFeaturedBlogPost(posts, { page: 1, activeFilters: { search: 'lead' } }), {
    featuredPost: null,
    gridPosts: posts,
  });
});

test('availability classifier distinguishes 404 from transient API errors', () => {
  assert.equal(
    getBlogPostAvailabilityError(new AuthApiError('BLOG_POST_NOT_FOUND', 'missing', { status: 404 })),
    'not-found'
  );
  assert.equal(
    getBlogPostAvailabilityError(new AuthApiError('INVALID_BLOG_SLUG', 'bad slug', { status: 400 })),
    'not-found'
  );
  assert.equal(
    getBlogPostAvailabilityError(new AuthApiError('INTERNAL_ERROR', 'down', { status: 500, transient: true })),
    'error'
  );
});

test('URL sanitization blocks unsafe protocols and traversal while preserving safe links/images', () => {
  assert.equal(getSafeBlogImage('https://res.cloudinary.com/demo/image/upload/cover.jpg'), 'https://res.cloudinary.com/demo/image/upload/cover.jpg');
  assert.equal(getSafeBlogImage('/images/cover.png'), '/images/cover.png');
  for (const unsafeImage of [
    'javascript:alert(1)',
    'data:image/svg+xml,<svg onload=alert(1)>',
    '//evil.test/cover.png',
    '/images/../secret.png',
    'https://user:pass@example.test/img.png',
  ]) {
    assert.equal(getSafeBlogImage(unsafeImage), '');
    assert.equal(getMarkdownImageProps(unsafeImage, 'bad'), null);
  }

  assert.equal(getSafeMarkdownHref('https://react.dev'), 'https://react.dev/');
  assert.equal(getSafeMarkdownHref('mailto:rita@example.test'), 'mailto:rita@example.test');
  assert.equal(getSafeMarkdownHref('#architecture'), '#architecture');
  assert.equal(getSafeMarkdownHref('/blog/next-post'), '/blog/next-post');
  for (const unsafeHref of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    '//evil.test/phish',
    '/blog/../admin',
    'https://user:pass@evil.test',
  ]) {
    assert.equal(getSafeMarkdownHref(unsafeHref), '');
    assert.equal(getMarkdownAnchorProps(unsafeHref), null);
  }

  assert.deepEqual(classifyMarkdownLink('https://example.test/docs'), {
    href: 'https://example.test/docs',
    external: true,
  });
  assert.deepEqual(getMarkdownAnchorProps('https://example.test/docs'), {
    href: 'https://example.test/docs',
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  assert.deepEqual(getMarkdownAnchorProps('/blog'), { href: '/blog' });
  assert.equal(safeMarkdownUrlTransform('javascript:alert(1)', 'href'), '');
});

test('Markdown rendering pipeline strips raw HTML and XSS vectors while keeping GFM and highlight tokens', () => {
  const fence = '```';
  const markdown = [
    '# Heading One',
    '',
    'Paragraph with **bold**, [safe external](https://example.test), [unsafe](javascript:alert(1)), and ![bad](data:text/html,<script>alert(1)</script>).',
    '',
    '<script>window.__xss = true;</script>',
    '<img src="x" onerror="alert(1)" />',
    '<iframe src="https://evil.test"></iframe>',
    '',
    '> Blockquote note',
    '',
    '| Feature | Support |',
    '| --- | --- |',
    '| GFM | Yes |',
    '',
    `${fence}ts`,
    'class BlogService { async load(id: string) { console.log(id); } }',
    fence,
  ].join('\n');

  const html = renderToStaticMarkup(
    React.createElement(Markdown, {
      remarkPlugins: blogRemarkPlugins,
      rehypePlugins: blogRehypePlugins,
      urlTransform: safeMarkdownUrlTransform,
      components: {
        a({ href, children }) {
          const props = getMarkdownAnchorProps(href);
          return props ? React.createElement('a', props, children) : React.createElement('span', null, children);
        },
        img({ src, alt }) {
          const props = getMarkdownImageProps(src, alt);
          return props ? React.createElement('img', props) : null;
        },
      },
    }, markdown)
  );

  assert.equal(html.includes('<script'), false);
  assert.equal(html.includes('<iframe'), false);
  assert.equal(html.includes('onerror='), false);
  assert.equal(html.includes('javascript:'), false);
  assert.equal(html.includes('data:text/html'), false);
  assert.ok(html.includes('<a href="https://example.test/" target="_blank" rel="noopener noreferrer">safe external</a>'));
  assert.ok(html.includes('<span>unsafe</span>'));
  assert.ok(html.includes('<blockquote>'));
  assert.ok(html.includes('<table>'));
  assert.ok(html.includes('class="hljs language-ts"'));
  assert.ok(html.includes('class="hljs-keyword"'));
  assert.ok(html.includes('class="hljs-title class_"'));
  assert.ok(html.includes('class="hljs-title function_"'));
  assert.ok(html.includes('class="hljs-variable language_"'));
});

test('trackArticleViewOnce deduplicates via sessionStorage, handles unavailable storage, and never fabricates counts', async () => {
  const store = new Map();
  const mockStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };

  let sent = 0;
  const memoryA = new Set();
  const activeA = new Set();
  const first = await trackArticleViewOnce({
    slug: 'React-Architecture',
    storage: mockStorage,
    memoryCache: memoryA,
    activeCache: activeA,
    sendView: async () => {
      sent += 1;
      return { success: true, data: { viewCount: 42 } };
    },
  });
  assert.deepEqual(first, { attempted: true, viewCount: 42 });
  assert.equal(store.get('portfolio:blog-viewed:react-architecture'), '1');

  // Re-opening later in the same session with fresh memoryCache should suppress via sessionStorage.
  const second = await trackArticleViewOnce({
    slug: 'react-architecture',
    storage: mockStorage,
    memoryCache: new Set(),
    activeCache: new Set(),
    sendView: async () => {
      sent += 1;
      return { success: true, data: { viewCount: 99 } };
    },
  });
  assert.deepEqual(second, { attempted: false, viewCount: null });
  assert.equal(sent, 1);

  // Storage throwing SecurityError or QuotaExceededError must not break view handling.
  const brokenStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  const brokenMem = new Set();
  let brokenSends = 0;
  const third = await trackArticleViewOnce({
    slug: 'broken-storage-post',
    storage: brokenStorage,
    memoryCache: brokenMem,
    activeCache: new Set(),
    sendView: async () => {
      brokenSends += 1;
      throw new Error('Backend offline');
    },
  });
  assert.deepEqual(third, { attempted: true, viewCount: null });
  const fourth = await trackArticleViewOnce({
    slug: 'broken-storage-post',
    storage: brokenStorage,
    memoryCache: brokenMem,
    activeCache: new Set(),
    sendView: async () => {
      brokenSends += 1;
      return { success: true, data: { viewCount: 2 } };
    },
  });
  assert.deepEqual(fourth, { attempted: false, viewCount: null });
  assert.equal(brokenSends, 1);

  assert.equal(getSafeArticleViewCount(0), 0);
  assert.equal(getSafeArticleViewCount(-1), null);
  assert.equal(getSafeArticleViewCount('12'), null);
  assert.equal(formatReadingTime(undefined), '1 min read');
  assert.equal(formatReadingTime(6), '6 min read');
  assert.equal(formatBlogDate('not-a-date'), '');
  assert.ok(formatBlogDate('2026-12-28T00:00:00.000Z').includes('2026'));
});

test('documentMetadata sets article title/description and restores baseline metadata cleanly', () => {
  resetCapturedBaselineForTests();
  let metaContent = 'Initial portfolio description';
  const mockDoc = {
    title: 'Initial Portfolio Title',
    querySelector(selector) {
      if (selector !== 'meta[name="description"]') return null;
      return {
        getAttribute: () => metaContent,
        setAttribute: (_name, val) => { metaContent = val; },
      };
    },
  };

  setDocumentMetadata({
    title: 'Article One — Rita Akter Laboni',
    description: 'Clean article summary.\nLine two.',
  }, mockDoc);
  assert.equal(mockDoc.title, 'Article One — Rita Akter Laboni');
  assert.equal(metaContent, 'Clean article summary. Line two.');

  restoreDefaultMetadata(mockDoc);
  assert.equal(mockDoc.title, 'Initial Portfolio Title');
  assert.equal(metaContent, 'Initial portfolio description');
  resetCapturedBaselineForTests();
});
