// Gives app.js the calls it expects (self.claude.use) and points them at our server.
(() => {
  const KEY = 'ackee-prep-v1', OWNER = 'ackee-prep-owner';

  // Keep each student's saved copy apart on a shared phone. Runs before app.js reads it.
  const who = () => document.cookie.match(/(?:^|; )ap_who=(\d+)/)?.[1] || '';
  try {
    const now = who(), was = localStorage.getItem(OWNER) || '';
    if (now !== was) {
      const current = localStorage.getItem(KEY);
      if (current) localStorage.setItem(KEY + ':' + was, current);
      const next = localStorage.getItem(KEY + ':' + now);
      if (next) localStorage.setItem(KEY, next); else localStorage.removeItem(KEY);
      localStorage.setItem(OWNER, now);
    }
    // If someone else takes over in another tab, start this one again.
    addEventListener('storage', e => { if (e.key === OWNER) location.reload(); });
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  } catch {}

  const call = async (url, options) => {
    const r = await fetch(url, options);
    if (!r.ok) throw new Error('Request failed: ' + r.status);
    return r.json();
  };
  let me;
  const getMe = () => me ||= call('/api/me').catch(e => { me = null; throw e; });

  const user = {
    id: async () => { const m = await getMe(); return m.studentId ? String(m.studentId) : null; },
    // Plan and question counts, as the server has them.
    account: async () => { const m = await getMe(); return { plan: m.plan || 'free', cred: m.cred }; }
  };
  const db = {
    doc: () => ({
      get: async () => {
        const p = await call('/api/progress');
        return { exists: p.exists, data: () => ({ json: p.json, upd: p.upd }), metadata: { fromCache: false } };
      },
      set: async ({ json, upd }) => call('/api/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: await user.id(), json, upd })
      })
    })
  };

  // ---------- Daniel's AI assistant ----------
  const base64 = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = no;
    r.readAsDataURL(blob);
  });
  const problem = (code, text, cred) => Object.assign(new Error(text), { code, text, cred });

  // Same shape as Claude's own helper: ask(messages, {onText, images}) gives {text}.
  const ask = async (messages, { subject, onText, images } = {}) => {
    const image = images?.[0];
    const r = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, subject, image: image && { type: image.type, data: await base64(image) } })
    });
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      throw problem(e.code, e.error, e.cred);
    }
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let buffer = '', text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const m = JSON.parse(line);
        if (m.delta) onText?.({ text: text += m.delta });
        else if (m.error) throw problem(m.code, m.error, m.cred);
        else if (m.done) return { text: m.text, cred: m.cred };
      }
    }
    throw problem('failed', 'The connection dropped. Please send that again.');
  };
  ask.limits = async () => ({ images: true });

  const sample = async () => (await getMe()).ai ? ask : null;

  self.claude = { use: async name => name === 'db' ? db : name === 'user' ? user : name === 'me' ? getMe() : name === 'sample' ? sample() : null };
})();
