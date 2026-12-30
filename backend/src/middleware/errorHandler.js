import ApiError from '../utils/ApiError.js';

export function notFoundHandler(_request, response) {
  response.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested endpoint was not found.' },
  });
}

export function errorHandler(error, _request, response, _next) {
  if (response.headersSent) return;

  if (error instanceof ApiError) {
    response.status(error.status).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }

  if (error?.type === 'entity.parse.failed') {
    response.status(400).json({
      success: false,
      error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' },
    });
    return;
  }

  if (error?.type === 'entity.too.large') {
    response.status(413).json({
      success: false,
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' },
    });
    return;
  }

  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    response.status(400).json({
      success: false,
      error: { code: 'INVALID_REQUEST', message: 'Request data is invalid.' },
    });
    return;
  }

  console.error('Unhandled API error.');
  response.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
  });
}
