-- 001 Baseline schema (finding P2: schema drift)
-- Brings ANY database (empty, original schema.sql, or the drifted production DB)
-- to the schema the application code has always depended on.
-- Idempotent: every statement is IF NOT EXISTS / guarded, so it is safe to re-run
-- and safe on a database that already contains some of these objects.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('Admin', 'Manager', 'Technician')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  type        VARCHAR(50)  NOT NULL CHECK (type IN ('Room', 'Cabinet', 'Shelf', 'Bin', 'Slot')),
  parent_id   INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(255) NOT NULL,
  part_number   VARCHAR(100) NOT NULL UNIQUE,
  quantity      NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  location_id   INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  daily_demand  NUMERIC(12, 4) DEFAULT 0,   -- dropped again in 005 (finding P10)
  lead_time     INTEGER DEFAULT 0,          -- dropped again in 005
  safety_stock  NUMERIC(12, 2) DEFAULT 0,   -- dropped again in 005
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id                 SERIAL PRIMARY KEY,
  item_id            INTEGER NOT NULL REFERENCES inventory_items(id),
  user_id            INTEGER,
  movement_type      VARCHAR(30) NOT NULL,
  quantity_changed   NUMERIC(12, 2) NOT NULL,
  resulting_quantity NUMERIC(12, 2) NOT NULL,
  notes              TEXT DEFAULT '',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS item_checkouts (
  id             SERIAL PRIMARY KEY,
  item_id        INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  user_id        INTEGER,
  quantity_taken NUMERIC(12, 2) NOT NULL,
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_history (
  id                 SERIAL PRIMARY KEY,
  project_name       VARCHAR(255) NOT NULL,
  ordered_for        VARCHAR(255) NOT NULL,
  origin_source      VARCHAR(255) NOT NULL,
  document_image_url TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Columns the code uses but the original schema.sql never declared.
ALTER TABLE users           ADD COLUMN IF NOT EXISTS name              VARCHAR(255);
ALTER TABLE users           ADD COLUMN IF NOT EXISTS designation       VARCHAR(255);
ALTER TABLE locations       ADD COLUMN IF NOT EXISTS unique_locator_id VARCHAR(255);
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS barcode_sku       VARCHAR(100);
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS min_reorder_level NUMERIC(12, 2) NOT NULL DEFAULT 10;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS category          VARCHAR(50)    NOT NULL DEFAULT 'Component';

-- Uniqueness the code relies on (ON CONFLICT (unique_locator_id), 409 on barcode clash).
-- A production DB may already have an equivalent unique constraint under an unknown
-- name, so only create the index when no single-column unique index exists yet.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('locations',       'unique_locator_id', 'uq_locations_unique_locator_id'),
      ('inventory_items', 'barcode_sku',       'uq_inventory_items_barcode_sku')
    ) AS t(tbl, col, idx)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_index i
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
      WHERE i.indrelid = ('public.' || r.tbl)::regclass
        AND i.indisunique AND i.indnkeyatts = 1   -- partial indexes (see 003) also count
        AND a.attname = r.col
    ) THEN
      EXECUTE format('CREATE UNIQUE INDEX %I ON public.%I (%I)', r.idx, r.tbl, r.col);
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_locations_parent_id        ON locations(parent_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_location_id ON inventory_items(location_id);
