-- 004 Indexes for the access paths the application actually uses.

-- custody: "who holds this item" / "oldest checkout of item X by user Y" / "tools held by user"
CREATE INDEX IF NOT EXISTS idx_item_checkouts_item_user ON item_checkouts (item_id, user_id, checked_out_at);
CREATE INDEX IF NOT EXISTS idx_item_checkouts_user      ON item_checkouts (user_id, checked_out_at DESC);

-- audit log: per-item history, global "recent movements", per-user history
CREATE INDEX IF NOT EXISTS idx_stock_movements_item_created ON stock_movements (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created      ON stock_movements (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_user         ON stock_movements (user_id);

-- dashboard / low-stock queries only look at active items
CREATE INDEX IF NOT EXISTS idx_inventory_items_active_category
  ON inventory_items (category) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_history_created ON order_history (created_at DESC);
