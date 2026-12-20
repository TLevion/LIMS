const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const AppError = require('../utils/AppError');
const { ALL_ROLES, PG_ERRORS } = require('../constants');
const { requireText, oneOf } = require('../utils/validate');

const SALT_ROUNDS = 12;
const INVALID_CREDENTIALS = 'Invalid email, password, or role.';

const normaliseEmail = (email) => requireText(email, 'email').toLowerCase();

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
  );
}

/** Shape returned to the client (hydrates the Settings screen). */
function formatUser(row) {
  return { id: row.id, email: row.email, role: row.role, name: row.name, designation: row.designation };
}

async function login({ email, password, role }) {
  if (!email || !password || !role) {
    throw AppError.badRequest('email, password, and role are required.');
  }
  oneOf(role, ALL_ROLES, 'role');

  const { rows } = await pool.query(
    'SELECT id, email, password_hash, role, name, designation FROM users WHERE email = $1',
    [normaliseEmail(email)],
  );
  const user = rows[0];

  // One generic message for every failure mode, so responses do not reveal which part was wrong.
  if (!user || user.role !== role || !(await bcrypt.compare(String(password), user.password_hash))) {
    throw AppError.unauthorized(INVALID_CREDENTIALS);
  }

  const publicUser = formatUser(user);
  return { token: signToken(publicUser), user: publicUser };
}

async function provisionUser({ email, password, name, designation, role }) {
  if (!email || !password || !name || !designation || !role) {
    throw AppError.badRequest('All configuration profile fields are required.');
  }
  oneOf(role, ALL_ROLES, 'target role');
  if (String(password).length < 6) {
    throw AppError.badRequest('Initial password must be at least 6 characters.');
  }

  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, role, name, designation)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, role, name, designation`,
      [normaliseEmail(email), passwordHash, role, requireText(name, 'name'), requireText(designation, 'designation')],
    );
    return formatUser(rows[0]);
  } catch (err) {
    if (err.code === PG_ERRORS.UNIQUE_VIOLATION) {
      throw AppError.conflict('An account with this email address already exists.');
    }
    throw err;
  }
}

/** Development-only shortcut; hardening/removal is scheduled for Phase 5 (finding S1). */
function devLogin({ email, role }) {
  if (process.env.NODE_ENV === 'production') throw AppError.notFound('Not found.');
  if (!email || !role) throw AppError.badRequest('email and role are required.');
  oneOf(role, ALL_ROLES, 'role');

  const cleanEmail = String(email).trim().toLowerCase();
  const token = jwt.sign({ id: 9999, email: cleanEmail, role }, process.env.JWT_SECRET, { expiresIn: '30d' });
  return { token, user: { email: String(email).trim(), role } };
}

module.exports = { login, provisionUser, devLogin };
