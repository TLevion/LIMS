const ALLOWED_ROLES = new Set(['Admin', 'Manager', 'Technician']);

/**
 * Role-Based Access Control middleware factory.
 * @param {...string} permittedRoles - One or more roles allowed to access the route.
 */
function authorize(...permittedRoles) {
  const allowed = new Set(permittedRoles);

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const { role } = req.user;

    if (!ALLOWED_ROLES.has(role)) {
      return res.status(403).json({ error: 'User role is not recognized.' });
    }

    if (!allowed.has(role)) {
      return res.status(403).json({
        error: 'Insufficient permissions.',
        required: [...allowed],
        current: role,
      });
    }

    return next();
  };
}

module.exports = { authorize };
