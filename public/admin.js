// The admin area. Everything shown is put in with textContent, so nothing typed by users can run.
const $ = s => document.querySelector(s);
const say = text => { $('#note').textContent = text; if (text) $('#note').scrollIntoView({ block: 'nearest' }); };
const token = location.hash.slice(1);
if (token) history.replaceState(null, '', location.pathname);

async function api(url, body) {
  const r = await fetch('/api/admin/' + url, body === undefined ? undefined :
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { status: r.status, out });
  return out;
}
const el = (tag, text, props) => Object.assign(document.createElement(tag), text !== undefined && { textContent: text }, props);
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'America/Jamaica', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const money = cents => 'J$' + (cents / 100).toLocaleString('en-US');
const item = (...lines) => {
  const box = el('div', undefined, { className: 'li' });
  box.append(...lines.filter(Boolean).map((t, i) => el(i ? 'span' : 'b', t)));
  return box;
};
function button(box, text, url, body, sure = true) {
  const b = el('button', text);
  Object.assign(b.dataset, { url, body: JSON.stringify(body || {}), sure: sure ? '' : 'yes' });
  box.append(b);
  return b;
}

const TABS = {
  alerts: ['Safety', async () => (await api('alerts')).map(a => {
    const box = item(`${a.kind} concern`, `${a.student || 'Deleted student'} (student ${a.studentId ?? '–'}), ${a.email || ''}`, when(a.date), a.handled && `Handled ${when(a.handled)}.`);
    if (!a.handled) button(box, 'Mark as handled', `alerts/${a.id}/done`);
    return box;
  })],
  reports: ['Questions', async () => (await api('reports')).map(r => {
    const box = item(r.note || 'Report', `${when(r.date)}${r.status === 'open' ? '' : '. Done.'}`);
    box.append(el('pre', r.question));
    if (r.status === 'open') button(box, 'Mark as done', `reports/${r.id}/done`, {}, false);
    return box;
  })],
  bookings: ['Bookings', async () => (await api('bookings')).map(b => {
    const box = item(b.title, `${when(b.startsAt)}. ${b.student} with ${b.tutor || 'no tutor'}.`, b.email,
      `${b.status.replace(/_/g, ' ')}${b.amount ? ', ' + money(b.amount) : ''}`, b.reported && 'The family says the tutor did not come.');
    if (b.reported) {
      button(box, 'The tutor missed it', `bookings/${b.id}/resolve`, { outcome: 'missed' });
      button(box, 'The session happened', `bookings/${b.id}/resolve`, { outcome: 'happened' });
    }
    if (b.refundable) button(box, `Refund ${money(b.amount)}`, `bookings/${b.id}/refund`);
    return box;
  })],
  payments: ['Payments', async () => (await api('payments')).map(p => {
    const box = item(`${money(p.amount)}, ${p.kind.replace(/_/g, ' ')}`, `${when(p.date)}. ${p.email || 'Deleted account'}${p.student ? ', for ' + p.student : ''}.`,
      `${p.status.replace(/_/g, ' ')}. ${money(p.left)} can still be refunded.`);
    if (p.left > 0) {
      const input = el('input', undefined, { type: 'number', min: 1, max: p.left / 100, step: 'any', value: p.left / 100 });
      input.setAttribute('aria-label', 'Amount to refund in Jamaican dollars');
      box.append(input);
      button(box, 'Refund this amount', `payments/${p.id}/refund`).amountFrom = input;
    }
    return box;
  })],
  pay: ['Tutor pay', async () => {
    const data = await api('pay' + ($('#month')?.value ? '?month=' + $('#month').value : ''));
    if (!$('#month')) {
      const input = el('input', undefined, { type: 'month', id: 'month', value: data.month });
      input.setAttribute('aria-label', 'Month');
      $('#filter').replaceChildren(input);
    }
    return data.tutors.map(t => item(t.tutor, `${t.sessions} session${t.sessions > 1 ? 's' : ''}. Owed ${money(t.owed)}.`));
  }],
  ai: ['AI cost', async () => (await api('ai')).map(d =>
    item(d.day, `${d.questions} questions, ${d.failed} failed. US$${d.usd.toFixed(4)}.`, `${d.input} tokens in, ${d.output} out.`))],
  accounts: ['Accounts', async () => {
    if (!$('#q')) {
      const input = el('input', undefined, { type: 'search', id: 'q', placeholder: 'Search by email' });
      input.setAttribute('aria-label', 'Search by email');
      $('#filter').replaceChildren(input);
    }
    return (await api('accounts?q=' + encodeURIComponent($('#q').value))).map(a => item(a.email,
      `${a.role.replace(/_/g, ' ')}${a.confirmed ? '' : ', email not confirmed'}`,
      ...a.students.map(s => `${s.firstName}: ${s.plan}, ${s.cred.free} free, ${s.cred.paid} bought, ${s.cred.premium} Premium, AI ${s.ai ? 'on' : 'off'}`)));
  }],
  audit: ['Log', async () => (await api('audit')).map(a => item(a.action, when(a.date), a.detail))]
};
let tab = 'alerts';

