const ApiError = require('../utils/ApiError');

/**
 * Reusable Zod validation middleware for request params, query, and body.
 * Replaces req.params, req.query, and req.body with sanitized/parsed output.
 *
 * - Invalid URL params return 400 BAD_REQUEST.
 * - Invalid query or body payloads forward ZodError to central errorHandler (422 VALIDATION_ERROR).
 *
 * @param {{ body?: import('zod').ZodSchema, query?: import('zod').ZodSchema, params?: import('zod').ZodSchema }} schemas
 * @returns {import('express').RequestHandler}
 */
function validate(schemas = {}) {
  return (req, _res, next) => {
    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        const details = parsedParams.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'params',
          message: issue.message,
        }));
        return next(ApiError.badRequest(details[0]?.message || 'Invalid URL parameter', details));
      }
      req.params = parsedParams.data;
    }

    if (schemas.query) {
      const parsedQuery = schemas.query.safeParse(req.query);
      if (!parsedQuery.success) {
        return next(parsedQuery.error);
      }
      req.query = parsedQuery.data;
    }

    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        return next(parsedBody.error);
      }
      req.body = parsedBody.data;
    }

    return next();
  };
}

module.exports = validate;
