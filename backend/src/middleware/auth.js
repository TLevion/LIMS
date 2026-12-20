const { pool } = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/token');

/**
 * Verifies the Bearer JWT, then re-reads the user so that a deactivated, deleted or
 * re-assigned account takes effect immediately (finding S5). The role used for RBAC is
 * the one in the database, never the one inside the token.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw AppError.unauthorized('Authentication required. Provide a Bearer token.');
  }

  let claims;
  try {
    claims = verifyToken(authHeader.slice(7).trim());
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw AppError.unauthorized('Token has expired.');
    throw AppError.unauthorized('Invalid or malformed token.');
  }

  const { rows } = await pool.query(
    'SELECT id, email, role, is_active FROM users WHERE id = $1',
    [claims.id],
  );
  const user = rows[0];
  if (!user || !user.is_active) throw AppError.unauthorized('Invalid or malformed token.');

  req.user = { id: user.id, email: user.email, role: user.role };
  return next();
});

module.exports = { protect };
