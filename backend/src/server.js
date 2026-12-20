require('dotenv').config();

const { validateEnv } = require('./config/env');

// Refuse to start with a missing/weak JWT secret or no database config (finding S5).
try {
  validateEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const app = require('./app');
const { pool } = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, () => {
  console.log(`LIMS API listening on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
});

process.on('SIGTERM', async () => {
  console.log('SIGTERM received — shutting down gracefully.');
  server.close();
  await pool.end();
  process.exit(0);
});
