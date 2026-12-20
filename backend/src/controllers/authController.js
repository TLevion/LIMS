const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');

const login = asyncHandler(async (req, res) => {
  res.status(200).json(await authService.login(req.body));
});

const adminProvisionNewUser = asyncHandler(async (req, res) => {
  const user = await authService.provisionUser(req.body);
  res.status(201).json({ success: true, message: 'Account node deployed successfully.', user });
});

module.exports = { login, adminProvisionNewUser };
