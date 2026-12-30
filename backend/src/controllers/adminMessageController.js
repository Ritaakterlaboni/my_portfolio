import mongoose from 'mongoose';
import ApiError from '../utils/ApiError.js';
import Message from '../models/Message.js';

const MESSAGE_FIELDS = 'name email subject message isRead createdAt';
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;

function parsePositiveInteger(value, field, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} is outside the supported range.`);
  }
  return parsed;
}

function parseMessageQuery(query) {
  const page = parsePositiveInteger(query.page, 'page', DEFAULT_PAGE, MAX_PAGE);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT, MAX_LIMIT);
  const filter = {};

  if (query.isRead !== undefined) {
    if (query.isRead !== 'true' && query.isRead !== 'false') {
      throw new ApiError(400, 'INVALID_QUERY', 'isRead must be true or false.');
    }
    filter.isRead = query.isRead === 'true';
  }

  return { page, limit, filter };
}

function toMessageDto(message) {
  return {
    id: String(message._id ?? message.id),
    name: message.name,
    email: message.email,
    subject: message.subject,
    message: message.message,
    isRead: message.isRead,
    createdAt: message.createdAt,
  };
}

function validateMessageId(id) {
  if (!/^[a-f\d]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_MESSAGE_ID', 'Message ID is invalid.');
  }
  return id;
}

export async function listAdminMessages(request, response) {
  const { page, limit, filter } = parseMessageQuery(request.query);
  const skip = (page - 1) * limit;
  const [messages, total] = await Promise.all([
    Message.find(filter)
      .select(MESSAGE_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Message.countDocuments(filter),
  ]);

  response.status(200).json({
    success: true,
    data: {
      messages: messages.map(toMessageDto),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
}

export async function getAdminMessageStats(_request, response) {
  const [total, unread, read] = await Promise.all([
    Message.countDocuments({}),
    Message.countDocuments({ isRead: false }),
    Message.countDocuments({ isRead: true }),
  ]);

  response.status(200).json({
    success: true,
    data: { total, unread, read },
  });
}

export async function updateAdminMessageReadState(request, response) {
  const id = validateMessageId(request.params.id);

  const body = request.body;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    typeof body.isRead !== 'boolean'
  ) {
    throw new ApiError(400, 'INVALID_MESSAGE_UPDATE', 'Request body must contain only a boolean isRead field.');
  }

  const message = await Message.findByIdAndUpdate(
    id,
    { $set: { isRead: body.isRead } },
    { returnDocument: 'after', runValidators: true }
  ).select(MESSAGE_FIELDS).lean();

  if (!message) {
    throw new ApiError(404, 'MESSAGE_NOT_FOUND', 'Message was not found.');
  }

  response.status(200).json({
    success: true,
    data: { message: toMessageDto(message) },
  });
}

export async function deleteAdminMessage(request, response) {
  const id = validateMessageId(request.params.id);
  const deletedMessage = await Message.findByIdAndDelete(id).select('_id').lean();

  if (!deletedMessage) {
    throw new ApiError(404, 'MESSAGE_NOT_FOUND', 'Message was not found.');
  }

  response.status(200).json({
    success: true,
    data: { id: String(deletedMessage._id) },
  });
}

export { parseMessageQuery, toMessageDto };
