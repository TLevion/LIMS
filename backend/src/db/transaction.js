const { pool } = require('../config/db');

/**
 * Runs `work(client)` inside BEGIN/COMMIT, rolling back on any error and always
 * releasing the client. Replaces six hand-written copies of the same
 * connect/BEGIN/COMMIT/ROLLBACK/release boilerplate.
 */
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { withTransaction };
