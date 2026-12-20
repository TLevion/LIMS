const { rateLimit } = require('express-rate-limit');

/**
 * Brute-force protection for POST /api/auth/login (finding S4).
 * Only failed attempts (HTTP 4xx) count, so normal use never consumes the budget.
 * Keyed by client IP; set TRUST_PROXY when running behind a reverse proxy so the real IP is used.
 */
function loginRateLimiter({ windowMs, max } = {}) {
  const win = windowMs ?? (Number(process.env.LOGIN_RATE_WINDOW_MS) || 15 * 60 * 1000);
  const limit = max ?? (Number(process.env.LOGIN_RATE_MAX) || 10);
  return rateLimit({
    windowMs: win,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, res) => res.status(429).json({ error: 'Too many failed login attempts. Try again later.' }),
  });
}

module.exports = { loginRateLimiter };
