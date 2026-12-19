const incidentService = require('../services/incidentService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { HTTP_STATUS } = require('../utils/constants');

const listIncidents = asyncHandler(async (req, res) => {
  const { incidents, meta } = await incidentService.listIncidents(req.user.id, req.query);
  return sendSuccess(res, {
    data: { incidents },
    meta,
  });
});

const getIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.getIncidentById(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { incident },
  });
});

const acknowledgeIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.acknowledgeIncident(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { incident },
  });
});

const resolveIncident = asyncHandler(async (req, res) => {
  const incident = await incidentService.resolveIncident(req.user.id, req.params.id);
  return sendSuccess(res, {
    data: { incident },
  });
});

const addNote = asyncHandler(async (req, res) => {
  const incident = await incidentService.addIncidentNote(req.user.id, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: HTTP_STATUS.CREATED,
    data: { incident },
  });
});

module.exports = {
  listIncidents,
  getIncident,
  acknowledgeIncident,
  resolveIncident,
  addNote,
};
