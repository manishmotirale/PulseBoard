const mongoose = require('mongoose');
const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');
const ApiError = require('../utils/ApiError');

const RANGE_MS = Object.freeze({
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
});

const MAX_CHART_POINTS = 240;

/**
 * Computes the UTC cutoff Date for a named range ('24h' | '7d' | '30d').
 *
 * @param {'24h'|'7d'|'30d'} [range='24h']
 * @param {Date} [now=new Date()]
 * @returns {Date}
 */
function getRangeStartDate(range = '24h', now = new Date()) {
  const durationMs = RANGE_MS[range] || RANGE_MS['24h'];
  return new Date(now.getTime() - durationMs);
}

/**
 * Computes the nearest-rank percentile on a non-empty sorted ascending numeric array.
 *
 * @param {number[]} sortedValues
 * @param {number} percentile (0-100)
 * @returns {number|null}
 */
function calculatePercentile(sortedValues, percentile) {
  if (!sortedValues.length) return null;
  const index = Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1);
  return sortedValues[index];
}

/**
 * Pure helper computing uptime %, average latency, and p95 latency from check records.
 *
 * @param {Array<{ status: 'up'|'down', responseTimeMs: number }>} checks
 * @returns {{
 *   totalChecks: number,
 *   upChecks: number,
 *   downChecks: number,
 *   uptimePercentage: number|null,
 *   avgResponseTimeMs: number|null,
 *   p95ResponseTimeMs: number|null
 * }}
 */
function calculateSummaryStats(checks) {
  const totalChecks = checks.length;

  if (totalChecks === 0) {
    return {
      totalChecks: 0,
      upChecks: 0,
      downChecks: 0,
      uptimePercentage: null,
      avgResponseTimeMs: null,
      p95ResponseTimeMs: null,
    };
  }

  let upChecks = 0;
  let totalLatency = 0;
  const latencies = [];

  for (const check of checks) {
    if (check.status === 'up') {
      upChecks += 1;
    }
    const latency = Number(check.responseTimeMs) || 0;
    totalLatency += latency;
    latencies.push(latency);
  }

  latencies.sort((a, b) => a - b);

  const downChecks = totalChecks - upChecks;
  const uptimePercentage = Number(((upChecks / totalChecks) * 100).toFixed(2));
  const avgResponseTimeMs = Math.round(totalLatency / totalChecks);
  const p95ResponseTimeMs = calculatePercentile(latencies, 95);

  return {
    totalChecks,
    upChecks,
    downChecks,
    uptimePercentage,
    avgResponseTimeMs,
    p95ResponseTimeMs,
  };
}

/**
 * Downsamples a chart series to at most maxPoints while keeping every 'down' event
 * and the latest data point visible.
 *
 * @param {Array<object>} points
 * @param {number} [maxPoints=MAX_CHART_POINTS]
 * @returns {Array<object>}
 */
function downsampleSeries(points, maxPoints = MAX_CHART_POINTS) {
  if (points.length <= maxPoints) {
    return points;
  }

  const step = Math.ceil(points.length / maxPoints);
  return points.filter(
    (point, idx) => point.status === 'down' || idx % step === 0 || idx === points.length - 1
  );
}

/**
 * Batch-computes uptime stats for a set of monitor IDs since a cutoff Date using a
 * single MongoDB aggregation pipeline (avoids N+1 queries on list/dashboard views).
 *
 * @param {Array<string|import('mongoose').Types.ObjectId>} monitorIds
 * @param {Date} sinceDate
 * @returns {Promise<Map<string, { totalChecks: number, upChecks: number, uptimePercentage: number }>>}
 */
async function computeUptimeMapForMonitors(monitorIds, sinceDate) {
  const map = new Map();
  if (!monitorIds.length) return map;

  const objectIds = monitorIds.map((id) =>
    id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id))
  );

  const rows = await Check.aggregate([
    {
      $match: {
        monitor: { $in: objectIds },
        checkedAt: { $gte: sinceDate },
      },
    },
    {
      $group: {
        _id: '$monitor',
        totalChecks: { $sum: 1 },
        upChecks: {
          $sum: {
            $cond: [{ $eq: ['$status', 'up'] }, 1, 0],
          },
        },
      },
    },
  ]);

  for (const row of rows) {
    const uptimePercentage =
      row.totalChecks > 0 ? Number(((row.upChecks / row.totalChecks) * 100).toFixed(2)) : null;
    map.set(row._id.toString(), {
      totalChecks: row.totalChecks,
      upChecks: row.upChecks,
      uptimePercentage,
    });
  }

  return map;
}

/**
 * Returns summary metrics (uptime %, avg, p95) and chart series for an owned monitor.
 *
 * @param {string} ownerId
 * @param {string} monitorId
 * @param {'24h'|'7d'|'30d'} [range='24h']
 */