async function show() {
  const n = await api('summary');
  $('#page').hidden = false;
  $('#door').hidden = $('#setup').hidden = true;
  $('#summary').textContent = `${n.alerts} safety alerts, ${n.reports} question reports, ${n.tutorReports} tutor reports, ${n.refundsWaiting} refunds waiting, ${n.refundsFailed} refunds failed.`;
  $('#tabs').replaceChildren(...Object.entries(TABS).map(([key, [name]]) => {
    const b = el('button', name);
    b.dataset.tab = key;
    b.setAttribute('aria-pressed', key === tab);
    return b;
  }));
  const rows = await TABS[tab][1]();
  $('#list').replaceChildren(...(rows.length ? rows : [el('p', 'Nothing here.', { className: 'mut' })]));
}
const inside = () => { $('#page').hidden = true; $('#door').hidden = false; };

document.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    if (e.target.id === 'login') {
      await api('login', { email: $('#email').value, password: $('#password').value, code: $('#code').value });
      $('#password').value = $('#code').value = '';
      await show();
      say('');
    } else if (e.target.id === 'link') {
      await api('link', { email: $('#lemail').value });
      say('If that is the admin email, a link is on its way. It works for one hour.');
    } else if (e.target.id === 'set') {
      const out = await api('setup', { token, password: $('#newpw').value, code: $('#scode').value });
      if (!out.secret) { await show(); return say('Password changed.'); }
      $('#set').hidden = true;
      $('#pair').hidden = false;
      $('#secret').textContent = out.secret.match(/.{1,4}/g).join(' ');
      $('#uri').href = out.uri;
      say('');
    } else {
      await api('setup/confirm', { token, code: $('#pcode').value });
      await show();
      say('Two-step sign-in is on.');
    }
  } catch (err) {
    if (err.out?.needCode) $('#oldcode').hidden = false;
    say(err.message);
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'month' || e.target.id === 'q') show().catch(err => say(err.message));
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.tab) { tab = b.dataset.tab; $('#filter').replaceChildren(); say(''); await show(); }
    else if (b.id === 'out') { await api('logout', {}); location.reload(); }
    else if (b.dataset.url) {
      // Ask twice before anything that moves money or cannot be undone.
      if (!b.dataset.sure) { b.dataset.sure = 'yes'; b.textContent = 'Tap again to confirm'; return; }
      b.disabled = true;
      const body = JSON.parse(b.dataset.body);
      if (b.amountFrom) body.amount = Math.round(Number(b.amountFrom.value) * 100);
      await api(b.dataset.url, body);
      await show();
      say('Saved.');
    }
  } catch (err) {
    b.disabled = false;
    if (err.status === 401) inside();
    say(err.message);
  }
});

if (token) $('#setup').hidden = false;
else show().catch(err => { if (err.status === 401) inside(); else say(err.message); });
