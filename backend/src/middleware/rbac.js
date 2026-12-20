const { ALL_ROLES } = require('../constants');
const AppError = require('../utils/AppError');

/**
 * Role-Based Access Control middleware factory.
 * @param {...string} permittedRoles - Roles allowed to access the route.
 */
function authorize(...permittedRoles) {
  const allowed = new Set(permittedRoles);

  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized('Authentication required.'));

    const { role } = req.user;
    if (!ALL_ROLES.includes(role)) return next(AppError.forbidden('User role is not recognized.'));
    if (!allowed.has(role)) {
      return next(AppError.forbidden('Insufficient permissions.', { required: [...allowed], current: role }));
    }
    return next();
  };
}

module.exports = { authorize };
