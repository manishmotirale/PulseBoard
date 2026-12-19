const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');
const { sendError } = require('../utils/response');
const { HTTP_STATUS, ERROR_CODES } = require('../utils/constants');

/**
 * Central Express error-handling middleware.
 * Maps domain, validation, database, and JWT errors to a consistent JSON envelope.
 */
function errorHandler(err, req, res, _next) {
  // 1. Operational ApiError thrown intentionally by services/middleware
  if (err instanceof ApiError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  // 2. Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
      message: 'Malformed JSON in request body',
    });
  }

  // 3. Zod request body/query schema validation error -> 422
  if (err instanceof ZodError || err?.name === 'ZodError') {
    const details = (err.issues || []).map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));

    return sendError(res, {
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Validation failed',
      details,
    });
  }

  // 4. Mongoose schema ValidationError -> 422
  if (err?.name === 'ValidationError' && err?.errors) {
    const details = Object.values(err.errors).map((fieldErr) => ({
      field: fieldErr.path,
      message: fieldErr.message,
    }));

    return sendError(res, {
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Database validation failed',
      details,
    });
  }

  // 5. Mongoose CastError (invalid ObjectId or scalar cast) -> 400
  if (err?.name === 'CastError') {
    return sendError(res, {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
      message: `Invalid value for ${err.path}`,
    });
  }

  // 6. MongoDB duplicate key error (E11000) -> 409
  if (err?.code === 11000) {
    const duplicateField = Object.keys(err.keyValue || err.keyPattern || {})[0] || 'resource';
    return sendError(res, {
      statusCode: HTTP_STATUS.CONFLICT,
      code: ERROR_CODES.CONFLICT,
      message: `A record with that ${duplicateField} already exists`,
    });
  }

  // 7. JWT errors -> 401
  if (err?.name === 'TokenExpiredError') {
    return sendError(res, {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.TOKEN_EXPIRED,
      message: 'Access token has expired',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'NotBeforeError') {
    return sendError(res, {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
      message: 'Invalid access token',
    });
  }

  // 8. Unknown / unexpected runtime error -> generic 500 (stack only in development)
  logger.error(
    {
      err,
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled server error'
  );

  return sendError(res, {
    statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code: ERROR_CODES.INTERNAL_ERROR,
    message: 'An unexpected internal error occurred',
    stack: env.nodeEnv === 'development' ? err?.stack : undefined,
  });
}

module.exports = errorHandler;
