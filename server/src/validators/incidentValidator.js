const { z } = require('zod');
const { INCIDENT_STATUSES, PAGINATION_DEFAULTS } = require('../utils/constants');
const { objectIdSchema } = require('./commonValidator');

const listIncidentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.MAX_LIMIT)
    .default(PAGINATION_DEFAULTS.LIMIT),
  status: z.enum(INCIDENT_STATUSES).optional(),
  monitorId: objectIdSchema.optional(),
});

const addIncidentNoteSchema = z.object({
  text: z
    .string({ required_error: 'Note text is required' })
    .trim()
    .min(1, 'Note text cannot be empty')
    .max(1000, 'Note text cannot exceed 1000 characters'),
});

module.exports = {
  listIncidentsQuerySchema,
  addIncidentNoteSchema,
};
