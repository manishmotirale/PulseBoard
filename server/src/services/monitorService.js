const mongoose = require('mongoose');
const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const checkerService = require('./checkerService');
const statsService = require('./statsService');
const ApiError = require('../utils/ApiError');
const { assertSafeTargetUrl } = require('../utils/ssrfGuard');

const SORT_MAP = Object.freeze({
  createdAt_desc: { createdAt: -1 },
  createdAt_asc: { createdAt: 1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
  status_asc: { status: 1, createdAt: -1 },
});

let postCheckHook = null;

/**
 * Registers an async lifecycle hook invoked after each monitor check completes
 * (used in Phase 3 by incidentService to open/resolve incidents automatically).
 *
 * @param {((context: { monitorDoc: import('mongoose').Document, checkDoc: import('mongoose').Document }) => Promise<void>)|null} fn
 */
function registerPostCheckHook(fn) {
  postCheckHook = fn;
}

/**
 * Escapes special regular-expression characters in user search strings to prevent ReDoS.
 *
 * @param {string} input
 * @returns {string}
 */
function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Fetches a monitor owned by ownerId or throws 404 NOT_FOUND (enforces tenant isolation).
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @returns {Promise<import('mongoose').Document>}
 */
async function findOwnedMonitorOrThrow(ownerId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, owner: ownerId });
  if (!monitor) {
    throw ApiError.notFound('Monitor not found');
  }
  return monitor;
}

/**
 * Creates a new monitor for the authenticated owner after validating SSRF rules.
 *
 * @param {string} ownerId
 * @param {object} payload
 * @param {object} [ssrfOptions]
 * @returns {Promise<object>}
 */
async function createMonitor(ownerId, payload, ssrfOptions = {}) {
  const safeUrl = await assertSafeTargetUrl(payload.url, {
    allowUnresolvedDns: true,
    ...ssrfOptions,
  });

  const monitor = await Monitor.create({
    ...payload,
    url: safeUrl,
    owner: ownerId,
    isActive: true,
    status: 'unknown',
  });

  return {
    ...monitor.toJSON(),
    uptime24h: null,
  };
}

/**
 * Lists monitors owned by ownerId with pagination, search, status filter, sort,
 * and batched 24-hour uptime percentages.
 *
 * @param {string} ownerId
 * @param {{ page: number, limit: number, search?: string, status?: string, sort?: string }} query
 */
async function listMonitors(ownerId, { page, limit, search, status, sort = 'createdAt_desc' }) {
  const filter = { owner: ownerId };

  if (status) {
    filter.status = status;
  }

  if (search) {
    const safePattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: safePattern }, { url: safePattern }, { tags: safePattern }];
  }

  const sortSpec = SORT_MAP[sort] || SORT_MAP.createdAt_desc;
  const skip = (page - 1) * limit;

  const [total, monitorDocs] = await Promise.all([
    Monitor.countDocuments(filter),
    Monitor.find(filter).sort(sortSpec).skip(skip).limit(limit),
  ]);

  const since24h = statsService.getRangeStartDate('24h');
  const uptimeMap = await statsService.computeUptimeMapForMonitors(
    monitorDocs.map((m) => m._id),
    since24h
  );

  const monitors = monitorDocs.map((doc) => {
    const json = doc.toJSON();
    const stats = uptimeMap.get(json.id);
    return {
      ...json,
      uptime24h: stats ? stats.uptimePercentage : null,
    };
  });

  return {
    monitors,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Retrieves a single owned monitor enriched with its 24h uptime percentage.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @returns {Promise<object>}
 */
async function getMonitorById(ownerId, monitorId) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);
  const since24h = statsService.getRangeStartDate('24h');
  const uptimeMap = await statsService.computeUptimeMapForMonitors([monitor._id], since24h);
  const json = monitor.toJSON();
  const stats = uptimeMap.get(json.id);

  return {
    ...json,
    uptime24h: stats ? stats.uptimePercentage : null,
  };
}

/**
 * Updates editable configuration fields on an owned monitor.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @param {object} updates
 * @param {object} [ssrfOptions]
 * @returns {Promise<object>}
 */
async function updateMonitor(ownerId, monitorId, updates, ssrfOptions = {}) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);

  const nextFields = { ...updates };
  if (nextFields.url !== undefined) {
    nextFields.url = await assertSafeTargetUrl(nextFields.url, {
      allowUnresolvedDns: true,
      ...ssrfOptions,
    });
  }

  Object.assign(monitor, nextFields);
  await monitor.save();

  return getMonitorById(ownerId, monitorId);
}

