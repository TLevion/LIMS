const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
// Add your custom authentication middleware here if the screen requires validation tokens
const { protect } = require('../middleware/authMiddleware'); 

router.post('/', orderController.createOrderEntry);
router.get('/', orderController.getOrderHistory);

module.exports = router;