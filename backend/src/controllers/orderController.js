const orderService = require('../services/orderService');
const asyncHandler = require('../utils/asyncHandler');

const createOrderEntry = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, order: await orderService.create(req.body) });
});

const getOrderHistory = asyncHandler(async (_req, res) => {
  res.status(200).json({ success: true, history: await orderService.list() });
});

module.exports = { createOrderEntry, getOrderHistory };
