const statsService = require('../services/statsService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const getPublicStatus = asyncHandler(async (req, res) => {
  const statusPage = await statsService.getPublicStatusPage(req.params.userId);
  return sendSuccess(res, {
    data: statusPage,
  });
});

module.exports = {
  getPublicStatus,
};
