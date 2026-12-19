const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');
const { sendError } = require('../utils/response');
const { HTTP_STATUS, ERROR_CODES } = require('../utils/constants');

/**
 * Factory for rate-limit middlewares returning our standard error envelope.
 */
function createRateLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest && process.env.ENABLE_RATE_LIMIT_IN_TESTS !== 'true',
    handler(_req, res) {
      return sendError(res, {
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        message,
      });
    },
  });
}

// General API limit: 100 requests per 15 minutes
const apiLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  message: 'Too many API requests from this IP, please try again later',
});

// Strict authentication limit: 10 requests per 15 minutes
const authLimiter = createRateLimiter({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  message: 'Too many authentication attempts, please try again in 15 minutes',
});

module.exports = {
  createRateLimiter,
  apiLimiter,
  authLimiter,
};
