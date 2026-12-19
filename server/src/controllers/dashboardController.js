const statsService = require('../services/statsService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

const getSummary = asyncHandler(async (req, res) => {
  const summary = await statsService.getDashboardSummary(req.user.id);
  return sendSuccess(res, {
    data: summary,
  });
});

module.exports = {
  getSummary,
};
