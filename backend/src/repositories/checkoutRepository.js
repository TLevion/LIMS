const { pool } = require('../config/db');

async function insert({ itemId, userId, quantity }, db) {
  await db.query(
    'INSERT INTO item_checkouts (item_id, user_id, quantity_taken) VALUES ($1, $2, $3)',
    [itemId, userId, quantity],
  );
}

async function removeByIdForUser(checkoutId, userId, db) {
  await db.query('DELETE FROM item_checkouts WHERE id = $1 AND user_id = $2', [checkoutId, userId]);
}

/** Fallback return path: clears the user's oldest checkout row for the item. */
async function removeOldestForUser(itemId, userId, db) {
  await db.query(
    `DELETE FROM item_checkouts WHERE id = (
       SELECT id FROM item_checkouts WHERE item_id = $1 AND user_id = $2
       ORDER BY checked_out_at ASC LIMIT 1
     )`,
    [itemId, userId],
  );
}

async function existsForItem(itemId, db) {
  const { rows } = await db.query('SELECT 1 FROM item_checkouts WHERE item_id = $1 LIMIT 1', [itemId]);
  return rows.length > 0;
}

async function findToolsHeldByUser(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT ic.id AS checkout_id, ii.id AS item_id, ii.name, ii.part_number,
            ic.quantity_taken, ic.checked_out_at
     FROM item_checkouts ic
     JOIN inventory_items ii ON ic.item_id = ii.id
     WHERE ic.user_id = $1 AND ii.category = 'Tool' AND ii.deleted_at IS NULL
     ORDER BY ic.checked_out_at DESC`,
    [userId],
  );
  return rows;
}

module.exports = { insert, removeByIdForUser, removeOldestForUser, existsForItem, findToolsHeldByUser };
