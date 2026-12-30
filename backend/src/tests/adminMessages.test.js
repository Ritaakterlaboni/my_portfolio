import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import Message from '../models/Message.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.JWT_ACCESS_SECRET = randomBytes(48).toString('base64url');
process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('base64url');
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'lax';

const app = (await import('../app.js')).default;
const messageId = '507f1f77bcf86cd799439011';
const createdAt = new Date('2026-06-01T12:00:00.000Z');
const messageDocument = {
  _id: messageId,
  name: 'Ada Lovelace',
  email: 'ada@example.test',
  subject: 'Project inquiry',
  message: 'Please share more details.',
  isRead: false,
  createdAt,
  __v: 2,
};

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

let server;
let serverOrigin;

async function request(path, { method = 'GET', body, cookie, headers: requestHeaders = {} } = {}) {
  const headers = { ...requestHeaders };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${serverOrigin}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { response, body: await response.json() };
}

test('admin message endpoints enforce authorization and return safe data', async (t) => {
  const originalMethods = {
    find: Message.find,
    countDocuments: Message.countDocuments,
    findByIdAndUpdate: Message.findByIdAndUpdate,
    findByIdAndDelete: Message.findByIdAndDelete,
  };
  let findFilter;
  let findSort;
  let findSkip;
  let findLimit;
  let projection;
  let countFilters = [];
  let updatedId;
  let updateOperation;
  let updateOptions;
  let updateResult = messageDocument;
  let deleteRecords = [];
  let deleteCalls = [];
  let deleteProjection = '';
  let deleteFailure = false;

  Message.find = (filter) => {
    findFilter = filter;
    const query = {
      select(fields) { projection = fields; return this; },
      sort(value) { findSort = value; return this; },
      skip(value) { findSkip = value; return this; },
      limit(value) { findLimit = value; return this; },
      async lean() { return [messageDocument]; },
    };
    return query;
  };
  Message.countDocuments = async (filter) => {
    countFilters.push(filter);
    if (filter.isRead === false) return 3;
    if (filter.isRead === true) return 7;
    return 10;
  };
  Message.findByIdAndUpdate = (id, update, options) => {
    updatedId = id;
    updateOperation = update;
    updateOptions = options;
    return {
      select(fields) { projection = fields; return this; },
      async lean() { return updateResult; },
    };
  };
  Message.findByIdAndDelete = (id) => {
    deleteCalls.push(id);
    return {
      select(fields) { deleteProjection = fields; return this; },
      async lean() {
        if (deleteFailure) throw new Error('sensitive database detail');
        const recordIndex = deleteRecords.findIndex((record) => String(record._id) === String(id));
        if (recordIndex < 0) return null;
        const [record] = deleteRecords.splice(recordIndex, 1);
        return { _id: record._id };
      },
    };
  };

  try {
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    serverOrigin = `http://127.0.0.1:${server.address().port}`;

    await t.test('rejects unauthenticated and authenticated non-admin visitors', async () => {
      const unauthenticated = await request('/api/admin/messages');
      const nonAdmin = await request('/api/admin/messages', { cookie: accessCookie('user') });
      const unauthenticatedStats = await request('/api/admin/messages/stats');
      const nonAdminStats = await request('/api/admin/messages/stats', { cookie: accessCookie('user') });
      const unauthenticatedPatch = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', body: { isRead: true },
      });
      const nonAdminPatch = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie('user'), body: { isRead: true },
      });
      const unauthenticatedDelete = await request(`/api/admin/messages/${messageId}`, { method: 'DELETE' });
      const nonAdminDelete = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie('user'),
      });
      assert.equal(unauthenticated.response.status, 401);
      assert.equal(unauthenticated.body.error.code, 'AUTH_REQUIRED');
      assert.equal(nonAdmin.response.status, 403);
      assert.equal(nonAdmin.body.error.code, 'ADMIN_REQUIRED');
      assert.equal(unauthenticatedStats.response.status, 401);
      assert.equal(nonAdminStats.response.status, 403);
      assert.equal(unauthenticatedPatch.response.status, 401);
      assert.equal(nonAdminPatch.response.status, 403);
      assert.equal(unauthenticatedDelete.response.status, 401);
      assert.equal(unauthenticatedDelete.body.error.code, 'AUTH_REQUIRED');
      assert.equal(nonAdminDelete.response.status, 403);
      assert.equal(nonAdminDelete.body.error.code, 'ADMIN_REQUIRED');
      assert.deepEqual(deleteCalls, []);
    });

    await t.test('DELETE requires a trusted Origin or Referer', async () => {
      const missingOrigin = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie(),
      });
      assert.equal(missingOrigin.response.status, 403);
      assert.equal(missingOrigin.body.error.code, 'CSRF_REJECTED');

      const untrustedOrigin = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie(),
        headers: { Origin: 'https://untrusted.example.test' },
      });
      assert.equal(untrustedOrigin.response.status, 403);
      assert.equal(untrustedOrigin.body.error.code, 'CSRF_REJECTED');
      assert.deepEqual(deleteCalls, []);
    });

    await t.test('admin can list messages with validated pagination and safe fields', async () => {
      const result = await request('/api/admin/messages?page=2&limit=2', { cookie: accessCookie() });
      assert.equal(result.response.status, 200);
      assert.equal(findSkip, 2);
      assert.equal(findLimit, 2);
      assert.deepEqual(findSort, { createdAt: -1, _id: -1 });
      assert.equal(projection.includes('__v'), false);
      assert.deepEqual(result.body.data.pagination, { page: 2, limit: 2, total: 10, totalPages: 5 });
      assert.deepEqual(result.body.data.messages[0], {
        id: messageId,
        name: 'Ada Lovelace',
        email: 'ada@example.test',
        subject: 'Project inquiry',
        message: 'Please share more details.',
        isRead: false,
        createdAt: createdAt.toISOString(),
      });
      assert.equal(JSON.stringify(result.body).includes('__v'), false);
    });

    await t.test('applies the isRead filter and rejects invalid pagination/filter values', async () => {
      const filtered = await request('/api/admin/messages?page=1&limit=10&isRead=false', {
        cookie: accessCookie(),
      });
      assert.equal(filtered.response.status, 200);
      assert.deepEqual(findFilter, { isRead: false });
      assert.deepEqual(countFilters.at(-1), { isRead: false });

      for (const path of [
        '/api/admin/messages?page=0',
        '/api/admin/messages?page=1.5',
        '/api/admin/messages?limit=101',
        '/api/admin/messages?isRead=maybe',
        '/api/admin/messages?isRead=true&isRead=false',
      ]) {
        const invalid = await request(path, { cookie: accessCookie() });
        assert.equal(invalid.response.status, 400);
        assert.equal(invalid.body.error.code, 'INVALID_QUERY');
      }
    });

    await t.test('returns total, unread, and read counts', async () => {
      countFilters = [];
      const result = await request('/api/admin/messages/stats', { cookie: accessCookie() });
      assert.equal(result.response.status, 200);
      assert.deepEqual(result.body.data, { total: 10, unread: 3, read: 7 });
      assert.deepEqual(countFilters, [{}, { isRead: false }, { isRead: true }]);
    });

    await t.test('marks messages read or unread using only the explicit boolean field', async () => {
      updateResult = { ...messageDocument, isRead: true };
      const result = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH',
        cookie: accessCookie(),
        headers: { Origin: 'http://localhost:3000' },
        body: { isRead: true },
      });
      assert.equal(result.response.status, 200);
      assert.equal(updatedId, messageId);
      assert.deepEqual(updateOperation, { $set: { isRead: true } });
      assert.deepEqual(updateOptions, { returnDocument: 'after', runValidators: true });
      assert.equal(result.body.data.message.isRead, true);

      updateResult = { ...messageDocument, isRead: false };
      const unread = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH',
        cookie: accessCookie(),
        headers: { Origin: 'http://localhost:3000' },
        body: { isRead: false },
      });
      assert.equal(unread.body.data.message.isRead, false);
    });

    await t.test('PATCH rejects missing or untrusted Origin and Referer and accepts configured origin', async () => {
      const missingOrigin = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie(), body: { isRead: true },
      });
      assert.equal(missingOrigin.response.status, 403);
      assert.equal(missingOrigin.body.error.code, 'CSRF_REJECTED');

      const untrustedOrigin = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie(),
        headers: { Origin: 'https://untrusted.example.test' }, body: { isRead: true },
      });
      assert.equal(untrustedOrigin.response.status, 403);
      assert.equal(untrustedOrigin.body.error.code, 'CSRF_REJECTED');

      const untrustedReferer = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie(),
        headers: { Referer: 'https://untrusted.example.test/admin/messages' }, body: { isRead: true },
      });
      assert.equal(untrustedReferer.response.status, 403);
      assert.equal(untrustedReferer.body.error.code, 'CSRF_REJECTED');

      updateResult = { ...messageDocument, isRead: true };
      const trusted = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie(),
        headers: { Origin: 'http://localhost:3000' }, body: { isRead: true },
      });
      assert.equal(trusted.response.status, 200);
      assert.equal(trusted.body.data.message.isRead, true);
    });

    await t.test('rejects invalid IDs and arbitrary or non-boolean update bodies', async () => {
      const invalidId = await request('/api/admin/messages/not-an-id/read', {
        method: 'PATCH', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' }, body: { isRead: true },
      });
      assert.equal(invalidId.response.status, 400);
      assert.equal(invalidId.body.error.code, 'INVALID_MESSAGE_ID');

      for (const body of [{}, { isRead: 'true' }, { isRead: true, subject: 'changed' }, []]) {
        const invalidBody = await request(`/api/admin/messages/${messageId}/read`, {
          method: 'PATCH', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' }, body,
        });
        assert.equal(invalidBody.response.status, 400);
        assert.equal(invalidBody.body.error.code, 'INVALID_MESSAGE_UPDATE');
      }
    });

    await t.test('returns 404 when a message no longer exists', async () => {
      updateResult = null;
      const result = await request(`/api/admin/messages/${messageId}/read`, {
        method: 'PATCH', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' }, body: { isRead: true },
      });
      assert.equal(result.response.status, 404);
      assert.equal(result.body.error.code, 'MESSAGE_NOT_FOUND');
    });

    await t.test('DELETE rejects malformed ObjectIds before querying', async () => {
      deleteCalls = [];
      const result = await request('/api/admin/messages/not-an-id', {
        method: 'DELETE', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' },
      });
      assert.equal(result.response.status, 400);
      assert.equal(result.body.error.code, 'INVALID_MESSAGE_ID');
      assert.deepEqual(deleteCalls, []);
    });

    await t.test('DELETE returns 404 for a valid ObjectId that does not exist', async () => {
      deleteCalls = [];
      deleteRecords = [];
      const result = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' },
      });
      assert.equal(result.response.status, 404);
      assert.equal(result.body.error.code, 'MESSAGE_NOT_FOUND');
      assert.deepEqual(deleteCalls, [messageId]);
    });

    await t.test('DELETE removes only the requested message and returns a safe success response', async () => {
      const otherMessageId = '507f1f77bcf86cd799439013';
      deleteCalls = [];
      deleteRecords = [{ _id: messageId }, { _id: otherMessageId }];
      deleteProjection = '';

      const result = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' },
      });

      assert.equal(result.response.status, 200);
      assert.deepEqual(result.body, { success: true, data: { id: messageId } });
      assert.deepEqual(deleteCalls, [messageId]);
      assert.equal(deleteProjection, '_id');
      assert.deepEqual(deleteRecords.map((record) => String(record._id)), [otherMessageId]);
    });

    await t.test('DELETE hides database failures behind the generic API error response', async () => {
      deleteFailure = true;
      const result = await request(`/api/admin/messages/${messageId}`, {
        method: 'DELETE', cookie: accessCookie(), headers: { Origin: 'http://localhost:3000' },
      });
      deleteFailure = false;
      assert.equal(result.response.status, 500);
      assert.equal(result.body.error.code, 'INTERNAL_ERROR');
      assert.equal(JSON.stringify(result.body).includes('sensitive database detail'), false);
    });

    await t.test('hides database failures behind the generic API error response', async () => {
      Message.find = () => {
        throw new Error('sensitive database detail');
      };
      const result = await request('/api/admin/messages', { cookie: accessCookie() });
      assert.equal(result.response.status, 500);
      assert.equal(result.body.error.code, 'INTERNAL_ERROR');
      assert.equal(JSON.stringify(result.body).includes('sensitive database detail'), false);
    });
  } finally {
    Message.find = originalMethods.find;
    Message.countDocuments = originalMethods.countDocuments;
    Message.findByIdAndUpdate = originalMethods.findByIdAndUpdate;
    Message.findByIdAndDelete = originalMethods.findByIdAndDelete;
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
