-- Schema reconstructed from the columns and tables the ORIGINAL application code
-- reads and writes (schema.sql in the original commit is incomplete: see report s.5).
-- Used only as a test fixture; Phase 4 replaces it with versioned migrations.
DROP TABLE IF EXISTS order_history, item_checkouts, stock_movements, inventory_items, locations, users CASCADE;

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('Admin','Manager','Technician')),
  name VARCHAR(255),
  designation VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE locations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('Room','Cabinet','Shelf','Bin','Slot')),
  parent_id INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  unique_locator_id VARCHAR(255) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory_items (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  part_number VARCHAR(100) NOT NULL UNIQUE,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  barcode_sku VARCHAR(100) UNIQUE,
  min_reorder_level NUMERIC(12,2) NOT NULL DEFAULT 10,
  category VARCHAR(50) NOT NULL DEFAULT 'Component',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_movements (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES inventory_items(id),
  user_id INTEGER,
  movement_type VARCHAR(30) NOT NULL,
  quantity_changed NUMERIC(12,2) NOT NULL,
  resulting_quantity NUMERIC(12,2) NOT NULL,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE item_checkouts (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  user_id INTEGER,
  quantity_taken NUMERIC(12,2) NOT NULL,
  checked_out_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_history (
  id SERIAL PRIMARY KEY,
  project_name VARCHAR(255) NOT NULL,
  ordered_for VARCHAR(255) NOT NULL,
  origin_source VARCHAR(255) NOT NULL,
  document_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
