import assert from 'node:assert/strict';
import { test } from 'node:test';
import Message from '../models/Message.js';
import { getAuthRateLimitKey } from '../middleware/authRateLimiters.js';
import {
  CONTACT_SUBMISSION_LIMIT,
  contactRateLimiter,
} from '../middleware/messageRateLimiter.js';

process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = 'http://localhost:3000';

const app = (await import('../app.js')).default;
const validInput = {
  name: '  Ada Lovelace  ',
  email: '  ADA@example.test  ',
  subject: '  Portfolio question  ',
  message: '  Hello from a visitor.  ',
};

let server;
let serverOrigin;
let testSocketAddress;

function resetContactLimit() {
  if (!testSocketAddress) return;
  const key = getAuthRateLimitKey({ socket: { remoteAddress: testSocketAddress } }, 'test');
  contactRateLimiter.resetKey(key);
}

async function postMessage(body, { resetLimit = true } = {}) {
  if (resetLimit) resetContactLimit();
  const response = await fetch(`${serverOrigin}/api/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

test('public contact message API validates, limits, and safely handles submissions', async (t) => {
  const originalCreate = Message.create;
  let createdFields;
  let createdDocument;
  Message.create = async (fields) => {
    createdFields = fields;
    createdDocument = new Message(fields);
    await createdDocument.validate();
    return createdDocument;
  };

  try {
    await new Promise((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    serverOrigin = `http://127.0.0.1:${server.address().port}`;
    server.on('connection', (socket) => { testSocketAddress = socket.remoteAddress; });
    await fetch(`${serverOrigin}/api/health`);

    await t.test('valid unauthenticated submission returns 201 and passes only normalized fields to Mongoose', async () => {
      const result = await postMessage(validInput);
      assert.equal(result.response.status, 201);
      assert.deepEqual(result.body, {
        success: true,
        message: 'Message received successfully.',
      });
      assert.deepEqual(createdFields, {
        name: 'Ada Lovelace',
        email: 'ada@example.test',
        subject: 'Portfolio question',
        message: 'Hello from a visitor.',
      });
      assert.equal(createdDocument.isRead, false);
      assert.ok(createdDocument.createdAt instanceof Date);
      assert.equal(JSON.stringify(result.body).includes('ada@example.test'), false);
    });

    await t.test('rejects each missing field', async () => {
      for (const field of ['name', 'email', 'subject', 'message']) {
        const input = { ...validInput };
        delete input[field];
        const { response, body } = await postMessage(input);
        assert.equal(response.status, 400, `${field} should be required`);
        assert.equal(body.error.code, 'INVALID_MESSAGE');
      }
    });

    await t.test('rejects empty and whitespace-only fields', async () => {
      for (const field of ['name', 'email', 'subject', 'message']) {
        const { response, body } = await postMessage({ ...validInput, [field]: '   \n\t  ' });
        assert.equal(response.status, 400, `${field} should not be empty`);
        assert.equal(body.error.code, 'INVALID_MESSAGE');
      }
    });

    await t.test('rejects invalid email addresses', async () => {
      for (const email of ['invalid', 'user@host', 'user@@example.test']) {
        const { response, body } = await postMessage({ ...validInput, email });
        assert.equal(response.status, 400);
        assert.equal(body.error.code, 'INVALID_MESSAGE');
      }
    });

    await t.test('accepts maximum field lengths', async () => {
      const atLimits = {
        name: 'n'.repeat(100),
        email: `${'a'.repeat(249)}@x.co`,
        subject: 's'.repeat(150),
        message: 'm'.repeat(5000),
      };
      const { response } = await postMessage(atLimits);
      assert.equal(response.status, 201);
      assert.equal(createdFields.name.length, 100);
      assert.equal(createdFields.email.length, 254);
      assert.equal(createdFields.subject.length, 150);
      assert.equal(createdFields.message.length, 5000);
    });

    await t.test('rejects every field above its maximum length', async () => {
      const overLimits = [
        ['name', 'n'.repeat(101)],
        ['email', `${'a'.repeat(250)}@x.co`],
        ['subject', 's'.repeat(151)],
        ['message', 'm'.repeat(5001)],
      ];
      for (const [field, value] of overLimits) {
        const { response, body } = await postMessage({ ...validInput, [field]: value });
        assert.equal(response.status, 400, `${field} should exceed the limit`);
        assert.equal(body.error.code, 'INVALID_MESSAGE');
      }
    });

    await t.test('rejects client-controlled and other unexpected fields', async () => {
      for (const extra of [
        { isRead: true },
        { createdAt: '2024-01-01T00:00:00.000Z' },
        { role: 'admin' },
      ]) {
        const { response, body } = await postMessage({ ...validInput, ...extra });
        assert.equal(response.status, 400);
        assert.equal(body.error.code, 'INVALID_MESSAGE');
      }
    });

    await t.test('rejects non-string values for every field', async () => {
      const invalidValues = [null, 42, [], {}];
      for (const field of ['name', 'email', 'subject', 'message']) {
        for (const value of invalidValues) {
          const { response, body } = await postMessage({ ...validInput, [field]: value });
          assert.equal(response.status, 400, `${field} should reject ${typeof value}`);
          assert.equal(body.error.code, 'INVALID_MESSAGE');
        }
      }
    });

    await t.test('rejects a request body larger than the configured parser limit', async () => {
      const response = await fetch(`${serverOrigin}/api/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...validInput, message: 'x'.repeat(81 * 1024) }),
      });
      const body = await response.json();
      assert.equal(response.status, 413);
      assert.equal(body.error.code, 'PAYLOAD_TOO_LARGE');
    });

    await t.test('returns a safe generic response for database failures', async () => {
      Message.create = async () => {
        throw new Error('sensitive database detail');
      };
      try {
        const { response, body } = await postMessage(validInput);
        assert.equal(response.status, 500);
        assert.equal(body.error.code, 'INTERNAL_ERROR');
        assert.equal(JSON.stringify(body).includes('sensitive database detail'), false);
        assert.equal(JSON.stringify(body).includes(validInput.email.trim()), false);
      } finally {
        Message.create = async (fields) => {
          createdFields = fields;
          createdDocument = new Message(fields);
          await createdDocument.validate();
          return createdDocument;
        };
      }
    });

    await t.test('limits each client to five submissions per 15 minutes', async () => {
      resetContactLimit();
      try {
        for (let attempt = 0; attempt < CONTACT_SUBMISSION_LIMIT; attempt += 1) {
          const { response } = await postMessage({}, { resetLimit: false });
          assert.equal(response.status, 400);
        }
        const limited = await postMessage({}, { resetLimit: false });
        assert.equal(limited.response.status, 429);
        assert.equal(limited.body.error.code, 'CONTACT_RATE_LIMITED');
      } finally {
        resetContactLimit();
      }
    });
  } finally {
    Message.create = originalCreate;
    resetContactLimit();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = undefined;
    }
  }
});
