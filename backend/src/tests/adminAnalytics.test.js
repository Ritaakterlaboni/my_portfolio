import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import Project from '../models/Project.js';
import BlogPost from '../models/BlogPost.js';
import Message from '../models/Message.js';
import AnalyticsCounter, { PUBLIC_PAGE_VIEW_COUNTER_KEY } from '../models/AnalyticsCounter.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;

function accessCookie(role = 'admin') {
  const token = jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    audience: 'my-portfolio-admin',
    expiresIn: '5m',
    issuer: 'my-portfolio-api',
    subject: '507f1f77bcf86cd799439012',
  });
  return `portfolio_access=${token}`;
}

const timestamp = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000);
const sourceRecords = {
  pageViewTotal: 321,
  projects: [
    { _id: 'project-1', title: 'Project New', slug: 'project-new', category: 'web', status: 'published', updatedAt: timestamp(1) },
    { _id: 'project-2', title: 'Project Draft', slug: 'project-draft', category: 'web', status: 'draft', updatedAt: timestamp(7) },
  ],
  blogs: [
    { _id: 'blog-1', title: 'Blog New', slug: 'blog-new', category: 'engineering', status: 'published', updatedAt: timestamp(2), content: 'private body' },
    { _id: 'blog-2', title: 'Blog Draft', slug: 'blog-draft', category: 'engineering', status: 'draft', updatedAt: timestamp(8) },
  ],
  messages: [
    { _id: 'message-1', subject: 'Latest inquiry', isRead: false, createdAt: timestamp(3), name: 'Private Sender', email: 'private@example.test', message: 'Private body' },
    { _id: 'message-2', subject: 'Older inquiry', isRead: true, createdAt: timestamp(9), name: 'Another Sender', email: 'another@example.test', message: 'Another private body' },
  ],
  mostViewed: [
    { _id: 'viewed-1', title: 'Most Viewed Project', slug: 'most-viewed-project', status: 'published', viewCount: 18 },
    { _id: 'viewed-2', title: 'Second Most Viewed', slug: 'second-most-viewed', status: 'published', viewCount: 9 },
  ],
};

function makeFindStub(collectionKey, calls) {
  return (filter) => {
    calls.push({ collection: collectionKey, filter });
    const query = {
      projection: '',
      sortValue: null,
      limitValue: null,
      select(fields) { this.projection = fields; return this; },
      sort(value) { this.sortValue = value; return this; },
      limit(value) { this.limitValue = value; return this; },
      async lean() {
        calls.push({ collection: collectionKey, projection: this.projection, sort: this.sortValue, limit: this.limitValue });
        const isMostViewedQuery = collectionKey === 'projects' && filter?.viewCount;
        const rows = isMostViewedQuery ? sourceRecords.mostViewed : sourceRecords[collectionKey];
        const sortedRows = isMostViewedQuery
          ? rows.slice().sort((a, b) => b.viewCount - a.viewCount)
          : rows.slice().sort((a, b) => new Date(b.updatedAt ?? b.createdAt) - new Date(a.updatedAt ?? a.createdAt));
        return sortedRows.slice(0, this.limitValue);
      },
    };
    return query;
  };
}

