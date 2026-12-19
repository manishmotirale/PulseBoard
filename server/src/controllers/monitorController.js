const monitorService = require('../services/monitorService');
const statsService = require('../services/statsService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { HTTP_STATUS } = require('../utils/constants');

const listMonitors = asyncHandler(async (req, res) => {
  const { monitors, meta } = await monitorService.listMonitors(req.user.id, req.query);
  return sendSuccess(res, {
    data: { monitors },
    meta,
  });
});

const createMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.createMonitor(req.user.id, req.body);
  return sendSuccess(res, {
    statusCode: HTTP_STATUS.CREATED,
    data: { monitor },
  });
});

const getMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.getMonitorById(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { monitor },
  });
});

const updateMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.updateMonitor(req.user.id, req.params.id, req.body);
  return sendSuccess(res, {
    data: { monitor },
  });
});

const deleteMonitor = asyncHandler(async (req, res) => {
  const result = await monitorService.deleteMonitor(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: result,
  });
});

const pauseMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.pauseMonitor(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { monitor },
  });
});

const resumeMonitor = asyncHandler(async (req, res) => {
  const monitor = await monitorService.resumeMonitor(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { monitor },
  });
});

const triggerCheck = asyncHandler(async (req, res) => {
  const result = await monitorService.triggerManualCheck(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: result,
  });
});

const listChecks = asyncHandler(async (req, res) => {
  const { checks, meta } = await monitorService.listMonitorChecks(
    req.user.id,
    req.params.id,
    req.query
  );
  return sendSuccess(res, {
    data: { checks },
    meta,
  });
});

const getStats = asyncHandler(async (req, res) => {
  const stats = await statsService.getMonitorStats(req.user.id, req.params.id, req.query.range);
  return sendSuccess(res, {
    data: { stats },
  });
});

const exportChecks = asyncHandler(async (req, res) => {
  const { filename, csv } = await monitorService.exportMonitorChecksCsv(
    req.user.id,
    req.params.id,
    req.query
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(HTTP_STATUS.OK).send(csv);
});

module.exports = {
  listMonitors,
  createMonitor,
  getMonitor,
  updateMonitor,
  deleteMonitor,
  pauseMonitor,
  resumeMonitor,
  triggerCheck,
  listChecks,
  exportChecks,
  getStats,
};
