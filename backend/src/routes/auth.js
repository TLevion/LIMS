const express = require('express');
const jwt = require('jsonwebtoken');
const { login, adminProvisionNewUser } = require('../controllers/authController');
const { protect } = require('../middleware/auth'); // 🌟 FIX: Pointed to your valid auth file path
const { authorize } = require('../middleware/rbac');

const router = express.Router();

// Public authentication path
router.post('/login', login);

// 🛡️ SECURE ACCOUNT PROVISIONING LAYER 
router.post('/provision-user', protect, authorize('Admin'), adminProvisionNewUser); // 🌟 FIX: Swapped authenticate out for protect

/**
 * Development-only login for quick testing without a password.
 * Disabled when NODE_ENV=production.
 */
router.post('/dev-login', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found.' });
  }

  const { email, role } = req.body;
  const allowedRoles = ['Admin', 'Manager', 'Technician'];

  if (!email || !role) {
    return res.status(400).json({ error: 'email and role are required.' });
  }

  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Invalid role.', allowed: allowedRoles });
  }

  // 🌟 FIX: Evaluated your 30d payload directly using incoming req.body fields instead of an undefined user object
  const token = jwt.sign(
    { 
      id: 9999, 
      email: String(email).trim().toLowerCase(), 
      role: role 
    },
    process.env.JWT_SECRET,
    { expiresIn: '30d' } 
  );

  return res.status(200).json({
    token,
    user: { email: String(email).trim(), role },
  });
});

module.exports = router;