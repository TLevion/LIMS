const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

/** Verifies the Bearer JWT and attaches `req.user`. */
function protect(req, _res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(AppError.unauthorized('Authentication required. Provide a Bearer token.'));
  }

  let token = authHeader.slice(7).trim();
  // Some older mobile builds stored the token JSON-encoded, i.e. wrapped in quotes.
  if (token.startsWith('"') && token.endsWith('"')) token = token.slice(1, -1);

  try {
    const { id, email, role } = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id, email, role };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return next(AppError.unauthorized('Token has expired.'));
    return next(AppError.unauthorized('Invalid or malformed token.'));
  }
}

module.exports = { protect };
