async function insert({ itemId, userId, movementType, quantityChanged, resultingQuantity, notes }, db) {
  await db.query(
    `INSERT INTO stock_movements (item_id, user_id, movement_type, quantity_changed, resulting_quantity, notes)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [itemId, userId, movementType, quantityChanged, resultingQuantity, notes],
  );
}

module.exports = { insert };
