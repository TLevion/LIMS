/**
 * End-to-end API tests. Run against a real PostgreSQL database:
 *   TEST_DATABASE_URL=postgres://user:pass@localhost/lims_test npm test
 * Skipped automatically when TEST_DATABASE_URL is not set.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { migrate } = require('../src/db/migrate');

const DB_URL = process.env.TEST_DATABASE_URL;
const maybe = DB_URL ? describe : describe.skip;

maybe('LIMS API (refactored)', () => {
  let server; let base; let pool; const tokens = {};

  const call = async (method, url, { token, body } = {}) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };

  before(async () => {
    process.env.DATABASE_URL = DB_URL;
    process.env.JWT_SECRET = 'integration-test-secret-0123456789abcdef-XYZ';
    process.env.LOGIN_RATE_MAX = '1000'; // the rate limiter is covered in security.test.js
    process.env.NODE_ENV = 'test';
    ({ pool } = require('../src/config/db'));
    // Start from the schema reconstructed from the ORIGINAL code, then upgrade it with
    // the Phase 4 migrations, so every API test exercises the migrated schema.
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await pool.query(fs.readFileSync(path.join(__dirname, 'fixtures/legacy_schema.sql'), 'utf8'));
    await migrate(pool);

    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Passw0rd!', 4);
    for (const [role, email] of [['Admin', 'admin@t.io'], ['Manager', 'mgr@t.io'], ['Technician', 'tech@t.io']]) {
      await pool.query(
        'INSERT INTO users (email, password_hash, role, name, designation) VALUES ($1,$2,$3,$4,$5)',
        [email, hash, role, `${role} User`, 'Tester'],
      );
    }

    const app = require('../src/app');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;

    for (const [role, email] of [['Admin', 'admin@t.io'], ['Manager', 'mgr@t.io'], ['Technician', 'tech@t.io']]) {
      const r = await call('POST', '/api/auth/login', { body: { email, password: 'Passw0rd!', role } });
      tokens[role] = r.body.token;
    }
  });

  after(async () => { server.close(); await pool.end(); });

  describe('auth', () => {
    test('login returns token and user profile', async () => {
      const r = await call('POST', '/api/auth/login', { body: { email: 'ADMIN@t.io ', password: 'Passw0rd!', role: 'Admin' } });
      assert.equal(r.status, 200);
      assert.equal(r.body.user.designation, 'Tester');
    });
    test('wrong password and wrong role give the same generic 401', async () => {
      const a = await call('POST', '/api/auth/login', { body: { email: 'admin@t.io', password: 'nope', role: 'Admin' } });
      const b = await call('POST', '/api/auth/login', { body: { email: 'admin@t.io', password: 'Passw0rd!', role: 'Manager' } });
      assert.equal(a.status, 401); assert.equal(b.status, 401);
      assert.equal(a.body.error, b.body.error);
    });
    test('protected route without token is 401; bad token is 401', async () => {
      assert.equal((await call('GET', '/api/items/custody')).status, 401);
      assert.equal((await call('GET', '/api/items/custody', { token: 'garbage' })).status, 401);
    });
    test('only Admin can provision users', async () => {
      const payload = { email: 'new@t.io', password: 'Str0ngPass!word', name: 'N', designation: 'D', role: 'Technician' };
      assert.equal((await call('POST', '/api/auth/provision-user', { token: tokens.Manager, body: payload })).status, 403);
      assert.equal((await call('POST', '/api/auth/provision-user', { token: tokens.Admin, body: payload })).status, 201);
      assert.equal((await call('POST', '/api/auth/provision-user', { token: tokens.Admin, body: payload })).status, 409);
    });
  });

  describe('locations', () => {
    let cabinetId; let shelfId; let binId;
    test('builds Cabinet > Shelf > Bin with composed locator ids', async () => {
      const cab = await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Cabinet A', type: 'Cabinet' } });
      assert.equal(cab.status, 201); assert.equal(cab.body.location.unique_locator_id, 'CbA');
      cabinetId = cab.body.location.id;
      const shelf = await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Shelf 2', type: 'Shelf', parent_id: cabinetId } });
      shelfId = shelf.body.location.id;
      const bin = await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Bin 3', type: 'Bin', parent_id: shelfId } });
      binId = bin.body.location.id;
      assert.equal(bin.body.location.unique_locator_id, 'CbA,Shf2,Bin3');
      globalThis.__binId = binId;
    });
    test('re-creating an existing node returns 200 (idempotent)', async () => {
      const r = await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Cabinet A', type: 'Cabinet' } });
      assert.equal(r.status, 200);
    });
    test('invalid type is rejected with 400 instead of a database error', async () => {
      const r = await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'X', type: 'Garage' } });
      assert.equal(r.status, 400);
    });
    test('child without parent is 400; Technician cannot create (403)', async () => {
      assert.equal((await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'S', type: 'Shelf' } })).status, 400);
      assert.equal((await call('POST', '/api/items/locations', { token: tokens.Technician, body: { name: 'Z', type: 'Cabinet' } })).status, 403);
    });
    test('tree is readable by every role; manifest only by management', async () => {
      assert.equal((await call('GET', '/api/items/locations/tree', { token: tokens.Technician })).status, 200);
      assert.equal((await call('GET', '/api/items/locations/manifest', { token: tokens.Technician })).status, 403);
      assert.equal((await call('GET', '/api/items/locations/manifest', { token: tokens.Admin })).status, 200);
    });
    test('cannot delete a node that still has children', async () => {
      const r = await call('DELETE', `/api/items/locations/${cabinetId}`, { token: tokens.Manager });
      assert.equal(r.status, 400);
    });
  });

  describe('items', () => {
    const binId = () => globalThis.__binId;
    test('manager creates item; part number normalised; defaults applied', async () => {
      const r = await call('POST', '/api/items', { token: tokens.Manager, body: { name: ' Resistor 10k ', part_number: ' r-10k ', quantity: 100, location_id: binId(), barcode_sku: 'BC-1' } });
      assert.equal(r.status, 201);
      assert.equal(r.body.item.part_number, 'R-10K');
      assert.equal(r.body.item.category, 'Component');
      assert.equal(Number(r.body.item.min_reorder_level), 10);
    });
    test('duplicate part number returns 409 with the existing item', async () => {
      const r = await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Dup', part_number: 'R-10K', quantity: 1, location_id: binId() } });
      assert.equal(r.status, 409);
      assert.equal(r.body.existingItem.part_number, 'R-10K');
    });
    test('validation: bad category, negative quantity, junk location are all 400', async () => {
      const base = { name: 'N', part_number: 'V-1', quantity: 1, location_id: binId() };
      assert.equal((await call('POST', '/api/items', { token: tokens.Manager, body: { ...base, category: 'Weapon' } })).status, 400);
      assert.equal((await call('POST', '/api/items', { token: tokens.Manager, body: { ...base, quantity: -5 } })).status, 400);
      assert.equal((await call('POST', '/api/items', { token: tokens.Manager, body: { ...base, location_id: 'abc' } })).status, 400);
    });
    test('technician cannot create items', async () => {
      const r = await call('POST', '/api/items', { token: tokens.Technician, body: { name: 'N', part_number: 'T-1', quantity: 1, location_id: binId() } });
      assert.equal(r.status, 403);
    });
    test('lookup by part number and by barcode includes breadcrumb and category', async () => {
      const a = await call('GET', '/api/items/r-10k', { token: tokens.Technician });
      assert.equal(a.status, 200);
      assert.deepEqual(a.body.item.location_path.map((p) => p.type), ['Cabinet', 'Shelf', 'Bin']);
      assert.equal(a.body.item.category, 'Component');
      const b = await call('GET', '/api/items/scan/BC-1', { token: tokens.Technician });
      assert.equal(b.body.item.part_number, 'R-10K');
      assert.equal((await call('GET', '/api/items/scan/NOPE', { token: tokens.Technician })).status, 404);
    });
    test('search matches literally: a lone % does not match everything', async () => {
      assert.equal((await call('GET', '/api/items/search?query=resistor', { token: tokens.Technician })).body.results.length, 1);
      assert.equal((await call('GET', '/api/items/search?query=%25', { token: tokens.Technician })).body.results.length, 0);
      assert.equal((await call('GET', '/api/items/search?query=', { token: tokens.Technician })).status, 400);
    });
    test('non-numeric id on DELETE is a clean 400, not a 500', async () => {
      assert.equal((await call('DELETE', '/api/items/abc', { token: tokens.Manager })).status, 400);
    });
  });

  describe('stock movements (security-critical rules)', () => {
    const move = (token, body) => call('POST', '/api/items/movement', { token, body });
    const qty = async () => Number((await call('GET', '/api/items/R-10K', { token: tokens.Admin })).body.item.quantity);
    let itemId;
    before(async () => { itemId = (await call('GET', '/api/items/R-10K', { token: tokens.Admin })).body.item.id; });

    test('CHECK_OUT reduces stock and reports low-stock warning at threshold', async () => {
      const r = await move(tokens.Technician, { item_id: itemId, movement_type: 'CHECK_OUT', quantity_changed: 90 });
      assert.equal(r.status, 200); assert.equal(r.body.new_quantity, 10); assert.equal(r.body.low_stock_warning, true);
    });
    test('unknown movement_type is rejected and stock is unchanged', async () => {
      const before = await qty();
      const r = await move(tokens.Technician, { item_id: itemId, movement_type: 'FREE_MONEY', quantity_changed: 1000 });
      assert.equal(r.status, 400); assert.equal(await qty(), before);
    });
    test('negative quantity cannot reverse direction', async () => {
      const before = await qty();
      const r = await move(tokens.Technician, { item_id: itemId, movement_type: 'CHECK_OUT', quantity_changed: -1000 });
      assert.equal(r.status, 400); assert.equal(await qty(), before);
    });
    test('zero, NaN and string quantities are rejected', async () => {
      for (const q of [0, 'abc', null, Infinity]) {
        assert.equal((await move(tokens.Technician, { item_id: itemId, movement_type: 'CHECK_IN', quantity_changed: q })).status, 400);
      }
    });
    test('cannot take more than is in stock', async () => {
      assert.equal((await move(tokens.Technician, { item_id: itemId, movement_type: 'DISPOSAL', quantity_changed: 999 })).status, 400);
    });
    test('unknown item is 404', async () => {
      assert.equal((await move(tokens.Technician, { item_id: 987654, movement_type: 'CHECK_IN', quantity_changed: 1 })).status, 404);
    });
    test('concurrent check-outs never oversell (row locking holds)', async () => {
      await move(tokens.Admin, { item_id: itemId, movement_type: 'CHECK_IN', quantity_changed: 40 }); // stock = 50
      const results = await Promise.all(Array.from({ length: 10 }, () =>
        move(tokens.Technician, { item_id: itemId, movement_type: 'CHECK_OUT', quantity_changed: 10 })));
      assert.equal(results.filter((r) => r.status === 200).length, 5);
      assert.equal(await qty(), 0);
    });
    test('audit rows are written for every successful movement', async () => {
      const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM stock_movements WHERE item_id = $1', [itemId]);
      assert.equal(rows[0].n, 7); // 1 + 1 check-in + 5 check-outs
    });
  });

  describe('tool custody and cart checkout', () => {
    let toolId; let partId;
    before(async () => {
      const bin = globalThis.__binId;
      toolId = (await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Multimeter', part_number: 'TOOL-1', quantity: 3, location_id: bin, category: 'Tool' } })).body.item.id;
      partId = (await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Screws', part_number: 'SCR-1', quantity: 5, location_id: bin } })).body.item.id;
    });
    test('checking out a Tool records custody; returning it clears custody', async () => {
      await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: toolId, movement_type: 'CHECK_OUT', quantity_changed: 1 } });
      const held = await call('GET', '/api/items/custody', { token: tokens.Technician });
      assert.equal(held.body.custody.length, 1);
      const r = await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: toolId, movement_type: 'CHECK_IN', quantity_changed: 1, checkout_id: held.body.custody[0].checkout_id } });
      assert.equal(r.status, 200);
      assert.equal((await call('GET', '/api/items/custody', { token: tokens.Technician })).body.custody.length, 0);
    });
    test('cart: negative / zero / junk lines are rejected (was a stock-inflation hole)', async () => {
      for (const line of [{ item_id: partId, quantity_to_take: -50 }, { item_id: partId, quantity_to_take: 0 }, { item_id: 'x', quantity_to_take: 1 }]) {
        assert.equal((await call('POST', '/api/items/cart/checkout', { token: tokens.Technician, body: { cartItems: [line] } })).status, 400);
      }
      assert.equal((await call('POST', '/api/items/cart/checkout', { token: tokens.Technician, body: { cartItems: [] } })).status, 400);
    });
    test('cart: over-draw rolls back the whole cart', async () => {
      const r = await call('POST', '/api/items/cart/checkout', { token: tokens.Technician, body: { cartItems: [
        { item_id: partId, quantity_to_take: 2 }, { item_id: toolId, quantity_to_take: 99 }] } });
      assert.equal(r.status, 400);
      assert.equal(Number((await call('GET', '/api/items/SCR-1', { token: tokens.Admin })).body.item.quantity), 5);
    });
    test('cart: duplicate lines are merged; zero-stock consumable is purged', async () => {
      const r = await call('POST', '/api/items/cart/checkout', { token: tokens.Technician, body: { cartItems: [
        { item_id: partId, quantity_to_take: 2 }, { item_id: partId, quantity_to_take: 3 }] } });
      assert.equal(r.status, 200);
      assert.equal((await call('GET', '/api/items/SCR-1', { token: tokens.Admin })).status, 404);
    });
    test('cart: the zero-stock consumable is archived, not deleted; its audit row survives (P4, P5)', async () => {
      const item = (await pool.query('SELECT deleted_at, quantity FROM inventory_items WHERE id = $1', [partId])).rows[0];
      assert.ok(item.deleted_at, 'row must still exist with deleted_at set');
      const mv = (await pool.query('SELECT movement_type, quantity_changed, resulting_quantity, notes FROM stock_movements WHERE item_id = $1', [partId])).rows;
      assert.equal(mv.length, 1);
      assert.deepEqual([mv[0].movement_type, Number(mv[0].quantity_changed), Number(mv[0].resulting_quantity), mv[0].notes], ['CHECK_OUT', 5, 0, 'Cart checkout']);
      const custody = await pool.query('SELECT 1 FROM item_checkouts WHERE item_id = $1', [partId]);
      assert.equal(custody.rowCount, 0, 'consumables are consumed, not on loan (custody model)');
    });
    test('cart: a Tool gets a custody row AND an audit row, and is never archived', async () => {
      const r = await call('POST', '/api/items/cart/checkout', { token: tokens.Technician, body: { cartItems: [{ item_id: toolId, quantity_to_take: 3 }] } });
      assert.equal(r.status, 200);
      const tool = (await pool.query('SELECT quantity, deleted_at FROM inventory_items WHERE id = $1', [toolId])).rows[0];
      assert.equal(Number(tool.quantity), 0); assert.equal(tool.deleted_at, null);
      assert.equal((await pool.query("SELECT COUNT(*)::int n FROM item_checkouts WHERE item_id = $1", [toolId])).rows[0].n, 1);
      assert.equal((await pool.query("SELECT COUNT(*)::int n FROM stock_movements WHERE item_id = $1 AND notes = 'Cart checkout'", [toolId])).rows[0].n, 1);
      // give it back through the movement endpoint so later tests start clean
      const held = await call('GET', '/api/items/custody', { token: tokens.Technician });
      await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: toolId, movement_type: 'CHECK_IN', quantity_changed: 3, checkout_id: held.body.custody[0].checkout_id } });
    });
  });

  describe('soft delete and audit trail (Phase 4)', () => {
    let cabId; let binId; let widgetId; let toolId;
    before(async () => {
      cabId = (await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Cabinet Z', type: 'Cabinet' } })).body.location.id;
      const shelf = (await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Shelf 1', type: 'Shelf', parent_id: cabId } })).body.location.id;
      binId = (await call('POST', '/api/items/locations', { token: tokens.Manager, body: { name: 'Bin 1', type: 'Bin', parent_id: shelf } })).body.location.id;
      widgetId = (await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Widget', part_number: 'WID-1', quantity: 20, location_id: binId, barcode_sku: 'WB-1' } })).body.item.id;
      toolId = (await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Scope', part_number: 'SCOPE-1', quantity: 2, location_id: binId, category: 'Tool' } })).body.item.id;
      await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: widgetId, movement_type: 'CHECK_OUT', quantity_changed: 5 } });
    });

    test('DELETE archives the item; movements stay; response shape unchanged', async () => {
      const r = await call('DELETE', `/api/items/${widgetId}`, { token: tokens.Manager });
      assert.equal(r.status, 200); assert.equal(r.body.success, true); assert.match(r.body.message, /Widget/);
      assert.equal((await pool.query('SELECT COUNT(*)::int n FROM stock_movements WHERE item_id = $1', [widgetId])).rows[0].n, 1);
      assert.ok((await pool.query('SELECT deleted_at FROM inventory_items WHERE id = $1', [widgetId])).rows[0].deleted_at);
    });
    test('archived items vanish from lookup, barcode scan, search, movements and a second delete', async () => {
      assert.equal((await call('GET', '/api/items/WID-1', { token: tokens.Admin })).status, 404);
      assert.equal((await call('GET', '/api/items/scan/WB-1', { token: tokens.Admin })).status, 404);
      assert.equal((await call('GET', '/api/items/search?query=widget', { token: tokens.Admin })).body.results.length, 0);
      assert.equal((await call('POST', '/api/items/movement', { token: tokens.Admin, body: { item_id: widgetId, movement_type: 'CHECK_IN', quantity_changed: 1 } })).status, 404);
      assert.equal((await call('DELETE', `/api/items/${widgetId}`, { token: tokens.Manager })).status, 404);
    });
    test('dashboard ignores archived items in its counts but still lists their movements', async () => {
      const r = await call('GET', '/api/items/metrics/dashboard', { token: tokens.Manager });
      const active = (await pool.query('SELECT COUNT(*)::int n FROM inventory_items WHERE deleted_at IS NULL')).rows[0].n;
      assert.equal(Number(r.body.summary.total_items), active);
      assert.ok(r.body.recent_movements.some((m) => m.item_name === 'Widget'));
    });
    test('the same part number and barcode can be registered again after archiving', async () => {
      const r = await call('POST', '/api/items', { token: tokens.Manager, body: { name: 'Widget v2', part_number: 'wid-1', quantity: 7, location_id: binId, barcode_sku: 'WB-1' } });
      assert.equal(r.status, 201);
      assert.notEqual(r.body.item.id, widgetId);
    });
    test('a Tool in someone\'s custody cannot be archived until it is returned', async () => {
      await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: toolId, movement_type: 'CHECK_OUT', quantity_changed: 1 } });
      assert.equal((await call('DELETE', `/api/items/${toolId}`, { token: tokens.Manager })).status, 400);
      const held = await call('GET', '/api/items/custody', { token: tokens.Technician });
      await call('POST', '/api/items/movement', { token: tokens.Technician, body: { item_id: toolId, movement_type: 'CHECK_IN', quantity_changed: 1, checkout_id: held.body.custody[0].checkout_id } });
      assert.equal((await call('DELETE', `/api/items/${toolId}`, { token: tokens.Manager })).status, 200);
    });
    test('a location holding only archived items can be removed; history keeps its rows', async () => {
      await call('DELETE', `/api/items/${(await pool.query("SELECT id FROM inventory_items WHERE part_number='WID-1' AND deleted_at IS NULL")).rows[0].id}`, { token: tokens.Manager });
      const tree = (await call('GET', '/api/items/locations/tree', { token: tokens.Admin })).body;
      const shelfId = (tree.locations || tree).find((l) => l.parent_id === cabId).id;
      assert.equal((await call('DELETE', `/api/items/locations/${binId}`, { token: tokens.Manager })).status, 200);
      assert.equal((await call('DELETE', `/api/items/locations/${shelfId}`, { token: tokens.Manager })).status, 200);
      assert.ok((await pool.query('SELECT COUNT(*)::int n FROM stock_movements WHERE item_id = $1', [widgetId])).rows[0].n >= 1);
    });
  });

  describe('dashboard, orders, routing', () => {
    test('dashboard returns all four sections; Technician is forbidden', async () => {
      const r = await call('GET', '/api/items/metrics/dashboard', { token: tokens.Manager });
      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(r.body).sort(), ['low_stock_items', 'recent_movements', 'summary', 'tools_held']);
      assert.equal((await call('GET', '/api/items/metrics/dashboard', { token: tokens.Technician })).status, 403);
    });
    test('orders feature is now mounted, authenticated and validated', async () => {
      assert.equal((await call('GET', '/api/orders')).status, 401);
      assert.equal((await call('POST', '/api/orders', { token: tokens.Technician, body: { project_name: 'P' } })).status, 400);
      const c = await call('POST', '/api/orders', { token: tokens.Technician, body: { project_name: 'P', ordered_for: 'Lab', origin_source: 'Digikey' } });
      assert.equal(c.status, 201);
      assert.equal((await call('GET', '/api/orders', { token: tokens.Technician })).body.history.length, 1);
    });
    test('unknown route is 404 JSON; malformed JSON is 400', async () => {
      assert.equal((await call('GET', '/api/nope', { token: tokens.Admin })).status, 404);
      const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
      assert.equal(res.status, 400);
    });
    test('health endpoint reports database connectivity', async () => {
      assert.equal((await call('GET', '/health')).body.database, 'connected');
    });
  });
});
