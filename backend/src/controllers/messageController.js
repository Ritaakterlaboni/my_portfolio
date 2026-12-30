import ApiError from '../utils/ApiError.js';
import Message from '../models/Message.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELD_LIMITS = {
  name: 100,
  email: 254,
  subject: 150,
  message: 5000,
};
const ALLOWED_FIELDS = new Set(Object.keys(FIELD_LIMITS));

function characterCount(value) {
  return [...value].length;
}

function validateMessageInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'INVALID_MESSAGE', 'Request body must be a JSON object.');
  }

  const unexpectedField = Object.keys(input).find((field) => !ALLOWED_FIELDS.has(field));
  if (unexpectedField) {
    throw new ApiError(400, 'INVALID_MESSAGE', 'Request contains an unsupported field.');
  }

  const value = {};
  for (const field of ALLOWED_FIELDS) {
    if (typeof input[field] !== 'string') {
      throw new ApiError(400, 'INVALID_MESSAGE', `${field} must be a string.`);
    }
    value[field] = input[field].trim();
    if (!value[field]) {
      throw new ApiError(400, 'INVALID_MESSAGE', `${field} is required.`);
    }
    if (characterCount(value[field]) > FIELD_LIMITS[field]) {
      throw new ApiError(400, 'INVALID_MESSAGE', `${field} exceeds its maximum length.`);
    }
  }

  value.email = value.email.toLowerCase();
  if (!EMAIL_PATTERN.test(value.email)) {
    throw new ApiError(400, 'INVALID_MESSAGE', 'Email address is invalid.');
  }

  return value;
}

export async function createMessage(request, response) {
  const messageFields = validateMessageInput(request.body);
  await Message.create(messageFields);

  response.status(201).json({
    success: true,
    message: 'Message received successfully.',
  });
}

export { validateMessageInput };
