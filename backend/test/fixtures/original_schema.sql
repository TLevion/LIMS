-- The schema.sql committed in the ORIGINAL commit (3ff3f57), kept verbatim as a test fixture:
-- a production-like database that already has SOME of the objects.
-- Location hierarchy (self-referential)
CREATE TABLE IF NOT EXISTS locations (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  type        VARCHAR(50)  NOT NULL CHECK (type IN ('Room', 'Cabinet', 'Shelf', 'Bin', 'Slot')),
  parent_id   INTEGER REFERENCES locations(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_locations_parent_id ON locations(parent_id);

-- Inventory items map to the lowest-tier location only
CREATE TABLE IF NOT EXISTS inventory_items (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(255) NOT NULL,
  part_number   VARCHAR(100) NOT NULL UNIQUE,
  quantity      NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  location_id   INTEGER NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  daily_demand  NUMERIC(12, 4) DEFAULT 0,
  lead_time     INTEGER DEFAULT 0,
  safety_stock  NUMERIC(12, 2) DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_location_id ON inventory_items(location_id);

-- Users for JWT / RBAC
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('Admin', 'Manager', 'Technician')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
