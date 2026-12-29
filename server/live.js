// Live tutoring: request, pay, confirm, remind, cancel, refund.
// Times are America/Jamaica, which is UTC-5 all year.
const pricing = require('../config/pricing.json');
const { SUBJ, T } = require('./content');
const { activePremium } = require('./wallet');
const { limiter } = require('./security');

const { live, tutorHours, currency } = pricing;
const RULES = live.cancellation;
const HOUR = 36e5, MIN = 6e4;
const HOLD_MINUTES = 35;       // Stripe's payment page lasts at least 30
const OFFER_AFTER = 6 * HOUR;  // no answer: try the other tutor
const GIVE_UP_AFTER = 12 * HOUR;
const GIVE_UP_BEFORE = 6 * HOUR;
const MAX_AHEAD_DAYS = 60;
const MAX_OPEN_REQUESTS = 3;
const PACK = 4;
const REQUESTS_PER_HOUR = 12;

const level = subject => subject.startsWith('c') && !subject.startsWith('cap') ? 'CSEC' : subject === 'alev' ? 'A Level' : 'CAPE';
const topicsOf = subject => SUBJ[subject].mods.flatMap(m => m[1].map(([id]) => ({ id, name: T[id].name })));
const startOf = (date, time) => /^\d{4}-\d\d-\d\d$/.test(date) && /^\d\d:(00|30)$/.test(time) ? new Date(`${date}T${time}:00-05:00`) : new Date(NaN);
const inJamaica = d => new Date(d.getTime() - 5 * HOUR).toISOString();
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'America/Jamaica', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }) + ' (Jamaica time)';

// The times that may be asked for on one day.
function timesOn(date) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (Number.isNaN(day)) return [];
  const [from, to] = (day % 6 ? tutorHours.weekdays : tutorHours.weekends).map(t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
  const out = [];
  for (let m = from; m + live.minutes <= to; m += live.minutes) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}
const inTime = (start, now) => start.getTime() >= now + live.minimumNoticeHours * HOUR && start.getTime() <= now + MAX_AHEAD_DAYS * 24 * HOUR;
const validSlot = (date, time, now) => timesOn(date).includes(time) && inTime(startOf(date, time), now);

const release = (q, now) => q.query(`UPDATE bookings SET status='requested', hold_until=NULL WHERE status='held' AND hold_until < $1`, [new Date(now)]);

// Tutors free at this time, in the order they should be asked.
async function freeTutors(q, start, ignoreBooking = 0) {
  return q.query(
    `SELECT t.id, t.name, t.email FROM tutors t
      WHERE t.active AND t.account_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.tutor_id=t.id AND b.starts_at=$1 AND b.status IN ('held','paid','confirmed') AND b.id<>$3)
        AND NOT EXISTS (SELECT 1 FROM tutor_blocks k WHERE k.tutor_id=t.id AND k.starts_at < $2 AND k.ends_at > $1)
      ORDER BY t.id`, [start, new Date(start.getTime() + live.minutes * MIN), ignoreBooking]);
}

async function weakest(q, studentId, subject) {
  const [p] = await q.query('SELECT json FROM progress WHERE student_id=$1', [studentId]);
  let tp = {};
  try { tp = JSON.parse(p.json).tp || {}; } catch { /* nothing saved yet */ }
  return topicsOf(subject).filter(t => Number(tp[t.id]?.n) > 0)
    .sort((a, b) => Number(tp[a.id].m) - Number(tp[b.id].m)).slice(0, 3).map(t => t.name);
}

const FULL = `SELECT b.*, s.first_name, s.account_id, a.email AS family_email, t.name AS tutor_name, t.email AS tutor_email
  FROM bookings b JOIN students s ON s.id=b.student_id JOIN accounts a ON a.id=s.account_id LEFT JOIN tutors t ON t.id=b.tutor_id`;
const full = async (q, id) => Number.isSafeInteger(id) ? (await q.query(`${FULL} WHERE b.id=$1`, [id]))[0] : undefined;
const title = b => `${SUBJ[b.subject].n}: ${T[b.topic].name}`;

