const AppError = require('./AppError');

const MIN_LENGTH = 10;
const MAX_BYTES = 72; // bcrypt silently ignores everything after 72 bytes
const COMMON = new Set([
  'password1!', 'password123', 'password123!', 'qwerty12345', 'letmein1234', 'welcome1234', 'admin12345', 'changeme123',
]);

/** Returns a list of unmet rules (empty list = acceptable). */
function passwordProblems(password, { email } = {}) {
  const pw = typeof password === 'string' ? password : '';
  const problems = [];
  if (pw.length < MIN_LENGTH) problems.push(`be at least ${MIN_LENGTH} characters`);
  if (Buffer.byteLength(pw, 'utf8') > MAX_BYTES) problems.push(`be at most ${MAX_BYTES} bytes`);
  if (!/[a-z]/.test(pw)) problems.push('contain a lowercase letter');
  if (!/[A-Z]/.test(pw)) problems.push('contain an uppercase letter');
  if (!/[0-9]/.test(pw)) problems.push('contain a digit');
  if (COMMON.has(pw.toLowerCase())) problems.push('not be a commonly used password');
  const local = typeof email === 'string' ? email.split('@')[0].toLowerCase() : '';
  if (local.length >= 4 && pw.toLowerCase().includes(local)) problems.push('not contain the email name');
  return problems;
}

/** Throws a 400 AppError naming every rule the password breaks. */
function assertStrongPassword(password, context) {
  const problems = passwordProblems(password, context);
  if (problems.length) {
    throw AppError.badRequest(`Password must ${problems.join(', ')}.`);
  }
}

module.exports = { assertStrongPassword, passwordProblems, MIN_LENGTH };
