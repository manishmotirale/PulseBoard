const app = require('./app');
const { env } = require('./config/env');
const { connectDb, disconnectDb, isEmbeddedMongoActive } = require('./config/db');
const User = require('./models/User');
const Check = require('./models/Check');
const Incident = require('./models/Incident');
const { seedDemoData } = require('../scripts/seed');
const { startScheduler, stopScheduler } = require('./jobs/scheduler');
const { logger } = require('./utils/logger');

let httpServer = null;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing process exit');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await stopScheduler();

    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info('HTTP server closed');
    }

    await disconnectDb();
    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    logger.error({ err }, 'Error during graceful shutdown');
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled Promise rejection');
  shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  shutdown('uncaughtException', 1);
});

async function startServer() {
  try {
    await connectDb();
    await Promise.all([Check.ensureCheckRetentionIndex(), Incident.createIndexes()]);

    if (!env.isProduction && !env.isTest && isEmbeddedMongoActive()) {
      const userCount = await User.countDocuments();
      if (userCount === 0) {
        const seeded = await seedDemoData();
        logger.info(seeded, 'Auto-seeded empty embedded local database with demo dataset');
      }
    }

    startScheduler();

    httpServer = app.listen(env.port, () => {
      logger.info(
        {
          port: env.port,
          env: env.nodeEnv,
          schedulerEnabled: env.schedulerEnabled,
        },
        'PulseBoard API server listening'
      );
    });
  } catch (err) {
    logger.fatal({ err }, 'Failed to start PulseBoard API server');
    process.exit(1);
  }
}

startServer();
