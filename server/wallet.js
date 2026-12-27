// What a student has: questions of each kind, and whether Premium is on. The server alone decides.
const pricing = require('../config/pricing.json');
const MONTHLY = { month: pricing.premium.month.aiQuestions, season: pricing.premium.examSeason.aiQuestionsPerMonth };

// A monthly renewal can reach us an hour or more after the month ends, so allow two days.
const ACTIVE = `status NOT IN ('refunded','disputed')
  AND ends_at + CASE WHEN plan='month' AND status='active' THEN interval '2 days' ELSE interval '0' END > now()`;
const MONTHS_IN = `(extract(year FROM age(now(), started_at)) * 12 + extract(month FROM age(now(), started_at)))::int`;

async function activePremium(q, studentId) {
  // Exam season is paid once, so its monthly questions are topped up here.
  await q.query(`UPDATE subscriptions SET ai_left=$2, ai_period=${MONTHS_IN}
                  WHERE student_id=$1 AND plan='season' AND ai_period < ${MONTHS_IN} AND ${ACTIVE}`, [studentId, MONTHLY.season]);
  const [s] = await q.query(`SELECT id, plan, status, ends_at, ai_left FROM subscriptions
                              WHERE student_id=$1 AND ${ACTIVE} ORDER BY ends_at DESC LIMIT 1`, [studentId]);
  return s || null;
}

async function wallet(q, studentId) {
  const sub = await activePremium(q, studentId);
  const [c] = await q.query('SELECT free, paid FROM credits WHERE student_id=$1', [studentId]);
  return {
    plan: sub ? 'premium' : 'free',
    cred: { free: c?.free || 0, paid: c?.paid || 0, premium: sub?.ai_left || 0 },
    sub
  };
}

module.exports = { wallet, activePremium, MONTHLY };
