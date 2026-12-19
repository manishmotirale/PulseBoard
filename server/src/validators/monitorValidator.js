const { z } = require('zod');
const {
  MONITOR_METHODS,
  MONITOR_INTERVALS,
  MONITOR_STATUSES,
  CHECK_STATUSES,
  MONITOR_LIMITS,
  PAGINATION_DEFAULTS,
} = require('../utils/constants');

const tagSchema = z
  .string()
  .trim()
  .min(1, 'Tag cannot be empty')
  .max(
    MONITOR_LIMITS.MAX_TAG_LENGTH,
    `Tag cannot exceed ${MONITOR_LIMITS.MAX_TAG_LENGTH} characters`
  );

const tagsArraySchema = z
  .array(tagSchema)
  .max(MONITOR_LIMITS.MAX_TAGS, `A monitor can have at most ${MONITOR_LIMITS.MAX_TAGS} tags`)
  .transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]);

const intervalField = z.coerce
  .number({ invalid_type_error: 'Interval must be a number' })
  .int()
  .refine((val) => MONITOR_INTERVALS.includes(val), {
    message: `Interval must be one of: ${MONITOR_INTERVALS.join(', ')} minutes`,
  });

const createMonitorSchema = z.object({
  name: z
    .string({ required_error: 'Monitor name is required' })
    .trim()
    .min(2, 'Monitor name must be at least 2 characters')
    .max(100, 'Monitor name cannot exceed 100 characters'),
  url: z
    .string({ required_error: 'Target URL is required' })
    .trim()
    .url('Target URL must be a valid URL')
    .max(2048, 'Target URL cannot exceed 2048 characters'),
  method: z.enum(MONITOR_METHODS).default('GET'),
  intervalMinutes: intervalField.default(MONITOR_LIMITS.DEFAULT_INTERVAL_MINUTES),
  expectedStatus: z.coerce
    .number()
    .int()
    .min(100, 'Expected status code must be between 100 and 599')
    .max(599, 'Expected status code must be between 100 and 599')
    .default(MONITOR_LIMITS.DEFAULT_EXPECTED_STATUS),
  timeoutMs: z.coerce
    .number()
    .int()
    .min(
      MONITOR_LIMITS.MIN_TIMEOUT_MS,
      `Timeout must be at least ${MONITOR_LIMITS.MIN_TIMEOUT_MS}ms`
    )
    .max(MONITOR_LIMITS.MAX_TIMEOUT_MS, `Timeout cannot exceed ${MONITOR_LIMITS.MAX_TIMEOUT_MS}ms`)
    .default(MONITOR_LIMITS.DEFAULT_TIMEOUT_MS),
  tags: tagsArraySchema.default([]),
});

const updateMonitorSchema = z
  .object({
    name: createMonitorSchema.shape.name.optional(),
    url: createMonitorSchema.shape.url.optional(),
    method: z.enum(MONITOR_METHODS).optional(),
    intervalMinutes: intervalField.optional(),
    expectedStatus: z.coerce.number().int().min(100).max(599).optional(),
    timeoutMs: z.coerce
      .number()
      .int()
      .min(MONITOR_LIMITS.MIN_TIMEOUT_MS)
      .max(MONITOR_LIMITS.MAX_TIMEOUT_MS)
      .optional(),
    tags: tagsArraySchema.optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided to update',
  });

const listMonitorsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION_DEFAULTS.MAX_LIMIT)
    .default(PAGINATION_DEFAULTS.LIMIT),
  search: z.string().trim().max(100).optional(),
  status: z.enum(MONITOR_STATUSES).optional(),
  sort: z
    .enum(['createdAt_desc', 'createdAt_asc', 'name_asc', 'name_desc', 'status_asc'])
    .default('createdAt_desc'),
});

const listChecksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION_DEFAULTS.PAGE),
  limit: z.coerce.number().int().min(1).max(PAGINATION_DEFAULTS.MAX_LIMIT).default(20),
  status: z.enum(CHECK_STATUSES).optional(),
  range: z.enum(['24h', '7d', '30d']).optional(),
});

const monitorStatsQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('24h'),
});

const exportChecksQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('24h'),
  status: z.enum(CHECK_STATUSES).optional(),
});

module.exports = {
  createMonitorSchema,
  updateMonitorSchema,
  listMonitorsQuerySchema,
  listChecksQuerySchema,
  monitorStatsQuerySchema,
  exportChecksQuerySchema,
};
