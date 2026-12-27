-- A parent switches the AI assistant on for a child. Adults have it on.
ALTER TABLE students ADD COLUMN ai_allowed BOOLEAN NOT NULL DEFAULT false;
UPDATE students SET ai_allowed = true
 WHERE account_id IN (SELECT id FROM accounts WHERE role = 'adult_student');

-- One row per question: counts and cost only, never the conversation.
CREATE TABLE ai_calls (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL CHECK (bucket IN ('free','paid')),
  status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started','done','failed')),
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cost_usd NUMERIC(10,6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_calls_by_student ON ai_calls (student_id, created_at);
ALTER TABLE ai_calls ENABLE ROW LEVEL SECURITY;

INSERT INTO credits (student_id, free) SELECT id, 5 FROM students ON CONFLICT (student_id) DO NOTHING;
