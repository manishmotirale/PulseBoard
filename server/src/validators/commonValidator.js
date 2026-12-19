const { z } = require('zod');
const { PAGINATION_DEFAULTS } = require('../utils/constants');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid MongoDB ObjectId');

const idParamSchema = z.object({
  id: objectIdSchema,
});

const userIdParamSchema = z.object({
  userId: objectIdSchema,
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.MAX_LIMIT)
    .default(PAGINATION_DEFAULTS.LIMIT),
});

module.exports = {
  objectIdRegex,
  objectIdSchema,
  idParamSchema,
  userIdParamSchema,
  paginationQuerySchema,
};
