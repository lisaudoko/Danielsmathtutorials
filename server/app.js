const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { askHandler } = require('./ask');
const billingRoutes = require('./billing');
const { premiumHandler } = require('./premium');
const { wallet } = require('./wallet');
const { liveRoutes } = require('./live');
const { adminRoutes } = require('./admin');
const { deleteAccount } = require('./account');
const FREE_QUESTIONS = require('../config/pricing.json').free.aiQuestions;
const { hashPassword, checkPassword, newLoginCode, cleanCode, limiter } = require('./security');

const DAYS = 30;
const MAX_STUDENTS = 8;

function createApp({ db, mail, secret, appUrl, production = false, limitScale = 1,
  claude = null, model = 'claude-opus-5-6', adminEmail = null,
  stripe = null, webhookSecret = null, cookieDomain = undefined, relayKey = null, premiumFile = path.join(__dirname, 'premium', 'prem.js') }) {
  const app = express();
  app.disable('x-powered-by');
  if (production) app.set('trust proxy', 1);

  const hmac = s => crypto.createHmac('sha256', secret).update(s).digest('hex');
  const newToken = () => crypto.randomBytes(32).toString('base64url');
  const fail = (res, status, error) => res.status(status).json({ error });

  // The website passes requests through its own host. With the shared key, believe its word on who is asking,
  // so that the limits on guessing count each visitor and not the website as one.
  const sha = s => crypto.createHash('sha256').update(s).digest();
  if (relayKey) app.use((req, res, next) => {
    const ip = req.get('x-relay-ip');
    if (ip && crypto.timingSafeEqual(sha(req.get('x-relay-key') || ''), sha(relayKey))) Object.defineProperty(req, 'ip', { value: ip });
    next();
  });
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
        "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" });
    if (production) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }),
    billingRoutes.webhook({ db, stripe, secret: webhookSecret, mail, appUrl }));

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // The website may be at a different address from this server. Only that one address may call it.
    res.vary('Origin');
    if (req.get('origin') === new URL(appUrl).origin) {
      res.set({ 'Access-Control-Allow-Origin': req.get('origin'), 'Access-Control-Allow-Credentials': 'true' });
      if (req.method === 'OPTIONS') return res.set({ 'Access-Control-Allow-Methods': 'GET, POST, PUT', 'Access-Control-Allow-Headers': 'Content-Type' }).status(204).end();
    }
    if (req.method === 'GET') return next();
    // Stops other websites from sending requests with a signed-in user's cookie.
    const origin = req.get('origin');
    if (origin && origin !== new URL(appUrl).origin) return fail(res, 403, 'That request came from another site.');
    if (!req.is('application/json')) return fail(res, 415, 'Send JSON.');
    next();
  });
  app.use('/api/ask', express.json({ limit: '6mb' })); // room for one photo
  app.use('/api', express.json({ limit: '600kb' }));

  // ---------- sessions ----------
  const cookie = (req, name) => (req.headers.cookie || '').split(/;\s*/)
    .find(c => c.startsWith(name + '='))?.slice(name.length + 1);
  const opts = { sameSite: 'lax', secure: production, path: '/' };
  // ap_who is read by the website's own script, so it is shared with the website's address.
  const whoOpts = { ...opts, domain: cookieDomain };
  const clearCookies = res => { res.clearCookie('ap_session', opts); res.clearCookie('ap_who', whoOpts); };

  async function signIn(req, res, { accountId = null, studentId = null }) {
    const old = cookie(req, 'ap_session');
    if (old) await db.query('DELETE FROM sessions WHERE token_hash=$1', [hmac(old)]);
    const token = newToken();
    const maxAge = DAYS * 864e5;
    await db.query('INSERT INTO sessions (token_hash, account_id, student_id, expires_at) VALUES ($1,$2,$3,$4)',
      [hmac(token), accountId, studentId, new Date(Date.now() + maxAge)]);
    res.cookie('ap_session', token, { ...opts, httpOnly: true, maxAge });
    // Not a secret and never trusted. bridge.js reads it to keep each student's saved copy apart.
    if (studentId) res.cookie('ap_who', String(studentId), { ...whoOpts, maxAge });
    else res.clearCookie('ap_who', whoOpts);
  }

  async function session(req) {
    const token = cookie(req, 'ap_session');
    if (!token) return null;
    const [s] = await db.query(
      `SELECT s.account_id, s.student_id, a.role, st.first_name, st.ai_allowed
         FROM sessions s
         LEFT JOIN accounts a ON a.id = s.account_id
         LEFT JOIN students st ON st.id = s.student_id
        WHERE s.token_hash=$1 AND s.expires_at > now()`, [hmac(token)]);
    return s || null;
  }
  const need = test => async (req, res, next) => {
    req.who = await session(req);
    if (!req.who) return fail(res, 401, 'Please sign in.');
    if (!test(req.who)) return fail(res, 403, 'This sign-in cannot do that.');
    next();
  };
  const parent = need(w => w.role === 'parent');
  const student = need(w => w.student_id);

  const limits = { signup: limiter(db, 'signup', 5 * limitScale, 36e5), login: limiter(db, 'login', 20 * limitScale, 9e5), email: limiter(db, 'email', 8 * limitScale, 9e5),
    account: limiter(db, 'account', 100 * limitScale, 864e5), signupTo: limiter(db, 'signupTo', 3 * limitScale, 36e5),
    reset: limiter(db, 'reset', 8 * limitScale, 9e5), resetTo: limiter(db, 'resetTo', 3 * limitScale, 36e5) };
  const emailHash = email => hmac('deleted:' + email);
  const freeFor = async (q, email) => (await q.query('SELECT 1 AS x FROM used_free WHERE email_hash=$1', [emailHash(email)])).length ? 0 : FREE_QUESTIONS;
  const slow = res => fail(res, 429, 'Too many tries. Wait a few minutes and try again.');

  // ---------- sign-up and sign-in ----------
  const cleanEmail = s => String(s || '').trim().toLowerCase();
  const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ');
  const goodName = s => /^[\p{L}][\p{L} '-]{0,29}$/u.test(s);

  app.post('/api/signup', async (req, res) => {
    if (!(await limits.signup(req.ip))) return slow(res);
    const { password, role, firstName, over18, agree } = req.body || {};
    const email = cleanEmail(req.body?.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail(res, 400, 'Enter a real email address.');
    if (typeof password !== 'string' || password.length < 10 || password.length > 200) return fail(res, 400, 'Use a password of at least 10 characters.');
    if (role !== 'parent' && role !== 'adult_student') return fail(res, 400, 'Choose who is signing up.');
    if (over18 !== true) return fail(res, 400, 'You must be 18 or over to create this account.');
    if (agree !== true) return fail(res, 400, 'Tick the box to agree.');
    const name = cleanName(firstName);
    if (role === 'adult_student' && !goodName(name)) return fail(res, 400, 'Enter your first name.');
    if (!(await limits.signupTo(email))) return slow(res);

    const hash = await hashPassword(password);
    const token = newToken();
    const known = await db.tx(async t => {
      const [old] = await t.query('SELECT id, email_confirmed_at FROM accounts WHERE email=$1', [email]);
      if (old?.email_confirmed_at) return true;
      // An unconfirmed sign-up is replaced, so a mistake can be fixed by signing up again.
      if (old) await t.query('DELETE FROM accounts WHERE id=$1', [old.id]);
      const [a] = await t.query('INSERT INTO accounts (email, password_hash, role) VALUES ($1,$2,$3) RETURNING id', [email, hash, role]);
      if (role === 'adult_student') {
        const [s] = await t.query('INSERT INTO students (account_id, first_name, ai_allowed) VALUES ($1,$2,true) RETURNING id', [a.id, name]);
        await t.query('INSERT INTO credits (student_id, free) VALUES ($1,$2)', [s.id, await freeFor(t, email)]);
      }
      await t.query('INSERT INTO email_tokens (token_hash, account_id, expires_at) VALUES ($1,$2,$3)',
        [hmac(token), a.id, new Date(Date.now() + 864e5)]);
      return false;
    });

    // The answer is the same either way, so nobody can test which emails have accounts.
    try {
      await mail(known
        ? { to: email, subject: 'You already have an Ackee Prep account', text: `Sign in here: ${appUrl}/signin.html\nIf you did not try to sign up, ignore this email.` }
        : { to: email, subject: 'Confirm your Ackee Prep email', text: `Open this link within 24 hours and type your password:\n${appUrl}/confirm.html#${token}\nIf you did not sign up, ignore this email.` });
    } catch (e) {
      console.error(e.message);
      return fail(res, 502, 'We could not send the email. Please try again.');
    }
    res.status(202).json({ ok: true });
  });

  // The password is asked for again, so opening the link alone (or an email scanner) does nothing.
  app.post('/api/confirm', async (req, res) => {
    if (!(await limits.email(req.ip))) return slow(res);
    const { token, password } = req.body || {};
    const [a] = await db.query(
      `SELECT a.id, a.role, a.password_hash FROM email_tokens e JOIN accounts a ON a.id = e.account_id
        WHERE e.token_hash=$1 AND e.expires_at > now() AND a.role <> 'tutor' AND e.purpose='confirm'`, [hmac(String(token || ''))]);
    if (!a) return fail(res, 400, 'This link has expired or was already used. Sign up again.');
    if (typeof password !== 'string' || !await checkPassword(password, a.password_hash)) return fail(res, 401, 'That password is not right.');
    await db.query('UPDATE accounts SET email_confirmed_at=now() WHERE id=$1', [a.id]);
    await db.query('DELETE FROM email_tokens WHERE account_id=$1', [a.id]);
    await startAccountSession(req, res, a);
  });

  async function startAccountSession(req, res, a) {
    let studentId = null;
    if (a.role === 'adult_student') studentId = (await db.query('SELECT id FROM students WHERE account_id=$1', [a.id]))[0].id;
    await signIn(req, res, { accountId: a.id, studentId });
    res.json({ ok: true, role: a.role });
  }

  // ---------- a forgotten password ----------
  app.post('/api/password/forgot', async (req, res) => {
    if (!(await limits.reset(req.ip))) return slow(res);
    const email = cleanEmail(req.body?.email);
    const done = () => res.status(202).json({ ok: true }); // the same answer for any address
    if (!(await limits.resetTo(email))) return done();
    const [a] = await db.query(`SELECT id, email_confirmed_at FROM accounts WHERE email=$1 AND role IN ('parent','adult_student')`, [email]);
    if (!a) return done();
    let text = `You asked to reset your password, but this email was never confirmed. Sign up again:\n${appUrl}/signup.html`;
    if (a.email_confirmed_at) {
      const token = newToken();
      await db.query(`INSERT INTO email_tokens (token_hash, account_id, expires_at, purpose) VALUES ($1,$2,$3,'reset')`,
        [hmac(token), a.id, new Date(Date.now() + 36e5)]);
      text = `Open this link within an hour to choose a new password:\n${appUrl}/reset.html#${token}\nIf you did not ask for it, ignore this email. Your password has not changed.`;
    }
    // Not waited for, so the time taken does not show whether the account exists.
    mail({ to: email, subject: 'Reset your Ackee Prep password', text }).catch(e => console.error(e.message));
    done();
  });

  app.post('/api/password/reset', async (req, res) => {
    if (!(await limits.reset(req.ip))) return slow(res);
    const { token, password } = req.body || {};
    if (typeof password !== 'string' || password.length < 10 || password.length > 200) return fail(res, 400, 'Use a password of at least 10 characters.');
    const hash = await hashPassword(password);
    const a = await db.tx(async t => {
      const [used] = await t.query(`DELETE FROM email_tokens WHERE token_hash=$1 AND purpose='reset' AND expires_at > now() RETURNING account_id`,
        [hmac(String(token || ''))]);
      if (!used) return null;
      const [account] = await t.query('UPDATE accounts SET password_hash=$2 WHERE id=$1 RETURNING id, role, email', [used.account_id, hash]);
      await t.query('DELETE FROM email_tokens WHERE account_id=$1', [account.id]);
      await t.query('DELETE FROM sessions WHERE account_id=$1', [account.id]); // signed out everywhere
      return account;
    });
    if (!a) return fail(res, 400, 'This link has expired or was already used. Ask for a new one.');
    mail({ to: a.email, subject: 'Your Ackee Prep password was changed', text: `If this was not you, reset it now:\n${appUrl}/reset.html` })
      .catch(e => console.error(e.message));
    await startAccountSession(req, res, a);
  });

  const dummy = hashPassword(newToken());
  app.post('/api/login', async (req, res) => {
    const { code, password } = req.body || {};
    if (code !== undefined) {
      if (!(await limits.login(req.ip))) return slow(res);
      const [s] = await db.query('SELECT id FROM students WHERE login_code_hash=$1', [hmac(cleanCode(code))]);
      if (!s) return fail(res, 401, 'That code is not right. Ask your parent or guardian to check it.');
      await signIn(req, res, { studentId: s.id });
      return res.json({ ok: true, role: 'student' });
    }
    const email = cleanEmail(req.body?.email);
    // Counted per address first, so one person guessing does not lock the owner out.
    if (!(await limits.login(req.ip)) || !(await limits.email(`${email}|${req.ip}`)) || !(await limits.account(email))) return slow(res);
    const [a] = await db.query('SELECT id, role, password_hash, email_confirmed_at FROM accounts WHERE email=$1', [email]);
    const right = await checkPassword(String(password || ''), a ? a.password_hash : await dummy);
    if (!a || !right) return fail(res, 401, 'The email or password is not right.');
    if (!a.email_confirmed_at) return fail(res, 403, 'Confirm your email first. Check your inbox, or sign up again for a new link.');
    await startAccountSession(req, res, a);
  });

  app.post('/api/logout', async (req, res) => {
    const token = cookie(req, 'ap_session');
    if (token) await db.query('DELETE FROM sessions WHERE token_hash=$1', [hmac(token)]);
    clearCookies(res);
    res.json({ ok: true });
  });

  app.get('/api/me', async (req, res) => {
    const w = await session(req);
    if (!w) { clearCookies(res); return res.json({ signedIn: false }); }
    const has = w.student_id ? await wallet(db, w.student_id) : null;
    res.json({ signedIn: true, role: w.role || 'student', studentId: w.student_id, firstName: w.first_name,
      ai: !!(claude && w.ai_allowed), plan: has?.plan || 'free', cred: has?.cred || null });
  });

  // ---------- student profiles (parents only, and only their own) ----------
  app.get('/api/students', parent, async (req, res) => {
    res.json(await db.query('SELECT id, first_name AS "firstName", ai_allowed AS "aiAllowed" FROM students WHERE account_id=$1 ORDER BY id', [req.who.account_id]));
  });

  app.post('/api/students', parent, async (req, res) => {
    const name = cleanName(req.body?.firstName);
    if (!goodName(name)) return fail(res, 400, 'Enter a first name, using letters only.');
    if (req.body?.agree !== true) return fail(res, 400, 'Tick the box to agree.');
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM students WHERE account_id=$1', [req.who.account_id]);
    if (n >= MAX_STUDENTS) return fail(res, 400, `One account can have up to ${MAX_STUDENTS} students.`);
    const code = newLoginCode();
    const s = await db.tx(async t => {
      const [made] = await t.query('INSERT INTO students (account_id, first_name, login_code_hash) VALUES ($1,$2,$3) RETURNING id',
        [req.who.account_id, name, hmac(cleanCode(code))]);
      const [owner] = await t.query('SELECT email FROM accounts WHERE id=$1', [req.who.account_id]);
      await t.query('INSERT INTO credits (student_id, free) VALUES ($1,$2)', [made.id, await freeFor(t, owner.email)]);
      return made;
    });
    res.status(201).json({ id: s.id, firstName: name, code });
  });

  // A new code also signs the student out everywhere.
  app.post('/api/students/:id/code', parent, async (req, res) => {
    const id = Number(req.params.id);
    const code = newLoginCode();
    const [s] = Number.isSafeInteger(id) ? await db.query(
      'UPDATE students SET login_code_hash=$1 WHERE id=$2 AND account_id=$3 RETURNING id, first_name',
      [hmac(cleanCode(code)), id, req.who.account_id]) : [];
    if (!s) return fail(res, 404, 'No such student.');
    await db.query('DELETE FROM sessions WHERE student_id=$1', [s.id]);
    res.json({ id: s.id, firstName: s.first_name, code });
  });

  // The parent decides whether a child can use the AI assistant.
  app.put('/api/students/:id/ai', parent, async (req, res) => {
    const id = Number(req.params.id), allowed = req.body?.allowed;
    if (typeof allowed !== 'boolean') return fail(res, 400, 'Choose on or off.');
    const [s] = Number.isSafeInteger(id) ? await db.query(
      'UPDATE students SET ai_allowed=$1 WHERE id=$2 AND account_id=$3 RETURNING id', [allowed, id, req.who.account_id]) : [];
    if (!s) return fail(res, 404, 'No such student.');
    res.json({ ok: true });
  });

  // ---------- buying: only a parent, or a student of 18 or over, signed in with email ----------
  const buyer = need(w => w.role === 'parent' || w.role === 'adult_student');
  app.get('/api/plans', billingRoutes.plans);
  app.post('/api/account/delete', buyer, deleteAccount({ db, stripe, emailHash, clearCookies, limitScale }));
  app.post('/api/checkout', buyer, billingRoutes.checkout({ db, stripe, appUrl }));
  app.get('/api/billing', buyer, billingRoutes.billing({ db }));
  app.post('/api/billing/cancel', buyer, billingRoutes.cancel({ db, stripe }));
  app.get('/api/premium.js', premiumHandler({ db, session, file: premiumFile }));

  liveRoutes(app, { db, stripe, mail, appUrl, need, adminEmail });
  adminRoutes(app, { db, stripe, mail, appUrl, adminEmail, secret, production, limitScale });

  // "Report a problem" under a question. Anyone can, so it is limited, and only fixed reasons are taken.
  const REASONS = { answer: 'The answer looks wrong', unclear: 'The question is unclear', typo: 'Spelling or display problem', other: 'Something else' };
  const reports = limiter(db, 'report', 20 * limitScale, 36e5);
  app.post('/api/report', async (req, res) => {
    if (!(await reports(req.ip))) return slow(res);
    const { question, why, subject } = req.body || {};
    if (typeof question !== 'string' || !question.trim() || !Object.hasOwn(REASONS, why)) return fail(res, 400, 'Choose what is wrong.');
    const w = await session(req);
    const about = /^[a-z0-9_]{1,12}$/.test(subject) ? ` (${subject})` : '';
    await db.query('INSERT INTO reports (student_id, question, note) VALUES ($1,$2,$3)',
      [w?.student_id || null, question.slice(0, 1500), REASONS[why] + about]);
    res.status(201).json({ ok: true });
  });

  // Tutors set their own password from a link sent to the address the owner listed.
  app.post('/api/tutor/link', async (req, res) => {
    const email = cleanEmail(req.body?.email);
    if (!(await limits.email(req.ip))) return slow(res);
    const [t] = await db.query('SELECT id FROM tutors WHERE email=$1 AND active', [email]);
    const [old] = await db.query('SELECT id, role, email_confirmed_at FROM accounts WHERE email=$1', [email]);
    if (t && !(old && old.role !== 'tutor' && old.email_confirmed_at)) {
      const token = newToken();
      await db.tx(async q => {
        let id = old?.role === 'tutor' ? old.id : null;
        if (!id) {
          if (old) await q.query('DELETE FROM accounts WHERE id=$1', [old.id]);
          [{ id }] = await q.query(`INSERT INTO accounts (email, password_hash, role) VALUES ($1,'not set','tutor') RETURNING id`, [email]);
        }
        await q.query('INSERT INTO email_tokens (token_hash, account_id, expires_at) VALUES ($1,$2,$3)', [hmac(token), id, new Date(Date.now() + 36e5)]);
      });
      await mail({ to: email, subject: 'Set your Ackee Prep tutor password', text: `Open this link within an hour:\n${appUrl}/tutor.html#${token}\nIf you did not ask for it, ignore this email.` })
        .catch(e => console.error(e.message));
    }
    res.status(202).json({ ok: true }); // the same answer for any address
  });

  app.post('/api/tutor/password', async (req, res) => {
    if (!(await limits.email(req.ip))) return slow(res);
    const { token, password } = req.body || {};
    if (typeof password !== 'string' || password.length < 10 || password.length > 200) return fail(res, 400, 'Use a password of at least 10 characters.');
    const [a] = await db.query(`SELECT a.id, a.role FROM email_tokens e JOIN accounts a ON a.id=e.account_id
      WHERE e.token_hash=$1 AND e.expires_at > now() AND a.role='tutor'`, [hmac(String(token || ''))]);
    if (!a) return fail(res, 400, 'This link has expired or was already used. Ask for a new one.');
    await db.query('UPDATE accounts SET password_hash=$2, email_confirmed_at=now() WHERE id=$1', [a.id, await hashPassword(password)]);
    await db.query('UPDATE tutors SET account_id=$1 WHERE email=(SELECT email FROM accounts WHERE id=$1)', [a.id]);
    await db.query('DELETE FROM email_tokens WHERE account_id=$1', [a.id]);
    await db.query('DELETE FROM sessions WHERE account_id=$1', [a.id]);
    await startAccountSession(req, res, a);
  });

  app.post('/api/ask', student, askHandler({ db, claude, model, mail, adminEmail }));

  // ---------- progress: only ever the signed-in student's own ----------
  app.get('/api/progress', student, async (req, res) => {
    const [p] = await db.query('SELECT json, updated_at FROM progress WHERE student_id=$1', [req.who.student_id]);
    res.json(p ? { exists: true, json: p.json, upd: Number(p.updated_at) } : { exists: false });
  });

  app.put('/api/progress', student, async (req, res) => {
    const { studentId, json, upd } = req.body || {};
    // An old tab may still hold another child's progress.
    if (String(studentId) !== String(req.who.student_id)) return fail(res, 409, 'A different student is signed in now.');
    let data;
    try { data = JSON.parse(json); } catch { data = null; }
    if (!data || data.v !== 1 || !Number.isSafeInteger(upd) || upd < 0) return fail(res, 400, 'That progress could not be read.');
    // The server owns the plan and question counts, so the browser's copies are not kept.
    delete data.plan;
    delete data.cred;
    // A device with a fast clock must not block later saves from other devices.
    const at = Math.min(upd, Date.now() + 3e5);
    await db.query(
      `INSERT INTO progress (student_id, json, updated_at) VALUES ($1,$2,$3)
       ON CONFLICT (student_id) DO UPDATE SET json=$2, updated_at=$3 WHERE progress.updated_at <= $3`,
      [req.who.student_id, JSON.stringify(data), at]);
    res.json({ ok: true });
  });

  app.use('/api', (req, res) => fail(res, 404, 'Not found.'));
  const PUBLIC = path.join(__dirname, '..', 'public');
  // When the website is hosted somewhere else (COOKIE_DOMAIN is set), this server shows no pages.
  // "/" still answers 200, because the host checks it to see that the server is up.
  if (cookieDomain) app.use((req, res) => req.path === '/'
    ? res.send(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ackee Prep</title><p><a href="${appUrl}/">Go to Ackee Prep</a></p>`)
    : res.redirect(302, appUrl + req.originalUrl));
  app.get('/dump.json', (req, res) => res.status(404).sendFile(path.join(PUBLIC, '404.html'))); // written by the content checks
  app.use(express.static(PUBLIC));
  app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC, '404.html')));
  app.use((err, req, res, next) => {
    if (err.status && err.status < 500) return fail(res, err.status, 'That request could not be read.');
    console.error(err);
    if (res.headersSent) return res.end();
    if (!req.originalUrl.startsWith('/api')) return res.status(500).sendFile(path.join(__dirname, '..', 'public', 'error.html'));
    fail(res, 500, 'Something went wrong. Please try again.');
  });
  return app;
}

module.exports = { createApp };
