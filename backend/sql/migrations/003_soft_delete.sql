-- 003 Soft delete for inventory items (finding P4: audit loss)
-- deleteItem and zero-stock cart checkout used to DELETE stock_movements rows.
-- Items are now archived with deleted_at; their movement history is kept.

ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- part_number / barcode_sku were globally UNIQUE. An archived item must not block
-- re-registering the same part number later (e.g. restocking a consumable that hit
-- zero), so uniqueness is enforced among ACTIVE items only.
DO $$
DECLARE r RECORD;
BEGIN
  -- drop every non-partial single-column unique constraint / index on these columns
  FOR r IN
    SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'u' AND c.conrelid = 'public.inventory_items'::regclass
      AND array_length(c.conkey, 1) = 1 AND a.attname IN ('part_number', 'barcode_sku')
  LOOP
    EXECUTE format('ALTER TABLE public.inventory_items DROP CONSTRAINT %I', r.conname);
  END LOOP;

  FOR r IN
    SELECT ic.relname FROM pg_index i
    JOIN pg_class ic ON ic.oid = i.indexrelid
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.inventory_items'::regclass
      AND i.indisunique AND i.indnkeyatts = 1 AND i.indpred IS NULL
      AND NOT i.indisprimary AND a.attname IN ('part_number', 'barcode_sku')
  LOOP
    EXECUTE format('DROP INDEX public.%I', r.relname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_items_part_number_active
  ON inventory_items (part_number) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_items_barcode_sku_active
  ON inventory_items (barcode_sku) WHERE deleted_at IS NULL AND barcode_sku IS NOT NULL;

-- An archived item may outlive its shelf: deleting a location that only holds
-- archived items sets their location_id to NULL instead of being blocked.
-- ACTIVE items must always have a location (CHECK below).
ALTER TABLE inventory_items ALTER COLUMN location_id DROP NOT NULL;

DO $$
DECLARE r RECORD; have boolean := false;
BEGIN
  FOR r IN
    SELECT c.conname, c.confdeltype FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.conrelid = 'public.inventory_items'::regclass
      AND array_length(c.conkey, 1) = 1 AND a.attname = 'location_id'
  LOOP
    IF r.conname = 'fk_inventory_items_location' AND r.confdeltype = 'n' THEN have := true;
    ELSE EXECUTE format('ALTER TABLE public.inventory_items DROP CONSTRAINT %I', r.conname);
    END IF;
  END LOOP;
  IF NOT have THEN
    ALTER TABLE inventory_items ADD CONSTRAINT fk_inventory_items_location
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_inventory_items_active_location'
                 AND conrelid = 'public.inventory_items'::regclass) THEN
    ALTER TABLE inventory_items ADD CONSTRAINT chk_inventory_items_active_location
      CHECK (deleted_at IS NOT NULL OR location_id IS NOT NULL);
  END IF;
END $$;
