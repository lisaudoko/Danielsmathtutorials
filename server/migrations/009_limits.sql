-- Counts of tries, so the limits hold across restarts and across copies of the server.
-- "key" is a fingerprint: no email or address is stored here.
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  n integer NOT NULL,
  until timestamptz NOT NULL
);
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
