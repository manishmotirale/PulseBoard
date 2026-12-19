const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendError } = require('../utils/response');
const { HTTP_STATUS } = require('../utils/constants');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getFlakyDemo = asyncHandler(async (req, res) => {
  const { mode, delayMs } = req.query;
  const timestamp = new Date().toISOString();

  if (mode === 'up') {
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      data: {
        mode: 'up',
        status: 'healthy',
        timestamp,
      },
    });
  }

  if (mode === 'down') {
    return sendError(res, {
      statusCode: 503,
      code: 'DEMO_SERVICE_DOWN',
      message: 'Simulated downstream service outage',
    });
  }

  if (mode === 'slow') {
    await sleep(delayMs);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      data: {
        mode: 'slow',
        status: 'degraded-latency',
        delayMs,
        timestamp,
      },
    });
  }

  // mode === 'random': ~70% healthy (with 25-250ms jitter), ~30% 503 failure
  const jitterMs = Math.floor(25 + Math.random() * 225);
  await sleep(jitterMs);

  if (Math.random() < 0.7) {
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      data: {
        mode: 'random',
        outcome: 'up',
        delayMs: jitterMs,
        timestamp,
      },
    });
  }

  return sendError(res, {
    statusCode: 503,
    code: 'DEMO_RANDOM_FAILURE',
    message: 'Simulated intermittent 503 failure',
  });
});

module.exports = {
  getFlakyDemo,
};
