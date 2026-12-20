const express = require('express');
const { login, adminProvisionNewUser } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/rbac');
const { ROLES } = require('../constants');

module.exports = function buildAuthRouter({ loginLimiter } = {}) {
  const router = express.Router();
  router.post('/login', loginLimiter || ((_req, _res, next) => next()), login);
  router.post('/provision-user', protect, authorize(ROLES.ADMIN), adminProvisionNewUser);
  return router;
};

