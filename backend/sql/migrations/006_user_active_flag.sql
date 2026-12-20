-- 006 Account deactivation (finding S5: a removed or demoted user kept full access until the token expired)
-- The auth middleware now re-reads the user on every request and refuses inactive accounts,
-- so switching this flag off takes effect immediately, with no wait for the JWT to expire.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
