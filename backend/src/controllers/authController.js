import ApiError from '../utils/ApiError.js';
import {
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  setAuthCookies,
} from '../config/cookies.js';
import { login, refresh, revokeRefreshToken, toAdminDto } from '../services/authService.js';
import User from '../models/User.js';

export async function loginController(request, response) {
  const { email, password } = request.body ?? {};
  const result = await login(email, password);
  setAuthCookies(response, result.tokens);
  response.status(200).json({
    success: true,
    message: 'Authenticated successfully.',
    data: { admin: toAdminDto(result.user) },
  });
}

export async function logoutController(request, response) {
  await revokeRefreshToken(request.cookies?.[REFRESH_COOKIE_NAME]);
  clearAuthCookies(response);
  response.status(200).json({ success: true, message: 'Logged out successfully.' });
}

const TERMINAL_REFRESH_ERROR_CODES = new Set([
  'REFRESH_TOKEN_REUSED',
  'REFRESH_TOKEN_REVOKED',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_INVALID',
]);

export async function refreshController(request, response, next) {
  try {
    const result = await refresh(request.cookies?.[REFRESH_COOKIE_NAME]);
    setAuthCookies(response, result.tokens);
    response.status(200).json({
      success: true,
      message: 'Authentication refreshed successfully.',
      data: { admin: toAdminDto(result.user) },
    });
  } catch (error) {
    if (TERMINAL_REFRESH_ERROR_CODES.has(error?.code)) clearAuthCookies(response);
    next(error);
  }
}

export async function meController(request, response) {
  if (!request.auth?.sub) {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.');
  }
  const user = await User.findOne({ _id: request.auth.sub, role: 'admin' });
  if (!user) {
    throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.');
  }
  response.status(200).json({ success: true, data: { admin: toAdminDto(user) } });
}
