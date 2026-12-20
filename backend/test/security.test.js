/**
 * Phase 5 security tests. The DB-backed suite needs TEST_DATABASE_URL (throw-away database!);
 * the unit and rate-limit suites run without a database.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const STRONG_SECRET = 'security-test-secret-0123456789abcdef-QWERTY';
process.env.JWT_SECRET = STRONG_SECRET;
process.env.NODE_ENV = 'test';

const DB_URL = process.env.TEST_DATABASE_URL;
// config/db.js builds its pool when first required, so the URL must be set before any src/ module loads.
if (DB_URL) process.env.DATABASE_URL = DB_URL;
const maybe = DB_URL ? describe : describe.skip;

const listen = (app) => new Promise((resolve) => {
  const server = app.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
});
const post = (base, url, body, headers = {}) => fetch(`${base}${url}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});

describe('configuration validation (S5, S3)', () => {
  const { validateEnv, jwtSecretProblem } = require('../src/config/env');
  const { buildSsl } = require('../src/config/db');

  test('rejects missing, placeholder, short and low-variety JWT secrets', () => {
    for (const bad of [undefined, '', 'change_me', 'short', 'a'.repeat(40), 'abababababababababababababababab']) {
      assert.ok(jwtSecretProblem(bad), `should reject ${JSON.stringify(bad)}`);
    }
    assert.equal(jwtSecretProblem(STRONG_SECRET), null);
  });
  test('validateEnv lists every problem and passes a good configuration', () => {
    assert.throws(() => validateEnv({}), /JWT_SECRET is not set[\s\S]*DATABASE_URL/);
    assert.doesNotThrow(() => validateEnv({ JWT_SECRET: STRONG_SECRET, DATABASE_URL: 'postgres://u:p@h/d' }));
  });
  test('database TLS always verifies certificates', () => {
    assert.deepEqual(buildSsl('postgres://u:p@ep-x.neon.tech/db', {}), { rejectUnauthorized: true });
    assert.equal(buildSsl('postgres://u:p@localhost/db', {}), false);
    assert.equal(buildSsl('postgres://u:p@localhost/db', { NODE_ENV: 'production' }).rejectUnauthorized, true);
    assert.equal(buildSsl('postgres://u:p@h/db', { NODE_ENV: 'production', DATABASE_SSL_CA: 'PEM' }).ca, 'PEM');
  });
});

describe('password policy (S6)', () => {
  const { passwordProblems } = require('../src/utils/password');
  test('accepts a strong password', () => assert.deepEqual(passwordProblems('Str0ngPass!word', { email: 'a@b.io' }), []));
  test('rejects short, single-case, digit-less, common, over-72-byte and email-derived passwords', () => {
    for (const bad of ['Ab1', 'alllowercase123', 'ALLUPPERCASE123', 'NoDigitsHereAtAll', 'Password123', `Aa1${'x'.repeat(80)}`]) {
      assert.ok(passwordProblems(bad).length > 0, `should reject ${bad.slice(0, 20)}`);
    }
    assert.ok(passwordProblems('Jonathan2026X', { email: 'jonathan@lab.io' }).length > 0);
  });
});

describe('HTTP hardening (S4)', () => {
  const { createApp } = require('../src/app');

  test('login is rate limited after repeated failures (429), without a database', async () => {
    const { server, base } = await listen(createApp({ loginRateLimit: { max: 3, windowMs: 60000 } }));
    try {
      const codes = [];
      for (let i = 0; i < 5; i++) codes.push((await post(base, '/api/auth/login', {})).status);
      assert.deepEqual(codes, [400, 400, 400, 429, 429]);
    } finally { server.close(); }
  });

  test('security headers are set and X-Powered-By is gone', async () => {
    const { server, base } = await listen(createApp());
    try {
      const res = await fetch(`${base}/nope`);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(res.headers.get('strict-transport-security'));
      assert.equal(res.headers.get('x-powered-by'), null);
    } finally { server.close(); }
  });

  test('CORS: only allow-listed origins get headers; no-Origin native clients still work', async () => {
    const { server, base } = await listen(createApp({ corsOrigins: ['https://app.example'] }));
    try {
      const good = await fetch(`${base}/nope`, { headers: { Origin: 'https://app.example' } });
      assert.equal(good.headers.get('access-control-allow-origin'), 'https://app.example');
      const evil = await fetch(`${base}/nope`, { headers: { Origin: 'https://evil.example' } });
      assert.equal(evil.headers.get('access-control-allow-origin'), null);
      assert.equal((await fetch(`${base}/nope`)).status, 404);
    } finally { server.close(); }
  });
});

maybe('authentication against a database (S1, S5, S6, S2)', () => {
  let server; let base; let pool; let seedAdmin;
  const login = async (email, role) => {
    const res = await post(base, '/api/auth/login', { email, password: 'Passw0rd!', role });
    return { status: res.status, body: await res.json() };
  };
  const getManifest = (token) => fetch(`${base}/api/items/locations/manifest`, { headers: { Authorization: `Bearer ${token}` } });
  const getCustody = (token) => fetch(`${base}/api/items/custody`, { headers: { Authorization: `Bearer ${token}` } });
  const provision = (token, payload) => post(base, '/api/auth/provision-user', payload, { Authorization: `Bearer ${token}` });

  before(async () => {
    process.env.LOGIN_RATE_MAX = '1000';
    ({ pool } = require('../src/config/db'));
    const { migrate } = require('../src/db/migrate');
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await pool.query(fs.readFileSync(path.join(__dirname, 'fixtures/legacy_schema.sql'), 'utf8'));
    await migrate(pool);
    const hash = await bcrypt.hash('Passw0rd!', 4);
    for (const [role, email] of [['Admin', 'admin@t.io'], ['Manager', 'mgr@t.io'], ['Technician', 'tech@t.io']]) {
      await pool.query('INSERT INTO users (email, password_hash, role, name, designation) VALUES ($1,$2,$3,$4,$5)', [email, hash, role, role, 'T']);
    }
    ({ seedAdmin } = require('../seed'));
    ({ server, base } = await listen(require('../src/app')));
  });
  after(async () => { server.close(); await pool.end(); });

  test('S1: /api/auth/dev-login no longer exists', async () => {
    const res = await post(base, '/api/auth/dev-login', { email: 'x@evil.io', role: 'Admin' });
    assert.equal(res.status, 404);
    assert.equal((await res.json()).token, undefined);
  });

  test('S5: tokens with alg none, a wrong secret or a different algorithm are rejected', async () => {
    const claims = { id: 1, email: 'admin@t.io', role: 'Admin' };
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.`;
    const wrongSecret = jwt.sign(claims, 'another-secret-another-secret-another-1', { algorithm: 'HS256' });
    const hs512 = jwt.sign(claims, STRONG_SECRET, { algorithm: 'HS512' });
    for (const t of [none, wrongSecret, hs512]) assert.equal((await getManifest(t)).status, 401);
    const good = jwt.sign(claims, STRONG_SECRET, { algorithm: 'HS256' });
    assert.equal((await getManifest(good)).status, 200);
  });

  test('S5: a role change in the database applies to an already-issued token', async () => {
    const { body } = await login('mgr@t.io', 'Manager');
    assert.equal((await provision(body.token, { email: 'q@t.io', password: 'Str0ngPass!word', name: 'Q', designation: 'D', role: 'Technician' })).status, 403);
    await pool.query("UPDATE users SET role = 'Admin' WHERE email = 'mgr@t.io'");
    assert.equal((await provision(body.token, { email: 'q@t.io', password: 'Str0ngPass!word', name: 'Q', designation: 'D', role: 'Technician' })).status, 201);
    await pool.query("UPDATE users SET role = 'Manager' WHERE email = 'mgr@t.io'");
    assert.equal((await provision(body.token, { email: 'q2@t.io', password: 'Str0ngPass!word', name: 'Q', designation: 'D', role: 'Technician' })).status, 403);
  });

  test('S5: deactivating a user locks out the existing token and blocks new logins', async () => {
    const { body } = await login('tech@t.io', 'Technician');
    assert.equal((await getCustody(body.token)).status, 200);
    await pool.query("UPDATE users SET is_active = FALSE WHERE email = 'tech@t.io'");
    assert.equal((await getCustody(body.token)).status, 401);
    assert.equal((await login('tech@t.io', 'Technician')).status, 401);
    await pool.query("UPDATE users SET is_active = TRUE WHERE email = 'tech@t.io'");
    assert.equal((await login('tech@t.io', 'Technician')).status, 200);
  });

  test('S5: a token for a user that no longer exists is rejected', async () => {
    const ghost = jwt.sign({ id: 987654, email: 'ghost@t.io', role: 'Admin' }, STRONG_SECRET, { algorithm: 'HS256' });
    assert.equal((await getManifest(ghost)).status, 401);
  });

  test('D7: a JSON-quoted token is no longer accepted (the workaround was removed)', async () => {
    const { body } = await login('admin@t.io', 'Admin');
    assert.equal((await getManifest(`"${body.token}"`)).status, 401);
  });

  test('S6: provisioning enforces the password policy and a compliant account can sign in', async () => {
    const { body } = await login('admin@t.io', 'Admin');
    const base2 = { name: 'N', designation: 'D', role: 'Technician' };
    const weak = await provision(body.token, { ...base2, email: 'weak@t.io', password: 'abc123' });
    assert.equal(weak.status, 400);
    assert.match((await weak.json()).error, /at least 10 characters/);
    assert.equal((await provision(body.token, { ...base2, email: 'weak@t.io', password: 'alllowercase1' })).status, 400);
    assert.equal((await provision(body.token, { ...base2, email: 'ok@t.io', password: 'Str0ngPass!word' })).status, 201);
    const res = await post(base, '/api/auth/login', { email: 'ok@t.io', password: 'Str0ngPass!word', role: 'Technician' });
    assert.equal(res.status, 200);
  });

  test('S2: seedAdmin takes credentials from env, never prints the password, uses bcrypt cost 12', async () => {
    const lines = [];
    const env = { SEED_ADMIN_EMAIL: 'First.Admin@lab.io', SEED_ADMIN_PASSWORD: 'Sup3r-Secret-Pass' };
    await assert.rejects(seedAdmin(pool, {}, () => {}), /SEED_ADMIN_EMAIL/);
    await assert.rejects(seedAdmin(pool, { SEED_ADMIN_EMAIL: 'a@lab.io' }, () => {}), /SEED_ADMIN_PASSWORD/);
    await assert.rejects(seedAdmin(pool, { SEED_ADMIN_EMAIL: 'a@lab.io', SEED_ADMIN_PASSWORD: 'password123' }, () => {}), /Password must/);
    const created = await seedAdmin(pool, env, (l) => lines.push(l));
    assert.equal(created.email, 'first.admin@lab.io');
    assert.ok(!lines.join('\n').includes('Sup3r-Secret-Pass'), 'password must never be logged');
    const { rows } = await pool.query("SELECT role, password_hash FROM users WHERE email = 'first.admin@lab.io'");
    assert.equal(rows[0].role, 'Admin');
    assert.ok(rows[0].password_hash.startsWith('$2a$12$') || rows[0].password_hash.startsWith('$2b$12$'));
    assert.ok(await bcrypt.compare('Sup3r-Secret-Pass', rows[0].password_hash));
    assert.equal(await seedAdmin(pool, env, (l) => lines.push(l)), null, 'second run creates nothing');
    assert.equal((await pool.query("SELECT 1 FROM users WHERE email = 'first.admin@lab.io'")).rowCount, 1);
  });
});
