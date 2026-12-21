const mongoose = require('mongoose');

let cachedInitPromise = null;

/**
 * Ensures MongoDB and required collection indexes are initialized once per warm
 * Vercel Serverless Function container.
 */
async function ensureDatabaseReady() {
  const { connectDb } = require('../server/src/config/db');
  const Check = require('../server/src/models/Check');
  const Incident = require('../server/src/models/Incident');

  if (mongoose.connection.readyState === 1 && cachedInitPromise) {
    return cachedInitPromise;
  }

  if (!cachedInitPromise || mongoose.connection.readyState === 0) {
    cachedInitPromise = (async () => {
      await connectDb();
      await Promise.all([Check.ensureCheckRetentionIndex(), Incident.createIndexes()]);
    })().catch((err) => {
      cachedInitPromise = null;
      throw err;
    });
  }

  return cachedInitPromise;
}

/**
 * Vercel Serverless Function entry point for all `/api/*` REST endpoints.
 */
module.exports = async function vercelApiHandler(req, res) {
  try {
    const app = require('../server/src/app');
    await ensureDatabaseReady();

    if (req.url && !req.url.startsWith('/api')) {
      req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
    }

    return app(req, res);
  } catch (err) {
    const isConfigError = /Invalid server environment configuration/i.test(err?.message || '');
    const safeReason = err?.name || 'ConnectionError';
    return res.status(isConfigError ? 500 : 503).json({
      success: false,
      error: {
        code: isConfigError ? 'SERVER_CONFIG_ERROR' : 'DATABASE_UNAVAILABLE',
        message: isConfigError
          ? 'Server environment variables (MONGODB_URI, JWT_SECRET) are not configured.'
          : 'Unable to connect to MongoDB. Verify MONGODB_URI and network access rules.',
        ...(isConfigError ? {} : { details: [{ reason: safeReason }] }),
      },
    });
  }
};
