ALTER TABLE accounts ADD COLUMN stripe_customer_id TEXT;

-- Premium belongs to one student. ai_left is this month's Premium questions.
ALTER TABLE subscriptions
  ADD COLUMN started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN ai_left INTEGER NOT NULL DEFAULT 0 CHECK (ai_left >= 0),
  ADD COLUMN ai_period INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX subscriptions_stripe ON subscriptions (stripe_id);

ALTER TABLE payments
  ADD COLUMN student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  ADD COLUMN subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL,
  ADD COLUMN ref TEXT,
  ADD COLUMN questions INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN receipt_url TEXT,
  ADD COLUMN removed_questions INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN previous_ends_at TIMESTAMPTZ,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX payments_ref ON payments (ref);

-- Each Stripe event is acted on once.
CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE ai_calls ADD COLUMN subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL;
ALTER TABLE ai_calls DROP CONSTRAINT ai_calls_bucket_check;
ALTER TABLE ai_calls ADD CONSTRAINT ai_calls_bucket_check CHECK (bucket IN ('free','paid','premium'));
