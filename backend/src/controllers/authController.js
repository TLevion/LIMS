const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const ALLOWED_ROLES = ['Admin', 'Manager', 'Technician'];
const PG_UNIQUE_VIOLATION = '23505';
const SALT_ROUNDS = 12;

// Helper to bundle payloads securely into the JWT token
function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' },
  );
}

// 💡 Syncs with your newly migrated columns to hydrate the frontend Settings screen!
function formatUser(row) {
  return { 
    id: row.id, 
    email: row.email, 
    role: row.role,
    name: row.name,
    designation: row.designation
  };
}

// ===========================================================================
// 🔓 PUBLIC AUTHENTICATION ROUTE (Login Only)
// ===========================================================================
async function login(req, res) {
  const { email, password, role } = req.body;

  if (!email || !password || !role) {
    return res.status(400).json({
      error: 'email, password, and role are required.',
    });
  }

  if (!ALLOWED_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid role.', allowed: ALLOWED_ROLES });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    // 💡 Added name and designation fields to selection row
    const { rows } = await pool.query(
      'SELECT id, email, password_hash, role, name, designation FROM users WHERE email = $1',
      [normalizedEmail],
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email, password, or role.' });
    }

    const user = rows[0];

    if (user.role !== role) {
      return res.status(401).json({ error: 'Invalid email, password, or role.' });
    }

    const passwordMatch = await bcrypt.compare(String(password), user.password_hash);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email, password, or role.' });
    }

    const publicUser = formatUser(user);
    const token = signToken(publicUser);

    return res.status(200).json({ token, user: publicUser });
  } catch (err) {
    console.error('login database error:', err);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
}

// ===========================================================================
// 🛡️ PROTECTED ADMINISTRATIVE ACCOUNT CREATOR
// ===========================================================================
async function adminProvisionNewUser(req, res) {
  // Safe validation check: ensure the executing user has admin clearance
  if (!req.user || req.user.role !== 'Admin') {
    return res.status(403).json({ error: 'Access Denied. Only system Administrators can provision accounts.' });
  }

  const { email, password, name, designation, role } = req.body;

  // Validation gate
  if (!email || !password || !name || !designation || !role) {
    return res.status(400).json({ error: 'All configuration profile fields are required.' });
  }

  if (!ALLOWED_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid target role.', allowed: ALLOWED_ROLES });
  }

  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    // Encrypt the password using your standardized SALT_ROUNDS configuration rules
    const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS);

    // Write straight to the PostgreSQL data rows matrix
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, role, name, designation)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, role, name, designation`,
      [normalizedEmail, passwordHash, role, String(name).trim(), String(designation).trim()],
    );

    const newlyCreatedUser = formatUser(rows[0]);
    return res.status(201).json({ 
      success: true, 
      message: 'Account node deployed successfully.', 
      user: newlyCreatedUser 
    });
  } catch (err) {
    if (err.code === PG_UNIQUE_VIOLATION) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    console.error('Admin user provisioning database error:', err);
    return res.status(500).json({ error: 'Failed to provision new profile node.' });
  }
}

module.exports = { login, adminProvisionNewUser };