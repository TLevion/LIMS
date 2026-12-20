/**
 * Single source of truth for domain constants.
 * Previously these literals were repeated across controllers, middleware,
 * routes and seed scripts (findings D2, P7).
 */
const ROLES = Object.freeze({
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  TECHNICIAN: 'Technician',
});

const ALL_ROLES = Object.freeze(Object.values(ROLES));
const MANAGEMENT_ROLES = Object.freeze([ROLES.ADMIN, ROLES.MANAGER]);

const CATEGORIES = Object.freeze({
  COMPONENT: 'Component',
  TOOL: 'Tool',
  PROTOTYPE: 'Prototype',
});

const MOVEMENT_TYPES = Object.freeze({
  CHECK_OUT: 'CHECK_OUT',
  CHECK_IN: 'CHECK_IN',
  DISPOSAL: 'DISPOSAL',
});

/** Movements that reduce stock. Every other valid movement adds stock. */
const OUTBOUND_MOVEMENTS = Object.freeze([MOVEMENT_TYPES.CHECK_OUT, MOVEMENT_TYPES.DISPOSAL]);

const LOCATION_TYPES = Object.freeze(['Room', 'Cabinet', 'Shelf', 'Bin', 'Slot']);

const DEFAULTS = Object.freeze({
  MIN_REORDER_LEVEL: 10,
  CATEGORY: CATEGORIES.COMPONENT,
});

/** bcrypt work factor, shared by the API and seed.js (finding D9: seed used 10, the API 12). */
const BCRYPT_COST = 12;

const PG_ERRORS = Object.freeze({
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  INVALID_TEXT_REPRESENTATION: '22P02',
  NUMERIC_OUT_OF_RANGE: '22003',
});

module.exports = {
  ROLES,
  ALL_ROLES,
  MANAGEMENT_ROLES,
  CATEGORIES,
  MOVEMENT_TYPES,
  OUTBOUND_MOVEMENTS,
  LOCATION_TYPES,
  DEFAULTS,
  PG_ERRORS,
  BCRYPT_COST,
};