// ---------- messages ----------
function messages({ db, mail, appUrl }) {
  const send = m => mail(m).catch(e => console.error('Email not sent:', e.message));
  const family = (b, subject, text) => send({ to: b.family_email, subject, text: `${text}\n\n${title(b)}\n${when(b.starts_at)}\n\nDetails: ${appUrl}/live.html` });
  const tutor = (b, subject, text) => b.tutor_email && send({ to: b.tutor_email, subject, text: `${text}\n\n${title(b)}\n${when(b.starts_at)}\n\nOpen: ${appUrl}/tutor.html` });
  return {
    family,
    tutor,
    send,
    // Sent only once the session is paid for. No family contact details.
    async askTutor(id) {
      const b = await full(db, id);
      const weak = await weakest(db, b.student_id, b.subject);
      await tutor(b, 'A paid session is waiting for you to confirm',
        `Student: ${b.first_name}\nWeakest topics: ${weak.join(', ') || 'none checked yet'}\nPlease confirm or decline.`);
    }
  };
}

// ---------- money going back ----------
const owe = (t, paymentId, bookingId, amount) => amount > 0 &&
  t.query('INSERT INTO refunds (payment_id, booking_id, amount) VALUES ($1,$2,$3)', [paymentId, bookingId, amount]);

async function sendRefunds(db, stripe) {
  if (!stripe) return;
  const due = await db.query(`SELECT r.id, r.amount, p.ref FROM refunds r JOIN payments p ON p.id=r.payment_id
                               WHERE r.done_at IS NULL AND r.failed IS NULL AND p.status NOT IN ('refunded','disputed') ORDER BY r.id`);
  for (const r of due) {
    try {
      // The key stops Stripe paying the same refund twice.
      // Monthly Premium is filed under its invoice, so ask Stripe which payment settled it.
      const intent = r.ref.startsWith('in_')
        ? (await stripe.invoicePayments.list({ invoice: r.ref, limit: 1 })).data[0].payment.payment_intent : r.ref;
      await stripe.refunds.create({ payment_intent: intent, amount: r.amount }, { idempotencyKey: `ackee-refund-${r.id}` });
      await db.query('UPDATE refunds SET done_at=now() WHERE id=$1', [r.id]);
    } catch (e) {
      if (['charge_already_refunded', 'amount_too_large'].includes(e.code)) await db.query('UPDATE refunds SET failed=$2 WHERE id=$1', [r.id, e.code]);
      console.error(`Refund ${r.id} failed:`, e.message);
    }
  }
}

// Ends a paid booking and gives the money back. True if this call was the one that did it.
async function endAndRefund(db, id, from, status) {
  return db.tx(async t => {
    const [b] = await t.query(`UPDATE bookings SET status=$3, meeting_url=NULL WHERE id=$1 AND status = ANY($2) RETURNING payment_id, amount`, [id, from, status]);
    if (!b) return false;
    await owe(t, b.payment_id, id, b.amount);
    return true;
  });
}

// Moves a paid, unconfirmed booking to the other tutor, if they are free.
async function offerOther(db, id) {
  const b = await full(db, id);
  if (!b || b.offered_other) return false;
  const next = (await freeTutors(db, b.starts_at, id)).find(t => t.id !== b.tutor_id);
  if (!next) return false;
  try {
    const moved = await db.query(`UPDATE bookings SET tutor_id=$2, offered_other=true WHERE id=$1 AND status='paid' RETURNING id`, [id, next.id]);
    return moved.length > 0;
  } catch (e) {
    if (e.code === '23505') return false;
    throw e;
  }
}

