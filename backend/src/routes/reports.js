const express = require('express');
const { getDashboardReport } = require('../controllers/reportsController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { MANAGEMENT_ROLES } = require('../constants');

const router = express.Router();
router.use(protect);

router.get('/dashboard', authorize(...MANAGEMENT_ROLES), getDashboardReport);

module.exports = router;
