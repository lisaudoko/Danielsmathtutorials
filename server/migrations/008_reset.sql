-- An emailed link does one job only: confirming a sign-up, or setting a new password.
ALTER TABLE email_tokens ADD COLUMN purpose TEXT NOT NULL DEFAULT 'confirm' CHECK (purpose IN ('confirm','reset'));
