-- LIMS full target schema (snapshot after migration 006).
--
-- For a FRESH database you can load this file directly, or run `npm run migrate`
-- (equivalent: test/migrations.test.js proves both produce the same structure).
-- For an EXISTING database always use `npm run migrate`, never this file.
-- This file does not populate schema_migrations; after loading it on an empty
-- database run `npm run migrate` once to record the versions (all steps are no-ops).

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('Admin', 'Manager', 'Technician')),
  name          VARCHAR(255),
  designation   VARCHAR(255),
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Location hierarchy (self-referential). unique_locator_id is the composed path, e.g. CbA,Shf2,Bin3
CREATE TABLE IF NOT EXISTS locations (
  id                SERIAL PRIMARY KEY,
  name              VARCHAR(255) NOT NULL,
  type              VARCHAR(50)  NOT NULL CHECK (type IN ('Room', 'Cabinet', 'Shelf', 'Bin', 'Slot')),
  parent_id         INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  unique_locator_id VARCHAR(255),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX        IF NOT EXISTS idx_locations_parent_id          ON locations(parent_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_locations_unique_locator_id   ON locations(unique_locator_id);

-- Inventory items map to the lowest-tier location only.
-- deleted_at IS NOT NULL = archived (soft deleted); history in stock_movements is kept.
CREATE TABLE IF NOT EXISTS inventory_items (
  id                SERIAL PRIMARY KEY,
  name              VARCHAR(255)   NOT NULL,
  part_number       VARCHAR(100)   NOT NULL,
  quantity          NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  location_id       INTEGER,
  barcode_sku       VARCHAR(100),
  min_reorder_level NUMERIC(12, 2) NOT NULL DEFAULT 10,
  category          VARCHAR(50)    NOT NULL DEFAULT 'Component',
  deleted_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_inventory_items_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
  CONSTRAINT chk_inventory_items_active_location CHECK (deleted_at IS NOT NULL OR location_id IS NOT NULL),
  CONSTRAINT chk_inventory_items_category CHECK (category IN ('Component', 'Tool', 'Prototype')),
  CONSTRAINT chk_inventory_items_min_reorder CHECK (min_reorder_level >= 0)
);
CREATE INDEX        IF NOT EXISTS idx_inventory_items_location_id       ON inventory_items(location_id);
CREATE INDEX        IF NOT EXISTS idx_inventory_items_active_category   ON inventory_items(category) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_items_part_number_active ON inventory_items(part_number) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_items_barcode_sku_active ON inventory_items(barcode_sku)
  WHERE deleted_at IS NULL AND barcode_sku IS NOT NULL;

-- Append-only audit log of every stock change (single write path: stockService.applyMovement)
CREATE TABLE IF NOT EXISTS stock_movements (
  id                 SERIAL PRIMARY KEY,
  item_id            INTEGER        NOT NULL,
  user_id            INTEGER,
  movement_type      VARCHAR(30)    NOT NULL,
  quantity_changed   NUMERIC(12, 2) NOT NULL,
  resulting_quantity NUMERIC(12, 2) NOT NULL,
  notes              TEXT DEFAULT '',
  created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_stock_movements_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT,
  CONSTRAINT fk_stock_movements_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_stock_movements_type CHECK (movement_type IN ('CHECK_OUT', 'CHECK_IN', 'DISPOSAL')),
  CONSTRAINT chk_stock_movements_quantity CHECK (quantity_changed > 0 AND resulting_quantity >= 0)
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_item_created ON stock_movements(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created      ON stock_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_user         ON stock_movements(user_id);

-- Custody ledger: who currently holds which TOOL (returnable assets only; see report s.10.4)
CREATE TABLE IF NOT EXISTS item_checkouts (
  id             SERIAL PRIMARY KEY,
  item_id        INTEGER        NOT NULL,
  user_id        INTEGER,
  quantity_taken NUMERIC(12, 2) NOT NULL,
  checked_out_at TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_item_checkouts_item FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE RESTRICT,
  CONSTRAINT fk_item_checkouts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT chk_item_checkouts_quantity CHECK (quantity_taken > 0)
);
CREATE INDEX IF NOT EXISTS idx_item_checkouts_item_user ON item_checkouts(item_id, user_id, checked_out_at);
CREATE INDEX IF NOT EXISTS idx_item_checkouts_user      ON item_checkouts(user_id, checked_out_at DESC);

CREATE TABLE IF NOT EXISTS order_history (
  id                 SERIAL PRIMARY KEY,
  project_name       VARCHAR(255) NOT NULL,
  ordered_for        VARCHAR(255) NOT NULL,
  origin_source      VARCHAR(255) NOT NULL,
  document_image_url TEXT,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_history_created ON order_history(created_at DESC);
