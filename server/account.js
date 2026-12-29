// Delete-my-account. For the person who holds the account: a parent, or a student of 18 or over.
const { checkPassword, limiter } = require('./security');

function deleteAccount({ db, stripe, emailHash, clearCookies, limitScale = 1 }) {
  const tries = limiter(db, 'delete', 5 * limitScale, 9e5);
  return async (req, res) => {
    const fail = (status, error) => res.status(status).json({ error });
    const id = req.who.account_id;
    if (!(await tries(String(id)))) return fail(429, 'Too many tries. Wait 15 minutes.');
    const [a] = await db.query('SELECT email, password_hash FROM accounts WHERE id=$1', [id]);
    if (req.body?.sure !== true) return fail(400, 'Tick the box to say you understand.');
    if (!await checkPassword(String(req.body?.password || ''), a.password_hash)) return fail(401, 'That password is not right.');

    const [ahead] = await db.query(`SELECT 1 AS x FROM bookings b JOIN students s ON s.id=b.student_id WHERE s.account_id=$1
      AND (b.status='tutor_cancelled' OR (b.status IN ('held','paid','confirmed') AND b.starts_at > now())) LIMIT 1`, [id]);
    if (ahead) return fail(409, 'You have a live session ahead. Cancel it, or choose your refund, on the Live sessions page first.');

    // Stop future charges first. If that fails, delete nothing.
    const monthly = await db.query(`SELECT stripe_id FROM subscriptions WHERE account_id=$1 AND plan='month'
      AND status IN ('active','past_due','canceling') AND stripe_id IS NOT NULL`, [id]);
    for (const { stripe_id } of monthly) {
      try {
        if (!stripe) throw new Error('payments are off');
        await stripe.subscriptions.cancel(stripe_id);
      } catch (e) {
        if (e.code !== 'resource_missing') {
          console.error('Could not stop a subscription:', e.message);
          return fail(502, 'We could not stop your monthly payment, so nothing was deleted. Please try again.');
        }
      }
    }
    await db.tx(async t => {
      await t.query('INSERT INTO used_free (email_hash) VALUES ($1) ON CONFLICT DO NOTHING', [emailHash(a.email)]);
      // Students, progress, sessions and bookings go with the account. Payment records stay, unlinked.
      await t.query('DELETE FROM accounts WHERE id=$1', [id]);
      await t.query(`INSERT INTO audit (action) VALUES ('an account holder deleted their account')`);
    });
    clearCookies(res);
    res.json({ ok: true });
  };
}

module.exports = { deleteAccount };
