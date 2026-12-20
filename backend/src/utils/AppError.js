/**
 * Operational error with an HTTP status. Thrown by services and caught by the
 * central error handler, so controllers no longer need their own try/catch
 * blocks (finding D6).
 */
class AppError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.extra = extra;
  }

  static badRequest(message, extra) { return new AppError(400, message, extra); }
  static unauthorized(message, extra) { return new AppError(401, message, extra); }
  static forbidden(message, extra) { return new AppError(403, message, extra); }
  static notFound(message, extra) { return new AppError(404, message, extra); }
  static conflict(message, extra) { return new AppError(409, message, extra); }
}

module.exports = AppError;
