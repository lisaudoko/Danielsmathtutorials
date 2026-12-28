-- Kept after an account is deleted so that signing up again does not bring new free questions.
-- It holds a keyed hash of the email, not the email.
CREATE TABLE used_free (email_hash TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE backups (day TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
ALTER TABLE used_free ENABLE ROW LEVEL SECURITY;
ALTER TABLE backups ENABLE ROW LEVEL SECURITY;

-- A safety record stays when a student is deleted; it then points at nobody.
ALTER TABLE alerts DROP CONSTRAINT alerts_student_id_fkey;
ALTER TABLE alerts ADD CONSTRAINT alerts_student_id_fkey FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;

-- One booking is refunded once, even if two requests arrive together.
CREATE UNIQUE INDEX refunds_one_per_booking ON refunds (booking_id) WHERE failed IS NULL;
