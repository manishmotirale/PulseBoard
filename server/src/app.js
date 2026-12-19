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

// Connect the post-check incident state machine hook for both manual and scheduled checks
monitorService.registerPostCheckHook((ctx) => incidentService.evaluateCheckOutcome(ctx));

const app = express();

// Trust first reverse-proxy hop when deployed behind Nginx / cloud load balancers
app.set('trust proxy', 1);

// Security headers & CORS allow-list
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      const isAllowed =
        !origin ||
        env.corsOrigins.includes(origin) ||
        (env.nodeEnv === 'development' && DEV_LOOPBACK_ORIGIN_REGEX.test(origin));

      if (isAllowed) {
        return callback(null, true);
      }

      return callback(
        new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          ERROR_CODES.CORS_NOT_ALLOWED,
          `Origin ${origin} is not allowed by CORS`
        )
      );
    },
    credentials: true,
  })
);

// Structured request logging & body parsing
app.use(httpLogger);
app.use(express.json({ limit: '100kb' }));

// Friendly API root & silent favicon response when visiting :5000 directly in a browser
app.get('/', (_req, res) =>
  sendSuccess(res, {
    data: {
      service: 'PulseBoard API',
      status: 'ok',
      healthEndpoint: '/api/health',
    },
  })
);
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// API rate limiter & REST routes
app.use('/api', apiLimiter, apiRoutes);

// 404 & central error handling pipeline
app.use(notFound);
app.use(errorHandler);

module.exports = app;
