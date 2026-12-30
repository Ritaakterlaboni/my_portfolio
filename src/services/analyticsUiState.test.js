import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  buildAnalyticsMetricGroups,
  formatAnalyticsTimestamp,
  normalizeAnalyticsOverview,
  normalizeCount,
  normalizeRecentContentItem,
  normalizeRecentContentList,
} from './analyticsUiState.js';

let cachedViewModule = null;

async function loadDashboardViewModule() {
  if (cachedViewModule) return cachedViewModule;
  const entry = path.resolve(process.cwd(), 'src', 'admin', 'pages', 'AdminDashboardPage.jsx');
  const externalPackages = ['react', 'react/jsx-runtime', 'react-dom', 'react-router-dom', 'lucide-react'];
  const filter = new RegExp(`^(${externalPackages.map((name) => name.replace('/', '\\/')).join('|')})$`);
  const bundled = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'esm',
    jsx: 'automatic',
    mainFields: ['module', 'main'],
    plugins: [
      {
        name: 'external-file-urls',
        setup(build) {
          build.onResolve({ filter }, (args) => ({
            path: import.meta.resolve(args.path),
            external: true,
          }));
        },
      },
    ],
  });
  const code = bundled.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  cachedViewModule = await import(dataUrl);
  return cachedViewModule;
}

function renderDashboard(props) {
  return loadDashboardViewModule().then(({ AdminDashboardView }) => (
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/admin/dashboard'] },
        React.createElement(AdminDashboardView, props)
      )
    )
  ));
}

test('analytics normalization handles zero counts, safe fallbacks, and redacts private message data', () => {
  assert.equal(normalizeCount(0), 0);
  assert.equal(normalizeCount(-1), 0);
  assert.equal(normalizeCount('5'), 0);

  const normalized = normalizeAnalyticsOverview({
    projects: { total: 0, published: 0, draft: 0 },
    blogPosts: { total: 4, published: 3, draft: 1 },
    messages: { total: 2, read: 0, unread: 2 },
    pageViews: { total: 1234 },
    mostViewedProjects: [
      { id: 'pv1', title: 'Popular Project', slug: 'popular-project', viewCount: 76, status: 'draft', privateField: 'not retained' },
      { id: 'invalid', title: 'Unsafe Slug', slug: 'bad_slug', viewCount: 500 },
    ],
    recentContent: [
      {
        id: 'p1',
        type: 'project',
        title: 'Storefront Redesign',
        category: 'ecommerce',
        status: 'published',
        timestamp: '2026-12-28T10:15:00.000Z',
      },
      {
        id: 'b1',
        type: 'blogPost',
        title: 'Scaling React Forms',
        category: 'frontend',
        status: 'draft',
        timestamp: '2026-12-27T09:00:00.000Z',
      },
      {
        id: 'm1',
        type: 'message',
        title: 'Contract Opportunity',
        isRead: false,
        timestamp: '2026-12-26T08:30:00.000Z',
        name: 'Private Sender Name',
        email: 'sender@private.example.test',
        message: 'Confidential message body text',
      },
      {
        type: 'message',
      },
      {
        id: 'x1',
        type: 'unknownType',
      },
      {
        id: 'extra-ignored',
        type: 'project',
        title: 'Sixth item truncated',
      },
    ],
  });

  assert.deepEqual(normalized.projects, { total: 0, published: 0, draft: 0 });
  assert.deepEqual(normalized.pageViews, { total: 1234 });
  assert.deepEqual(normalized.mostViewedProjects, [
    { id: 'pv1', title: 'Popular Project', slug: 'popular-project', viewCount: 76 },
  ]);
  assert.equal(normalized.recentContent.length, 5);

  const [projectItem, blogItem, messageItem, missingMessageItem, unknownItem] = normalized.recentContent;
  assert.equal(projectItem.typeLabel, 'Project');
  assert.equal(projectItem.statusLabel, 'Published');
  assert.equal(projectItem.destination, '/admin/projects');

  assert.equal(blogItem.typeLabel, 'Blog');
  assert.equal(blogItem.statusLabel, 'Draft');
  assert.equal(blogItem.destination, '/admin/blog');

  assert.equal(messageItem.typeLabel, 'Message');
  assert.equal(messageItem.statusLabel, 'Unread');
  assert.equal(messageItem.destination, '/admin/messages');
  assert.equal(JSON.stringify(messageItem).includes('Private Sender Name'), false);
  assert.equal(JSON.stringify(messageItem).includes('sender@private.example.test'), false);
  assert.equal(JSON.stringify(messageItem).includes('Confidential message body text'), false);

  assert.equal(missingMessageItem.title, 'Untitled message');
  assert.equal(missingMessageItem.statusLabel, 'Status unavailable');
  assert.equal(missingMessageItem.formattedTimestamp, 'Date unavailable');

  assert.equal(unknownItem.destination, null);
  assert.equal(formatAnalyticsTimestamp('invalid-date'), '');
  assert.equal(normalizeRecentContentItem(null), null);
  assert.deepEqual(normalizeRecentContentList(null), []);
});

