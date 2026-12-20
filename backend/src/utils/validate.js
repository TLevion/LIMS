const AppError = require('./AppError');

/** Required, trimmed, non-empty string. */
function requireText(value, field, maxLength = 255) {
  if (typeof value !== 'string' || !value.trim()) {
    throw AppError.badRequest(`${field} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw AppError.badRequest(`${field} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

/** Optional string: returns trimmed text or null. */
function optionalText(value, field, maxLength = 255) {
  if (value === undefined || value === null || value === '') return null;
  return requireText(String(value), field, maxLength);
}

/** Positive integer id (rejects NaN, floats, negatives, junk like "abc"). */
function toId(value, field) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw AppError.badRequest(`${field} must be a positive integer.`);
  }
  return n;
}

/** Finite number strictly greater than zero. */
function toPositiveNumber(value, field) {
  const n = Number(value);
  if (value === null || value === '' || !Number.isFinite(n) || n <= 0) {
    throw AppError.badRequest(`${field} must be a number greater than zero.`);
  }
  return n;
}

/** Finite number >= 0. */
function toNonNegativeNumber(value, field) {
  const n = Number(value);
  if (value === null || value === '' || !Number.isFinite(n) || n < 0) {
    throw AppError.badRequest(`${field} must be a number of zero or more.`);
  }
  return n;
}

/** Value must be a member of `allowed`. */
function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) {
    throw AppError.badRequest(`Invalid ${field}.`, { allowed });
  }
  return value;
}

/** Escapes LIKE/ILIKE wildcards so user input is matched literally. */
function escapeLike(input) {
  return String(input).replace(/[\\%_]/g, '\\$&');
}

module.exports = {
  requireText,
  optionalText,
  toId,
  toPositiveNumber,
  toNonNegativeNumber,
  oneOf,
  escapeLike,
};
