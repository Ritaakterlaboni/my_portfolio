import ApiError from '../utils/ApiError.js';
import { getAllowedOrigins, getRequestOrigin } from '../config/origins.js';

export default function csrfProtection(request, _response, next) {
  try {
    const allowedOrigins = getAllowedOrigins();
    const originHeader = request.get('origin');
    const refererHeader = request.get('referer');
    const origin = originHeader ? getRequestOrigin(originHeader) : null;
    const refererOrigin = refererHeader ? getRequestOrigin(refererHeader) : null;
    const requestOrigin = origin ?? refererOrigin;

    if (
      !requestOrigin ||
      !allowedOrigins.has(requestOrigin) ||
      (originHeader && !origin) ||
      (refererHeader && !refererOrigin) ||
      (origin && refererOrigin && origin !== refererOrigin)
    ) {
      next(new ApiError(403, 'CSRF_REJECTED', 'Request origin is not allowed.'));
      return;
    }

    next();
  } catch {
    next(new ApiError(403, 'CSRF_REJECTED', 'Request origin is not allowed.'));
  }
}
