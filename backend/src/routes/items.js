const express = require('express');
const ctrl = require('../controllers/itemsController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { ALL_ROLES, MANAGEMENT_ROLES } = require('../constants');

const router = express.Router();
router.use(protect);

// Static paths first; the dynamic /:part_number matcher must stay last.
router.get('/scan/:barcode', authorize(...ALL_ROLES), ctrl.getItemByBarcode);
router.get('/search', authorize(...ALL_ROLES), ctrl.searchInventory);
router.post('/', authorize(...MANAGEMENT_ROLES), ctrl.createItem);
router.delete('/:id', authorize(...MANAGEMENT_ROLES), ctrl.deleteItem);
router.get('/:part_number', authorize(...ALL_ROLES), ctrl.getItemByPartNumber);

module.exports = router;
