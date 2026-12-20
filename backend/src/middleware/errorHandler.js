const AppError = require('../utils/AppError');
const { PG_ERRORS } = require('../constants');

/** 404 for unmatched routes. */
function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Route not found.' });
}

/**
 * Central error handler. Maps AppError and well-known PostgreSQL errors to
 * HTTP responses and logs only genuinely unexpected failures.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }

  if (err.code === PG_ERRORS.INVALID_TEXT_REPRESENTATION || err.code === PG_ERRORS.NUMERIC_OUT_OF_RANGE) {
    return res.status(400).json({ error: 'Invalid input value.' });
  }
  if (err.code === PG_ERRORS.UNIQUE_VIOLATION) {
    return res.status(409).json({ error: 'A record with these unique values already exists.' });
  }
  if (err.code === PG_ERRORS.FOREIGN_KEY_VIOLATION) {
    return res.status(409).json({ error: 'This record is referenced by, or references, another record.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body.' });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { notFoundHandler, errorHandler };
