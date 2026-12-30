import ApiError from '../utils/ApiError.js';
import { ACCESS_COOKIE_NAME } from '../config/cookies.js';
import { verifyAccessToken } from '../utils/authTokens.js';

export default function authenticateAccessToken(request, _response, next) {
  const token = request.cookies?.[ACCESS_COOKIE_NAME];
  if (!token) {
    next(new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.'));
    return;
  }

  try {
    request.auth = verifyAccessToken(token);
    next();
  } catch (error) {
    const code = error?.name === 'TokenExpiredError' ? 'ACCESS_TOKEN_EXPIRED' : 'ACCESS_TOKEN_INVALID';
    next(new ApiError(401, code, 'Authentication is invalid or expired.'));
  }
}
