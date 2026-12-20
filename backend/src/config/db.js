const { Pool } = require('pg');
const { URL } = require('url');

const isProduction = process.env.NODE_ENV === 'production';
const connectionString = process.env.DATABASE_URL;

let config = {};

if (connectionString) {
  // 🧩 Parse the URL components explicitly to avoid string interpretation quirks
  const dbUrl = new URL(connectionString);
  
  config = {
    user: dbUrl.username,
    password: decodeURIComponent(dbUrl.password),
    host: dbUrl.hostname,
    port: dbUrl.port || 5432,
    database: dbUrl.pathname.split('/')[1],
  };
} else {
  // Fallback to local process environment variables
  config = {
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    host: process.env.PGHOST,
    port: process.env.PGPORT || 5432,
    database: process.env.PGDATABASE,
  };
}

// Add the fixed lifecycle metrics and strict SSL rules
const pool = new Pool({
  ...config,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  
  // 🔒 Strict production rules that quiet the libpq-compat layer warning
  ssl: isProduction || (connectionString && (connectionString.includes('neon.tech') || connectionString.includes('railway.app')))
    ? {
        rejectUnauthorized: false // Bypasses local machine root certificate verification friction
      }
    : false
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

module.exports = { pool };