// POST /api/ask: one question to Daniel's AI assistant, streamed back as one JSON object per line.
const { systemPrompt, jamaicaDay } = require('./prompt');
const { detect, HELP } = require('./safety');
const { wallet, MONTHLY } = require('./wallet');

const PER_MINUTE = 5;
const PER_DAY = 40;
const MAX_MESSAGE = 6000;      // characters; marking a written answer needs room
const MAX_CONVERSATION = 30000;
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_TOKENS = 4000;       // thinking and answer together
const FALLBACK_HELP = `I am really glad you told me. What you said matters.`;

// US dollars per million tokens: input, output, cache read, cache write.
const PRICES = {
  'claude-opus-5-6': [4, 20, 0.2, 5],
  'claude-sonnet-5-6': [2, 10, 0.1, 2.5],
  'claude-opus-4-8': [5, 25, 0.5, 6.25]
};
function cost(message) {
  const parts = message.usage.iterations?.length ? message.usage.iterations : [message.usage];
  const sum = { input: 0, output: 0, usd: 0 };
  for (const u of parts) {
    const [i, o, r, w] = PRICES[u.model || message.model] || PRICES['claude-opus-4-8'];
    const read = u.cache_read_input_tokens || 0, write = u.cache_creation_input_tokens || 0;
    sum.input += u.input_tokens + read + write;
    sum.output += u.output_tokens;
    sum.usd += (u.input_tokens * i + u.output_tokens * o + read * r + write * w) / 1e6;
  }
  return sum;
}

const TYPES = {
  'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8,
  'image/png': b => b.subarray(1, 4).toString() === 'PNG',
  'image/webp': b => b.subarray(8, 12).toString() === 'WEBP'
};

function readRequest(body) {
  const { messages, image, subject } = body || {};
  if (!Array.isArray(messages) || !messages.length || messages.length > 12) return null;
  let total = 0;
  for (const m of messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string' || !m.content.trim()) return null;
    total += m.content.length;
  }
  if (messages[0].role !== 'user' || messages.at(-1).role !== 'user') return null;
  if (messages.at(-1).content.length > MAX_MESSAGE || total > MAX_CONVERSATION) return { tooLong: true };
  if (image !== undefined) {
    if (!image || !Object.hasOwn(TYPES, image.type) || typeof image.data !== 'string') return null;
    const bytes = Buffer.from(image.data, 'base64');
    if (bytes.length > MAX_IMAGE || !TYPES[image.type](bytes)) return null;
  }
  return { messages: messages.map(({ role, content }) => ({ role, content })), image, subject: String(subject || '') };
}

const balance = async (q, studentId) => (await wallet(q, studentId)).cred;

// Gives back the question if it has not already been given back.
async function refund(db, callId) {
  await db.tx(async t => {
    const [call] = await t.query(`UPDATE ai_calls SET status='failed' WHERE id=$1 AND status='started' RETURNING student_id, bucket, subscription_id`, [callId]);
    if (!call) return;
    if (call.bucket === 'premium') {
      await t.query(`UPDATE subscriptions SET ai_left = LEAST(ai_left + 1, $2) WHERE id=$1`, [call.subscription_id, MONTHLY.month]);
    } else {
      const column = call.bucket === 'paid' ? 'paid' : 'free';
      await t.query(`UPDATE credits SET ${column} = ${column} + 1 WHERE student_id=$1`, [call.student_id]);
    }
    await t.query(`INSERT INTO credit_log (student_id, change, reason, ref) VALUES ($1, 1, 'ai call failed', $2)`, [call.student_id, String(callId)]);
  });
}

// After a crash, questions whose call never finished are given back.
async function sweep(db) {
  const stuck = await db.query(`SELECT id FROM ai_calls WHERE status='started' AND created_at < now() - interval '5 minutes'`);
  for (const { id } of stuck) await refund(db, id);
}

