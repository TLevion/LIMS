const express = require('express');
const ctrl = require('../controllers/locationsController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { MANAGEMENT_ROLES } = require('../constants');

const router = express.Router();
router.use(protect);

router.get('/tree', ctrl.getLocationTree);
router.get('/manifest', authorize(...MANAGEMENT_ROLES), ctrl.getLocationsManifest);
router.post('/', authorize(...MANAGEMENT_ROLES), ctrl.createLocation);
router.delete('/:id', authorize(...MANAGEMENT_ROLES), ctrl.deleteLocation);

module.exports = router;
