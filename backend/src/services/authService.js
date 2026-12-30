import bcrypt from 'bcrypt';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import {
  createAccessToken,
  createRefreshToken,
  getRefreshExpiry,
  hashRefreshToken,
  hashesMatch,
  verifyRefreshToken,
} from '../utils/authTokens.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateCredentials(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw new ApiError(400, 'INVALID_INPUT', 'Email and password are required.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (
    normalizedEmail.length > 254 ||
    !EMAIL_PATTERN.test(normalizedEmail) ||
    !password ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new ApiError(400, 'INVALID_INPUT', 'Email or password format is invalid.');
  }
  return normalizedEmail;
}

export function toAdminDto(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function tokenPairFor(user, refreshToken, sessionId) {
  return {
    accessToken: createAccessToken(user),
    refreshToken,
    sessionId,
    expiresAt: getRefreshExpiry(),
  };
}

export async function login(email, password) {
  const normalizedEmail = validateCredentials(email, password);
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user || user.role !== 'admin' || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }

  const { token: refreshToken, sessionId } = createRefreshToken(user);
  const tokens = tokenPairFor(user, refreshToken, sessionId);
  const refreshSession = {
    sessionId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: tokens.expiresAt,
    createdAt: new Date(),
  };

  await User.updateOne(
    { _id: user._id, role: 'admin' },
    { $pull: { refreshSessions: { expiresAt: { $lte: new Date() } } } }
  );
  const sessionUpdate = await User.updateOne(
    { _id: user._id, role: 'admin' },
    { $push: { refreshSessions: { $each: [refreshSession], $slice: -10 } } }
  );
  if (sessionUpdate.matchedCount !== 1) {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.');
  }

  return { user, tokens };
}

export async function refresh(refreshToken) {
  if (!refreshToken) {
    throw new ApiError(401, 'REFRESH_TOKEN_REQUIRED', 'Refresh authentication is required.');
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    const code = error?.name === 'TokenExpiredError' ? 'REFRESH_TOKEN_EXPIRED' : 'REFRESH_TOKEN_INVALID';
    throw new ApiError(401, code, 'Refresh authentication is invalid or expired.');
  }

  const user = await User.findOne({ _id: payload.sub, role: 'admin' }).select('+refreshSessions');
  if (!user) {
    throw new ApiError(401, 'REFRESH_TOKEN_REVOKED', 'Refresh authentication is no longer active.');
  }

  const session = user.refreshSessions.find((candidate) => candidate.sessionId === payload.sid);
  if (!session) {
    throw new ApiError(401, 'REFRESH_TOKEN_REVOKED', 'Refresh authentication is no longer active.');
  }

  const presentedHash = hashRefreshToken(refreshToken);
  if (!hashesMatch(session.tokenHash, presentedHash)) {
    await User.updateOne({ _id: user._id }, { $pull: { refreshSessions: { sessionId: payload.sid } } });
    throw new ApiError(401, 'REFRESH_TOKEN_REUSED', 'Refresh authentication is no longer active.');
  }
  if (session.expiresAt <= new Date()) {
    await User.updateOne({ _id: user._id }, { $pull: { refreshSessions: { sessionId: payload.sid } } });
    throw new ApiError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh authentication is invalid or expired.');
  }

  const { token: rotatedToken } = createRefreshToken(user, payload.sid);
  const tokens = tokenPairFor(user, rotatedToken, payload.sid);
  const rotation = await User.updateOne(
    {
      _id: user._id,
      refreshSessions: {
        $elemMatch: {
          sessionId: payload.sid,
          tokenHash: session.tokenHash,
          expiresAt: { $gt: new Date() },
        },
      },
    },
    {
      $set: {
        'refreshSessions.$.tokenHash': hashRefreshToken(rotatedToken),
        'refreshSessions.$.expiresAt': tokens.expiresAt,
      },
    }
  );

  if (rotation.modifiedCount !== 1) {
    await User.updateOne({ _id: user._id }, { $pull: { refreshSessions: { sessionId: payload.sid } } });
    throw new ApiError(401, 'REFRESH_TOKEN_REUSED', 'Refresh authentication is no longer active.');
  }

  return { user, tokens };
}

export async function revokeRefreshToken(refreshToken) {
  if (!refreshToken) return;
  try {
    const payload = verifyRefreshToken(refreshToken, { allowExpired: true });
    await User.updateOne(
      { _id: payload.sub, role: 'admin' },
      { $pull: { refreshSessions: { sessionId: payload.sid } } }
    );
  } catch {
    // Invalid tokens are still cleared from the browser by the controller.
  }
}
