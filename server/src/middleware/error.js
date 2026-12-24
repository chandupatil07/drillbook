import { AppError } from '../lib/errors.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));
}

// Express recognises error handlers by their four arguments.
export function errorHandler(err, req, res, _next) {
  let error = err;
  if (err.type === 'entity.parse.failed') error = new AppError(400, 'BAD_JSON', 'Request body is not valid JSON.');
  else if (err.type === 'entity.too.large') error = new AppError(413, 'TOO_LARGE', 'Request body is too large.');

  if (!(error instanceof AppError)) {
    req.log?.error({ err }, 'unexpected error');
    error = new AppError(500, 'INTERNAL', 'Something went wrong on our side.');
  }
  res.status(error.status).json({
    error: { code: error.code, message: error.message, details: error.details, requestId: req.id },
  });
}
