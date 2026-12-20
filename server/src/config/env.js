const path = require('node:path');
const dotenv = require('dotenv');
const { z } = require('zod');

// Load server/.env regardless of whether the process started in root or server/
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Parses boolean strings safely ('true'/'1' -> true, 'false'/'0' -> false).
 * Avoids z.coerce.boolean() where Boolean('false') evaluates to true.
 */
const booleanString = (defaultValue) =>
  z
    .preprocess(
      (val) => {
        if (val === undefined || val === '') return undefined;
        if (typeof val === 'boolean') return val ? 'true' : 'false';
        return String(val).trim().toLowerCase();
      },
      z.enum(['true', 'false', '1', '0']).optional()
    )
    .transform((val) => {
      if (val === undefined) return defaultValue;
      return val === 'true' || val === '1';
    });

const optionalWebhookUrl = z
  .preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().url('ALERT_WEBHOOK_URL must be a valid URL').optional()
  )
  .refine(
    (val) => !val || val.startsWith('http://') || val.startsWith('https://'),
    'ALERT_WEBHOOK_URL must start with http:// or https://'
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((val) =>
      val
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  FAILURE_THRESHOLD: z.coerce.number().int().min(1).max(20).default(3),
  RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  SCHEDULER_ENABLED: booleanString(true),
  SCHEDULER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(10),
  ALLOW_PRIVATE_TARGETS: booleanString(false),
  SERVE_STATIC_CLIENT: booleanString(false),
  ALERT_WEBHOOK_URL: optionalWebhookUrl,
  RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
});

/**
 * Validates raw environment variables and returns a frozen typed config object.
 * Fails fast with a clear diagnostic message if any variable is missing or invalid.
 *
 * @param {NodeJS.ProcessEnv} [rawEnv=process.env]
 */
function parseEnv(rawEnv = process.env) {
  const isTest = rawEnv.NODE_ENV === 'test';

  const input = {
    ...rawEnv,
    ...(rawEnv.VERCEL && !rawEnv.NODE_ENV ? { NODE_ENV: 'production' } : {}),
    ...(isTest
      ? {
          MONGODB_URI: rawEnv.MONGODB_URI || 'mongodb://127.0.0.1:27017/pulseboard_test',
          JWT_SECRET: rawEnv.JWT_SECRET || 'test-only-jwt-secret-key-at-least-16-chars',
          ALLOW_PRIVATE_TARGETS: rawEnv.ALLOW_PRIVATE_TARGETS ?? 'true',
          SCHEDULER_ENABLED: rawEnv.SCHEDULER_ENABLED ?? 'false',
          LOG_LEVEL: rawEnv.LOG_LEVEL || 'silent',
        }
      : {}),
  };

  const parsed = envSchema.safeParse(input);

  if (!parsed.success) {
    const formattedIssues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(
      `Invalid server environment configuration:\n${formattedIssues}\n` +
        'Check server/.env against server/.env.example.'
    );
  }

  const data = parsed.data;

  return Object.freeze({
    nodeEnv: data.NODE_ENV,
    isProduction: data.NODE_ENV === 'production',
    isTest: data.NODE_ENV === 'test',
    port: data.PORT,
    mongodbUri: data.MONGODB_URI,
    jwtSecret: data.JWT_SECRET,
    jwtExpiresIn: data.JWT_EXPIRES_IN,
    corsOrigins: data.CORS_ORIGINS,
    failureThreshold: data.FAILURE_THRESHOLD,
    retentionDays: data.RETENTION_DAYS,
    schedulerEnabled: data.SCHEDULER_ENABLED,
    schedulerConcurrency: data.SCHEDULER_CONCURRENCY,
    allowPrivateTargets: data.ALLOW_PRIVATE_TARGETS,
    serveStaticClient: data.SERVE_STATIC_CLIENT,
    alertWebhookUrl: data.ALERT_WEBHOOK_URL,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: data.RATE_LIMIT_MAX,
    authRateLimitMax: data.AUTH_RATE_LIMIT_MAX,
    logLevel: data.LOG_LEVEL || (data.NODE_ENV === 'test' ? 'silent' : 'info'),
  });
}

const env = parseEnv(process.env);

module.exports = {
  env,
  parseEnv,
};
