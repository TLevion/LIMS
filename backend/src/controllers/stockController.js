const stockService = require('../services/stockService');
const asyncHandler = require('../utils/asyncHandler');

const logStockMovement = asyncHandler(async (req, res) => {
  res.status(200).json(await stockService.logMovement(req.user, req.body));
});

const checkoutCartItems = asyncHandler(async (req, res) => {
  res.status(200).json(await stockService.checkoutCart(req.user, req.body.cartItems));
});

const getUserCustody = asyncHandler(async (req, res) => {
  res.status(200).json({ custody: await stockService.getCustody(req.user.id) });
});

module.exports = { logStockMovement, checkoutCartItems, getUserCustody };
