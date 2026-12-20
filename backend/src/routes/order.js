const express = require('express');
const ctrl = require('../controllers/orderController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { ALL_ROLES } = require('../constants');

const router = express.Router();
router.use(protect, authorize(...ALL_ROLES));

router.post('/', ctrl.createOrderEntry);
router.get('/', ctrl.getOrderHistory);

module.exports = router;
