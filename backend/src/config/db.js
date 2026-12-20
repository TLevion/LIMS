const { Pool } = require('pg');
const { URL } = require('url');

const isProduction = process.env.NODE_ENV === 'production';
const connectionString = process.env.DATABASE_URL;

/**
 * TLS settings (finding S3). Certificates are now always verified: the previous
 * `rejectUnauthorized: false` accepted any certificate, which allows a man-in-the-middle.
 * Neon and Railway present publicly trusted certificates, so no extra setup is needed;
 * a private CA can be supplied as PEM text in DATABASE_SSL_CA.
 */
function buildSsl(connString, env = process.env) {
  const wantsTls = env.NODE_ENV === 'production'
    || Boolean(connString && (connString.includes('neon.tech') || connString.includes('railway.app')));
  if (!wantsTls) return false;
  const ssl = { rejectUnauthorized: true };
  if (env.DATABASE_SSL_CA) ssl.ca = env.DATABASE_SSL_CA.replace(/\\n/g, '\n');
  return ssl;
}

function buildConnectionConfig(connString, env = process.env) {
  if (connString) {
    // Parse the URL explicitly to avoid string interpretation quirks (passwords with special characters).
    const dbUrl = new URL(connString);
    return {
      user: decodeURIComponent(dbUrl.username),
      password: decodeURIComponent(dbUrl.password),
      host: dbUrl.hostname,
      port: dbUrl.port || 5432,
      database: dbUrl.pathname.split('/')[1],
    };
  }
  return {
    user: env.PGUSER,
    password: env.PGPASSWORD,
    host: env.PGHOST,
    port: env.PGPORT || 5432,
    database: env.PGDATABASE,
  };
}

const pool = new Pool({
  ...buildConnectionConfig(connectionString),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: buildSsl(connectionString),
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

module.exports = { pool, buildSsl, buildConnectionConfig, isProduction };
