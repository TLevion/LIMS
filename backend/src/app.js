const express = require('express');
const cors = require('cors');
const { pool } = require('./config/db');
const authRouter = require('./routes/auth');
const locationsRouter = require('./routes/locations');
const reportsRouter = require('./routes/reports');
const stockRouter = require('./routes/stock');
const itemsRouter = require('./routes/items');
const orderRouter = require('./routes/order');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Stop Express answering with 304s from hashed ETags; mobile clients must always see fresh data.
app.disable('etag');

app.use(cors({
  origin: '*',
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
app.use('/api/auth', authRouter);
app.use('/api/items/locations', locationsRouter);
app.use('/api/items/metrics', reportsRouter);
app.use('/api/items', stockRouter);
app.use('/api/items', itemsRouter);
app.use('/api/orders', orderRouter);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
