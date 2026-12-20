/**
 * Black-box probe that replays the abuse cases found in Phase 2 against a running server.
 *   BASE_URL=http://localhost:3000 DATABASE_URL=... node test/security_probe.js
 * Needs users admin@t.io / mgr@t.io / tech@t.io (password Passw0rd!) as in the test fixture.
 */
const BASE = process.env.BASE_URL;
const call = async (method, url, token, body) => {
  const r = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch { /* non-JSON */ }
  return { status: r.status, body: j };
};
const login = async (email, role) => (await call('POST', '/api/auth/login', null, { email, password: 'Passw0rd!', role })).body.token;

(async () => {
  const mgr = await login('mgr@t.io', 'Manager');
  const tech = await login('tech@t.io', 'Technician');

  const cab = await call('POST', '/api/items/locations', mgr, { name: 'Probe', type: 'Cabinet' });
  const item = await call('POST', '/api/items', mgr, { name: 'Probe item', part_number: 'PROBE-1', quantity: 10, location_id: cab.body.location.id });
  const id = item.body.item.id;
  const qty = async () => Number((await call('GET', '/api/items/PROBE-1', mgr)).body.item.quantity);
  const rows = [];
  const record = (attack, status, effect) => rows.push({ attack, http: status, effect });

  let q0 = await qty();
  let r = await call('POST', '/api/items/movement', tech, { item_id: id, movement_type: 'FREE_MONEY', quantity_changed: 1000 });
  record('Technician posts unknown movement_type +1000', r.status, `stock ${q0} -> ${await qty()}`);

  q0 = await qty();
  r = await call('POST', '/api/items/movement', tech, { item_id: id, movement_type: 'CHECK_OUT', quantity_changed: -500 });
  record('Technician CHECK_OUT with quantity -500', r.status, `stock ${q0} -> ${await qty()}`);

  q0 = await qty();
  r = await call('POST', '/api/items/cart/checkout', tech, { cartItems: [{ item_id: id, quantity_to_take: -100 }] });
  record('Cart checkout with quantity_to_take -100', r.status, `stock ${q0} -> ${await qty()}`);

  r = await call('DELETE', '/api/items/abc', mgr);
  record('DELETE /api/items/abc (non-numeric id)', r.status, r.status >= 500 ? 'server error leaked' : 'clean validation error');

  r = await call('GET', '/api/items/search?query=%25', tech);
  record('Search for a lone % wildcard', r.status, `${r.body.results ? r.body.results.length : 0} rows returned (1 item exists)`);

  r = await call('POST', '/api/auth/dev-login', null, { email: 'x@evil.io', role: 'Admin' });
  const forged = r.body && r.body.token;
  const m = forged ? await call('GET', '/api/items/locations/manifest', forged) : { status: 'n/a' };
  record('Unauthenticated dev-login as Admin (NODE_ENV unset)', r.status, forged ? `forged token accepted by Admin route: HTTP ${m.status}` : 'no token issued (endpoint gone)');

  r = await call('GET', '/api/orders', tech);
  record('GET /api/orders as authenticated user', r.status, r.status === 200 ? 'feature reachable' : 'feature not reachable');

  // ---- Phase 5 probes (also meaningful against the original code) ----
  const adminTok = await login('admin@t.io', 'Admin');
  const forgedNone = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ id: 1, email: 'admin@t.io', role: 'Admin' })).toString('base64url')}.`;
  r = await call('GET', '/api/items/locations/manifest', forgedNone);
  record('Token with alg "none" on an Admin route', r.status, r.status === 200 ? 'ACCEPTED' : 'rejected');

  r = await call('POST', '/api/auth/provision-user', adminTok, { email: `weak${Date.now()}@t.io`, password: 'abc123', name: 'W', designation: 'D', role: 'Technician' });
  record('Provision a user with password "abc123"', r.status, r.status === 201 ? 'weak password ACCEPTED' : 'rejected by password policy');

  const pre = await fetch(`${BASE}/api/auth/login`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
  const acao = pre.headers.get('access-control-allow-origin');
  record('CORS preflight from https://evil.example', pre.status, acao ? `Access-Control-Allow-Origin: ${acao}` : 'no CORS headers (blocked)');

  const health = await fetch(`${BASE}/health`);
  record('Security headers on /health', health.status, `x-content-type-options=${health.headers.get('x-content-type-options')}, x-powered-by=${health.headers.get('x-powered-by')}`);

  const codes = [];
  for (let i = 0; i < 15; i++) codes.push((await call('POST', '/api/auth/login', null, { email: 'victim@t.io', password: `guess-${i}`, role: 'Admin' })).status);
  record('15 wrong-password logins in a row', codes.join(','), codes.includes(429) ? `rate limited after ${codes.indexOf(429)} attempts` : 'no rate limit, all 15 attempts processed');

  console.table(rows);
})().catch((e) => { console.error(e); process.exit(1); });
