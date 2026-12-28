ALTER TABLE tutors ADD COLUMN email TEXT UNIQUE;
ALTER TABLE tutor_blocks ADD COLUMN id SERIAL PRIMARY KEY;

ALTER TABLE payments
  ADD COLUMN level TEXT,
  ADD COLUMN sessions_left INTEGER NOT NULL DEFAULT 0 CHECK (sessions_left >= 0);

ALTER TABLE bookings
  ADD COLUMN level TEXT,
  ADD COLUMN amount INTEGER NOT NULL DEFAULT 0,      -- cents the family paid for this session
  ADD COLUMN tutor_pay INTEGER NOT NULL DEFAULT 0,   -- cents owed if the tutor earns it
  ADD COLUMN hold_until TIMESTAMPTZ,
  ADD COLUMN paid_at TIMESTAMPTZ,
  ADD COLUMN offered_other BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN reminded_day BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN reminded_hour BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN reported_at TIMESTAMPTZ,
  ADD COLUMN accepted_rules_at TIMESTAMPTZ;

ALTER TABLE bookings ADD CONSTRAINT bookings_status CHECK (status IN
  ('requested','held','paid','confirmed','done','cancelled','late_cancel','no_show','tutor_cancelled','unfilled','expired'));
-- Sessions start on the hour or half hour, so the one-booking-per-start index also rules out overlaps.
ALTER TABLE bookings ADD CONSTRAINT bookings_on_half_hour CHECK (mod(extract(epoch FROM starts_at)::numeric, 1800) = 0);

-- Money still to be sent back. Kept until Stripe accepts it, so a failed call is tried again.
CREATE TABLE refunds (
  id SERIAL PRIMARY KEY,
  payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  done_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
