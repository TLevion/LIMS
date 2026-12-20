const { pool } = require('../config/db');

async function insert({ projectName, orderedFor, originSource, documentImageUrl }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO order_history (project_name, ordered_for, origin_source, document_image_url)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [projectName, orderedFor, originSource, documentImageUrl],
  );
  return rows[0];
}

async function findAll(db = pool) {
  const { rows } = await db.query('SELECT * FROM order_history ORDER BY created_at DESC');
  return rows;
}

module.exports = { insert, findAll };
