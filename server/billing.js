// Buying Premium and question packs with Stripe Checkout.
// Nothing is given out except by a signed webhook from Stripe, once per event.
const pricing = require('../config/pricing.json');
const { activePremium, wallet, MONTHLY } = require('./wallet');
const { livePaid, liveTakenBack } = require('./live');

const money = n => 'J$' + n.toLocaleString('en-US');
const PRODUCTS = [
  { id: 'premium_month', kind: 'month', name: 'Premium, monthly', price: pricing.premium.month.price,
    label: `${money(pricing.premium.month.price)} a month. Renews until you cancel.` },
  { id: 'premium_season', kind: 'season', name: `Premium, exam season`, price: pricing.premium.examSeason.price,
    label: `${money(pricing.premium.examSeason.price)} once, for ${pricing.premium.examSeason.months} months. Does not renew.` },
  ...pricing.packs.map(p => ({ id: `pack_${p.questions}`, kind: 'pack', questions: p.questions, name: `${p.questions} questions`, price: p.price,
    label: `${money(p.price)}, paid once.` }))
];
const product = id => PRODUCTS.find(p => p.id === id);
const idOf = x => typeof x === 'string' ? x : x?.id;

const plans = (req, res) => res.json({
  currency: pricing.currency,
  freeQuestions: pricing.free.aiQuestions,
  premiumQuestions: MONTHLY.month,
  products: PRODUCTS.map(({ id, kind, name, price, label, questions }) => ({ id, kind, name, price, label, questions }))
});

function checkout({ db, stripe, appUrl }) {
  return async (req, res) => {
    const fail = (status, error) => res.status(status).json({ error });
    if (!stripe) return fail(503, 'Payments are not switched on yet.');
    const item = product(req.body?.product), studentId = Number(req.body?.studentId);
    if (!item) return fail(400, 'Choose something to buy.');
    const [student] = Number.isSafeInteger(studentId) ? await db.query(
      'SELECT id, first_name FROM students WHERE id=$1 AND account_id=$2', [studentId, req.who.account_id]) : [];
    if (!student) return fail(404, 'No such student.');
    if (item.kind !== 'pack' && await activePremium(db, studentId)) return fail(409, `${student.first_name} already has Premium.`);

    const [account] = await db.query('SELECT email, stripe_customer_id FROM accounts WHERE id=$1', [req.who.account_id]);
    const metadata = { accountId: String(req.who.account_id), studentId: String(studentId), product: item.id };
    const monthly = item.kind === 'month';
    const session = await stripe.checkout.sessions.create({
      mode: monthly ? 'subscription' : 'payment',
      client_reference_id: metadata.accountId,
      ...(account.stripe_customer_id ? { customer: account.stripe_customer_id }
        : { customer_email: account.email, ...(!monthly && { customer_creation: 'always' }) }),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: pricing.currency.toLowerCase(),
          unit_amount: item.price * 100, // the price comes from our file, never from the browser
          product_data: { name: `Ackee Prep: ${item.name}` },
          ...(monthly && { recurring: { interval: 'month' } })
        }
      }],
      metadata,
      ...(monthly ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
      success_url: `${appUrl}/billing.html?paid=1`,
      cancel_url: `${appUrl}/billing.html`
    });
    res.json({ url: session.url });
  };
}

function billing({ db }) {
  return async (req, res) => {
    const students = await db.query('SELECT id, first_name FROM students WHERE account_id=$1 ORDER BY id', [req.who.account_id]);
    const out = [];
    for (const s of students) {
      const w = await wallet(db, s.id);
      out.push({ id: s.id, firstName: s.first_name, cred: w.cred,
        premium: w.sub && { id: w.sub.id, plan: w.sub.plan, status: w.sub.status, endsAt: w.sub.ends_at } });
    }
    const payments = await db.query(
      `SELECT p.kind, p.amount, p.currency, p.status, p.created_at AS "date", p.receipt_url AS "receipt", s.first_name AS "student"
         FROM payments p LEFT JOIN students s ON s.id = p.student_id
        WHERE p.account_id=$1 ORDER BY p.created_at DESC LIMIT 50`, [req.who.account_id]);
    const LIVE = { live_single: 'Live session', live_pack: '4 live sessions' };
    res.json({ students: out, payments: payments.map(p => ({ ...p, name: product(p.kind)?.name || LIVE[p.kind] || p.kind })) });
  };
}

