const itemService = require('../services/itemService');
const asyncHandler = require('../utils/asyncHandler');

const createItem = asyncHandler(async (req, res) => {
  const item = await itemService.createItem(req.body);
  res.status(201).json({ item });
});

const deleteItem = asyncHandler(async (req, res) => {
  const deleted = await itemService.deleteItem(req.params.id);
  res.status(200).json({
    success: true,
    message: `Asset profile for '${deleted.name}' was removed from active inventory. Its movement history has been kept.`,
  });
});

const getItemByPartNumber = asyncHandler(async (req, res) => {
  res.status(200).json({ item: await itemService.getByPartNumber(req.params.part_number) });
});

const getItemByBarcode = asyncHandler(async (req, res) => {
  res.status(200).json({ item: await itemService.getByBarcode(req.params.barcode) });
});

const searchInventory = asyncHandler(async (req, res) => {
  res.status(200).json({ results: await itemService.search(req.query.query) });
});

module.exports = { createItem, deleteItem, getItemByPartNumber, getItemByBarcode, searchInventory };
