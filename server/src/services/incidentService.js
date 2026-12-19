const Incident = require('../models/Incident');
const Monitor = require('../models/Monitor');
const alertService = require('./alertService');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

const ACTIVE_STATUSES = Object.freeze(['open', 'acknowledged']);
const POPULATE_MONITOR_FIELDS = 'name url status method intervalMinutes';

/**
 * Evaluates a completed health check against the incident state machine:
 * - Down checks below FAILURE_THRESHOLD: no incident opened.
 * - Down check reaching FAILURE_THRESHOLD with no active incident: opens 1 incident + fires alert.
 * - Down check while an active incident exists: increments failedChecks without opening a duplicate.
 * - Up check while an active incident exists: auto-resolves the incident + fires recovery alert.
 *
 * @param {{ monitorDoc: import('mongoose').Document, checkDoc: import('mongoose').Document }} context
 * @param {{ failureThreshold?: number, alertOptions?: object }} [options]
 * @returns {Promise<{ action: 'none'|'opened'|'updated'|'already_open'|'resolved', incident: object|null }>}
 */
async function evaluateCheckOutcome(
  { monitorDoc, checkDoc },
  { failureThreshold = env.failureThreshold, alertOptions = {} } = {}
) {
  const activeIncident = await Incident.findOne({
    monitor: monitorDoc._id,
    status: { $in: ACTIVE_STATUSES },
  });

  if (checkDoc.status === 'down') {
    if (activeIncident) {
      activeIncident.failedChecks = Math.max(
        activeIncident.failedChecks + 1,
        monitorDoc.consecutiveFailures
      );
      await activeIncident.save();
      return {
        action: 'updated',
        incident: activeIncident.toJSON(),
      };
    }

    if (monitorDoc.consecutiveFailures < failureThreshold) {
      return {
        action: 'none',
        incident: null,
      };
    }

    try {
      const created = await Incident.create({
        monitor: monitorDoc._id,
        owner: monitorDoc.owner,
        status: 'open',
        startedAt: checkDoc.checkedAt || new Date(),
        triggerReason: checkDoc.error || 'Consecutive health checks failed',
        failedChecks: monitorDoc.consecutiveFailures,
        notes: [],
      });

      const incidentJson = created.toJSON();
      await alertService.sendIncidentAlert(
        {
          eventType: 'incident.opened',
          monitor: monitorDoc.toJSON(),
          incident: incidentJson,
        },
        alertOptions
      );

      return {
        action: 'opened',
        incident: incidentJson,
      };
    } catch (err) {
      // Partial unique index guard: another concurrent check already opened the active incident
      if (err?.code === 11000) {
        const existing = await Incident.findOne({
          monitor: monitorDoc._id,
          status: { $in: ACTIVE_STATUSES },
        });
        return {
          action: 'already_open',
          incident: existing ? existing.toJSON() : null,
        };
      }
      throw err;
    }
  }

  // checkDoc.status === 'up'
  if (activeIncident) {
    const resolvedAt = checkDoc.checkedAt || new Date();
    activeIncident.status = 'resolved';
    activeIncident.resolvedAt = resolvedAt;
    activeIncident.notes.push({
      text: 'Automatically resolved after health check recovered.',
      createdAt: resolvedAt,
    });
    await activeIncident.save();

    const incidentJson = activeIncident.toJSON();
    await alertService.sendIncidentAlert(
      {
        eventType: 'incident.resolved',
        monitor: monitorDoc.toJSON(),
        incident: incidentJson,
      },
      alertOptions
    );

    return {
      action: 'resolved',
      incident: incidentJson,
    };
  }

  return {
    action: 'none',
    incident: null,
  };
}

/**
 * Fetches an incident owned by ownerId (populated with monitor metadata) or throws 404.
 *
 * @param {string} ownerId
 * @param {string} incidentId
 * @returns {Promise<import('mongoose').Document>}
 */
