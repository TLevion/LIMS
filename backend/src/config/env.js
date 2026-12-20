/**
 * Startup validation of security-critical configuration (finding S5).
 * Before, a missing or placeholder JWT_SECRET was only noticed when the first token was signed.
 */
const MIN_JWT_SECRET_LENGTH = 32;
const MIN_DISTINCT_CHARS = 8;
const KNOWN_WEAK_SECRETS = new Set([
  'change_me', 'changeme', 'secret', 'jwt_secret', 'your_secret_here', 'password', 'test-secret',
]);

/** Returns a reason string if the secret is unacceptable, otherwise null. */
function jwtSecretProblem(secret) {
  if (typeof secret !== 'string' || secret.length === 0) return 'JWT_SECRET is not set.';
  if (KNOWN_WEAK_SECRETS.has(secret.toLowerCase())) return 'JWT_SECRET is a well-known placeholder value.';
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    return `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters (got ${secret.length}).`;
  }
  if (new Set(secret).size < MIN_DISTINCT_CHARS) return 'JWT_SECRET has too little variety; generate a random value.';
  return null;
}

/** Throws one Error listing every configuration problem. Called from server.js before listening. */
function validateEnv(env = process.env) {
  const problems = [];
  const secretProblem = jwtSecretProblem(env.JWT_SECRET);
  if (secretProblem) problems.push(secretProblem);
  if (!env.DATABASE_URL && !env.PGHOST) problems.push('DATABASE_URL (or PGHOST/PGDATABASE/...) is not set.');
  if (problems.length) {
    throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}\nGenerate a secret with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`);
  }
}

/** The signing secret, re-checked on use so a weak value can never sign or verify a token. */
function getJwtSecret() {
  const problem = jwtSecretProblem(process.env.JWT_SECRET);
  if (problem) throw new Error(problem);
  return process.env.JWT_SECRET;
}

/** Comma-separated CORS_ORIGINS, or the local Expo web defaults outside production. */
function getCorsOrigins(env = process.env) {
  if (env.CORS_ORIGINS) return env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  return env.NODE_ENV === 'production' ? [] : ['http://localhost:8081', 'http://localhost:19006'];
}

module.exports = { validateEnv, getJwtSecret, jwtSecretProblem, getCorsOrigins, MIN_JWT_SECRET_LENGTH };