test('admin analytics endpoint returns parallel counts and at most five safe recent content records', async (t) => {
  const originals = {
    projectCount: Project.countDocuments,
    projectFind: Project.find,
    blogCount: BlogPost.countDocuments,
    blogFind: BlogPost.find,
    messageCount: Message.countDocuments,
    messageFind: Message.find,
    counterFindOne: AnalyticsCounter.findOne,
  };
  const countCalls = { projects: [], blogs: [], messages: [] };
  const findCalls = [];
  const counterCalls = [];
  const counts = {
    projects: (filter) => filter.status === 'published' ? 6 : filter.status === 'draft' ? 2 : 8,
    blogs: (filter) => filter.status === 'published' ? 4 : filter.status === 'draft' ? 3 : 7,
    messages: (filter) => filter.isRead === true ? 5 : filter.isRead === false ? 3 : 8,
  };

  Project.countDocuments = async (filter) => { countCalls.projects.push(filter); return counts.projects(filter); };
  BlogPost.countDocuments = async (filter) => { countCalls.blogs.push(filter); return counts.blogs(filter); };
  Message.countDocuments = async (filter) => { countCalls.messages.push(filter); return counts.messages(filter); };
  Project.find = makeFindStub('projects', findCalls);
  BlogPost.find = makeFindStub('blogs', findCalls);
  Message.find = makeFindStub('messages', findCalls);
  AnalyticsCounter.findOne = (filter) => {
    counterCalls.push(filter);
    return {
      select(fields) { this.projection = fields; return this; },
      async lean() { return { total: sourceRecords.pageViewTotal }; },
    };
  };

  let server;
  try {
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;

    const get = async (cookie) => {
      const response = await fetch(`${origin}/api/admin/analytics`, {
        headers: cookie ? { Cookie: cookie } : {},
      });
      return { response, body: await response.json() };
    };

    await t.test('rejects unauthenticated and non-admin requests', async () => {
      const unauthenticated = await get();
      const nonAdmin = await get(accessCookie('user'));
      assert.equal(unauthenticated.response.status, 401);
      assert.equal(unauthenticated.body.error.code, 'AUTH_REQUIRED');
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(nonAdmin.body.error.code, 'ADMIN_REQUIRED');
      assert.deepEqual(countCalls, { projects: [], blogs: [], messages: [] });
      assert.deepEqual(counterCalls, []);
    });

    await t.test('returns expected status/read counts and newest five safe records', async () => {
      const { response, body } = await get(accessCookie());
      assert.equal(response.status, 200);
      assert.equal(body.success, true);
      assert.deepEqual(body.data.projects, { total: 8, published: 6, draft: 2 });
      assert.deepEqual(body.data.blogPosts, { total: 7, published: 4, draft: 3 });
      assert.deepEqual(body.data.messages, { total: 8, read: 5, unread: 3 });
      assert.deepEqual(body.data.pageViews, { total: 321 });
      assert.deepEqual(body.data.mostViewedProjects, [
        { id: 'viewed-1', title: 'Most Viewed Project', slug: 'most-viewed-project', viewCount: 18 },
        { id: 'viewed-2', title: 'Second Most Viewed', slug: 'second-most-viewed', viewCount: 9 },
      ]);
      assert.equal(body.data.recentContent.length, 5);
      assert.deepEqual(body.data.recentContent.map((record) => record.title), [
        'Project New', 'Blog New', 'Latest inquiry', 'Project Draft', 'Blog Draft',
      ]);
      assert.equal(body.data.recentContent.every((record) => typeof record.type === 'string'), true);
      const serialized = JSON.stringify(body);
      for (const field of ['email', 'message', 'name', 'content', 'passwordHash', '__v']) {
        assert.equal(Object.hasOwn(body.data.recentContent[2], field), false, `${field} must not be exposed for messages`);
        assert.equal(serialized.includes(field === 'message' ? 'Private body' : field === 'email' ? 'private@example.test' : field === 'name' ? 'Private Sender' : field === 'content' ? 'private body' : 'passwordHash'), false);
      }
      assert.deepEqual(countCalls.projects, [{}, { status: 'published' }, { status: 'draft' }]);
      assert.deepEqual(countCalls.blogs, [{}, { status: 'published' }, { status: 'draft' }]);
      assert.deepEqual(countCalls.messages, [{}, { isRead: true }, { isRead: false }]);
      assert.ok(findCalls.filter((call) => call.limit === 5).length === 4);
      const mostViewedQuery = findCalls.find((call) => call.collection === 'projects' && call.filter?.viewCount);
      assert.deepEqual(mostViewedQuery.filter, { status: 'published', viewCount: { $gt: 0 } });
      const mostViewedCall = findCalls.find((call) => call.collection === 'projects' && call.projection === '_id title slug viewCount');
      assert.deepEqual(mostViewedCall.sort, { viewCount: -1, updatedAt: -1, _id: 1 });
      assert.equal(mostViewedCall.limit, 5);
      assert.deepEqual(counterCalls, [{ key: PUBLIC_PAGE_VIEW_COUNTER_KEY }]);
      assert.equal(JSON.stringify(body.data.mostViewedProjects).includes('status'), false);
      assert.equal(findCalls.some((call) => String(call.projection).includes('email') || String(call.projection).includes('message ')), false);
    });

    await t.test('handles empty collections with zero counts and an empty recentContent array', async () => {
      const originalRows = {
        projects: sourceRecords.projects,
        blogs: sourceRecords.blogs,
        messages: sourceRecords.messages,
        mostViewed: sourceRecords.mostViewed,
        pageViewTotal: sourceRecords.pageViewTotal,
      };
      sourceRecords.projects = [];
      sourceRecords.blogs = [];
      sourceRecords.messages = [];
      sourceRecords.mostViewed = [];
      sourceRecords.pageViewTotal = 0;
      Project.countDocuments = async () => 0;
      BlogPost.countDocuments = async () => 0;
      Message.countDocuments = async () => 0;
      try {
        const { response, body } = await get(accessCookie());
        assert.equal(response.status, 200);
        assert.deepEqual(body.data.projects, { total: 0, published: 0, draft: 0 });
        assert.deepEqual(body.data.blogPosts, { total: 0, published: 0, draft: 0 });
        assert.deepEqual(body.data.messages, { total: 0, read: 0, unread: 0 });
        assert.deepEqual(body.data.pageViews, { total: 0 });
        assert.deepEqual(body.data.mostViewedProjects, []);
        assert.deepEqual(body.data.recentContent, []);
      } finally {
        sourceRecords.projects = originalRows.projects;
        sourceRecords.blogs = originalRows.blogs;
        sourceRecords.messages = originalRows.messages;
        sourceRecords.mostViewed = originalRows.mostViewed;
        sourceRecords.pageViewTotal = originalRows.pageViewTotal;
      }
    });

    await t.test('GET analytics has no CSRF requirement', async () => {
      const { response } = await get(accessCookie());
      assert.equal(response.status, 200);
    });
  } finally {
    Project.countDocuments = originals.projectCount;
    Project.find = originals.projectFind;
    BlogPost.countDocuments = originals.blogCount;
    BlogPost.find = originals.blogFind;
    Message.countDocuments = originals.messageCount;
    Message.find = originals.messageFind;
    AnalyticsCounter.findOne = originals.counterFindOne;
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});

test('analytics query failures propagate to the centralized sanitized error handler', async () => {
  const originalCount = Project.countDocuments;
  const originalFind = Project.find;
  const originalCounterFind = AnalyticsCounter.findOne;
  Project.countDocuments = async () => 0;
  Project.find = () => ({
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    async lean() { throw new Error('sensitive database detail'); },
  });
  AnalyticsCounter.findOne = () => ({
    select() { return this; },
    lean() { return Promise.resolve({ total: 0 }); },
  });
  let server;
  try {
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const token = accessCookie();
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/analytics`, {
      headers: { Cookie: token },
    });
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.error.code, 'INTERNAL_ERROR');
    assert.equal(JSON.stringify(body).includes('sensitive database detail'), false);
  } finally {
    Project.countDocuments = originalCount;
    Project.find = originalFind;
    AnalyticsCounter.findOne = originalCounterFind;
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