// Checks the limits and takes one question, in the same transaction that records the call.
function take(db, studentId) {
  return db.tx(async t => {
    // Locking this row makes two requests from one student wait their turn.
    await t.query('SELECT 1 AS x FROM credits WHERE student_id=$1 FOR UPDATE', [studentId]);
    const { cred, sub } = await wallet(t, studentId);
    const [n] = await t.query(
      `SELECT count(*) FILTER (WHERE created_at > now() - interval '1 minute')::int AS minute,
              count(*) FILTER (WHERE (created_at AT TIME ZONE 'America/Jamaica')::date = $2::date)::int AS day
         FROM ai_calls WHERE student_id=$1`, [studentId, jamaicaDay()]);
    if (n.minute >= PER_MINUTE) return { error: 'rate_limited', status: 429, text: 'That was a lot of questions at once. Wait a minute and send it again.' };
    if (n.day >= PER_DAY) return { error: 'daily_limit', status: 429, text: `You have reached ${PER_DAY} questions for today. Come back tomorrow.` };
    if (cred.premium + cred.free + cred.paid < 1) return { error: 'no_questions', status: 402, text: 'You have used all your questions.' };
    // This month's Premium questions first, because they do not carry over. Bought ones last.
    const bucket = cred.premium > 0 ? 'premium' : cred.free > 0 ? 'free' : 'paid';
    if (bucket === 'premium') await t.query('UPDATE subscriptions SET ai_left = ai_left - 1 WHERE id=$1', [sub.id]);
    else await t.query(`UPDATE credits SET ${bucket} = ${bucket} - 1 WHERE student_id=$1`, [studentId]);
    const [call] = await t.query('INSERT INTO ai_calls (student_id, bucket, subscription_id) VALUES ($1,$2,$3) RETURNING id',
      [studentId, bucket, bucket === 'premium' ? sub.id : null]);
    await t.query(`INSERT INTO credit_log (student_id, change, reason, ref) VALUES ($1, -1, 'ai question', $2)`, [studentId, String(call.id)]);
    return { id: call.id };
  });
}

