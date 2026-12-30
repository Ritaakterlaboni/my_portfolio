import { assertIntegrationTestDnsConfigured } from './testDnsSetup.js';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { assertDedicatedTestDatabaseName, cleanDedicatedTestDatabase } from './testDatabaseCleanup.js';
import { getDedicatedTestMongoUri } from './testDatabaseConfig.js';
import Skill from '../models/Skill.js';
import User from '../models/User.js';

assertIntegrationTestDnsConfigured();
const testUri = getDedicatedTestMongoUri();
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;
const ADMIN_ID = '507f1f77bcf86cd799439031';

function assertCurrentTestDatabase(databaseName) {
  assertDedicatedTestDatabaseName(databaseName);
  assert.equal(mongoose.connection.readyState, 1);
  assert.equal(mongoose.connection.name, databaseName);
  assert.equal(mongoose.connection.db?.databaseName, databaseName);
}

function adminCookie(role = 'admin', subject = ADMIN_ID) {
  const token = jwt.sign({ tokenUse: 'access', role }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256', audience: 'my-portfolio-admin', expiresIn: '5m', issuer: 'my-portfolio-api', subject,
  });
  return `portfolio_access=${token}`;
}

async function request(origin, databaseName, path, { method = 'GET', body, authenticated = true, role = 'admin', csrf = true } = {}) {
  assertCurrentTestDatabase(databaseName);
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) headers.Cookie = adminCookie(role);
  if (csrf && ['POST', 'PATCH', 'DELETE'].includes(method)) headers.Origin = 'http://localhost:3000';
  const response = await fetch(`${origin}${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  return { response, body: await response.json() };
}

function skillInput(overrides = {}) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 10);
  return {
    name: `Test Skill ${suffix}`,
    category: `test-${suffix}`,
    proficiency: 75,
    displayOrder: 10,
    active: true,
    description: 'Temporary isolated skill data.',
    iconKey: 'code',
    color: '#112233',
    progressColor: '#445566',
    ...overrides,
  };
}

test('Skills APIs use a guarded UUID-scoped database and clean only that test database', async (t) => {
  const databaseName = `p3_${randomUUID().replaceAll('-', '')}`;
  assertDedicatedTestDatabaseName(databaseName);
  let databaseReady = false;
  let server;
  try {
    try {
      await mongoose.connect(testUri, { dbName: databaseName, serverSelectionTimeoutMS: 10_000 });
    } catch (error) {
      const name = /^[A-Za-z0-9_]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
      const code = /^[A-Z0-9_]{1,40}$/.test(error?.code ?? '') ? `, code ${error.code}` : '';
      throw new Error(`Dedicated skills integration database connection failed (${name}${code}).`);
    }
    assertCurrentTestDatabase(databaseName);
    databaseReady = true;
    await Promise.all([Skill.init(), User.init()]);
    await User.create({ _id: ADMIN_ID, name: 'Skills Test Admin', email: `skills-${randomUUID()}@example.test`, passwordHash: 'synthetic-test-hash' });
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const origin = `http://127.0.0.1:${server.address().port}`;

    await t.test('admin routes require admin authentication and CSRF protection', async () => {
      const unauthenticated = await request(origin, databaseName, '/api/admin/skills', { authenticated: false });
      const nonAdmin = await request(origin, databaseName, '/api/admin/skills', { role: 'user' });
      const missingCsrf = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: skillInput(), csrf: false });
      assert.equal(unauthenticated.response.status, 401);
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(missingCsrf.response.status, 403);
    });

    await t.test('admin creates valid skills and duplicate names return a safe conflict', async () => {
      const input = skillInput({ name: `Unique Skill ${randomUUID()}` });
      const created = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: input });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.skill.name, input.name);
      assert.equal(created.body.data.skill.proficiency, 75);
      assert.equal(created.body.data.skill.category, input.category);
      assert.equal(Object.hasOwn(created.body.data.skill, 'passwordHash'), false);
      const duplicate = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: { ...input, name: input.name.toLowerCase() } });
      assert.equal(duplicate.response.status, 409);
      assert.equal(duplicate.body.error.code, 'SKILL_NAME_EXISTS');
      const boundary = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: skillInput({ proficiency: 0 }) });
      assert.equal(boundary.response.status, 201);
      const invalid = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: skillInput({ proficiency: 101 }) });
      assert.equal(invalid.response.status, 400);
    });

    await t.test('public listing returns active skills only with category filter and display ordering', async () => {
      const category = `ordered-${randomUUID().replaceAll('-', '').slice(0, 8)}`;
      const later = await Skill.create(skillInput({ name: `Later ${randomUUID()}`, category, displayOrder: 20, active: true }));
      const first = await Skill.create(skillInput({ name: `First ${randomUUID()}`, category, displayOrder: 1, active: true }));
      const inactive = await Skill.create(skillInput({ name: `Inactive ${randomUUID()}`, category, displayOrder: 0, active: false }));
      const response = await request(origin, databaseName, `/api/skills?category=${category}`);
      assert.equal(response.response.status, 200);
      assert.deepEqual(response.body.data.skills.map((skill) => skill.id), [String(first._id), String(later._id)]);
      assert.ok(response.body.data.skills.every((skill) => skill.active === true));
      assert.equal(response.body.data.skills.some((skill) => skill.id === String(inactive._id)), false);
      const allPublic = await request(origin, databaseName, '/api/skills');
      assert.equal(allPublic.body.data.skills.some((skill) => skill.id === String(inactive._id)), false);
    });

    await t.test('admin can inspect, update, deactivate, and delete skills with safe ID handling', async () => {
      const created = await request(origin, databaseName, '/api/admin/skills', { method: 'POST', body: skillInput({ name: `Manage ${randomUUID()}` }) });
      const id = created.body.data.skill.id;
      const detail = await request(origin, databaseName, `/api/admin/skills/${id}`);
      assert.equal(detail.response.status, 200);
      assert.equal(detail.body.data.skill.id, id);
      const updated = await request(origin, databaseName, `/api/admin/skills/${id}`, { method: 'PATCH', body: { proficiency: 100, active: false } });
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.skill.proficiency, 100);
      assert.equal(updated.body.data.skill.active, false);
      const adminInactive = await request(origin, databaseName, '/api/admin/skills?active=false');
      assert.ok(adminInactive.body.data.skills.some((skill) => skill.id === id));
      const protectedField = await request(origin, databaseName, `/api/admin/skills/${id}`, { method: 'PATCH', body: { createdAt: new Date().toISOString() } });
      assert.equal(protectedField.response.status, 400);
      const malformed = await request(origin, databaseName, '/api/admin/skills/not-an-id');
      assert.equal(malformed.response.status, 400);
      const missing = await request(origin, databaseName, `/api/admin/skills/${new mongoose.Types.ObjectId()}`);
      assert.equal(missing.response.status, 404);
      const deleted = await request(origin, databaseName, `/api/admin/skills/${id}`, { method: 'DELETE' });
      assert.equal(deleted.response.status, 200);
      const missingAfterDelete = await request(origin, databaseName, `/api/admin/skills/${id}`, { method: 'GET' });
      assert.equal(missingAfterDelete.response.status, 404);
    });
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    try {
      if (databaseReady) {
        assertCurrentTestDatabase(databaseName);
        await cleanDedicatedTestDatabase(databaseName, testUri);
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
