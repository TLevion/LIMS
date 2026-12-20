const express = require('express');
const ctrl = require('../controllers/stockController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { ALL_ROLES } = require('../constants');

const router = express.Router();
router.use(protect);

router.get('/custody', ctrl.getUserCustody);
router.post('/movement', authorize(...ALL_ROLES), ctrl.logStockMovement);
router.post('/cart/checkout', authorize(...ALL_ROLES), ctrl.checkoutCartItems);

module.exports = router;
