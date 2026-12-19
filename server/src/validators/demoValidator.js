const { z } = require('zod');

const flakyDemoQuerySchema = z.object({
  mode: z.enum(['up', 'down', 'slow', 'random']).default('up'),
  delayMs: z.coerce.number().int().min(50).max(5000).default(700),
});

module.exports = {
  flakyDemoQuerySchema,
};
