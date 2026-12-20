-- 002 Integrity: CHECK constraints and deliberate foreign keys
-- (findings P2/P4: audit tables had no FKs to users, no domain checks, and
--  item_checkouts.item_id cascaded deletes silently).
--
-- Production data cannot be inspected, so every new constraint is added NOT VALID
-- (enforced for all NEW writes immediately) and then VALIDATEd on a best-effort
-- basis: if legacy rows violate it the migration still succeeds, emits a WARNING
-- and leaves the constraint NOT VALID so the bad rows can be cleaned up later.

CREATE OR REPLACE FUNCTION pg_temp.lims_ensure_check(tbl text, con text, expr text) RETURNS void AS $f$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = con AND conrelid = ('public.' || tbl)::regclass) THEN
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID', tbl, con, expr);
  END IF;
  BEGIN
    EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', tbl, con);
  EXCEPTION WHEN check_violation THEN
    RAISE WARNING 'Constraint % on % left NOT VALID: existing rows violate it', con, tbl;
  END;
END $f$ LANGUAGE plpgsql;

-- on_delete: r = RESTRICT, n = SET NULL, c = CASCADE
CREATE OR REPLACE FUNCTION pg_temp.lims_ensure_fk(tbl text, col text, ref text, con text, on_delete "char") RETURNS void AS $f$
DECLARE r RECORD; have boolean := false;
BEGIN
  FOR r IN
    SELECT c.conname, c.confdeltype FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.conrelid = ('public.' || tbl)::regclass
      AND array_length(c.conkey, 1) = 1 AND a.attname = col
  LOOP
    IF r.conname = con AND r.confdeltype = on_delete THEN
      have := true;
    ELSE
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', tbl, r.conname);
    END IF;
  END LOOP;
  IF NOT have THEN
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.%I(id) ON DELETE %s NOT VALID',
      tbl, con, col, ref,
      CASE on_delete WHEN 'r' THEN 'RESTRICT' WHEN 'n' THEN 'SET NULL' ELSE 'CASCADE' END);
  END IF;
  BEGIN
    EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', tbl, con);
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE WARNING 'Foreign key % on % left NOT VALID: orphaned rows exist', con, tbl;
  END;
END $f$ LANGUAGE plpgsql;

-- Domain checks
SELECT pg_temp.lims_ensure_check('inventory_items', 'chk_inventory_items_category',
  $$category IN ('Component', 'Tool', 'Prototype')$$);
SELECT pg_temp.lims_ensure_check('inventory_items', 'chk_inventory_items_min_reorder',
  $$min_reorder_level >= 0$$);
SELECT pg_temp.lims_ensure_check('stock_movements', 'chk_stock_movements_type',
  $$movement_type IN ('CHECK_OUT', 'CHECK_IN', 'DISPOSAL')$$);
SELECT pg_temp.lims_ensure_check('stock_movements', 'chk_stock_movements_quantity',
  $$quantity_changed > 0 AND resulting_quantity >= 0$$);
SELECT pg_temp.lims_ensure_check('item_checkouts', 'chk_item_checkouts_quantity',
  $$quantity_taken > 0$$);

-- Foreign keys with deliberate ON DELETE behaviour:
--  * history rows may never silently disappear with an item  -> RESTRICT
--  * deleting a user must not erase the audit trail          -> SET NULL on movements,
--    RESTRICT on custody (a user who still holds tools cannot be removed)
SELECT pg_temp.lims_ensure_fk('stock_movements', 'item_id', 'inventory_items', 'fk_stock_movements_item',    'r');
SELECT pg_temp.lims_ensure_fk('stock_movements', 'user_id', 'users',           'fk_stock_movements_user',    'n');
SELECT pg_temp.lims_ensure_fk('item_checkouts',  'item_id', 'inventory_items', 'fk_item_checkouts_item',     'r');
SELECT pg_temp.lims_ensure_fk('item_checkouts',  'user_id', 'users',           'fk_item_checkouts_user',     'r');
