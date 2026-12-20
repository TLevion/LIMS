/**
 * Phase 4: migration tests. Run against a real PostgreSQL database:
 *   TEST_DATABASE_URL=postgres://user:pass@localhost/lims_test npm test
 * DESTRUCTIVE: every test drops and recreates the public schema. Never point it
 * at a real database. Skipped automatically when TEST_DATABASE_URL is not set.
 */
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Pool } = require('pg');
const { migrate, status, loadMigrations, MIGRATIONS_DIR } = require('../src/db/migrate');

const DB_URL = process.env.TEST_DATABASE_URL;
const maybe = DB_URL ? describe : describe.skip;
const fixture = (name) => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

/** Structure fingerprint independent of column order and of auto-generated index names. */
async function snapshot(pool) {
  const cols = await pool.query(`
    SELECT table_name || '.' || column_name || ' ' || data_type || ' null=' || is_nullable ||
           ' default=' || COALESCE(regexp_replace(column_default, 'nextval\\(.*\\)', 'serial'), '-') AS v
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> 'schema_migrations'`);
  const idx = await pool.query(`
    SELECT regexp_replace(indexdef, 'INDEX \\S+ ON', 'INDEX ON') AS v
    FROM pg_indexes WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`);
  const cons = await pool.query(`
    SELECT conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) AS v
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND contype IN ('c', 'f')
      AND conrelid::regclass::text <> 'schema_migrations'`);
  const sorted = (r) => r.rows.map((x) => x.v).sort();
  return { columns: sorted(cols), indexes: sorted(idx), constraints: sorted(cons) };
}

