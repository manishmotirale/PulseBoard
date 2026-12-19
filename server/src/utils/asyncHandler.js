/**
 * Wraps an async Express route/controller function and forwards any rejected
 * promise to Express's central errorHandler via next(err).
 *
 * @param {Function} fn
 * @returns {import('express').RequestHandler}
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
