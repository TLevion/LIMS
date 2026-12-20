const itemRepo = require('../repositories/itemRepository');
const checkoutRepo = require('../repositories/checkoutRepository');
const movementRepo = require('../repositories/movementRepository');
const { withTransaction } = require('../db/transaction');
const AppError = require('../utils/AppError');
const { CATEGORIES, MOVEMENT_TYPES, OUTBOUND_MOVEMENTS } = require('../constants');
const { toId, toPositiveNumber, oneOf } = require('../utils/validate');

/**
 * Shared by stock movements and cart checkout (finding D5): locks the item row
 * and fails if it does not exist.
 */
async function lockExistingItem(itemId, db, notFoundError) {
  const item = await itemRepo.lockById(itemId, db);
  if (!item) throw notFoundError;
  return item;
}

function applyDelta(currentQty, movementType, amount) {
  return OUTBOUND_MOVEMENTS.includes(movementType) ? currentQty - amount : currentQty + amount;
}

/**
 * Custody model (finding P5). item_checkouts is the custody ledger for returnable
 * assets only, i.e. category Tool. Components and Prototypes are consumed when
 * issued: they are recorded in stock_movements but never in item_checkouts.
 * This holds for BOTH entry points (single movement and cart checkout).
 */
async function syncToolCustody({ item, movementType, quantity, userId, checkoutId }, db) {
  if (item.category !== CATEGORIES.TOOL) return;

  if (movementType === MOVEMENT_TYPES.CHECK_OUT) {
    await checkoutRepo.insert({ itemId: item.id, userId, quantity }, db);
  } else if (movementType === MOVEMENT_TYPES.CHECK_IN) {
    if (checkoutId) await checkoutRepo.removeByIdForUser(checkoutId, userId, db);
    else await checkoutRepo.removeOldestForUser(item.id, userId, db);
  }
}

/**
 * The single write path for stock changes (stock row + custody + audit row).
 * Both logMovement and checkoutCart go through it, so every change to
 * inventory_items.quantity leaves a stock_movements row. `item` must already be
 * row-locked by the caller.
 */
async function applyMovement({ item, movementType, quantity, userId, checkoutId = null, notes = '', insufficientError }, db) {
  const updatedQty = applyDelta(Number(item.quantity), movementType, quantity);
  if (updatedQty < 0) throw insufficientError;

  await itemRepo.updateQuantity(item.id, updatedQty, db);
  await syncToolCustody({ item, movementType, quantity, userId, checkoutId }, db);
  await movementRepo.insert({
    itemId: item.id, userId, movementType,
    quantityChanged: quantity, resultingQuantity: updatedQty, notes,
  }, db);
  return updatedQty;
}

async function logMovement(user, body) {
  const itemId = toId(body.item_id, 'item_id');
  const movementType = oneOf(body.movement_type, Object.values(MOVEMENT_TYPES), 'movement_type');
  const quantity = toPositiveNumber(body.quantity_changed, 'quantity_changed');
  const checkoutId = body.checkout_id ? toId(body.checkout_id, 'checkout_id') : null;
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '';

  const { item, newQty } = await withTransaction(async (db) => {
    const locked = await lockExistingItem(itemId, db, AppError.notFound('Item not found.'));
    const updatedQty = await applyMovement({
      item: locked, movementType, quantity, userId: user.id, checkoutId, notes,
      insufficientError: AppError.badRequest('Transaction rejected. Insufficient inventory quantity available.'),
    }, db);
    return { item: locked, newQty: updatedQty };
  });

  const isLowStock = item.category !== CATEGORIES.TOOL && newQty <= Number(item.min_reorder_level);
  if (isLowStock) {
    console.log(`[Low Stock System Alert] Item ${item.part_number} (${item.name}) has dropped below its threshold.`);
  }

  return {
    success: true,
    new_quantity: newQty,
    low_stock_warning: isLowStock,
    alert_message: isLowStock ? `Alert: ${item.name} has dropped below safety limits!` : null,
  };
}

/** Validates the cart and merges duplicate lines so each item is processed (and locked) once. */
function normaliseCart(cartItems) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw AppError.badRequest('Cart content payload is completely empty.');
  }
  const merged = new Map();
  for (const entry of cartItems) {
    const itemId = toId(entry?.item_id, 'item_id');
    const qty = toPositiveNumber(entry?.quantity_to_take, 'quantity_to_take');
    merged.set(itemId, (merged.get(itemId) || 0) + qty);
  }
  // Ascending id order gives every request the same lock order, preventing deadlocks.
  return [...merged.entries()].sort((a, b) => a[0] - b[0]);
}

async function checkoutCart(user, cartItems) {
  const lines = normaliseCart(cartItems);

  await withTransaction(async (db) => {
    for (const [itemId, takeQty] of lines) {
      const item = await lockExistingItem(
        itemId, db,
        AppError.badRequest(`Item ID ${itemId} does not exist in our active inventory schema.`),
      );

      const newQty = await applyMovement({
        item, movementType: MOVEMENT_TYPES.CHECK_OUT, quantity: takeQty, userId: user.id,
        notes: 'Cart checkout',
        insufficientError: AppError.badRequest(`Insufficient volume stock for item: ${item.name}.`),
      }, db);

      // Tools are never removed; a consumable that reaches zero is archived (soft
      // delete), so its movement history survives (finding P4).
      if (item.category !== CATEGORIES.TOOL && newQty === 0) {
        await itemRepo.archive(itemId, db);
      }
    }
  });

  return { success: true, message: 'Cart materials issued successfully.' };
}

const getCustody = (userId) => checkoutRepo.findToolsHeldByUser(userId);

module.exports = { logMovement, checkoutCart, getCustody };
