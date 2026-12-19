const { HTTP_STATUS, ERROR_CODES } = require('./constants');

/**
 * Sends a consistent JSON success envelope:
 * { success: true, data, meta? }
 */
function sendSuccess(res, { statusCode = HTTP_STATUS.OK, data = null, meta } = {}) {
  const payload = {
    success: true,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Sends a consistent JSON error envelope:
 * { success: false, error: { code, message, details?, stack? } }
 */
function sendError(
  res,
  {
    statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code = ERROR_CODES.INTERNAL_ERROR,
    message = 'Internal server error',
    details,
    stack,
  } = {}
) {
  const errorPayload = {
    code,
    message,
  };

  if (details !== undefined) {
    errorPayload.details = details;
  }

  if (stack !== undefined) {
    errorPayload.stack = stack;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorPayload,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
