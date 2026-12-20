const { pool } = require('../config/db'); // Adjust path to your database configuration pool

// Create a new recorded order entry
exports.createOrderEntry = async (req, res) => {
  try {
    const { project_name, ordered_for, origin_source, document_image_url } = req.body;

    if (!project_name || !ordered_for || !origin_source) {
      return res.status(400).json({ error: "Missing required tracking parameters." });
    }

    const query = `
      INSERT INTO order_history (project_name, ordered_for, origin_source, document_image_url)
      VALUES ($1, $2, $3, $4)
      RETURNING *;
    `;
    
    const result = await pool.query(query, [project_name, ordered_for, origin_source, document_image_url || null]);
    return res.status(201).json({ success: true, order: result.rows[0] });
  } catch (err) {
    console.error("Order creation database log error:", err);
    return res.status(500).json({ error: "Failed to log entry into tracking ledger." });
  }
};

// Fetch all order metrics
exports.getOrderHistory = async (req, res) => {
  try {
    const query = `SELECT * FROM order_history ORDER BY created_at DESC;`;
    const result = await pool.query(query);
    return res.status(200).json({ success: true, history: result.rows });
  } catch (err) {
    console.error("Order history ledger lookup failure:", err);
    return res.status(500).json({ error: "Failed to reconcile registry files." });
  }
};