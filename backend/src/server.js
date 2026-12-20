require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { pool } = require('./config/db');
const authRouter = require('./routes/auth');
const itemsRouter = require('./routes/items');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// 🚫 1. Disable automated ETag header generation globally
// This stops Express from hashing responses and telling your client to use cached data (304)
app.disable('etag');

// ---------------------------------------------------------------------------
// Global middleware
// ---------------------------------------------------------------------------
app.use(cors({
  origin: '*', 
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept']
}));
app.use(express.json({ limit: '1mb' }));

// ---------------------------------------------------------------------------
// Health check (no auth required)
// ---------------------------------------------------------------------------
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'degraded', database: 'disconnected' });
  }
});

// ---------------------------------------------------------------------------
// Anti-Cache Middleware for API Routes
// ---------------------------------------------------------------------------
// 🛡️ Forces mobile clients and proxies to completely bypass local cache pools
app.use('/api', (req, res, next) => {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'Surrogate-Control': 'no-store'
  });
  next();
});

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------
app.use('/api/auth', authRouter);
app.use('/api/items', itemsRouter);

// ---------------------------------------------------------------------------
// 404 & global error handlers
// ---------------------------------------------------------------------------
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
const server = app.listen(PORT, () => {
  console.log(`LIMS API listening on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
});

process.on('SIGTERM', async () => {
  console.log('SIGTERM received — shutting down gracefully.');
  server.close();
  await pool.end();
  process.exit(0);
});

module.exports = app;