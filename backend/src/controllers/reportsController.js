const reportService = require('../services/reportService');
const asyncHandler = require('../utils/asyncHandler');

const getDashboardReport = asyncHandler(async (_req, res) => {
  res.status(200).json(await reportService.getDashboard());
});

module.exports = { getDashboardReport };
