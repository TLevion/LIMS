const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { pool } = require('./config/db');
const buildAuthRouter = require('./routes/auth');
const { loginRateLimiter } = require('./middleware/rateLimit');
const { getCorsOrigins } = require('./config/env');
const locationsRouter = require('./routes/locations');
const reportsRouter = require('./routes/reports');
const stockRouter = require('./routes/stock');
const itemsRouter = require('./routes/items');
const orderRouter = require('./routes/order');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

/**
 * Builds the Express app. A factory so tests can inject their own rate-limit budget or CORS allowlist;
 * the default export below is the ready-made instance used by server.js.
 */
function createApp({ loginRateLimit, corsOrigins = getCorsOrigins() } = {}) {
  const app = express();

  // Behind a reverse proxy (Render, Railway, nginx ...) set TRUST_PROXY=1 so rate limiting sees the real client IP.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(helmet());

  // Stop Express answering with 304s from hashed ETags; mobile clients must always see fresh data.
  app.disable('etag');

  // Native mobile clients send no Origin header and are unaffected by CORS; the allowlist only matters
  // for browsers (e.g. Expo web). A request from an origin outside the list simply gets no CORS headers.
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || corsOrigins.includes(origin)),
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.status(200).json({ status: 'ok', database: 'connected' });
    } catch (err) {
      console.error('Health check failed:', err.message);
      res.status(503).json({ status: 'degraded', database: 'disconnected' });
    }
  });

  app.use('/api', (_req, res, next) => {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
      'Surrogate-Control': 'no-store',
    });
    next();
  });

  // More specific prefixes are mounted before the generic /api/items router so a
  // dynamic /:part_number route can never shadow them.
  app.use('/api/auth', buildAuthRouter({ loginLimiter: loginRateLimiter(loginRateLimit) }));
  app.use('/api/items/locations', locationsRouter);
  app.use('/api/items/metrics', reportsRouter);
  app.use('/api/items', stockRouter);
  app.use('/api/items', itemsRouter);
  app.use('/api/orders', orderRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
