const { z } = require('zod');

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid MongoDB ObjectId');

const idParamSchema = z.object({
  id: objectIdSchema,
});

const userIdParamSchema = z.object({
  userId: objectIdSchema,
});

module.exports = {
  objectIdSchema,
  idParamSchema,
  userIdParamSchema,
};
