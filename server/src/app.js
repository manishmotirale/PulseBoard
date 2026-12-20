const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { env } = require('./config/env');
const { httpLogger } = require('./utils/logger');
const ApiError = require('./utils/ApiError');
const { HTTP_STATUS, ERROR_CODES } = require('./utils/constants');
const { sendSuccess } = require('./utils/response');
const { apiLimiter } = require('./middleware/rateLimiters');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const monitorService = require('./services/monitorService');
const incidentService = require('./services/incidentService');
const apiRoutes = require('./routes');

const DEV_LOOPBACK_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const DEFAULT_CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

// Connect the post-check incident state machine hook for both manual and scheduled checks
monitorService.registerPostCheckHook((ctx) => incidentService.evaluateCheckOutcome(ctx));

/**
 * Checks whether an incoming `Origin` header matches the same host serving this request
 * (e.g., same-origin requests on Vercel production and preview deployments).
 *
 * @param {string|undefined} origin
 * @param {import('express').Request} req
 * @returns {boolean}
 */
function isSameOriginRequest(origin, req) {
  if (!origin) return true;
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (!rawHost) return false;
  const primaryHost = String(rawHost).split(',')[0].trim().toLowerCase();
  try {
    return new URL(origin).host.toLowerCase() === primaryHost;
  } catch {
    return false;
  }
}

/**
 * Builds the Express application pipeline without binding a network port.
 *
 * @param {{ serveStaticClient?: boolean, clientDistDir?: string }} [options]
 */
function createApp({
  serveStaticClient = env.serveStaticClient,
  clientDistDir = DEFAULT_CLIENT_DIST_DIR,
} = {}) {
  const expressApp = express();

  // Trust first reverse-proxy hop when deployed behind Vercel / cloud load balancers
  expressApp.set('trust proxy', 1);

  // Security headers & CORS allow-list (automatically permits same-origin Vercel requests)
  expressApp.use(helmet());
  expressApp.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      const isAllowed =
        !origin ||
        isSameOriginRequest(origin, req) ||
        env.corsOrigins.includes(origin) ||
        (env.nodeEnv === 'development' && DEV_LOOPBACK_ORIGIN_REGEX.test(origin));

      if (isAllowed) {
        return callback(null, { origin: true, credentials: true });
      }

      return callback(
        new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          ERROR_CODES.CORS_NOT_ALLOWED,
          `Origin ${origin} is not allowed by CORS`
        )
      );
    })
  );

  // Structured request logging & body parsing
  expressApp.use(httpLogger);
  expressApp.use(express.json({ limit: '100kb' }));

  // API rate limiter & REST routes
  expressApp.use('/api', apiLimiter, apiRoutes);

  const indexHtmlPath = path.join(clientDistDir, 'index.html');
  const canServeBuiltSpa = Boolean(serveStaticClient && fs.existsSync(indexHtmlPath));

  if (canServeBuiltSpa) {
    expressApp.use(
      '/assets',
      express.static(path.join(clientDistDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );
    expressApp.use(express.static(clientDistDir, { index: false }));

    expressApp.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      return res.sendFile(indexHtmlPath);
    });
  } else {
    // Friendly API root & silent favicon response when running as standalone REST API
    expressApp.get('/', (_req, res) =>
      sendSuccess(res, {
        data: {
          service: 'PulseBoard API',
          status: 'ok',
          healthEndpoint: '/api/health',
        },
      })
    );
    expressApp.get('/favicon.ico', (_req, res) => res.status(204).end());
  }

  // 404 & central error handling pipeline
  expressApp.use(notFound);
  expressApp.use(errorHandler);

  return expressApp;
}

const app = createApp();
app.createApp = createApp;

module.exports = app;