maybe('migrations (Phase 4)', () => {
  let pool;
  before(() => { pool = new Pool({ connectionString: DB_URL }); });
  after(() => pool.end());
  beforeEach(() => pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'));

  const LATEST = () => loadMigrations().map((m) => m.version);

  test('fresh install: migrations build the full target schema on an empty database', async () => {
    const ran = await migrate(pool);
    assert.equal(ran.length, 5);
    const { rows } = await pool.query('SELECT version FROM schema_migrations ORDER BY version');
    assert.deepEqual(rows.map((r) => r.version), LATEST());
    const tables = (await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")).rows.map((r) => r.table_name);
    for (const t of ['users', 'locations', 'inventory_items', 'stock_movements', 'item_checkouts', 'order_history']) {
      assert.ok(tables.includes(t), `missing table ${t}`);
    }
    const dropped = await pool.query("SELECT 1 FROM information_schema.columns WHERE table_name='inventory_items' AND column_name IN ('daily_demand','lead_time','safety_stock')");
    assert.equal(dropped.rowCount, 0, 'unused columns must be gone (P10)');
  });

  test('running the runner again is a no-op', async () => {
    await migrate(pool);
    assert.deepEqual(await migrate(pool), []);
    assert.ok((await status(pool)).every((m) => m.applied && !m.changed));
  });

  test('every SQL file is idempotent on its own (run all five twice in order)', async () => {
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
    for (let pass = 0; pass < 2; pass++) {
      for (const f of files) await pool.query(fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'));
    }
    const s = await snapshot(pool);
    assert.ok(s.constraints.some((c) => c.includes('chk_stock_movements_type')));
  });

  test('upgrade: legacy-fixture database keeps its rows and reaches the target schema', async () => {
    await pool.query(fixture('legacy_schema.sql'));
    await pool.query(`
      INSERT INTO users (email, password_hash, role, name) VALUES ('a@t.io', 'x', 'Admin', 'A');
      INSERT INTO locations (name, type, unique_locator_id) VALUES ('Cab', 'Cabinet', 'Cab');
      INSERT INTO inventory_items (name, part_number, quantity, location_id, barcode_sku, category)
        VALUES ('Meter', 'T-1', 3, 1, 'B1', 'Tool');
      INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity)
        VALUES (1, 1, 'CHECK_OUT', 1, 2);
      INSERT INTO item_checkouts (item_id, user_id, quantity_taken) VALUES (1, 1, 1);`);
    await migrate(pool);
    const counts = await pool.query(`SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM inventory_items) i,
      (SELECT COUNT(*) FROM stock_movements) m, (SELECT COUNT(*) FROM item_checkouts) c`);
    assert.deepEqual(Object.values(counts.rows[0]).map(Number), [1, 1, 1, 1]);
    const item = (await pool.query('SELECT deleted_at FROM inventory_items')).rows[0];
    assert.equal(item.deleted_at, null);
  });

  test('upgraded legacy database is structurally identical to a fresh install', async () => {
    await pool.query(fixture('legacy_schema.sql'));
    await migrate(pool);
    const upgraded = await snapshot(pool);
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate(pool);
    assert.deepEqual(upgraded, await snapshot(pool));
  });

  test('sql/schema.sql is structurally identical to what the migrations produce', async () => {
    await migrate(pool);
    const viaMigrations = await snapshot(pool);
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await pool.query(fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8'));
    assert.deepEqual(await snapshot(pool), viaMigrations);
  });

  test('upgrade from the ORIGINAL committed schema.sql (missing tables and columns)', async () => {
    await pool.query(fixture('original_schema.sql'));
    await pool.query(`INSERT INTO locations (name, type) VALUES ('Room 1', 'Room');
      INSERT INTO inventory_items (name, part_number, quantity, location_id, daily_demand) VALUES ('Wire', 'W-1', 5, 1, 2.5);`);
    await migrate(pool);
    const row = (await pool.query('SELECT category, min_reorder_level, deleted_at FROM inventory_items')).rows[0];
    assert.equal(row.category, 'Component');
    assert.equal(Number(row.min_reorder_level), 10);
    assert.equal(row.deleted_at, null);
    await pool.query("INSERT INTO users (email, password_hash, role, name) VALUES ('n@t.io','x','Admin','N')"); // users.name now exists
  });

  test('dirty production-like data does not block the upgrade; new writes are still protected', async () => {
    await pool.query(fixture('legacy_schema.sql'));
    await pool.query(`
      INSERT INTO locations (name, type, unique_locator_id) VALUES ('Cab', 'Cabinet', 'Cab');
      INSERT INTO inventory_items (name, part_number, quantity, location_id, category) VALUES ('X', 'X-1', 1, 1, 'Gadget');
      INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity)
        VALUES (1, 4242, 'LEGACY_TYPE', -3, 1);`);
    await migrate(pool); // must not throw
    const notValid = (await pool.query(`SELECT conname FROM pg_constraint WHERE NOT convalidated AND connamespace='public'::regnamespace ORDER BY 1`)).rows.map((r) => r.conname);
    assert.deepEqual(notValid, ['chk_inventory_items_category', 'chk_stock_movements_quantity', 'chk_stock_movements_type', 'fk_stock_movements_user']);
    await assert.rejects(pool.query("INSERT INTO stock_movements (item_id, movement_type, quantity_changed, resulting_quantity) VALUES (1,'HACK',1,1)"), { code: '23514' });
    await assert.rejects(pool.query("INSERT INTO inventory_items (name, part_number, location_id, category) VALUES ('Y','Y-1',1,'Weapon')"), { code: '23514' });
    await assert.rejects(pool.query("INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity) VALUES (1,31337,'CHECK_IN',1,2)"), { code: '23503' });
  });

  test('a modified, already-applied migration is refused', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    for (const f of fs.readdirSync(MIGRATIONS_DIR)) fs.copyFileSync(path.join(MIGRATIONS_DIR, f), path.join(dir, f));
    await migrate(pool, { dir });
    fs.appendFileSync(path.join(dir, '004_indexes.sql'), '\n-- tampered\n');
    await assert.rejects(migrate(pool, { dir }), /modified after it was applied/);
  });

  test('a failing migration rolls back completely and is not recorded', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    fs.writeFileSync(path.join(dir, '001_ok.sql'), 'CREATE TABLE t_ok (id int);');
    fs.writeFileSync(path.join(dir, '002_bad.sql'), 'CREATE TABLE t_half (id int); SELECT 1/0;');
    await assert.rejects(migrate(pool, { dir }), /002_bad failed/);
    const t = (await pool.query("SELECT to_regclass('t_ok') ok, to_regclass('t_half') half")).rows[0];
    assert.ok(t.ok); assert.equal(t.half, null);
    assert.deepEqual((await pool.query('SELECT version FROM schema_migrations')).rows.map((r) => r.version), ['001']);
  });

  describe('schema-level guarantees', () => {
    beforeEach(async () => {
      await migrate(pool);
      await pool.query(`
        INSERT INTO users (email, password_hash, role) VALUES ('a@t.io', 'x', 'Admin');
        INSERT INTO locations (name, type, unique_locator_id) VALUES ('Cab', 'Cabinet', 'Cab');
        INSERT INTO inventory_items (name, part_number, quantity, location_id, barcode_sku) VALUES ('Wire', 'W-1', 5, 1, 'B-1');
        INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity) VALUES (1, 1, 'CHECK_OUT', 1, 4);`);
    });

    test('an item with movement history cannot be hard-deleted (RESTRICT)', async () => {
      await assert.rejects(pool.query('DELETE FROM inventory_items WHERE id = 1'), { code: '23503' });
    });
    test('an archived item frees its part number and barcode for re-registration', async () => {
      await assert.rejects(pool.query("INSERT INTO inventory_items (name, part_number, location_id) VALUES ('Dup','W-1',1)"), { code: '23505' });
      await pool.query('UPDATE inventory_items SET deleted_at = NOW() WHERE id = 1');
      await pool.query("INSERT INTO inventory_items (name, part_number, location_id, barcode_sku) VALUES ('Wire v2','W-1',1,'B-1')");
    });
    test('deleting a location that only holds archived items keeps their history (SET NULL)', async () => {
      await pool.query('UPDATE inventory_items SET deleted_at = NOW() WHERE id = 1');
      await pool.query('DELETE FROM locations WHERE id = 1');
      assert.equal((await pool.query('SELECT location_id FROM inventory_items WHERE id = 1')).rows[0].location_id, null);
      assert.equal((await pool.query('SELECT COUNT(*)::int n FROM stock_movements')).rows[0].n, 1);
    });
    test('an ACTIVE item can never lose its location', async () => {
      await assert.rejects(pool.query('DELETE FROM locations WHERE id = 1'), { code: '23514' });
    });
    test('deleting a user keeps the audit rows (SET NULL) but is blocked while they hold a tool', async () => {
      await pool.query("INSERT INTO item_checkouts (item_id, user_id, quantity_taken) VALUES (1, 1, 1)");
      await assert.rejects(pool.query('DELETE FROM users WHERE id = 1'), { code: '23503' });
      await pool.query('DELETE FROM item_checkouts');
      await pool.query('DELETE FROM users WHERE id = 1');
      assert.equal((await pool.query('SELECT user_id FROM stock_movements')).rows[0].user_id, null);
    });
  });
});
