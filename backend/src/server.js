require('dotenv').config();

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
