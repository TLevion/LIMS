const itemRepo = require('../repositories/itemRepository');
const locationRepo = require('../repositories/locationRepository');
const checkoutRepo = require('../repositories/checkoutRepository');
const { withTransaction } = require('../db/transaction');
const AppError = require('../utils/AppError');
const { PG_ERRORS, CATEGORIES, DEFAULTS } = require('../constants');
const {
  requireText, optionalText, toId, toNonNegativeNumber, oneOf, escapeLike,
} = require('../utils/validate');

async function withLocationPath(item) {
  return { ...item, location_path: await locationRepo.getBreadcrumb(item.location_id) };
}

async function getByPartNumber(rawPartNumber) {
  const partNumber = requireText(rawPartNumber, 'part_number', 100).toUpperCase();
  const item = await itemRepo.findByPartNumber(partNumber);
  if (!item) throw AppError.notFound('Item not found.');
  return withLocationPath(item);
}

async function getByBarcode(rawBarcode) {
  const barcode = requireText(rawBarcode, 'barcode', 100);
  const item = await itemRepo.findByBarcode(barcode);
  if (!item) throw AppError.notFound('No item matched this barcode scan.');
  return withLocationPath(item);
}

const isBlank = (v) => v === undefined || v === null || v === '';

async function createItem(body) {
  const item = {
    name: requireText(body.name, 'name'),
    partNumber: requireText(body.part_number, 'part_number', 100).toUpperCase(),
    quantity: toNonNegativeNumber(body.quantity, 'quantity'),
    locationId: toId(body.location_id, 'location_id'),
    barcode: optionalText(body.barcode_sku, 'barcode_sku', 100),
    minReorderLevel: isBlank(body.min_reorder_level)
      ? DEFAULTS.MIN_REORDER_LEVEL
      : toNonNegativeNumber(body.min_reorder_level, 'min_reorder_level'),
    category: body.category
      ? oneOf(body.category, Object.values(CATEGORIES), 'category')
      : DEFAULTS.CATEGORY,
  };

  try {
    return await itemRepo.insert(item);
  } catch (err) {
    if (err.code !== PG_ERRORS.UNIQUE_VIOLATION) throw err;
    const existingItem = await itemRepo.findConflicting({ partNumber: item.partNumber, barcode: item.barcode });
    throw AppError.conflict('CONFLICT', {
      message: 'An inventory item with this part number or barcode mapping already exists.',
      existingItem,
    });
  }
}

/**
 * Soft-deletes (archives) an item. Its stock_movements history is kept (finding P4).
 * Refused while a Tool is still in someone's custody. Legacy custody rows of
 * consumables are consumption records, not loans, and do not block archiving.
 */
async function deleteItem(rawId) {
  const id = toId(rawId, 'id');
  return withTransaction(async (db) => {
    const item = await itemRepo.lockById(id, db);
    if (!item) throw AppError.notFound('Inventory tracking target not found.');
    if (item.category === CATEGORIES.TOOL && await checkoutRepo.existsForItem(id, db)) {
      throw AppError.badRequest('Cannot purge this profile. This item is currently checked out by active users.');
    }
    return itemRepo.archive(id, db);
  });
}

async function search(rawQuery) {
  const query = requireText(typeof rawQuery === 'string' ? rawQuery : '', 'query');
  return itemRepo.search(`%${escapeLike(query)}%`);
}

module.exports = { getByPartNumber, getByBarcode, createItem, deleteItem, search };
