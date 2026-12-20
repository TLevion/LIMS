const express = require('express');
const { login, adminProvisionNewUser, devLogin } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { ROLES } = require('../constants');

const router = express.Router();

router.post('/login', login);
router.post('/provision-user', protect, authorize(ROLES.ADMIN), adminProvisionNewUser);
router.post('/dev-login', devLogin);

module.exports = router;