function askHandler({ db, claude, model, mail, adminEmail }) {
  async function alert(studentId, kind) {
    try {
      // No more than three in ten minutes for one student, so a repeated message cannot flood the inbox.
      const added = await db.query(`INSERT INTO alerts (student_id, kind) SELECT $1::int, $2::text WHERE
        (SELECT count(*) FROM alerts WHERE student_id=$1::int AND handled_at IS NULL AND created_at > now() - interval '10 minutes') < 3
        RETURNING id`, [studentId, kind]);
      if (!added.length) return;
      if (adminEmail) await mail({
        to: adminEmail,
        subject: `Ackee Prep safety alert: ${kind}`,
        text: `The AI assistant noticed a possible ${kind} concern.\nStudent number: ${studentId}\nTime: ${new Date().toISOString()}\nThe message itself is not included or stored. Please follow your safeguarding steps.`
      });
    } catch (e) {
      console.error(`SAFETY ALERT NOT DELIVERED (student ${studentId}, ${kind}):`, e.message);
    }
  }

  return async (req, res) => {
    const studentId = req.who.student_id;
    const input = readRequest(req.body);
    if (!input) return res.status(400).json({ code: 'bad_request', error: 'That message could not be read.' });
    if (input.tooLong) return res.status(400).json({ code: 'too_long', error: 'That message is too long. Send a shorter one, or start a new chat.' });

    const flagged = detect(input.messages.at(-1).content);
    const cannot = async (status, code, error) => {
      // A student who may be in danger gets help even when a question cannot be asked.
      if (flagged) {
        await alert(studentId, flagged);
        return res.type('application/x-ndjson').send(JSON.stringify({ done: true, text: `${FALLBACK_HELP}\n\n${HELP}`, cred: await balance(db, studentId) }) + '\n');
      }
      res.status(status).json({ code, error, cred: await balance(db, studentId) });
    };

    const [student] = await db.query('SELECT first_name, ai_allowed FROM students WHERE id=$1', [studentId]);
    if (!student.ai_allowed) return cannot(403, 'not_allowed', 'Ask a parent or guardian to switch on the AI assistant.');
    if (!claude) return cannot(503, 'off', 'The AI assistant is not available right now.');

    const [saved] = await db.query('SELECT json FROM progress WHERE student_id=$1', [studentId]);
    let progress = {};
    try { progress = JSON.parse(saved.json); } catch { /* none saved yet */ }

    const taken = await take(db, studentId);
    if (taken.error) return cannot(taken.status, taken.error, taken.text);

    res.type('application/x-ndjson');
    res.set({ 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    // If the student leaves, the call still finishes and is counted; writes are simply skipped.
    const send = o => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + '\n'); };

    let marker = null;
    try {
      const messages = input.messages;
      if (input.image) messages[messages.length - 1] = {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: input.image.type, data: input.image.data } },
          { type: 'text', text: messages.at(-1).content }
        ]
      };
      const request = {
        model,
        max_tokens: MAX_TOKENS,
        system: systemPrompt({ subjectId: input.subject, progress, firstName: student.first_name }),
        messages
      };
      // Newer models: medium effort, and another model steps in if a safety check declines by mistake.
      if (/^claude-(opus-5|sonnet-5-[56]|fable)/.test(model)) Object.assign(request, {
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default'
      });

      const stream = claude.beta.messages.stream(request);
      let raw = '', sent = 0;
      // Hold text back while it could still be the hidden alert marker.
      const visible = () => {
        const m = raw.match(/^\s*\[\[ALERT:(danger|abuse|selfharm)\]\]\s*/);
        if (m) { marker = m[1]; return raw.slice(m[0].length); }
        const start = raw.trimStart();
        return '[[ALERT:'.startsWith(start.slice(0, 8)) && !start.includes(']]') && start.length < 30 ? '' : raw;
      };
      stream.on('text', delta => {
        raw += delta;
        const text = visible();
        if (text.length > sent) { send({ delta: text.slice(sent) }); sent = text.length; }
      });
      const message = await stream.finalMessage();

      const used = cost(message);
      await db.query('UPDATE ai_calls SET model=$2, input_tokens=$3, output_tokens=$4, cost_usd=$5 WHERE id=$1',
        [taken.id, message.model, used.input, used.output, used.usd.toFixed(6)]);

      raw = message.content.filter(b => b.type === 'text').map(b => b.text).join('');
      let text = visible().trim();
      if (message.stop_reason === 'refusal' || !text) {
        await refund(db, taken.id);
        const kind = marker || flagged;
        if (kind) await alert(studentId, kind);
        send(kind
          ? { done: true, text: `${FALLBACK_HELP}\n\n${HELP}`, cred: await balance(db, studentId) }
          : { error: 'I cannot help with that one. Try asking about your subject in another way. This question was not counted.', code: 'refused', cred: await balance(db, studentId) });
        return res.end();
      }
      if (message.stop_reason === 'max_tokens') text += '\n\n(I ran out of room. Ask me to go on.)';
      const kind = marker || flagged;
      if (kind) { text += `\n\n${HELP}`; await alert(studentId, kind); }
      await db.query(`UPDATE ai_calls SET status='done' WHERE id=$1`, [taken.id]);
      send({ done: true, text, cred: await balance(db, studentId) });
    } catch (e) {
      // The error type and status only: never the conversation.
      console.error('AI call failed:', e.status || '', e.name);
      await refund(db, taken.id);
      const kind = marker || flagged;
      if (kind) await alert(studentId, kind);
      send(kind
        ? { done: true, text: `${FALLBACK_HELP}\n\n${HELP}`, cred: await balance(db, studentId) }
        : { error: 'I could not answer that time. Please send it again. This question was not counted.', code: 'failed', cred: await balance(db, studentId) });
    }
    res.end();
  };
}

module.exports = { askHandler, sweep };