test('dashboard renders all ten count values, most-viewed projects, and Recent Content safely', async () => {
  const analytics = normalizeAnalyticsOverview({
    projects: { total: 11, published: 9, draft: 2 },
    blogPosts: { total: 7, published: 4, draft: 3 },
    messages: { total: 0, read: 0, unread: 0 },
    pageViews: { total: 1250 },
    mostViewedProjects: [
      { id: 'pv1', title: 'High Traffic Project', slug: 'high-traffic-project', viewCount: 76 },
      { id: 'pv2', title: 'Another Project', slug: 'another-project', viewCount: 20 },
    ],
    recentContent: [
      {
        id: 'p1',
        type: 'project',
        title: 'Orebi E-Commerce Platform',
        category: 'ecommerce',
        status: 'published',
        timestamp: '2026-12-28T11:00:00.000Z',
      },
      {
        id: 'b1',
        type: 'blogPost',
        title: 'React Security Checklist',
        category: 'engineering',
        status: 'draft',
        timestamp: '2026-12-27T11:00:00.000Z',
      },
      {
        id: 'm1',
        type: 'message',
        title: 'Frontend Engineering Inquiry',
        isRead: false,
        timestamp: '2026-12-26T11:00:00.000Z',
        name: 'Must Not Leak Name',
        email: 'must-not-leak@example.test',
        message: 'Must not leak body content',
      },
      {
        id: 'p2',
        type: 'project',
        status: undefined,
        timestamp: null,
      },
    ],
  });

  const html = await renderDashboard({
    status: 'success',
    analytics,
    error: '',
    onRetry: () => {},
  });

  for (const expectedText of [
    'Total Projects', 'Published Projects', 'Draft Projects',
    'Total Blog Posts', 'Published Blog Posts', 'Draft Blog Posts',
    'Total Messages', 'Read Messages', 'Unread Messages',
    'Total Page Views', 'Most Viewed Projects', 'High Traffic Project', 'Another Project',
    'Recent Content',
    'Orebi E-Commerce Platform',
    'React Security Checklist',
    'Frontend Engineering Inquiry',
    'Untitled project',
    'Status unavailable',
    'Date unavailable',
    'href="/admin/projects"',
    'href="/admin/blog"',
    'href="/admin/messages"',
  ]) {
    assert.ok(html.includes(expectedText), `Expected rendered dashboard to contain "${expectedText}"`);
  }

  for (const count of ['>11<', '>9<', '>2<', '>7<', '>4<', '>3<', '>0<', '>1250<']) {
    assert.ok(html.includes(count), `Expected count ${count} to render`);
  }
  assert.ok(html.includes('aria-label="76 views"'));
  assert.ok(html.includes('aria-label="20 views"'));

  for (const label of ['Project', 'Blog', 'Message', 'Published', 'Draft', 'Unread']) {
    assert.ok(html.includes(label));
  }

  assert.equal(html.includes('Must Not Leak Name'), false);
  assert.equal(html.includes('must-not-leak@example.test'), false);
  assert.equal(html.includes('Must not leak body content'), false);
  assert.equal(html.includes('Recent Activity'), false);
  assert.equal(html.includes('Activity History'), false);
});

test('dashboard renders loading skeletons, error with Retry, and empty Recent Content states cleanly', async () => {
  const loadingHtml = await renderDashboard({ status: 'loading', analytics: null, error: '', onRetry: () => {} });
  assert.ok(loadingHtml.includes('Loading recent content...'));
  assert.ok(loadingHtml.includes('animate-pulse'));

  const errorHtml = await renderDashboard({
    status: 'error',
    analytics: null,
    error: 'Analytics could not be loaded right now.',
    onRetry: () => {},
  });
  assert.ok(errorHtml.includes('role="alert"'));
  assert.ok(errorHtml.includes('Analytics could not be loaded right now.'));
  assert.ok(errorHtml.includes('>Retry</button>'));

  const emptyAnalytics = normalizeAnalyticsOverview({
    projects: { total: 0, published: 0, draft: 0 },
    blogPosts: { total: 0, published: 0, draft: 0 },
    messages: { total: 0, read: 0, unread: 0 },
    pageViews: { total: 0 },
    mostViewedProjects: [],
    recentContent: [],
  });
  const emptyHtml = await renderDashboard({ status: 'success', analytics: emptyAnalytics, error: '', onRetry: () => {} });
  assert.ok(emptyHtml.includes('No recent content yet'));
  assert.ok(emptyHtml.includes('Project view data will appear after published projects are viewed.'));
  assert.equal(buildAnalyticsMetricGroups(emptyAnalytics).flatMap((g) => g.metrics).length, 10);
});