// ---------- run every few minutes ----------
async function sweepLive({ db, stripe, mail, appUrl, now = Date.now() }) {
  const msg = messages({ db, mail, appUrl });
  const at = ms => new Date(ms);
  await release(db, now);
  await db.query(`UPDATE bookings SET status='expired' WHERE status='requested' AND starts_at < $1`, [at(now + live.minimumNoticeHours * HOUR)]);

  for (const { id } of await db.query(`SELECT id FROM bookings WHERE status='paid' AND (paid_at <= $1 OR starts_at <= $2)`,
    [at(now - GIVE_UP_AFTER), at(now + GIVE_UP_BEFORE)])) {
    if (await endAndRefund(db, id, ['paid'], 'unfilled'))
      await msg.family(await full(db, id), 'No tutor could take your session', 'We are sorry. You will be refunded in full.');
  }
  for (const { id } of await db.query(`SELECT id FROM bookings WHERE status='paid' AND NOT offered_other AND paid_at <= $1`, [at(now - OFFER_AFTER)]))
    if (await offerOther(db, id)) await msg.askTutor(id);

  for (const [flag, ahead, words] of [['reminded_hour', HOUR, 'in about an hour'], ['reminded_day', 24 * HOUR, 'within a day']]) {
    const due = await db.query(`UPDATE bookings SET ${flag}=true ${flag === 'reminded_hour' ? ', reminded_day=true' : ''}
      WHERE status='confirmed' AND NOT ${flag} AND starts_at > $1 AND starts_at <= $2 RETURNING id`, [at(now), at(now + ahead)]);
    for (const { id } of due) {
      const b = await full(db, id);
      await msg.family(b, 'Your live session is soon', `It starts ${words}. The meeting link is in the app.`);
      await msg.tutor(b, 'Your live session is soon', `It starts ${words}. Student: ${b.first_name}.`);
    }
  }
  await db.query(`UPDATE bookings SET status='done' WHERE status='confirmed' AND reported_at IS NULL AND starts_at < $1`, [at(now - 24 * HOUR)]);
  await sendRefunds(db, stripe);
}

// ---------- the Stripe webhook ----------
// Returns the database work; that work returns the emails and refunds to do afterwards.
function livePaid(event, { db, stripe, mail, appUrl }) {
  const s = event.data.object;
  if (s.mode !== 'payment' || s.payment_status !== 'paid') return null;
  const msg = messages({ db, mail, appUrl });
  const ref = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent.id;
  const id = Number(s.metadata.booking), pack = s.metadata.pack === 'yes';
  return async t => {
    const b = await full(t, id);
    if (!b || String(b.account_id) !== s.metadata.accountId) {
      console.error('Stripe payment for a booking that does not exist. Check the Stripe dashboard.');
      return;
    }
    const [payment] = await t.query(
      `INSERT INTO payments (account_id, student_id, stripe_event_id, kind, amount, currency, status, ref, level, sessions_left)
       VALUES ($1,$2,$3,$4,$5,$6,'paid',$7,$8,$9) ON CONFLICT (ref) DO NOTHING RETURNING id`,
      [b.account_id, b.student_id, event.id, pack ? 'live_pack' : 'live_single', s.amount_total, s.currency, ref, b.level, pack ? PACK - 1 : 0]);
    if (!payment) return;
    const share = pack ? Math.round(s.amount_total / PACK) : s.amount_total;
    const free = ['held', 'requested'].includes(b.status) && (await freeTutors(t, b.starts_at, id)).some(x => x.id === b.tutor_id);
    if (!free) {
      // Paid too late, paid twice, or cancelled meanwhile: send it all back.
      await t.query('UPDATE payments SET sessions_left=0 WHERE id=$1', [payment.id]);
      await owe(t, payment.id, null, s.amount_total);
      if (['held', 'requested'].includes(b.status)) await t.query(`UPDATE bookings SET status='unfilled' WHERE id=$1`, [id]);
      return async () => {
        await msg.family(b, 'Your payment is being returned', 'That session could not be booked, so you will be refunded in full.');
        await sendRefunds(db, stripe);
      };
    }
    await t.query(`UPDATE bookings SET status='paid', payment_id=$2, amount=$3, paid_at=now(), hold_until=NULL WHERE id=$1`, [id, payment.id, share]);
    return () => msg.askTutor(id);
  };
}

