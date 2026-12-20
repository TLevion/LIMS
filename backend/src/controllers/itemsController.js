const { pool } = require('../config/db');

/**
 * POST /api/items
 * Create a new inventory item (Admin & Manager only)
 * Intercepts unique constraint violations and yields a 409 Conflict with the existing row.
 */
/**
 * POST /api/items
 * Create a new inventory item (Admin & Manager only)
 * Gracefully intercept violations without spamming the main terminal stream
 */
async function createItem(req, res) {
  const { name, part_number, quantity, location_id, barcode_sku, min_reorder_level, category } = req.body;

  if (!name || !part_number || quantity === undefined || !location_id) {
    return res.status(400).json({ error: 'Missing required item fields.' });
  }

  const normalizedPartNumber = part_number.trim().toUpperCase();

  const query = `
    INSERT INTO inventory_items (name, part_number, quantity, location_id, barcode_sku, min_reorder_level, category)
    VALUES ($1, $2, $3, $4, $5, COALESCE($6, 10), COALESCE($7, 'Component'))
    RETURNING *;
  `;

  try {
    const { rows } = await pool.query(query, [
      name.trim(),
      normalizedPartNumber,
      Number(quantity),
      Number(location_id),
      barcode_sku ? barcode_sku.trim() : null,
      min_reorder_level ? Number(min_reorder_level) : null,
      category
    ]);
    
    return res.status(201).json({ item: rows[0] });
  } catch (err) {
    // 🌟 FIX: Check constraint code BEFORE logging errors to the console stream
    if (err.code === '23505') {
      try {
        const existingItemRes = await pool.query(
          'SELECT id, name, part_number, quantity, location_id FROM inventory_items WHERE UPPER(part_number) = $1 OR barcode_sku = $2 LIMIT 1',
          [normalizedPartNumber, barcode_sku ? barcode_sku.trim() : null]
        );

        // Send a clean 409 status code. Do not call console.error() for expected conflicts!
        return res.status(409).json({
          error: 'CONFLICT',
          message: `An inventory item with this part number or barcode mapping already exists.`,
          existingItem: existingItemRes.rows[0]
        });
      } catch (innerErr) {
        console.error('Failed to resolve overlapping row schema details:', innerErr);
      }
      
      return res.status(409).json({ error: 'CONFLICT', message: 'Unique constraint tracking collision.' });
    }

    // 🚨 Log the error ONLY if it's a true 500 error (e.g. database connectivity loss)
    console.error('Real Database Drop Exception encountered:', err);
    return res.status(500).json({ error: 'Internal server error while creating item.' });
  }
}

/**
 * DELETE /api/items/:id
 * Purges an item permanently from the inventory ledger (Admin & Manager only)
 */