function cancel({ db, stripe }) {
  return async (req, res) => {
    const id = Number(req.body?.id);
    const [sub] = Number.isSafeInteger(id) ? await db.query(
      `SELECT id, stripe_id FROM subscriptions WHERE id=$1 AND account_id=$2 AND plan='month' AND status IN ('active','past_due')`,
      [id, req.who.account_id]) : [];
    if (!sub) return res.status(404).json({ error: 'There is nothing to cancel.' });
    if (!stripe) return res.status(503).json({ error: 'Payments are not switched on yet.' });
    await stripe.subscriptions.update(sub.stripe_id, { cancel_at_period_end: true });
    await db.query(`UPDATE subscriptions SET status='canceling' WHERE id=$1`, [sub.id]);
    res.json({ ok: true });
  };
}

// ---------- webhook ----------
// Each handler returns a function that runs inside one database transaction.
// Any calls to Stripe happen first, so a failed call leaves nothing half done.
function handlers({ db, stripe, mail, appUrl }) {
  async function owner(t, metadata) {
    const [s] = await t.query('SELECT id, account_id FROM students WHERE id=$1 AND account_id=$2',
      [Number(metadata?.studentId) || 0, Number(metadata?.accountId) || 0]);
    if (!s) console.error('Stripe payment for a student that does not exist. Check the Stripe dashboard.');
    return s;
  }

  async function sessionPaid(event) {
    const s = event.data.object, item = product(s.metadata?.product);
    if (s.metadata?.booking) return livePaid(event, { db, stripe, mail, appUrl });
    if (!item) return null;
    const pi = idOf(s.payment_intent);
    let receipt = null;
    if (s.mode === 'payment' && s.payment_status === 'paid') {
      try { receipt = (await stripe.paymentIntents.retrieve(pi, { expand: ['latest_charge'] })).latest_charge?.receipt_url || null; }
      catch (e) { console.error('No receipt link:', e.message); }
    }
    return async t => {
      const who = await owner(t, s.metadata);
      if (!who) return;
      if (s.customer) await t.query('UPDATE accounts SET stripe_customer_id=$1 WHERE id=$2', [idOf(s.customer), who.account_id]);
      if (s.mode !== 'payment' || s.payment_status !== 'paid') return; // monthly Premium starts at invoice.paid
      const [fresh] = await t.query(
        `INSERT INTO payments (account_id, student_id, stripe_event_id, kind, amount, currency, status, ref, questions, receipt_url)
         VALUES ($1,$2,$3,$4,$5,$6,'paid',$7,$8,$9) ON CONFLICT (ref) DO NOTHING RETURNING id`,
        [who.account_id, who.id, event.id, item.id, s.amount_total, s.currency, pi, item.questions || 0, receipt]);
      if (!fresh) return;
      if (item.kind === 'pack') {
        await t.query(`INSERT INTO credits (student_id, paid) VALUES ($1,$2)
                       ON CONFLICT (student_id) DO UPDATE SET paid = credits.paid + $2`, [who.id, item.questions]);
        await t.query(`INSERT INTO credit_log (student_id, change, reason, ref) VALUES ($1,$2,'pack bought',$3)`, [who.id, item.questions, pi]);
      } else {
        const [sub] = await t.query(
          `INSERT INTO subscriptions (account_id, student_id, plan, status, ends_at, stripe_id, ai_left)
           VALUES ($1,$2,'season','active', now() + make_interval(months => $3), $4, $5) RETURNING id`,
          [who.account_id, who.id, pricing.premium.examSeason.months, pi, MONTHLY.season]);
        await t.query('UPDATE payments SET subscription_id=$1 WHERE id=$2', [sub.id, fresh.id]);
      }
    };
  }

  async function invoicePaid(event) {
    const inv = event.data.object, details = inv.parent?.subscription_details;
    if (!details) return null;
    const stripeId = idOf(details.subscription);
    const end = Math.max(...inv.lines.data.map(l => l.period.end));
    return async t => {
      const who = await owner(t, details.metadata);
      if (!who) return;
      // A renewal moves the end date on and refills the month's questions.
      const [sub] = await t.query(
        `INSERT INTO subscriptions (account_id, student_id, plan, status, ends_at, stripe_id, ai_left)
         VALUES ($1,$2,'month','active',to_timestamp($3),$4,$5)
         ON CONFLICT (stripe_id) DO UPDATE SET
           ai_left = CASE WHEN excluded.ends_at > subscriptions.ends_at THEN excluded.ai_left ELSE subscriptions.ai_left END,
           ends_at = GREATEST(subscriptions.ends_at, excluded.ends_at),
           status = CASE WHEN subscriptions.status IN ('canceling','canceled','refunded','disputed') THEN subscriptions.status ELSE 'active' END
         RETURNING id`, [who.account_id, who.id, end, stripeId, MONTHLY.month]);
      await t.query(
        `INSERT INTO payments (account_id, student_id, subscription_id, stripe_event_id, kind, amount, currency, status, ref, receipt_url)
         VALUES ($1,$2,$3,$4,'premium_month',$5,$6,'paid',$7,$8) ON CONFLICT (ref) DO NOTHING`,
        [who.account_id, who.id, sub.id, event.id, inv.amount_paid, inv.currency, inv.id, inv.hosted_invoice_url || null]);
    };
  }

  async function invoiceFailed(event) {
    const stripeId = idOf(event.data.object.parent?.subscription_details?.subscription);
    if (!stripeId) return null;
    return t => t.query(`UPDATE subscriptions SET status='past_due' WHERE stripe_id=$1 AND status IN ('active','canceling')`, [stripeId]);
  }

  async function subscriptionChanged(event) {
    const s = event.data.object;
    if (event.type === 'customer.subscription.deleted') return t => t.query(
      `UPDATE subscriptions SET status='canceled', ends_at=LEAST(ends_at, to_timestamp($2))
        WHERE stripe_id=$1 AND status NOT IN ('refunded','disputed')`, [s.id, s.ended_at || Math.floor(Date.now() / 1000)]);
    const [from, to] = s.cancel_at_period_end || s.cancel_at ? ['active', 'canceling'] : ['canceling', 'active'];
    return t => t.query('UPDATE subscriptions SET status=$3 WHERE stripe_id=$1 AND status=$2', [s.id, from, to]);
  }

  // The payment a charge or dispute belongs to. Subscription payments are filed under their invoice.
  async function paymentFor(intent) {
    const find = ref => db.query(
      `SELECT p.*, s.stripe_id, s.plan FROM payments p LEFT JOIN subscriptions s ON s.id = p.subscription_id WHERE p.ref=$1`, [ref]);
    let [p] = await find(intent);
    if (!p) {
      const list = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: intent }, limit: 1 });
      if (list.data[0]) [p] = await find(idOf(list.data[0].invoice));
    }
    // Stripe will send the event again, by which time the payment may be recorded.
    if (!p) throw new Error('No record of that payment yet.');
    return p;
  }

  // Takes back what a refunded or disputed payment bought.
  async function takeBack(event, status) {
    const p = await paymentFor(idOf(event.data.object.payment_intent));
    if (p.plan === 'month') {
      try { await stripe.subscriptions.cancel(p.stripe_id); } // stop future charges
      catch (e) { if (e.code !== 'resource_missing') throw e; }
    }
    return async t => {
      const [now] = await t.query('SELECT status FROM payments WHERE id=$1 FOR UPDATE', [p.id]);
      if (now.status === 'refunded' || now.status === 'disputed') return;
      await t.query('UPDATE payments SET status=$2 WHERE id=$1', [p.id, status]);
      if (p.kind.startsWith('live_')) await liveTakenBack(t, p.id);
      if (p.questions && p.student_id) {
        const [c] = await t.query('SELECT paid FROM credits WHERE student_id=$1 FOR UPDATE', [p.student_id]);
        const n = Math.min(c?.paid || 0, p.questions); // used questions cannot be taken back
        await t.query('UPDATE credits SET paid = paid - $2 WHERE student_id=$1', [p.student_id, n]);
        await t.query('UPDATE payments SET removed_questions=$2 WHERE id=$1', [p.id, n]);
        await t.query('INSERT INTO credit_log (student_id, change, reason, ref) VALUES ($1,$2,$3,$4)', [p.student_id, -n, status, p.ref]);
      }
      if (p.subscription_id) {
        await t.query('UPDATE payments SET previous_ends_at=(SELECT ends_at FROM subscriptions WHERE id=$2) WHERE id=$1', [p.id, p.subscription_id]);
        await t.query('UPDATE subscriptions SET status=$2, ends_at=now() WHERE id=$1', [p.subscription_id, status]);
      }
    };
  }

  async function refunded(event) {
    const charge = event.data.object;
    if (charge.refunded) return takeBack(event, 'refunded');
    const p = await paymentFor(idOf(charge.payment_intent)); // part refund: note it, change nothing else
    return t => t.query(`UPDATE payments SET status='partly_refunded' WHERE id=$1 AND status='paid'`, [p.id]);
  }

  async function disputeClosed(event) {
    if (event.data.object.status !== 'won') return null;
    const p = await paymentFor(idOf(event.data.object.payment_intent));
    return async t => {
      const [now] = await t.query('SELECT status, removed_questions, previous_ends_at FROM payments WHERE id=$1 FOR UPDATE', [p.id]);
      if (now.status !== 'disputed') return;
      await t.query(`UPDATE payments SET status='paid' WHERE id=$1`, [p.id]);
      if (now.removed_questions) await t.query('UPDATE credits SET paid = paid + $2 WHERE student_id=$1', [p.student_id, now.removed_questions]);
      if (p.subscription_id) await t.query(`UPDATE subscriptions SET status='canceled', ends_at=$2 WHERE id=$1`, [p.subscription_id, now.previous_ends_at]);
    };
  }

  return {
    'checkout.session.completed': sessionPaid,
    'checkout.session.async_payment_succeeded': sessionPaid,
    'invoice.paid': invoicePaid,
    'invoice.payment_failed': invoiceFailed,
    'customer.subscription.updated': subscriptionChanged,
    'customer.subscription.deleted': subscriptionChanged,
    'charge.refunded': refunded,
    'charge.dispute.created': e => takeBack(e, 'disputed'),
    'charge.dispute.closed': disputeClosed
  };
}

function webhook({ db, stripe, secret, mail, appUrl }) {
  const on = stripe && handlers({ db, stripe, mail, appUrl });
  return async (req, res) => {
    if (!stripe || !secret) return res.status(503).end();
    let event;
    try { event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), secret); }
    catch { return res.status(400).json({ error: 'Bad signature.' }); }
    const [seen] = await db.query('SELECT 1 AS x FROM stripe_events WHERE id=$1', [event.id]);
    if (!seen && on[event.type]) {
      const apply = await on[event.type](event);
      let after;
      if (apply) await db.tx(async t => {
        const [first] = await t.query('INSERT INTO stripe_events (id, type) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id', [event.id, event.type]);
        if (first) after = await apply(t);
      });
      // Emails and refunds go out only once the change is saved.
      if (typeof after === 'function') await after().catch(e => console.error(e.message));
    }
    res.json({ received: true });
  };
}

module.exports = { plans, checkout, billing, cancel, webhook };