/**
 * Deletes an owned monitor and cascade-deletes all associated Check and Incident documents.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @returns {Promise<{ deletedId: string, deletedChecksCount: number, deletedIncidentsCount: number }>}
 */
async function deleteMonitor(ownerId, monitorId) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);

  const checkDeletionPromise = Check.deleteMany({ monitor: monitor._id });
  const incidentModel = mongoose.models.Incident;
  const incidentDeletionPromise = incidentModel
    ? incidentModel.deleteMany({ monitor: monitor._id })
    : Promise.resolve({ deletedCount: 0 });

  const [checkResult, incidentResult] = await Promise.all([
    checkDeletionPromise,
    incidentDeletionPromise,
    monitor.deleteOne(),
  ]);

  return {
    deletedId: monitorId,
    deletedChecksCount: checkResult.deletedCount || 0,
    deletedIncidentsCount: incidentResult.deletedCount || 0,
  };
}

/**
 * Pauses scheduled checks on an owned monitor.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @returns {Promise<object>}
 */
async function pauseMonitor(ownerId, monitorId) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);
  monitor.isActive = false;
  monitor.status = 'paused';
  await monitor.save();

  return getMonitorById(ownerId, monitorId);
}

/**
 * Resumes scheduled checks on a paused monitor.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @returns {Promise<object>}
 */
async function resumeMonitor(ownerId, monitorId) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);
  monitor.isActive = true;

  if (!monitor.lastCheckedAt) {
    monitor.status = 'unknown';
  } else {
    monitor.status = monitor.consecutiveFailures > 0 ? 'down' : 'up';
  }

  await monitor.save();
  return getMonitorById(ownerId, monitorId);
}

/**
 * Executes a single health check on a Monitor document, persists the Check,
 * updates Monitor telemetry/failure counters, and runs any registered post-check hook.
 *
 * @param {import('mongoose').Document} monitorDoc
 * @param {object} [checkOptions]
 * @returns {Promise<{ monitor: object, check: object }>}
 */
async function executeMonitorCheck(monitorDoc, checkOptions = {}) {
  const outcome = await checkerService.performCheck(monitorDoc, checkOptions);

  const checkDoc = await Check.create({
    monitor: monitorDoc._id,
    owner: monitorDoc.owner,
    status: outcome.status,
    statusCode: outcome.statusCode,
    responseTimeMs: outcome.responseTimeMs,
    error: outcome.error,
    checkedAt: outcome.checkedAt,
  });

  monitorDoc.lastCheckedAt = outcome.checkedAt;
  monitorDoc.lastResponseTimeMs = outcome.responseTimeMs;
  monitorDoc.lastError = outcome.error;

  if (outcome.status === 'up') {
    monitorDoc.consecutiveFailures = 0;
  } else {
    monitorDoc.consecutiveFailures += 1;
  }

  if (monitorDoc.isActive) {
    monitorDoc.status = outcome.status;
  }

  await monitorDoc.save();

  if (typeof postCheckHook === 'function') {
    await postCheckHook({ monitorDoc, checkDoc });
  }

  return {
    monitor: monitorDoc.toJSON(),
    check: checkDoc.toJSON(),
  };
}

/**
 * Triggers an immediate on-demand check ("Check now") for an owned monitor.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @param {object} [checkOptions]
 * @returns {Promise<{ monitor: object, check: object }>}
 */
async function triggerManualCheck(ownerId, monitorId, checkOptions = {}) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);
  return executeMonitorCheck(monitor, checkOptions);
}

/**
 * Lists paginated historical checks for an owned monitor with optional range and status filters.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @param {{ page: number, limit: number, status?: 'up'|'down', range?: '24h'|'7d'|'30d' }} query
 */
async function listMonitorChecks(ownerId, monitorId, { page, limit, status, range }) {
  const monitor = await findOwnedMonitorOrThrow(ownerId, monitorId);

  const filter = { monitor: monitor._id };
  if (status) {
    filter.status = status;
  }
  if (range) {
    filter.checkedAt = { $gte: statsService.getRangeStartDate(range) };
  }

  const skip = (page - 1) * limit;

  const [total, checkDocs] = await Promise.all([
    Check.countDocuments(filter),
    Check.find(filter).sort({ checkedAt: -1 }).skip(skip).limit(limit),
  ]);

  return {
    checks: checkDocs.map((doc) => doc.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

module.exports = {
  registerPostCheckHook,
  escapeRegex,
  findOwnedMonitorOrThrow,
  createMonitor,
  listMonitors,
  getMonitorById,
  updateMonitor,
  deleteMonitor,
  pauseMonitor,
  resumeMonitor,
  executeMonitorCheck,
  triggerManualCheck,
  listMonitorChecks,
};
