import ApiError from '../utils/ApiError.js';

export default function requireAdmin(request, _response, next) {
  if (request.auth?.role !== 'admin') {
    next(new ApiError(403, 'ADMIN_REQUIRED', 'Administrator access is required.'));
    return;
  }
  next();
}
