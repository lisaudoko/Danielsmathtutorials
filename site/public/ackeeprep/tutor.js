// The tutor's page: confirm paid sessions, and block times.
const $ = s => document.querySelector(s);
const say = text => { $('#note').textContent = text; if (text) $('#note').scrollIntoView({ block: 'nearest' }); };
const token = location.hash.slice(1);
if (token) history.replaceState(null, '', location.pathname);

async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined :
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { status: r.status });
  return out;
}
const el = (tag, text, props) => Object.assign(document.createElement(tag), text !== undefined && { textContent: text }, props);
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'America/Jamaica', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const STATUS = { paid: 'Paid. Waiting for you to confirm.', confirmed: 'Confirmed.', done: 'Finished.', no_show: 'The student did not come. You are still paid.', late_cancel: 'The family cancelled late. You are still paid.' };

for (let m = 6 * 60; m <= 22 * 60; m += 30) {
  const value = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const text = `${Math.floor(m / 60) % 12 || 12}:${value.slice(3)} ${m < 720 ? 'am' : 'pm'}`;
  $('#from').append(el('option', text, { value }));
  $('#to').append(el('option', text, { value }));
}
$('#from').value = '15:00';
$('#to').value = '21:00';

function row(b) {
  const box = el('div', undefined, { className: 'li' });
  box.append(el('b', b.title), el('span', `${b.firstName}. ${when(b.startsAt)}.`), el('span', `Weakest topics: ${b.weakest.join(', ') || 'none checked yet'}.`),
    el('span', STATUS[b.status], { className: 'mut' }));
  const add = (text, act, className = '') => { const button = el('button', text, { className }); button.dataset.act = act; button.dataset.id = b.id; box.append(button); };
  const start = new Date(b.startsAt).getTime();
  if (['paid', 'confirmed'].includes(b.status) && start > Date.now()) {
    const label = el('label', 'Meeting link (https)', { htmlFor: 'url' + b.id });
    box.append(label, el('input', undefined, { id: 'url' + b.id, type: 'url', value: b.meetingUrl || '', placeholder: 'https://' }));
    add(b.status === 'paid' ? 'Confirm this session' : 'Save the new link', 'confirm', 'go');
  }
  if (b.meetingUrl?.startsWith('https://')) box.append(el('a', 'Join the session', { href: b.meetingUrl, className: 'tap', target: '_blank', rel: 'noopener noreferrer' }));
  if (b.status === 'paid') add('Decline', 'decline');
  if (b.status === 'confirmed' || b.status === 'done') add('I could not make it', 'tutor-cancel');
  if (b.status === 'confirmed' && Date.now() > start) add('The student did not come', 'no-show');
  return box;
}

async function show() {
  const data = await api('/api/tutor');
  $('#page').hidden = false;
  $('#door').hidden = $('#setup').hidden = true;
  $('#hello').textContent = `Signed in as ${data.name}.`;
  $('#list').replaceChildren(...(data.bookings.length ? data.bookings.map(row) : [el('p', 'No paid sessions yet.', { className: 'mut' })]));
  $('#blocks').replaceChildren(...data.blocks.map(k => {
    const box = el('div', undefined, { className: 'li' });
    const button = el('button', 'Remove');
    button.dataset.block = k.id;
    box.append(el('span', `${when(k.startsAt)} to ${when(k.endsAt)}`), button);
    return box;
  }));
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    if (e.target.id === 'login') {
      await api('/api/login', { email: $('#email').value, password: $('#password').value });
      await show();
      say('');
    } else if (e.target.id === 'link') {
      await api('/api/tutor/link', { email: $('#lemail').value });
      say('If that is a tutor email, a link is on its way. It works for one hour.');
    } else if (e.target.id === 'set') {
      await api('/api/tutor/password', { token, password: $('#newpw').value });
      await show();
      say('Password saved.');
    } else {
      await api('/api/tutor/blocks', { date: $('#date').value, from: $('#from').value, to: $('#to').value });
      await show();
      say('Blocked.');
    }
  } catch (err) { say(err.message); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.id === 'out') { await api('/api/logout', {}); location.reload(); }
    else if (b.dataset.block) { await api('/api/tutor/blocks/delete', { id: Number(b.dataset.block) }); await show(); }
    else if (b.dataset.act) {
      const { act, id } = b.dataset;
      if (act !== 'confirm' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to confirm'; return; }
      await api(`/api/bookings/${id}/${act}`, act === 'confirm' ? { meetingUrl: $('#url' + id).value } : {});
      await show();
      say('Saved.');
    }
  } catch (err) { say(err.message); }
});

if (token) $('#setup').hidden = false;
else show().catch(err => {
  if (err.status === 401 || err.status === 403) $('#door').hidden = false; else say(err.message);
});
