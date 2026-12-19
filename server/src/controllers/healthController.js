const pkg = require('../../package.json');
const { getDbState } = require('../config/db');
const { env } = require('../config/env');
const { sendSuccess } = require('../utils/response');

function getHealth(_req, res) {
  const db = getDbState();

  return sendSuccess(res, {
    data: {
      status: db.isConnected ? 'ok' : 'degraded',
      version: pkg.version,
      environment: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      db: {
        state: db.state,
        isConnected: db.isConnected,
        mode: db.mode,
      },
    },
  });
}

module.exports = {
  getHealth,
};
