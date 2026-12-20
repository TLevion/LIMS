/**
 * Creates the first Admin account.
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run seed
 * Credentials come from the environment only (finding S2); the password is never printed.
 * Uses the shared pool (S3, D9) and the shared bcrypt cost and role constants (D2, D9).
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { ROLES, BCRYPT_COST } = require('./src/constants');
const { assertStrongPassword } = require('./src/utils/password');

async function seedAdmin(pool, env = process.env, log = console.log) {
  const email = (env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD || '';
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('SEED_ADMIN_EMAIL must be set to a valid email address.');
  if (!password) throw new Error('SEED_ADMIN_PASSWORD must be set.');
  assertStrongPassword(password, { email });

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length > 0) {
    log(`An account for ${email} already exists. Nothing to do.`);
    return null;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, role, name, designation)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, email`,
    [email, passwordHash, ROLES.ADMIN, env.SEED_ADMIN_NAME || 'System Administrator', 'System Manager'],
  );
  log(`Admin account created: id=${rows[0].id}, email=${rows[0].email}. Sign in with the password you supplied.`);
  return rows[0];
}

if (require.main === module) {
  const { pool } = require('./src/config/db');
  seedAdmin(pool)
    .catch((err) => { console.error(`Seeding failed: ${err.message}`); process.exitCode = 1; })
    .finally(() => pool.end());
}

module.exports = { seedAdmin };
