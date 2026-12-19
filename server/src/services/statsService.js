const mongoose = require('mongoose');
const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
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

module.exports = {
  getRangeStartDate,
  calculatePercentile,
  calculateSummaryStats,
  downsampleSeries,
  computeUptimeMapForMonitors,
  getMonitorStats,
};
