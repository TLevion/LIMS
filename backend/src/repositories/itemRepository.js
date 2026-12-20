const { pool } = require('../config/db');

const LOOKUP_COLUMNS = 'id, name, part_number, quantity, location_id, barcode_sku, min_reorder_level, category';

// Soft-deleted (archived) items are invisible to every query in this file except
// archive() itself; their stock_movements history stays in the database (finding P4).

async function findByPartNumber(partNumber, db = pool) {
  const { rows } = await db.query(
    `SELECT ${LOOKUP_COLUMNS} FROM inventory_items WHERE UPPER(part_number) = $1 AND deleted_at IS NULL`,
    [partNumber],
  );
  return rows[0] || null;
}

async function findByBarcode(barcode, db = pool) {
  const { rows } = await db.query(
    `SELECT ${LOOKUP_COLUMNS} FROM inventory_items WHERE barcode_sku = $1 AND deleted_at IS NULL`,
    [barcode],
  );
  return rows[0] || null;
}

async function findConflicting({ partNumber, barcode }, db = pool) {
  const { rows } = await db.query(
    `SELECT id, name, part_number, quantity, location_id
     FROM inventory_items
     WHERE deleted_at IS NULL AND (UPPER(part_number) = $1 OR barcode_sku = $2) LIMIT 1`,
    [partNumber, barcode],
  );
  return rows[0] || null;
}

async function insert(item, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO inventory_items (name, part_number, quantity, location_id, barcode_sku, min_reorder_level, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [item.name, item.partNumber, item.quantity, item.locationId, item.barcode, item.minReorderLevel, item.category],
  );
  return rows[0];
}

/** Row-locks an item for the duration of the surrounding transaction. */
async function lockById(id, db) {
  const { rows } = await db.query(
    `SELECT id, quantity, min_reorder_level, name, part_number, category
     FROM inventory_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );
  return rows[0] || null;
}

async function updateQuantity(id, quantity, db) {
  await db.query('UPDATE inventory_items SET quantity = $1, updated_at = NOW() WHERE id = $2', [quantity, id]);
}

async function existsAtLocation(locationId, db = pool) {
  const { rows } = await db.query('SELECT 1 FROM inventory_items WHERE location_id = $1 AND deleted_at IS NULL LIMIT 1', [locationId]);
  return rows.length > 0;
}

/**
 * Soft delete: marks the item archived and keeps its stock_movements history.
 * Replaces purge(), which deleted the audit rows (finding P4).
 */
async function archive(id, db) {
  const { rows } = await db.query(
    `UPDATE inventory_items SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    [id],
  );
  return rows[0] || null;
}

async function search(pattern, db = pool) {
  const { rows } = await db.query(
    `SELECT
       i.id, i.name, i.part_number,
       i.quantity AS total_quantity,
       i.category,
       l.name AS location_name,
       l.unique_locator_id,
       COALESCE(
         JSON_AGG(
           JSON_BUILD_OBJECT(
             'user_id', c.user_id,
             'user_email', u.email,
             'quantity_held', c.quantity_taken,
             'time_taken', c.checked_out_at
           )
         ) FILTER (WHERE c.id IS NOT NULL), '[]'
       ) AS active_holders
     FROM inventory_items i
     LEFT JOIN locations l ON i.location_id = l.id
     LEFT JOIN item_checkouts c ON i.id = c.item_id AND i.category = 'Tool'
     LEFT JOIN users u ON c.user_id = u.id
     WHERE i.deleted_at IS NULL
       AND (i.name ILIKE $1 OR i.part_number ILIKE $1 OR l.unique_locator_id ILIKE $1)
     GROUP BY i.id, l.id
     ORDER BY i.name ASC`,
    [pattern],
  );
  return rows;
}

module.exports = {
  findByPartNumber, findByBarcode, findConflicting, insert,
  lockById, updateQuantity, existsAtLocation, archive, search,
};
