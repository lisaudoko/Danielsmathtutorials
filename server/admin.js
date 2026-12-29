// The admin area. One person (ADMIN_EMAIL), with a password and an authenticator app.
// Every admin request is written to the audit table.
const crypto = require('crypto');
const express = require('express');
const { hashPassword, checkPassword, limiter } = require('./security');
const { wallet } = require('./wallet');
const { SUBJ, T } = require('./content');
const { sendRefunds, endAndRefund, messages } = require('./live');

const HOURS = 2;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Six-digit codes as authenticator apps make them (RFC 6238).
function totp(secret, step) {
  let bits = '';
  for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const newSecret = () => Array.from(crypto.randomBytes(32), b => B32[b & 31]).join('');

function adminRoutes(app, { db, stripe, mail, appUrl, adminEmail, secret, production, limitScale = 1 }) {
  const admin = String(adminEmail || '').trim().toLowerCase();
  const hmac = s => crypto.createHmac('sha256', secret).update('admin:' + s).digest('hex');
  const boxKey = crypto.createHash('sha256').update('totp:' + secret).digest();
  const lock = text => {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', boxKey, iv);
    const data = Buffer.concat([c.update(text), c.final()]);
    return [iv, c.getAuthTag(), data].map(b => b.toString('base64')).join('.');
  };
  const unlock = boxed => {
    const [iv, tag, data] = boxed.split('.').map(x => Buffer.from(x, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', boxKey, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString();
  };
  // Per address first; the wider limit only counts tries that got past it, so one stranger cannot use it up.
  const tries = limiter(db, 'admin', 8 * limitScale, 9e5), all = limiter(db, 'adminAll', 200 * limitScale, 36e5), links = limiter(db, 'adminLink', 5 * limitScale, 36e5);
  const fail = (res, status, error) => res.status(status).json({ error });
  const record = (action, detail) => db.query('INSERT INTO audit (admin, action, detail) VALUES ($1,$2,$3)',
    [admin || null, action, detail ? JSON.stringify(detail).slice(0, 500) : null]);
  const cookie = { httpOnly: true, sameSite: 'strict', secure: production, path: '/api/admin' };
  const msg = messages({ db, mail, appUrl });
  const router = express.Router();

  // Accepts a code from the last, this or the next half minute, and never the same one twice.
  async function goodCode(row, code) {
    const now = Math.floor(Date.now() / 30000), secretText = unlock(row.totp_secret);
    for (const step of [now - 1, now, now + 1]) {
      if (totp(secretText, step) !== String(code)) continue;
      const used = await db.query('UPDATE admins SET last_step=$2 WHERE email=$1 AND last_step < $2 RETURNING email', [row.email, step]);
      return used.length > 0;
    }
    return false;
  }
  async function start(res) {
    const token = crypto.randomBytes(32).toString('base64url');
    await db.query('INSERT INTO admin_sessions (token_hash, email, expires_at) VALUES ($1,$2,$3)', [hmac(token), admin, new Date(Date.now() + HOURS * 36e5)]);
    res.cookie('ap_admin', token, { ...cookie, maxAge: HOURS * 36e5 });
    await record('signed in');
    res.json({ ok: true });
  }
  const tokenIn = req => (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith('ap_admin='))?.slice(9);
  const goodLink = async token => (await db.query('SELECT 1 AS x FROM admin_tokens WHERE token_hash=$1 AND expires_at > now()', [hmac(String(token || ''))])).length > 0;

  // ---------- getting in ----------
  router.post('/link', async (req, res) => {
    if (!(await links(req.ip))) return fail(res, 429, 'Too many tries. Wait a while.');
    if (admin && String(req.body?.email || '').trim().toLowerCase() === admin) {
      const token = crypto.randomBytes(32).toString('base64url');
      await db.query('INSERT INTO admin_tokens (token_hash, expires_at) VALUES ($1,$2)', [hmac(token), new Date(Date.now() + 36e5)]);
      await record('asked for a sign-in set-up link');
      await mail({ to: admin, subject: 'Set up your Ackee Prep admin sign-in', text: `Open this link within an hour:\n${appUrl}/admin.html#${token}\nIf you did not ask for it, ignore this email.` })
        .catch(e => console.error(e.message));
    }
    res.status(202).json({ ok: true });
  });

  router.post('/setup', async (req, res) => {
    const { token, password, code } = req.body || {};
    if (!(await tries(req.ip))) return fail(res, 429, 'Too many tries. Wait a few minutes.');
    if (!admin || !await goodLink(token)) return fail(res, 400, 'This link has expired or was already used. Ask for a new one.');
    if (typeof password !== 'string' || password.length < 14 || password.length > 200) return fail(res, 400, 'Use a password of at least 14 characters.');
    const [row] = await db.query('SELECT * FROM admins WHERE email=$1', [admin]);
    if (row?.confirmed) {
      // An email link alone must not be enough: the authenticator code is still needed.
      if (!await goodCode(row, code)) return res.status(401).json({ error: 'Enter the code from your authenticator app.', needCode: true });
      await db.query('UPDATE admins SET password_hash=$2 WHERE email=$1', [admin, await hashPassword(password)]);
      await db.query('DELETE FROM admin_tokens');
      await db.query('DELETE FROM admin_sessions');
      await record('changed the password');
      return start(res);
    }
    const key = newSecret();
    await db.query(`INSERT INTO admins (email, password_hash, totp_secret) VALUES ($1,$2,$3)
      ON CONFLICT (email) DO UPDATE SET password_hash=$2, totp_secret=$3, last_step=0`, [admin, await hashPassword(password), lock(key)]);
    res.json({ secret: key, uri: `otpauth://totp/Ackee%20Prep:${encodeURIComponent(admin)}?secret=${key}&issuer=Ackee%20Prep` });
  });

  router.post('/setup/confirm', async (req, res) => {
    const { token, code } = req.body || {};
    if (!(await tries(req.ip))) return fail(res, 429, 'Too many tries. Wait a few minutes.');
    const [row] = await db.query('SELECT * FROM admins WHERE email=$1 AND NOT confirmed', [admin]);
    if (!row || !await goodLink(token)) return fail(res, 400, 'Start again from a new link.');
    if (!await goodCode(row, code)) return fail(res, 401, 'That code is not right. Check the time on your phone.');
    await db.query('UPDATE admins SET confirmed=true WHERE email=$1', [admin]);
    await db.query('DELETE FROM admin_tokens');
    await db.query('DELETE FROM admin_sessions');
    await record('set up two-step sign-in');
    await start(res);
  });

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!(await tries(req.ip)) || !(await all('admin'))) return fail(res, 429, 'Too many tries. Wait 15 minutes.');
    const [row] = await db.query('SELECT * FROM admins WHERE email=$1 AND confirmed', [admin]);
    const right = row && email === admin && await checkPassword(String(req.body?.password || ''), row.password_hash)
      && await goodCode(row, req.body?.code);
    if (!right) {
      await record('failed sign-in');
      return fail(res, 401, 'The email, password or code is not right.');
    }
    await start(res);
  });

  // ---------- everything below needs a signed-in admin, and is recorded ----------
  router.use(async (req, res, next) => {
    const token = tokenIn(req);
    const [s] = token ? await db.query('SELECT email FROM admin_sessions WHERE token_hash=$1 AND expires_at > now()', [hmac(token)]) : [];
    if (!s || s.email !== admin) return fail(res, 401, 'Please sign in.');
    await record(`${req.method} ${req.path}`, req.method === 'GET' ? (Object.keys(req.query).length ? req.query : null) : req.body);
    next();
  });

  router.post('/logout', async (req, res) => {
    await db.query('DELETE FROM admin_sessions WHERE token_hash=$1', [hmac(tokenIn(req))]);
    res.clearCookie('ap_admin', cookie);
    res.json({ ok: true });
  });

  router.get('/summary', async (req, res) => {
    const [n] = await db.query(`SELECT
      (SELECT count(*)::int FROM alerts WHERE handled_at IS NULL) AS alerts,
      (SELECT count(*)::int FROM reports WHERE status='open') AS reports,
      (SELECT count(*)::int FROM bookings WHERE reported_at IS NOT NULL) AS "tutorReports",
      (SELECT count(*)::int FROM refunds WHERE done_at IS NULL AND failed IS NULL) AS "refundsWaiting",
      (SELECT count(*)::int FROM refunds WHERE failed IS NOT NULL) AS "refundsFailed"`);
    res.json(n);
  });

  router.get('/accounts', async (req, res) => {
    const q = `%${String(req.query.q || '').replace(/[\\%_]/g, '\\$&').slice(0, 100)}%`;
    const accounts = await db.query(`SELECT id, email, role, email_confirmed_at IS NOT NULL AS confirmed FROM accounts
      WHERE email ILIKE $1 ORDER BY id DESC LIMIT 50`, [q]);
    for (const a of accounts) {
      a.students = [];
      for (const s of await db.query('SELECT id, first_name, ai_allowed FROM students WHERE account_id=$1 ORDER BY id', [a.id])) {
        const w = await wallet(db, s.id);
        a.students.push({ firstName: s.first_name, ai: s.ai_allowed, plan: w.plan, cred: w.cred });
      }
    }
    res.json(accounts);
  });

  const refundable = `p.amount - COALESCE((SELECT sum(r.amount) FROM refunds r WHERE r.payment_id=p.id AND r.failed IS NULL),0)::int`;

  router.get('/payments', async (req, res) => {
    res.json(await db.query(`SELECT p.id, p.kind, p.amount, p.status, p.created_at AS "date", a.email, s.first_name AS "student",
        CASE WHEN p.status IN ('refunded','disputed') THEN 0 ELSE ${refundable} END AS "left"
      FROM payments p LEFT JOIN accounts a ON a.id=p.account_id LEFT JOIN students s ON s.id=p.student_id ORDER BY p.id DESC LIMIT 100`));
  });

  // Amounts are in cents. Leave it out to refund all that is left.
  router.post('/payments/:id/refund', async (req, res) => {
    if (!stripe) return fail(res, 503, 'Payments are not switched on yet.');
    const made = await db.tx(async t => {
      const [p] = await t.query('SELECT id, status, amount, ref FROM payments WHERE id=$1 FOR UPDATE', [Number(req.params.id) || 0]);
      if (!p?.ref || ['refunded', 'disputed'].includes(p.status)) return { error: 'This payment cannot be refunded.' };
      const [{ left }] = await t.query(`SELECT ${refundable} AS "left" FROM payments p WHERE p.id=$1`, [p.id]);
      const amount = req.body?.amount === undefined ? left : Number(req.body.amount);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > left) return { error: 'That is more than is left to refund.' };
      await t.query('INSERT INTO refunds (payment_id, amount) VALUES ($1,$2)', [p.id, amount]);
      return { amount };
    });
    if (made.error) return fail(res, 409, made.error);
    await sendRefunds(db, stripe);
    res.json(made);
  });

  router.get('/bookings', async (req, res) => {
    const rows = await db.query(`SELECT b.id, b.subject, b.topic, b.starts_at AS "startsAt", b.status, b.amount, b.reported_at IS NOT NULL AS reported,
        s.first_name AS "student", a.email, t.name AS tutor,
        b.payment_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.booking_id=b.id AND r.failed IS NULL)
          AND COALESCE((SELECT status NOT IN ('refunded','disputed') FROM payments p WHERE p.id=b.payment_id), false) AS refundable
      FROM bookings b JOIN students s ON s.id=b.student_id JOIN accounts a ON a.id=s.account_id LEFT JOIN tutors t ON t.id=b.tutor_id
      ORDER BY (b.reported_at IS NULL), b.starts_at DESC LIMIT 100`);
    res.json(rows.map(({ subject, topic, ...b }) => ({ ...b, title: `${SUBJ[subject]?.n}: ${T[topic]?.name}` })));
  });

  router.post('/bookings/:id/refund', async (req, res) => {
    if (!stripe) return fail(res, 503, 'Payments are not switched on yet.');
    const id = Number(req.params.id) || 0;
    const [b] = await db.query(`SELECT b.status, b.amount, b.payment_id, p.status AS pay FROM bookings b JOIN payments p ON p.id=b.payment_id WHERE b.id=$1`, [id]);
    const [done] = await db.query('SELECT 1 AS x FROM refunds WHERE booking_id=$1 AND failed IS NULL', [id]);
    if (!b || done || ['refunded', 'disputed'].includes(b.pay)) return fail(res, 409, 'There is nothing to refund.');
    if (!await endAndRefund(db, id, ['paid', 'confirmed', 'tutor_cancelled'], 'cancelled'))
      // A session that is over keeps its record, so tutor pay is not changed.
      await db.query('INSERT INTO refunds (payment_id, booking_id, amount) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [b.payment_id, id, b.amount]);
    await sendRefunds(db, stripe);
    res.json({ ok: true });
  });

  // A family said the tutor did not come. Decide what happened.
  router.post('/bookings/:id/resolve', async (req, res) => {
    const id = Number(req.params.id) || 0, outcome = req.body?.outcome;
    if (!['missed', 'happened'].includes(outcome)) return fail(res, 400, 'Choose what happened.');
    const [row] = await db.query(`UPDATE bookings SET status=$2, reported_at=NULL, meeting_url=NULL
      WHERE id=$1 AND reported_at IS NOT NULL AND status IN ('confirmed','done') RETURNING id`, [id, outcome === 'missed' ? 'tutor_cancelled' : 'done']);
    if (!row) return fail(res, 409, 'There is no open report on this session.');
    if (outcome === 'missed') await msg.send({
      to: (await db.query('SELECT a.email FROM bookings b JOIN students s ON s.id=b.student_id JOIN accounts a ON a.id=s.account_id WHERE b.id=$1', [id]))[0].email,
      subject: 'Your tutor did not come', text: `We are sorry. Choose a full refund or a free new time:\n${appUrl}/live.html`
    });
    res.json({ ok: true });
  });

  // What each tutor has earned in one month, by the date of the session in Jamaica.
  router.get('/pay', async (req, res) => {
    const month = /^\d{4}-\d\d$/.test(req.query.month) ? req.query.month
      : new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 7);
    const rows = await db.query(`SELECT t.name AS tutor, count(*)::int AS sessions, sum(b.tutor_pay)::int AS owed
      FROM bookings b JOIN tutors t ON t.id=b.tutor_id
      WHERE b.status IN ('done','no_show','late_cancel') AND b.reported_at IS NULL
        AND to_char(b.starts_at AT TIME ZONE 'America/Jamaica', 'YYYY-MM') = $1
      GROUP BY t.id, t.name ORDER BY t.id`, [month]);
    res.json({ month, tutors: rows });
  });

  router.get('/ai', async (req, res) => {
    res.json(await db.query(`SELECT to_char(created_at AT TIME ZONE 'America/Jamaica', 'YYYY-MM-DD') AS day,
        count(*)::int AS questions, count(*) FILTER (WHERE status='failed')::int AS failed,
        COALESCE(sum(input_tokens),0)::int AS input, COALESCE(sum(output_tokens),0)::int AS output,
        COALESCE(sum(cost_usd),0)::float AS usd
      FROM ai_calls GROUP BY 1 ORDER BY 1 DESC LIMIT 60`));
  });

  router.get('/alerts', async (req, res) => {
    res.json(await db.query(`SELECT x.id, x.kind, x.created_at AS "date", x.handled_at AS "handled", x.student_id AS "studentId",
        s.first_name AS "student", a.email FROM alerts x LEFT JOIN students s ON s.id=x.student_id LEFT JOIN accounts a ON a.id=s.account_id
      ORDER BY (x.handled_at IS NOT NULL), x.id DESC LIMIT 100`));
  });
  router.post('/alerts/:id/done', async (req, res) => {
    await db.query('UPDATE alerts SET handled_at=now() WHERE id=$1 AND handled_at IS NULL', [Number(req.params.id) || 0]);
    res.json({ ok: true });
  });

  router.get('/reports', async (req, res) => {
    res.json(await db.query(`SELECT id, question, note, status, created_at AS "date" FROM reports ORDER BY (status <> 'open'), id DESC LIMIT 100`));
  });
  router.post('/reports/:id/done', async (req, res) => {
    await db.query(`UPDATE reports SET status='done' WHERE id=$1`, [Number(req.params.id) || 0]);
    res.json({ ok: true });
  });

  router.get('/audit', async (req, res) => {
    res.json(await db.query('SELECT action, detail, created_at AS "date" FROM audit ORDER BY id DESC LIMIT 200'));
  });

  app.use('/api/admin', router);
}

module.exports = { adminRoutes, totp };
