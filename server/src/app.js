const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { env } = require('./config/env');
const { httpLogger } = require('./utils/logger');
const ApiError = require('./utils/ApiError');
const { HTTP_STATUS, ERROR_CODES } = require('./utils/constants');
const { apiLimiter } = require('./middleware/rateLimiters');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const apiRoutes = require('./routes');

const app = express();

// Trust first reverse-proxy hop when deployed behind Nginx / cloud load balancers
app.set('trust proxy', 1);

// Security headers & CORS allow-list
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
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

// API rate limiter & REST routes
app.use('/api', apiLimiter, apiRoutes);

// 404 & central error handling pipeline
app.use(notFound);
app.use(errorHandler);

module.exports = app;