// A full refund or dispute made in Stripe also ends the sessions it paid for.
async function liveTakenBack(t, paymentId) {
  await t.query('UPDATE payments SET sessions_left=0 WHERE id=$1', [paymentId]);
  await t.query(`UPDATE bookings SET status='cancelled', meeting_url=NULL
                  WHERE payment_id=$1 AND status IN ('paid','confirmed','tutor_cancelled') AND starts_at > now()`, [paymentId]);
}

// ---------- routes ----------
function liveRoutes(app, { db, stripe, mail, appUrl, need, adminEmail }) {
  const msg = messages({ db, mail, appUrl });
  const requests = limiter(db, 'live', REQUESTS_PER_HOUR, 36e5);
  const fail = (res, status, error) => res.status(status).json({ error });
  const isBuyer = w => w.role === 'parent' || w.role === 'adult_student';
  const family = need(w => w.student_id || isBuyer(w));
  const buyer = need(isBuyer);
  const tutor = need(w => w.role === 'tutor');
  // Which students this sign-in may act for.
  const mine = who => db.query(`SELECT id, first_name FROM students WHERE ${isBuyer(who) ? 'account_id' : 'id'}=$1 ORDER BY id`,
    [isBuyer(who) ? who.account_id : who.student_id]);
  const myBooking = async (req, res) => {
    const b = await full(db, Number(req.params.id));
    if (b && (await mine(req.who)).some(s => s.id === b.student_id)) return b;
    fail(res, 404, 'No such booking.');
  };
  const credits = async (q, studentId, lv) => (await q.query(
    `SELECT COALESCE(sum(sessions_left),0)::int AS n FROM payments WHERE student_id=$1 AND level=$2 AND status IN ('paid','partly_refunded')`,
    [studentId, lv]))[0].n;

  app.get('/api/live', family, async (req, res) => {
    const students = [];
    for (const s of await mine(req.who)) {
      const sessions = {};
      for (const lv of ['CSEC', 'CAPE', 'A Level']) sessions[lv] = await credits(db, s.id, lv);
      students.push({ id: s.id, firstName: s.first_name, premium: !!await activePremium(db, s.id), sessions });
    }
    res.json({
      canPay: isBuyer(req.who),
      students,
      minutes: live.minutes,
      noticeHours: live.minimumNoticeHours,
      noShowAfterMinutes: RULES.noShowAfterMinutes,
      prices: { CSEC: live.CSEC, CAPE: live.CAPE, 'A Level': live['A Level'] },
      subjects: live.subjects.map(id => ({ id, name: SUBJ[id].n, level: level(id), topics: topicsOf(id) })),
      tutors: await db.query('SELECT id, name FROM tutors WHERE active AND account_id IS NOT NULL ORDER BY id')
    });
  });

  app.get('/api/slots', family, async (req, res) => {
    const { date, tutor: wanted } = req.query;
    await release(db, Date.now());
    const times = [];
    for (const time of timesOn(String(date))) {
      if (!validSlot(String(date), time, Date.now())) continue;
      const free = await freeTutors(db, startOf(date, time));
      if (free.some(t => wanted === 'any' || String(t.id) === wanted)) times.push(time);
    }
    res.json({ times });
  });

  // Checks a chosen time and tutor. Gives back the tutor to ask, or an error.
  async function pick({ date, time, tutor: wanted }, ignore = 0) {
    if (!validSlot(String(date), String(time), Date.now())) return { error: `Choose a time in tutor hours, at least ${live.minimumNoticeHours} hours ahead.` };
    const start = startOf(date, time);
    const found = (await freeTutors(db, start, ignore)).find(t => wanted === 'any' || t.id === Number(wanted));
    return found ? { start, tutor: found } : { error: 'That time is not free. Choose another.' };
  }

  app.post('/api/bookings', family, async (req, res) => {
    const { subject, topic } = req.body || {};
    if (!(await requests(`${req.who.account_id || 's' + req.who.student_id}`))) return fail(res, 429, 'That is a lot of requests. Try again in an hour.');
    const students = await mine(req.who);
    const student = req.who.student_id && !req.body?.studentId ? students.find(s => s.id === req.who.student_id)
      : students.find(s => s.id === Number(req.body?.studentId));
    if (!student) return fail(res, 404, 'No such student.');
    if (!live.subjects.includes(subject)) return fail(res, 400, 'Live tutoring is for Maths, Biology, Chemistry and Physics only.');
    if (!topicsOf(subject).some(t => t.id === topic)) return fail(res, 400, 'Choose a topic.');
    const lv = level(subject);
    // Sessions already bought in a pack can still be used if Premium has ended.
    if (!await activePremium(db, student.id) && !await credits(db, student.id, lv)) return fail(res, 403, 'Live sessions are part of Premium.');
    await release(db, Date.now());
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM bookings WHERE student_id=$1 AND status IN ('requested','held')`, [student.id]);
    if (n >= MAX_OPEN_REQUESTS) return fail(res, 429, 'There are already requests waiting for a parent. Pay for or cancel one first.');
    const chosen = await pick(req.body);
    if (chosen.error) return fail(res, 409, chosen.error);
    let id;
    try {
      [{ id }] = await db.query(
        `INSERT INTO bookings (student_id, tutor_id, subject, level, topic, starts_at, status, hold_until, tutor_pay)
         VALUES ($1,$2,$3,$4,$5,$6,'held',$7,$8) RETURNING id`,
        [student.id, chosen.tutor.id, subject, lv, topic, chosen.start, new Date(Date.now() + HOLD_MINUTES * MIN), live[lv].tutorPay * 100]);
    } catch (e) {
      if (e.code === '23505') return fail(res, 409, 'That time was just taken. Choose another.');
      throw e;
    }
    await msg.family(await full(db, id), `${student.first_name} asked for a live session`,
      'Nothing is booked until a parent or guardian approves and pays. The time is held for 30 minutes; after that it is yours only if it is still free.');
    res.status(201).json({ id });
  });

  app.get('/api/bookings', family, async (req, res) => {
    await release(db, Date.now());
    const ids = (await mine(req.who)).map(s => s.id);
    const rows = await db.query(`${FULL} WHERE b.student_id = ANY($1) ORDER BY b.starts_at DESC LIMIT 40`, [ids]);
    res.json(rows.map(b => ({
      id: b.id, studentId: b.student_id, firstName: b.first_name, title: title(b), level: b.level, startsAt: b.starts_at, status: b.status,
      tutor: b.tutor_name, reported: !!b.reported_at,
      meetingUrl: b.status === 'confirmed' ? b.meeting_url : null,
      amount: b.amount
    })));
  });

  // A parent approves. They pay now, unless a session from a pack is waiting.
  app.post('/api/bookings/:id/approve', buyer, async (req, res) => {
    const b = await myBooking(req, res);
    if (!b) return;
    if (req.body?.acceptRules !== true) return fail(res, 400, 'Tick the box to accept the rules.');
    await release(db, Date.now());
    if (!['requested', 'held'].includes(b.status)) return fail(res, 409, 'This request is no longer waiting for payment.');
    if (!inTime(b.starts_at, Date.now())) return fail(res, 409, 'This time is now too soon. Ask for a new one.');
    const usePack = await credits(db, b.student_id, b.level) > 0;
    if (!usePack && !stripe) return fail(res, 503, 'Payments are not switched on yet.');
    if (!usePack && !await activePremium(db, b.student_id)) return fail(res, 403, 'Live sessions are part of Premium.');

    const free = await freeTutors(db, b.starts_at, b.id);
    const chosen = free.find(t => t.id === b.tutor_id);
    if (!chosen) return fail(res, 409, 'That time has been taken. Ask for a new one.');
    try {
      const held = await db.tx(async t => {
        const [row] = await t.query(`UPDATE bookings SET status='held', hold_until=$2, accepted_rules_at=now()
          WHERE id=$1 AND status IN ('requested','held') RETURNING id`, [b.id, new Date(Date.now() + HOLD_MINUTES * MIN)]);
        if (!row || !usePack) return !!row;
        const [pack] = await t.query(`SELECT id, amount FROM payments WHERE student_id=$1 AND level=$2 AND sessions_left > 0
          AND status IN ('paid','partly_refunded') ORDER BY id LIMIT 1 FOR UPDATE`, [b.student_id, b.level]);
        if (!pack) return false;
        await t.query('UPDATE payments SET sessions_left = sessions_left - 1 WHERE id=$1', [pack.id]);
        await t.query(`UPDATE bookings SET status='paid', payment_id=$2, amount=$3, paid_at=now(), hold_until=NULL WHERE id=$1`,
          [b.id, pack.id, Math.round(pack.amount / PACK)]);
        return true;
      });
      if (!held) return fail(res, 409, 'This request is no longer waiting for payment.');
    } catch (e) {
      if (e.code === '23505') return fail(res, 409, 'That time has been taken. Ask for a new one.');
      throw e;
    }
    if (usePack) { await msg.askTutor(b.id); return res.json({ ok: true }); }

    const pack = req.body.pack === true;
    const price = live[b.level][pack ? 'packOf4' : 'single'];
    const [account] = await db.query('SELECT email, stripe_customer_id FROM accounts WHERE id=$1', [req.who.account_id]);
    const metadata = { accountId: String(req.who.account_id), booking: String(b.id), pack: pack ? 'yes' : 'no' };
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: metadata.accountId,
      ...(account.stripe_customer_id ? { customer: account.stripe_customer_id } : { customer_email: account.email, customer_creation: 'always' }),
      line_items: [{ quantity: 1, price_data: {
        currency: currency.toLowerCase(), unit_amount: price * 100,
        product_data: { name: `Ackee Prep: ${pack ? '4 live sessions' : 'live session'}, ${b.level}` }
      } }],
      metadata,
      payment_intent_data: { metadata },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      success_url: `${appUrl}/live.html?paid=1`,
      cancel_url: `${appUrl}/live.html`
    });
    res.json({ url: session.url });
  });

  app.post('/api/bookings/:id/cancel', family, async (req, res) => {
    const b = await myBooking(req, res);
    if (!b) return;
    if (['requested', 'held'].includes(b.status)) {
      await db.query(`UPDATE bookings SET status='cancelled' WHERE id=$1 AND status IN ('requested','held')`, [b.id]);
      return res.json({ refunded: false });
    }
    if (!isBuyer(req.who)) return fail(res, 403, 'Ask your parent or guardian to cancel a paid session.');
    if (!['paid', 'confirmed'].includes(b.status) || b.starts_at.getTime() <= Date.now()) return fail(res, 409, 'This session can no longer be cancelled.');
    const early = b.starts_at.getTime() - Date.now() >= RULES.fullRefundHoursBefore * HOUR;
    if (early || b.status === 'paid') {
      if (!await endAndRefund(db, b.id, early ? ['paid', 'confirmed'] : ['paid'], 'cancelled')) return fail(res, 409, 'This session just changed. Refresh and try again.');
      await sendRefunds(db, stripe);
    } else {
      await db.query(`UPDATE bookings SET status='late_cancel', meeting_url=NULL WHERE id=$1 AND status='confirmed'`, [b.id]);
    }
    if (b.status === 'confirmed' || b.status === 'paid') await msg.tutor(b, 'A session was cancelled', `The family cancelled ${b.first_name}'s session.`);
    res.json({ refunded: early || b.status === 'paid' });
  });

  // After a tutor cancels or misses a session, the family chooses.
  app.post('/api/bookings/:id/choose', buyer, async (req, res) => {
    const b = await myBooking(req, res);
    if (!b) return;
    if (b.status !== 'tutor_cancelled') return fail(res, 409, 'There is nothing to choose.');
    if (req.body?.choice === 'refund') {
      await endAndRefund(db, b.id, ['tutor_cancelled'], 'cancelled');
      await sendRefunds(db, stripe);
      return res.json({ ok: true });
    }
    if (req.body?.choice !== 'move') return fail(res, 400, 'Choose a refund or a new time.');
    const chosen = await pick(req.body, b.id);
    if (chosen.error) return fail(res, 409, chosen.error);
    try {
      const moved = await db.query(`UPDATE bookings SET status='paid', tutor_id=$2, starts_at=$3, paid_at=now(), offered_other=false,
        reminded_day=false, reminded_hour=false, reported_at=NULL WHERE id=$1 AND status='tutor_cancelled' RETURNING id`, [b.id, chosen.tutor.id, chosen.start]);
      if (!moved.length) return fail(res, 409, 'This session just changed. Refresh and try again.');
    } catch (e) {
      if (e.code === '23505') return fail(res, 409, 'That time was just taken. Choose another.');
      throw e;
    }
    await msg.askTutor(b.id);
    res.json({ ok: true });
  });

  app.post('/api/bookings/:id/report', buyer, async (req, res) => {
    const b = await myBooking(req, res);
    if (!b) return;
    const [row] = await db.query(`UPDATE bookings SET reported_at=now() WHERE id=$1 AND status IN ('confirmed','done')
      AND reported_at IS NULL AND starts_at <= $2 RETURNING id`, [b.id, new Date(Date.now() - RULES.noShowAfterMinutes * MIN)]);
    if (!row) return fail(res, 409, 'This session cannot be reported now.');
    if (adminEmail) await msg.send({ to: adminEmail, subject: 'A family says a tutor did not come', text: `Booking ${b.id}, ${when(b.starts_at)}, tutor ${b.tutor_name}. Please look into it.` });
    await msg.tutor(b, 'A family says you did not come', 'If that is right, open the app and choose "I could not make it".');
    res.json({ ok: true });
  });

  // ---------- tutors ----------
  const me = async req => (await db.query('SELECT id, name FROM tutors WHERE account_id=$1 AND active', [req.who.account_id]))[0];

  app.get('/api/tutor', tutor, async (req, res) => {
    const t = await me(req);
    if (!t) return fail(res, 403, 'This tutor account is switched off.');
    const rows = await db.query(`${FULL} WHERE b.tutor_id=$1 AND b.status IN ('paid','confirmed','done','no_show','late_cancel')
      AND b.starts_at > now() - interval '14 days' ORDER BY b.starts_at`, [t.id]);
    const bookings = [];
    for (const b of rows) bookings.push({
      id: b.id, title: title(b), firstName: b.first_name, startsAt: b.starts_at, status: b.status, meetingUrl: b.meeting_url,
      weakest: await weakest(db, b.student_id, b.subject)
    });
    const blocks = await db.query('SELECT id, starts_at AS "startsAt", ends_at AS "endsAt" FROM tutor_blocks WHERE tutor_id=$1 AND ends_at > now() ORDER BY starts_at', [t.id]);
    res.json({ name: t.name, bookings, blocks });
  });

  const tutorBooking = async (req, res) => {
    const t = await me(req);
    const b = await full(db, Number(req.params.id));
    if (t && b && b.tutor_id === t.id) return b;
    fail(res, 404, 'No such booking.');
  };

  app.post('/api/bookings/:id/confirm', tutor, async (req, res) => {
    const b = await tutorBooking(req, res);
    if (!b) return;
    let url;
    try { url = new URL(String(req.body?.meetingUrl)); } catch { url = null; }
    if (url?.protocol !== 'https:' || url.href.length > 500) return fail(res, 400, 'Paste the meeting link. It starts with https://');
    const [row] = await db.query(`UPDATE bookings SET status='confirmed', meeting_url=$2 WHERE id=$1 AND tutor_id=$3
      AND status IN ('paid','confirmed') AND starts_at > now() RETURNING id`, [b.id, url.href, b.tutor_id]);
    if (!row) return fail(res, 409, 'This session is no longer open.');
    if (b.status === 'paid') await msg.family(b, 'Your live session is confirmed', `${b.tutor_name} will take it. The meeting link is in the app.`);
    res.json({ ok: true });
  });

  app.post('/api/bookings/:id/decline', tutor, async (req, res) => {
    const b = await tutorBooking(req, res);
    if (!b) return;
    if (b.status !== 'paid') return fail(res, 409, 'This session is not waiting for an answer.');
    if (await offerOther(db, b.id)) await msg.askTutor(b.id);
    else if (await endAndRefund(db, b.id, ['paid'], 'unfilled')) {
      await msg.family(b, 'No tutor could take your session', 'We are sorry. You will be refunded in full.');
      await sendRefunds(db, stripe);
    }
    res.json({ ok: true });
  });

  app.post('/api/bookings/:id/tutor-cancel', tutor, async (req, res) => {
    const b = await tutorBooking(req, res);
    if (!b) return;
    // A finished session can be given up only if the family has said the tutor did not come.
    const [row] = await db.query(`UPDATE bookings SET status='tutor_cancelled', meeting_url=NULL
      WHERE id=$1 AND (status='confirmed' OR (status='done' AND reported_at IS NOT NULL)) RETURNING id`, [b.id]);
    if (!row) return fail(res, 409, 'This session cannot be cancelled.');
    await msg.family(b, 'Your tutor cannot make the session', 'We are sorry. Open the app and choose a full refund or a free new time.');
    res.json({ ok: true });
  });

  app.post('/api/bookings/:id/no-show', tutor, async (req, res) => {
    const b = await tutorBooking(req, res);
    if (!b) return;
    const [row] = await db.query(`UPDATE bookings SET status='no_show', meeting_url=NULL WHERE id=$1 AND status='confirmed' AND starts_at <= $2 RETURNING id`,
      [b.id, new Date(Date.now() - RULES.noShowAfterMinutes * MIN)]);
    if (!row) return fail(res, 409, `Wait until ${RULES.noShowAfterMinutes} minutes after the start.`);
    await msg.family(b, 'The student did not join', 'Under the rules you accepted, there is no refund for a missed session.');
    res.json({ ok: true });
  });

  app.post('/api/tutor/blocks', tutor, async (req, res) => {
    const t = await me(req);
    const { date, from, to } = req.body || {};
    const start = startOf(date, from), end = startOf(date, to);
    if (!t || !(end > start)) return fail(res, 400, 'Choose a date, a start and a later end, on the hour or half hour.');
    await db.query('INSERT INTO tutor_blocks (tutor_id, starts_at, ends_at) VALUES ($1,$2,$3)', [t.id, start, end]);
    res.status(201).json({ ok: true });
  });

  app.post('/api/tutor/blocks/delete', tutor, async (req, res) => {
    const t = await me(req);
    await db.query('DELETE FROM tutor_blocks WHERE id=$1 AND tutor_id=$2', [Number(req.body?.id) || 0, t?.id || 0]);
    res.json({ ok: true });
  });
}

// Tutors are named by the owner in TUTOR_EMAILS. No one can sign themselves up as a tutor.
async function seedTutors(db, emails, names = []) {
  const list = emails.map(e => e.trim().toLowerCase()).filter(Boolean);
  await db.query('UPDATE tutors SET active = false WHERE NOT (email = ANY($1))', [list]);
  for (const [i, email] of list.entries()) {
    const name = names[i]?.trim() || (i ? 'Second tutor' : 'Daniel');
    await db.query(`INSERT INTO tutors (email, name, subjects, active) VALUES ($1,$2,$3,true)
      ON CONFLICT (email) DO UPDATE SET name=$2, subjects=$3, active=true`, [email, name, live.subjects]);
  }
}

module.exports = { sendRefunds, endAndRefund, messages, liveRoutes, livePaid, liveTakenBack, sweepLive, seedTutors, timesOn, level };
