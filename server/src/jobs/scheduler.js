const cron = require('node-cron');
const pLimit = require('p-limit');
const Monitor = require('../models/Monitor');
const monitorService = require('../services/monitorService');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');

// Small jitter tolerance so a 1-minute monitor checked at 10:00:00.400 still qualifies at 10:01:00.000
const JITTER_TOLERANCE_MS = 1500;

let scheduledTask = null;
let isTickRunning = false;
let activeTickPromise = null;

/**
 * Determines whether an active monitor is due to be checked at `now`.
 *
 * @param {{ isActive: boolean, lastCheckedAt: Date|null, intervalMinutes: number }} monitor
 * @param {Date} [now=new Date()]
 * @returns {boolean}
 */
function isMonitorDue(monitor, now = new Date()) {
  if (!monitor.isActive) return false;
  if (!monitor.lastCheckedAt) return true;

  const elapsedMs = now.getTime() - new Date(monitor.lastCheckedAt).getTime();
  const intervalMs = monitor.intervalMinutes * 60 * 1000;
  return elapsedMs >= intervalMs - JITTER_TOLERANCE_MS;
}

/**
 * Queries all active monitors and filters those due at `now`.
 *
 * @param {Date} [now=new Date()]
 * @returns {Promise<Array<import('mongoose').Document>>}
 */
async function findDueMonitors(now = new Date()) {
  const activeMonitors = await Monitor.find({ isActive: true }).sort({ lastCheckedAt: 1 });
  return activeMonitors.filter((monitor) => isMonitorDue(monitor, now));
}

/**
 * Runs one scheduler cycle with an overlap guard, p-limit concurrency cap,
 * and per-monitor error isolation.
 *
 * @param {{ now?: Date, checkOptions?: object }} [options]
 * @returns {Promise<{
 *   skipped: boolean,
 *   dueCount: number,
 *   completedCount: number,
 *   failedCount: number
 * }>}
 */
async function runSchedulerTick({ now = new Date(), checkOptions = {} } = {}) {
  if (isTickRunning) {
    logger.warn('Scheduler tick skipped because the previous tick is still in progress');
    return {
      skipped: true,
      dueCount: 0,
      completedCount: 0,
      failedCount: 0,
    };
  }

  isTickRunning = true;

  activeTickPromise = (async () => {
    const tickStart = Date.now();
    try {
      const dueMonitors = await findDueMonitors(now);
      if (dueMonitors.length === 0) {
        return {
          skipped: false,
          dueCount: 0,
          completedCount: 0,
          failedCount: 0,
        };
      }

      const limit = pLimit(env.schedulerConcurrency);
      let completedCount = 0;
      let failedCount = 0;

      await Promise.allSettled(
        dueMonitors.map((monitorDoc) =>
          limit(async () => {
            try {
              await monitorService.executeMonitorCheck(monitorDoc, checkOptions);
              completedCount += 1;
            } catch (err) {
              failedCount += 1;
              logger.error(
                {
                  err,
                  monitorId: monitorDoc._id.toString(),
                  monitorUrl: monitorDoc.url,
                },
                'Isolated error while running scheduled monitor check'
              );
            }
          })
        )
      );

      logger.info(
        {
          dueCount: dueMonitors.length,
          completedCount,
          failedCount,
          durationMs: Date.now() - tickStart,
        },
        'Scheduler tick completed'
      );

      return {
        skipped: false,
        dueCount: dueMonitors.length,
        completedCount,
        failedCount,
      };
    } catch (err) {
      logger.error({ err }, 'Unexpected error scanning due monitors in scheduler tick');
      return {
        skipped: false,
        dueCount: 0,
        completedCount: 0,
        failedCount: 1,
      };
    } finally {
      isTickRunning = false;
      activeTickPromise = null;
    }
  })();

  return activeTickPromise;
}

/**
 * Starts the 1-minute node-cron background scheduler when SCHEDULER_ENABLED=true.
 */
function startScheduler() {
  if (!env.schedulerEnabled) {
    logger.info('Background scheduler disabled via SCHEDULER_ENABLED=false');
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule('* * * * *', () => {
    runSchedulerTick();
  });

  logger.info(
    {
      cron: '* * * * *',
      concurrency: env.schedulerConcurrency,
    },
    'Background health-check scheduler started'
  );

  return scheduledTask;
}

/**
 * Stops future cron ticks and awaits any currently executing tick before returning.
 */
async function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info('Background health-check scheduler stopped');
  }

  if (activeTickPromise) {
    await activeTickPromise;
  }
}

module.exports = {
  isMonitorDue,
  findDueMonitors,
  runSchedulerTick,
  startScheduler,
  stopScheduler,
};
