const { pool } = require('../config/db');

/** Root-to-leaf breadcrumb for a location. Single copy of the recursive CTE (finding D1). */
async function getBreadcrumb(locationId, db = pool) {
  const { rows } = await db.query(
    `WITH RECURSIVE loc_path AS (
       SELECT id, name, type, parent_id, 1 AS depth
       FROM locations WHERE id = $1
       UNION ALL
       SELECT l.id, l.name, l.type, l.parent_id, p.depth + 1
       FROM locations l JOIN loc_path p ON l.id = p.parent_id
     )
     SELECT id, name, type FROM loc_path ORDER BY depth DESC`,
    [locationId],
  );
  return rows;
}

async function findAll(db = pool) {
  const { rows } = await db.query('SELECT id, name, type, parent_id FROM locations ORDER BY name');
  return rows;
}

async function findManifest(db = pool) {
  const { rows } = await db.query(
    `SELECT id, name, type, parent_id, unique_locator_id, created_at
     FROM locations ORDER BY unique_locator_id ASC`,
  );
  return rows;
}

async function findLocatorById(id, db = pool) {
  const { rows } = await db.query('SELECT unique_locator_id FROM locations WHERE id = $1', [id]);
  return rows[0] || null;
}

/** Inserts a node; if its locator already exists, refreshes the name. `isInserted` tells which happened. */
async function upsert({ name, type, parentId, locatorId }, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO locations (name, type, parent_id, unique_locator_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (unique_locator_id) DO UPDATE SET name = EXCLUDED.name
     RETURNING *, (xmax = 0) AS is_inserted`,
    [name, type, parentId, locatorId],
  );
  return rows[0];
}

async function hasChildren(id, db = pool) {
  const { rows } = await db.query('SELECT 1 FROM locations WHERE parent_id = $1 LIMIT 1', [id]);
  return rows.length > 0;
}

async function deleteById(id, db = pool) {
  const { rows } = await db.query('DELETE FROM locations WHERE id = $1 RETURNING *', [id]);
  return rows[0] || null;
}

module.exports = { getBreadcrumb, findAll, findManifest, findLocatorById, upsert, hasChildren, deleteById };
