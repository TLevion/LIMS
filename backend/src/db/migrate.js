/**
 * Minimal versioned-SQL migration runner (finding P2).
 *
 *   npm run migrate            apply every pending migration in sql/migrations/
 *   npm run migrate -- --status  list applied / pending migrations
 *
 * - Files are applied in filename order, each inside its own transaction.
 * - Applied versions are recorded in schema_migrations together with a checksum;
 *   editing an already-applied file is refused (add a new migration instead).
 * - A Postgres advisory lock stops two instances migrating at the same time.
 * - The SQL itself is idempotent, so a database that already contains some of the
 *   objects (the production Neon DB) upgrades safely.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIGRATIONS_DIR = path.join(__dirname, '../../sql/migrations');
const LOCK_KEY = 726_001; // arbitrary application-wide advisory lock id

function loadMigrations(dir = MIGRATIONS_DIR) {
  return fs.readdirSync(dir)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort()
    .map((file) => {
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      return {
        version: file.split('_')[0],
        name: file.replace(/\.sql$/, ''),
        sql,
        checksum: crypto.createHash('sha256').update(sql).digest('hex'),
      };
    });
}

async function ensureLedger(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    VARCHAR(20) PRIMARY KEY,
      name       VARCHAR(255) NOT NULL,
      checksum   CHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
}

async function status(pool, dir) {
  const client = await pool.connect();
  try {
    await ensureLedger(client);
    const { rows } = await client.query('SELECT version, checksum FROM schema_migrations');
    const applied = new Map(rows.map((r) => [r.version, r.checksum]));
    return loadMigrations(dir).map((m) => ({ ...m, applied: applied.has(m.version), changed: applied.has(m.version) && applied.get(m.version) !== m.checksum }));
  } finally {
    client.release();
  }
}

async function migrate(pool, { dir, log = () => {} } = {}) {
  const client = await pool.connect();
  const ran = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await ensureLedger(client);
    const { rows } = await client.query('SELECT version, checksum FROM schema_migrations');
    const applied = new Map(rows.map((r) => [r.version, r.checksum]));

    for (const m of loadMigrations(dir)) {
      if (applied.has(m.version)) {
        if (applied.get(m.version) !== m.checksum) {
          throw new Error(`Migration ${m.name} was modified after it was applied. Add a new migration instead.`);
        }
        continue;
      }
      log(`applying ${m.name}`);
      try {
        await client.query('BEGIN');
        await client.query(m.sql);
        await client.query(
          'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [m.version, m.name, m.checksum],
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        err.message = `Migration ${m.name} failed: ${err.message}`;
        throw err;
      }
      ran.push(m.name);
    }
    return ran;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    client.release();
  }
}

module.exports = { migrate, status, loadMigrations, MIGRATIONS_DIR };

if (require.main === module) {
  require('dotenv').config();
  const { pool } = require('../config/db');
  const run = process.argv.includes('--status')
    ? status(pool).then((list) => list.forEach((m) => console.log(`${m.applied ? 'applied ' : 'pending '} ${m.name}${m.changed ? '  (MODIFIED!)' : ''}`)))
    : migrate(pool, { log: (m) => console.log(m) }).then((ran) => console.log(ran.length ? `Applied ${ran.length} migration(s).` : 'Database is up to date.'));
  run.catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => pool.end());
}