async function findOwnedIncidentOrThrow(ownerId, incidentId) {
  const incident = await Incident.findOne({
    _id: incidentId,
    owner: ownerId,
  }).populate('monitor', POPULATE_MONITOR_FIELDS);

  if (!incident) {
    throw ApiError.notFound('Incident not found');
  }

  return incident;
}

/**
 * Lists incidents owned by ownerId with optional status and monitorId filters and pagination.
 *
 * @param {string} ownerId
 * @param {{ page: number, limit: number, status?: string, monitorId?: string }} query
 */
async function listIncidents(ownerId, { page, limit, status, monitorId }) {
  const filter = { owner: ownerId };

  if (status) {
    filter.status = status;
  }

  if (monitorId) {
    const ownsMonitor = await Monitor.exists({ _id: monitorId, owner: ownerId });
    if (!ownsMonitor) {
      throw ApiError.notFound('Monitor not found');
    }
    filter.monitor = monitorId;
  }

  const skip = (page - 1) * limit;

  const [total, docs] = await Promise.all([
    Incident.countDocuments(filter),
    Incident.find(filter)
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('monitor', POPULATE_MONITOR_FIELDS),
  ]);

  return {
    incidents: docs.map((doc) => doc.toJSON()),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Gets a single owned incident by ID.
 *
 * @param {string} ownerId
 * @param {string} incidentId
 * @returns {Promise<object>}
 */
async function getIncidentById(ownerId, incidentId) {
  const incident = await findOwnedIncidentOrThrow(ownerId, incidentId);
  return incident.toJSON();
}

/**
 * Marks an open incident as acknowledged.
 *
 * @param {string} ownerId
 * @param {string} incidentId
 * @returns {Promise<object>}
 */
async function acknowledgeIncident(ownerId, incidentId) {
  const incident = await findOwnedIncidentOrThrow(ownerId, incidentId);

  if (incident.status === 'resolved') {
    throw ApiError.conflict('Cannot acknowledge an incident that is already resolved');
  }

  if (incident.status === 'open') {
    const now = new Date();
    incident.status = 'acknowledged';
    incident.acknowledgedAt = now;
    incident.notes.push({
      text: 'Incident acknowledged.',
      createdAt: now,
    });
    await incident.save();
  }

  return incident.toJSON();
}

/**
 * Manually resolves an open or acknowledged incident and dispatches a resolution alert.
 *
 * @param {string} ownerId
 * @param {string} incidentId
 * @param {{ alertOptions?: object }} [options]
 * @returns {Promise<object>}
 */
async function resolveIncident(ownerId, incidentId, { alertOptions = {} } = {}) {
  const incident = await findOwnedIncidentOrThrow(ownerId, incidentId);

  if (incident.status === 'resolved') {
    return incident.toJSON();
  }

  const now = new Date();
  incident.status = 'resolved';
  incident.resolvedAt = now;
  incident.notes.push({
    text: 'Incident manually resolved.',
    createdAt: now,
  });
  await incident.save();

  const json = incident.toJSON();
  const monitorSummary =
    typeof json.monitor === 'object' && json.monitor !== null
      ? json.monitor
      : { id: String(json.monitor), name: 'Monitor', url: '' };

  await alertService.sendIncidentAlert(
    {
      eventType: 'incident.resolved',
      monitor: monitorSummary,
      incident: json,
    },
    alertOptions
  );

  return json;
}

/**
 * Appends a timestamped investigation/status note to an owned incident.
 *
 * @param {string} ownerId
 * @param {string} incidentId
 * @param {{ text: string }} payload
 * @returns {Promise<object>}
 */
async function addIncidentNote(ownerId, incidentId, { text }) {
  const incident = await findOwnedIncidentOrThrow(ownerId, incidentId);

  incident.notes.push({
    text: text.trim(),
    createdAt: new Date(),
  });
  await incident.save();

  return incident.toJSON();
}

module.exports = {
  evaluateCheckOutcome,
  findOwnedIncidentOrThrow,
  listIncidents,
  getIncidentById,
  acknowledgeIncident,
  resolveIncident,
  addIncidentNote,
};