async function getMonitorStats(ownerId, monitorId, range = '24h') {
  const monitor = await Monitor.findOne({ _id: monitorId, owner: ownerId }).lean();
  if (!monitor) {
    throw ApiError.notFound('Monitor not found');
  }

  const since = getRangeStartDate(range);

  const checks = await Check.find({
    monitor: monitor._id,
    checkedAt: { $gte: since },
  })
    .sort({ checkedAt: 1 })
    .select('status statusCode responseTimeMs error checkedAt')
    .lean();

  const summary = calculateSummaryStats(checks);
  const rawSeries = checks.map((c) => ({
    checkedAt: c.checkedAt,
    responseTimeMs: c.responseTimeMs,
    status: c.status,
    statusCode: c.statusCode,
  }));

  return {
    monitorId: monitor._id.toString(),
    range,
    since: since.toISOString(),
    summary,
    series: downsampleSeries(rawSeries),
  };
}

/**
 * Computes the aggregated dashboard overview for an authenticated owner:
 * - Monitor counts by status (total, up, down, paused, unknown)
 * - Active incidents count (open + acknowledged) and recent active incidents list
 * - Overall 24-hour uptime % and average latency across all user checks
 * - Recent monitors enriched with 24-hour uptime %
 *
 * @param {string} ownerId
 */
async function getDashboardSummary(ownerId) {
  const ownerObjectId = new mongoose.Types.ObjectId(String(ownerId));
  const since24h = getRangeStartDate('24h');

  const [statusGroups, incidentStatusGroups, checks24hAgg, recentMonitorDocs, activeIncidentDocs] =
    await Promise.all([
      Monitor.aggregate([
        { $match: { owner: ownerObjectId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Incident.aggregate([
        {
          $match: {
            owner: ownerObjectId,
            status: { $in: ['open', 'acknowledged'] },
          },
        },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Check.aggregate([
        {
          $match: {
            owner: ownerObjectId,
            checkedAt: { $gte: since24h },
          },
        },
        {
          $group: {
            _id: null,
            totalChecks: { $sum: 1 },
            upChecks: {
              $sum: {
                $cond: [{ $eq: ['$status', 'up'] }, 1, 0],
              },
            },
            avgResponseTimeMs: { $avg: '$responseTimeMs' },
          },
        },
      ]),
      Monitor.find({ owner: ownerId }).sort({ createdAt: -1 }).limit(20),
      Incident.find({
        owner: ownerId,
        status: { $in: ['open', 'acknowledged'] },
      })
        .sort({ startedAt: -1 })
        .limit(5)
        .populate('monitor', 'name url status method intervalMinutes'),
    ]);

  const counts = {
    total: 0,
    up: 0,
    down: 0,
    paused: 0,
    unknown: 0,
  };

  for (const row of statusGroups) {
    if (Object.prototype.hasOwnProperty.call(counts, row._id)) {
      counts[row._id] = row.count;
    }
    counts.total += row.count;
  }

  let openIncidents = 0;
  let acknowledgedIncidents = 0;
  for (const row of incidentStatusGroups) {
    if (row._id === 'open') openIncidents = row.count;
    if (row._id === 'acknowledged') acknowledgedIncidents = row.count;
  }

  const checkSummaryRow = checks24hAgg[0] || {
    totalChecks: 0,
    upChecks: 0,
    avgResponseTimeMs: null,
  };

  const overallUptime24h =
    checkSummaryRow.totalChecks > 0
      ? Number(((checkSummaryRow.upChecks / checkSummaryRow.totalChecks) * 100).toFixed(2))
      : null;

  const avgResponseTime24hMs =
    checkSummaryRow.totalChecks > 0 && checkSummaryRow.avgResponseTimeMs !== null
      ? Math.round(checkSummaryRow.avgResponseTimeMs)
      : null;

  const uptimeMap = await computeUptimeMapForMonitors(
    recentMonitorDocs.map((doc) => doc._id),
    since24h
  );

  const monitors = recentMonitorDocs.map((doc) => {
    const json = doc.toJSON();
    const mStats = uptimeMap.get(json.id);
    return {
      ...json,
      uptime24h: mStats ? mStats.uptimePercentage : null,
    };
  });

  return {
    counts,
    incidents: {
      activeTotal: openIncidents + acknowledgedIncidents,
      open: openIncidents,
      acknowledged: acknowledgedIncidents,
    },
    last24h: {
      uptimePercentage: overallUptime24h,
      totalChecks: checkSummaryRow.totalChecks,
      avgResponseTimeMs: avgResponseTime24hMs,
    },
    monitors,
    activeIncidents: activeIncidentDocs.map((doc) => doc.toJSON()),
  };
}

module.exports = {
  getRangeStartDate,
  calculatePercentile,
  calculateSummaryStats,
  downsampleSeries,
  computeUptimeMapForMonitors,
  getMonitorStats,
  getDashboardSummary,
};
