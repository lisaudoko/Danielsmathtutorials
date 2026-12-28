-- The admin sign-in is kept apart from family and tutor accounts.
CREATE TABLE admins (
  email TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  totp_secret TEXT NOT NULL,       -- encrypted
  confirmed BOOLEAN NOT NULL DEFAULT false,
  last_step BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE admin_tokens (token_hash TEXT PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL);
CREATE TABLE admin_sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL);
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE audit ADD COLUMN admin TEXT;
ALTER TABLE reports ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
-- Set when Stripe says a refund can never be made, so it is not tried for ever.
ALTER TABLE refunds ADD COLUMN failed TEXT;
