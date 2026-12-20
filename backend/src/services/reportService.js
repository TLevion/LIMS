const { pool } = require('../config/db');

const SUMMARY_SQL = `
  SELECT
    COUNT(id) AS total_items,
    COALESCE(SUM(CASE WHEN quantity <= min_reorder_level AND category != 'Tool' THEN 1 ELSE 0 END), 0) AS low_stock_alerts,
    COALESCE(SUM(quantity), 0) AS total_units_in_stock
  FROM inventory_items
  WHERE deleted_at IS NULL`;

const LOW_STOCK_SQL = `
  SELECT id, name, part_number, quantity, min_reorder_level, category
  FROM inventory_items
  WHERE deleted_at IS NULL AND quantity <= min_reorder_level AND category != 'Tool'
  ORDER BY quantity ASC
  LIMIT 10`;

// LEFT JOINs keep checkout rows visible even if shelf stock has reached 0.
const TOOLS_HELD_SQL = `
  SELECT ic.id AS checkout_id, ii.part_number,
         COALESCE(ii.name, 'Unknown Asset Pool') AS tool_name,
         u.id AS user_id, u.email AS user_email,
         ic.quantity_taken, ic.checked_out_at
  FROM item_checkouts ic
  LEFT JOIN inventory_items ii ON ic.item_id = ii.id
  LEFT JOIN users u ON ic.user_id = u.id
  WHERE ii.category = 'Tool' OR (ii.category IS NULL AND ic.id IS NOT NULL)
  ORDER BY ic.checked_out_at DESC`;

// Movements of archived items are intentionally still listed: history is preserved.
const RECENT_MOVEMENTS_SQL = `
  SELECT sm.id, ii.name AS item_name, sm.movement_type, sm.quantity_changed,
         sm.created_at, u.email AS processed_by
  FROM stock_movements sm
  JOIN inventory_items ii ON sm.item_id = ii.id
  LEFT JOIN users u ON sm.user_id = u.id
  ORDER BY sm.created_at DESC
  LIMIT 5`;

/** The four independent queries now run in parallel instead of one after another (finding P9). */
async function getDashboard() {
  const [summary, lowStock, toolsHeld, movements] = await Promise.all([
    pool.query(SUMMARY_SQL),
    pool.query(LOW_STOCK_SQL),
    pool.query(TOOLS_HELD_SQL),
    pool.query(RECENT_MOVEMENTS_SQL),
  ]);

  return {
    summary: summary.rows[0],
    low_stock_items: lowStock.rows,
    tools_held: toolsHeld.rows,
    recent_movements: movements.rows,
  };
}

module.exports = { getDashboard };
