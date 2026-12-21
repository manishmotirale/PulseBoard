const net = require('node:net');
const mongoose = require('mongoose');
const { env } = require('./env');
const { logger } = require('../utils/logger');
const {
  isLocalMongoUri,
  startEmbeddedMongo,
  stopEmbeddedMongo,
  isEmbeddedMongoActive,
} = require('./localMongo');

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'MongoDB connection error');
  });

  mongoose.connection.on('disconnected', () => {
    if (!env.isTest) {
      logger.warn('MongoDB disconnected');
    }
  });
}

/**
 * Performs a fast local TCP socket probe so dev fallback doesn't wait for a multi-second
 * Mongoose server-selection timeout or emit noisy stack traces when local mongod isn't running.
 *
 * @param {string} uri
 * @returns {Promise<boolean>}
 */
function isLocalMongoPortReachable(uri) {
  return new Promise((resolve) => {
    let host = '127.0.0.1';
    let port = 27017;
    try {
      const parsed = new URL(uri);
      host = parsed.hostname || '127.0.0.1';
      port = Number(parsed.port) || 27017;
    } catch {
      // keep defaults
    }

    const socket = net.createConnection({ host, port });
    const finish = (ok) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(400);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

/**
 * Connects Mongoose to MongoDB.
 * In local development (never in production or test), if `127.0.0.1:27017` is unreachable,
 * automatically boots a persistent local embedded MongoDB instance in `.data/mongodb`.
 *
 * @param {string} [uri=env.mongodbUri]
 * @returns {Promise<typeof mongoose>}
 */
async function connectDb(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const canFallbackToEmbedded =
    !env.isProduction &&
    !env.isTest &&
    process.env.MONGODB_EMBEDDED_FALLBACK !== 'false' &&
    isLocalMongoUri(uri);

  let targetUri = uri;

  if (canFallbackToEmbedded) {
    const reachable = await isLocalMongoPortReachable(uri);
    if (!reachable) {
      logger.info(
        { configuredUri: uri },
        'No external MongoDB detected on localhost; booting embedded persistent MongoDB'
      );
      targetUri = await startEmbeddedMongo(uri);
    }
  }

  await mongoose.connect(targetUri, {
    serverSelectionTimeoutMS: env.isProduction ? 10000 : 5000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    family: 4,
  });

  registerConnectionListeners();
  logger.info({ mode: isEmbeddedMongoActive() ? 'embedded' : 'external' }, 'Connected to MongoDB');
  return mongoose;
}

/**
 * Gracefully closes the active MongoDB connection and stops any embedded dev instance.
 *
 * @returns {Promise<void>}
 */
async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    if (isEmbeddedMongoActive() && mongoose.connection.readyState === 1) {
      try {
        await mongoose.connection.db.admin().command({ fsync: 1 });
      } catch {
        // Ignore fsync errors if connection is already closing
      }
    }
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }

  await stopEmbeddedMongo();
}

/**
 * Returns the human-readable Mongoose readyState label and numeric code.
 */
function getDbState() {
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    state: READY_STATE_LABELS[readyState] || 'unknown',
    isConnected: readyState === 1,
    mode: isEmbeddedMongoActive() ? 'embedded' : 'external',
  };
}

module.exports = {
  connectDb,
  disconnectDb,
  getDbState,
  isEmbeddedMongoActive,
};
