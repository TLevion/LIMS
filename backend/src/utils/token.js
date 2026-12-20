const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/env');

/** The one algorithm accepted for signing and verifying (finding S5: it was never pinned). */
const ALGORITHM = 'HS256';

function signToken({ id, email, role }) {
  return jwt.sign({ id, email, role }, getJwtSecret(), {
    algorithm: ALGORITHM,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
}

/** Throws the jsonwebtoken error on a bad, expired or differently-signed token. */
function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), { algorithms: [ALGORITHM] });
}

module.exports = { signToken, verifyToken, ALGORITHM };