async function deleteItem(req, res) {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ error: 'Inventory Item ID parameter is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const checkoutCheck = await client.query(
      'SELECT id FROM item_checkouts WHERE item_id = $1 LIMIT 1',
      [id]
    );
    if (checkoutCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'Cannot purge this profile. This item is currently checked out by active users.'
      });
    }

    await client.query('DELETE FROM stock_movements WHERE item_id = $1', [id]);

    const deleteRes = await client.query(
      'DELETE FROM inventory_items WHERE id = $1 RETURNING *',
      [id]
    );

    if (deleteRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Inventory tracking target not found.' });
    }

    await client.query('COMMIT');
    return res.status(200).json({ 
      success: true, 
      message: `Asset profile for '${deleteRes.rows[0].name}' was permanently uninstalled.` 
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Database drop operation failed:', err);
    return res.status(500).json({ error: 'Internal database exception execution drop.' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/items/:part_number
 * Look up item details and compute recursive breadcrumb location paths
 */
async function getItemByPartNumber(req, res) {
  const { part_number } = req.params;

  const query = `
    SELECT id, name, part_number, quantity, location_id, barcode_sku, min_reorder_level
    FROM inventory_items
    WHERE UPPER(part_number) = $1;
  `;

  try {
    const { rows } = await pool.query(query, [part_number.trim().toUpperCase()]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const item = rows[0];

    const pathQuery = `
      WITH RECURSIVE loc_path AS (
        SELECT id, name, type, parent_id, 1 as depth
        FROM locations
        WHERE id = $1
        UNION ALL
        SELECT l.id, l.name, l.type, l.parent_id, p.depth + 1
        FROM locations l
        JOIN loc_path p ON l.id = p.parent_id
      )
      SELECT id, name, type FROM loc_path ORDER BY depth DESC;
    `;

    const pathRes = await pool.query(pathQuery, [item.location_id]);
    item.location_path = pathRes.rows;

    return res.status(200).json({ item });
  } catch (err) {
    console.error('Part lookup error:', err);
    return res.status(500).json({ error: 'Internal server error processing lookup.' });
  }
}

/**
 * GET /api/items/scan/:barcode
 * Fast item identification via Barcode/QR Code scanning
 */
async function getItemByBarcode(req, res) {
  const { barcode } = req.params;

  const query = `
    SELECT id, name, part_number, quantity, barcode_sku, min_reorder_level, location_id
    FROM inventory_items
    WHERE barcode_sku = $1;
  `;

  try {
    const { rows } = await pool.query(query, [barcode.trim()]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'No item matched this barcode scan.' });
    }

    const item = rows[0];

    const pathQuery = `
      WITH RECURSIVE loc_path AS (
        SELECT id, name, type, parent_id, 1 as depth
        FROM locations
        WHERE id = $1
        UNION ALL
        SELECT l.id, l.name, l.type, l.parent_id, p.depth + 1
        FROM locations l
        JOIN loc_path p ON l.id = p.parent_id
      )
      SELECT id, name, type FROM loc_path ORDER BY depth DESC;
    `;

    const pathRes = await pool.query(pathQuery, [item.location_id]);
    item.location_path = pathRes.rows;

    return res.status(200).json({ item });
  } catch (err) {
    console.error('Barcode lookup error:', err);
    return res.status(500).json({ error: 'Internal server error processing scan.' });
  }
}

/**
 * POST /api/items/movement
 * Modifies quantities and logs a stock movement transaction for reporting dashboards
 */
/**
 * POST /api/items/movement
 * Modifies quantities and logs a stock movement transaction for reporting dashboards
 */
async function logStockMovement(req, res) {
  // 🌟 CAPTURE checkout_id passed down from the frontend active custody component
  const { item_id, movement_type, quantity_changed, notes, checkout_id } = req.body;
  const userId = req.user.id; 

  if (!item_id || !movement_type || quantity_changed === undefined) {
    return res.status(400).json({ error: 'Missing adjustment parameters.' });
  }
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Fetch item details to calculate inventory boundaries
    const itemRes = await client.query(
      'SELECT quantity, min_reorder_level, name, part_number, category FROM inventory_items WHERE id = $1 FOR UPDATE',
      [item_id]
    );
    if (itemRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Item not found.' });
    }

    const currentQty = Number(itemRes.rows[0].quantity);
    const minLevel = Number(itemRes.rows[0].min_reorder_level);
    const category = itemRes.rows[0].category; 
    const change = Number(quantity_changed);
    const partNumber = itemRes.rows[0].part_number;
    
    // Compute the new stock quantity based on the direction of movement
    const newQty = movement_type === 'CHECK_OUT' || movement_type === 'DISPOSAL' 
      ? currentQty - change 
      : currentQty + change;

    // Prevent stock levels from dropping into the negative
    if (newQty < 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Transaction rejected. Insufficient inventory quantity available.' });
    }

    // 2. Update master inventory sheet quantity balances
    await client.query(
      'UPDATE inventory_items SET quantity = $1, updated_at = NOW() WHERE id = $2',
      [newQty, item_id]
    );

    // 🌟 NEW CUSTODY LINK: If this is a Tool being checked out, log it into item_checkouts
    if (category === 'Tool' && movement_type === 'CHECK_OUT') {
      await client.query(
        `INSERT INTO item_checkouts (item_id, user_id, quantity_taken) 
         VALUES ($1, $2, $3)`,
        [item_id, userId, change]
      );
    }

    // 🌟 REFIXED RETURN CUSTODY LINK: Target the precise log ID provided by the mobile client
    if (category === 'Tool' && movement_type === 'CHECK_IN') {
      if (checkout_id) {
        // Precise target match: Safely uninstalls the exact record row clicked
        await client.query(
          'DELETE FROM item_checkouts WHERE id = $1 AND user_id = $2',
          [checkout_id, userId]
        );
      } else {
        // Fallback safety logic if no specific checkout id was tracked by the view wrapper
        await client.query(
          `DELETE FROM item_checkouts 
           WHERE id = (
             SELECT id FROM item_checkouts 
             WHERE item_id = $1 AND user_id = $2 
             ORDER BY checked_out_at ASC 
             LIMIT 1
           )`,
          [item_id, userId]
        );
      }
    }

    // 3. Append historical tracking record to the audit logs
    await client.query(
      `INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity, notes)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [item_id, userId, movement_type, change, newQty, notes || '']
    );

    // Commit all atomic transactions safely
    await client.query('COMMIT');

    // Only calculate low stock warnings if the item is NOT a Tool
    const isLowStock = category !== 'Tool' && (newQty <= minLevel);

    if (isLowStock) {
      console.log(`[Low Stock System Alert] Item ${partNumber} (${itemRes.rows[0].name}) has dropped below its threshold.`);
    }

    return res.status(200).json({
      success: true,
      new_quantity: newQty,
      low_stock_warning: isLowStock,
      alert_message: isLowStock ? `Alert: ${itemRes.rows[0].name} has dropped below safety limits!` : null
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Movement logging transaction error:', err);
    return res.status(500).json({ error: 'Transaction failed to commit.' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/reports/dashboard
 * Aggregates analytical parameters for system reporting summaries
 */
/**
 * GET /api/reports/dashboard
 * Aggregates analytical parameters for system reporting summaries
 */
async function getDashboardReport(req, res) {
  try {
    const metricsQuery = `
      SELECT 
        COUNT(id) as total_items,
        COALESCE(SUM(CASE WHEN quantity <= min_reorder_level AND category != 'Tool' THEN 1 ELSE 0 END), 0) as low_stock_alerts,
        COALESCE(SUM(quantity), 0) as total_units_in_stock
      FROM inventory_items;
    `;

    const lowStockQuery = `
      SELECT id, name, part_number, quantity, min_reorder_level, category
      FROM inventory_items
      WHERE quantity <= min_reorder_level AND category != 'Tool'
      ORDER BY quantity ASC
      LIMIT 10;
    `;

    // 🌟 NEW QUERY: Fetches which tools are actively held by which users
    // 🌟 REFIXED QUERY: Keeps track of checkouts even if shelf inventory values hit 0
const toolsHeldQuery = `
  SELECT 
    ic.id AS checkout_id,
    ii.part_number,
    COALESCE(ii.name, 'Unknown Asset Pool') AS tool_name,
    u.id AS user_id,
    u.email AS user_email,
    ic.quantity_taken,
    ic.checked_out_at
  FROM item_checkouts ic
  LEFT JOIN inventory_items ii ON ic.item_id = ii.id
  LEFT JOIN users u ON ic.user_id = u.id
  WHERE ii.category = 'Tool' OR (ii.category IS NULL AND ic.id IS NOT NULL)
  ORDER BY ic.checked_out_at DESC;
`;

    const historyQuery = `
      SELECT sm.id, ii.name as item_name, sm.movement_type, sm.quantity_changed, sm.created_at, u.email as processed_by
      FROM stock_movements sm
      JOIN inventory_items ii ON sm.item_id = ii.id
      LEFT JOIN users u ON sm.user_id = u.id
      ORDER BY sm.created_at DESC
      LIMIT 5;
    `;

    const metrics = await pool.query(metricsQuery);
    const lowStock = await pool.query(lowStockQuery);
    const toolsHeld = await pool.query(toolsHeldQuery); // 🌟 Run tools tracking query
    const history = await pool.query(historyQuery);

    return res.status(200).json({
      summary: metrics.rows[0],
      low_stock_items: lowStock.rows,
      tools_held: toolsHeld.rows, // 🌟 Append array to dashboard response payload
      recent_movements: history.rows
    });
  } catch (err) {
    console.error('Report engine compilation error:', err);
    return res.status(500).json({ error: 'Failed to build analytics layout.' });
  }
}

/**
 * GET /api/locations/tree
 * Fetches all structural assets grouped neatly for dropdown lookups
 */
async function getLocationTree(req, res) {
  try {
    const { rows } = await pool.query('SELECT id, name, type, parent_id FROM locations ORDER BY name;');
    return res.status(200).json({ locations: rows });
  } catch (err) {
    console.error('Failed to pull structural trees:', err);
    return res.status(500).json({ error: 'Failed to read location maps.' });
  }
}

function formatLocatorSlug(name, type) {
  if (!name) return '';
  let cleanName = name.replace(/\s+/g, '');
  
  if (type.toLowerCase() === 'cabinet') {
    cleanName = cleanName.replace(/cabinet/i, '');
    return `Cb${cleanName}`;
  }
  if (type.toLowerCase() === 'shelf') {
    cleanName = cleanName.replace(/shelf/i, '');
    return `Shf${cleanName}`;
  }
  if (type.toLowerCase() === 'bin') {
    cleanName = cleanName.replace(/bin/i, '');
    return `Bin${cleanName}`;
  }
  return cleanName;
}

/**
 * POST /api/locations
 * Spawns a brand new structural entity (Cabinet, Shelf, or Bin)
 */
async function createLocation(req, res) {
  const { name, type, parent_id } = req.body;
  
  if (!name || !type) {
    return res.status(400).json({ error: 'Name and structural node type are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let unique_locator_id = '';
    const currentSlug = formatLocatorSlug(name.trim(), type);

    if (type === 'Cabinet') {
      unique_locator_id = currentSlug;
    } else if (parent_id) {
      const parentRes = await client.query(
        'SELECT unique_locator_id FROM locations WHERE id = $1', 
        [parent_id]
      );
      if (parentRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Parent structural node reference not found.' });
      }
      
      const parentUrn = parentRes.rows[0].unique_locator_id;
      unique_locator_id = `${parentUrn},${currentSlug}`;
    } else {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `A structural element of type ${type} requires a parent node target.` });
    }

    // 🌟 CHANGED: Added ON CONFLICT clause to handle duplicates gracefully instead of throwing error 23505
    const insertQuery = `
      INSERT INTO locations (name, type, parent_id, unique_locator_id)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (unique_locator_id) 
      DO UPDATE SET 
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        parent_id = EXCLUDED.parent_id
      RETURNING *, (xmax = 0) AS is_inserted;
    `;
    
    const { rows } = await client.query(insertQuery, [name.trim(), type, parent_id || null, unique_locator_id]);
    const record = rows[0];
    const isNew = record.is_inserted; // Postgres flag checking if row was freshly created or updated
    
    await client.query('COMMIT');
    
    // Return 201 for fresh entries, 200 for successful updates
    return res.status(isNew ? 201 : 200).json({ 
      location: record,
      message: isNew ? 'Node created.' : 'Existing mapping node updated successfully.'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to provision layout map node:', err);
    if (err.code === '23505') {
      return res.status(400).json({ error: 'A structural node with this unique location string mapping already exists.' });
    }
    return res.status(500).json({ error: 'Internal server engine failed to commit location node.' });
  } finally {
    client.release();
  }
}

async function getLocationsManifest(req, res) {
  if (req.user.role !== 'Admin' && req.user.role !== 'Manager') {
    return res.status(403).json({ error: 'Access Denied. Institutional management permissions required.' });
  }

  const query = `
    SELECT id, name, type, parent_id, unique_locator_id, created_at 
    FROM locations 
    ORDER BY unique_locator_id ASC;
  `;
  try {
    const { rows } = await pool.query(query);
    return res.status(200).json({ manifest: rows });
  } catch (err) {
    console.error('Failed to compile warehouse grid list:', err);
    return res.status(500).json({ error: 'Database pipeline error gathering manifest.' });
  }
}

async function searchInventory(req, res) {
  const { query } = req.query;
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Search parameters cannot be blank.' });
  }

  const searchPattern = `%${query.trim()}%`;

  try {
    const searchQuery = `
      SELECT 
        i.id AS id,
        i.name AS name,
        i.part_number,
        i.quantity AS total_quantity,
        i.category,
        l.name AS location_name,
        l.unique_locator_id,
        COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'user_id', c.user_id,
              'user_email', u.email,
              'quantity_held', c.quantity_taken,
              'time_taken', c.checked_out_at
            )
          ) FILTER (WHERE c.id IS NOT NULL), '[]'
        ) AS active_holders
      FROM inventory_items i
      LEFT JOIN locations l ON i.location_id = l.id
      LEFT JOIN item_checkouts c ON i.id = c.item_id
      LEFT JOIN users u ON c.user_id = u.id
      WHERE i.name ILIKE $1
         OR i.part_number ILIKE $1
         OR l.unique_locator_id ILIKE $1
      GROUP BY i.id, l.id
      ORDER BY i.name ASC;
    `;
// Inside your controllers/itemsController.js file:
const deleteItem = async (req, res) => {
  try {
    const { id } = req.params;
    // Your DB query logic to delete the item
    res.json({ success: true, message: "Asset profile completely purged." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

    const result = await pool.query(searchQuery, [searchPattern]);
    return res.status(200).json({ results: result.rows });
  } catch (err) {
    console.error('Global inventory lookup execution failure:', err);
    return res.status(500).json({ error: 'Internal server database exception.' });
  }
}

const deleteLocation = async (req, res) => {
  const { id } = req.params; 
  
  if (!id) {
    return res.status(400).json({ error: 'Location structural ID key is required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const childRes = await client.query(
      'SELECT id FROM locations WHERE parent_id = $1 LIMIT 1', 
      [id]
    );
    if (childRes.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ 
        error: 'Cannot delete this node. Please empty and delete its internal sub-locations (Shelves/Bins) first!' 
      });
    }

    const itemCheckRes = await client.query(
      'SELECT id FROM inventory_items WHERE location_id = $1 LIMIT 1', 
      [id]
    );
    if (itemCheckRes.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ 
        error: 'This location contains registered stock items. Move or delete the inventory items before removing this node.' 
      });
    }

    const deleteRes = await client.query(
      'DELETE FROM locations WHERE id = $1 RETURNING *', 
      [id]
    );
    
    if (deleteRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Storage location tracking record not found.' });
    }

    await client.query('COMMIT');
    return res.status(200).json({ success: true, message: 'Tracking node successfully uninstalled.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Database execution error during location drop:', err);
    return res.status(500).json({ error: 'Internal server failed to execute deletion transaction.' });
  } finally {
    client.release();
  }
};

async function checkoutCartItems(req, res) {
  const { cartItems } = req.body;
  const userId = req.user.id; 

  if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
    return res.status(400).json({ error: 'Cart content payload is completely empty.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const entry of cartItems) {
      const { item_id, quantity_to_take } = entry;

      // Fetch the quantity, name, and category of the item
      const itemRes = await client.query(
        'SELECT quantity, name, category FROM inventory_items WHERE id = $1 FOR UPDATE',
        [item_id]
      );

      if (itemRes.rows.length === 0) {
        throw new Error(`Item ID ${item_id} does not exist in our active inventory schema.`);
      }

      const availableQty = Number(itemRes.rows[0].quantity);
      const category = itemRes.rows[0].category;
      const takeQty = Number(quantity_to_take);

      if (availableQty < takeQty) {
        throw new Error(`Insufficient volume stock for item: ${itemRes.rows[0].name}.`);
      }

      const newQty = availableQty - takeQty;

      // 1. Log the checkout event in the tracking logs
      await client.query(
        `INSERT INTO item_checkouts (item_id, user_id, quantity_taken) 
         VALUES ($1, $2, $3)`,
        [item_id, userId, takeQty]
      );

      // 2. Apply business rules based on the item category
      if (category === 'Tool') {
        // Tools are never deleted; simply decrement their quantity counter
        await client.query(
          'UPDATE inventory_items SET quantity = $1, updated_at = NOW() WHERE id = $2',
          [newQty, item_id]
        );
      } else {
        // Components and Prototypes: if stock drops to 0, completely purge them from the list
        if (newQty === 0) {
          // Clean up related stock movements first if you have foreign key constraints
          await client.query('DELETE FROM stock_movements WHERE item_id = $1', [item_id]);
          await client.query('DELETE FROM inventory_items WHERE id = $1', [item_id]);
        } else {
          // If some stock remains, just update the balance counter
          await client.query(
            'UPDATE inventory_items SET quantity = $1, updated_at = NOW() WHERE id = $2',
            [newQty, item_id]
          );
        }
      }
    }

    await client.query('COMMIT');
    return res.status(200).json({ success: true, message: 'Cart materials issued successfully.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Checkout routing error:', err);
    return res.status(400).json({ error: err.message || 'Transaction processing failed.' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/items/custody
 * Fetches all tools currently checked out by the logged-in operator
 */
async function getUserCustody(req, res) {
  try {
    const userId = req.user.id;
    const query = `
      SELECT 
        ic.id AS checkout_id,
        ii.id AS item_id,
        ii.name,
        ii.part_number,
        ic.quantity_taken,
        ic.checked_out_at
      FROM item_checkouts ic
      JOIN inventory_items ii ON ic.item_id = ii.id
      WHERE ic.user_id = $1 AND ii.category = 'Tool'
      ORDER BY ic.checked_out_at DESC;
    `;
    const { rows } = await pool.query(query, [userId]);
    return res.status(200).json({ custody: rows });
  } catch (err) {
    console.error('Custody endpoint crash logic:', err);
    return res.status(500).json({ error: 'Failed to retrieve active tool locks.' });
  }
}
module.exports = {
  createItem,
  getItemByPartNumber,
  getItemByBarcode,
  deleteLocation,
  getUserCustody,
  deleteItem,
  checkoutCartItems,
  logStockMovement,
  getDashboardReport,
  getLocationTree,
  createLocation,
  getLocationsManifest,
  searchInventory
  
};