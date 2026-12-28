// Asking for, paying for and managing live sessions.
const $ = s => document.querySelector(s);
const say = text => { $('#note').textContent = text; if (text) $('#note').scrollIntoView({ block: 'nearest' }); };
const wanted = new URLSearchParams(location.search);
let info;

async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined :
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { status: r.status });
  return out;
}
const el = (tag, text, props) => Object.assign(document.createElement(tag), text !== undefined && { textContent: text }, props);
const option = (value, text) => el('option', text, { value });
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'America/Jamaica', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const t12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const money = n => 'J$' + n.toLocaleString('en-US');

const STATUS = {
  requested: 'Waiting for a parent to pay. The time is not held.',
  held: 'Waiting for a parent to pay. The time is held for a few minutes.',
  paid: 'Paid. Waiting for the tutor to confirm.',
  confirmed: 'Confirmed.',
  done: 'Finished.',
  cancelled: 'Cancelled.',
  late_cancel: 'Cancelled late. No refund.',
  no_show: 'Missed. No refund.',
  tutor_cancelled: 'The tutor cannot make it. A parent chooses a refund or a new time.',
  unfilled: 'No tutor could take it. Refunded in full.',
  expired: 'The time passed before it was paid for.'
};

const chosenStudent = () => info.students.find(s => String(s.id) === $('#who').value) || info.students[0];
const subject = () => info.subjects.find(s => s.id === $('#subject').value);

function showPrice() {
  const s = chosenStudent(), sub = subject();
  if (!s || !sub) return;
  const p = info.prices[sub.level], left = s.sessions[sub.level];
  $('#price').textContent = left ? `${left} ${sub.level} session${left > 1 ? 's' : ''} left from a pack.`
    : !s.premium ? 'Live sessions are part of Premium.'
      : `${info.minutes} minutes. ${money(p.single)} for one, or ${money(p.packOf4)} for 4.`;
  $('#ask button').disabled = !left && !s.premium;
}
function showTopics() {
  $('#topic').replaceChildren(...subject().topics.map(t => option(t.id, t.name)));
  showPrice();
}
async function showTimes() {
  const date = $('#date').value;
  if (!date) return;
  const { times } = await api(`/api/slots?date=${date}&tutor=${$('#tutor').value}`);
  $('#time').replaceChildren(...(times.length ? times.map(t => option(t, t12(t))) : [option('', 'No free times on this day')]));
}

function row(b) {
  const box = el('div', undefined, { className: 'li' });
  box.append(el('b', b.title), el('span', `${info.students.length > 1 ? b.firstName + '. ' : ''}${when(b.startsAt)}, ${b.tutor}.`),
    el('span', STATUS[b.status] + (b.reported ? ' You told us the tutor did not come.' : ''), { className: 'mut' }));
  const add = (text, act, className = '') => { const button = el('button', text, { className }); button.dataset.act = act; button.dataset.id = b.id; box.append(button); };
  const start = new Date(b.startsAt).getTime();
  if (b.meetingUrl?.startsWith('https://')) box.append(el('a', 'Join the session', { href: b.meetingUrl, className: 'tap', target: '_blank', rel: 'noopener noreferrer' }));
  if (['requested', 'held'].includes(b.status)) {
    if (info.canPay) {
      const student = info.students.find(s => s.id === b.studentId), price = info.prices[b.level];
      const tick = el('label', undefined, { className: 'ck' });
      tick.append(el('input', undefined, { type: 'checkbox', id: 'ok' + b.id }), ' I approve this session and accept the rules below');
      box.append(tick);
      if (student.sessions[b.level]) add('Use a session from the pack', 'approve', 'go');
      else {
        add(`Pay ${money(price.single)}`, 'approve', 'go');
        add(`Buy 4 for ${money(price.packOf4)}`, 'pack');
      }
    }
    add('Cancel request', 'cancel');
  }
  if (info.canPay && ['paid', 'confirmed'].includes(b.status) && start > Date.now()) add('Cancel session', 'cancel');
  if (info.canPay && ['confirmed', 'done'].includes(b.status) && !b.reported && Date.now() >= start + info.noShowAfterMinutes * 60000) add('The tutor did not come', 'report');
  if (info.canPay && b.status === 'tutor_cancelled') {
    add('Refund in full', 'refund');
    add('Move to the date and time chosen below', 'move');
  }
  return box;
}

async function show() {
  const [fresh, list] = await Promise.all([api('/api/live'), api('/api/bookings')]);
  const first = !info;
  info = fresh;
  $('#page').hidden = false;
  if (first) {
    $('#who').replaceChildren(...info.students.map(s => option(s.id, s.firstName)));
    $('#whobox').hidden = info.students.length < 2;
    $('#subject').replaceChildren(...['CSEC', 'CAPE', 'A Level'].map(level => {
      const group = el('optgroup', undefined, { label: level });
      group.append(...info.subjects.filter(s => s.level === level).map(s => option(s.id, s.name)));
      return group;
    }));
    if (info.subjects.some(s => s.id === wanted.get('subject'))) $('#subject').value = wanted.get('subject');
    $('#tutor').replaceChildren(option('any', 'Either tutor'), ...info.tutors.map(t => option(t.id, t.name)));
    const day = ahead => new Date(Date.now() - 5 * 36e5 + ahead * 864e5).toISOString().slice(0, 10);
    $('#date').min = day(1);
    $('#date').max = day(60);
    showTopics();
  }
  showPrice();
  $('#list').replaceChildren(...(list.length ? list.map(row) : [el('p', 'No sessions yet.', { className: 'mut' })]));
  if (!info.tutors.length) say('No tutor is taking requests yet.');
}

document.addEventListener('change', e => {
  if (e.target.id === 'subject') showTopics();
  else if (e.target.id === 'who') showPrice();
  else if (e.target.id === 'date' || e.target.id === 'tutor') showTimes().catch(err => say(err.message));
});

$('#ask').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api('/api/bookings', {
      studentId: chosenStudent().id, subject: $('#subject').value, topic: $('#topic').value,
      tutor: $('#tutor').value, date: $('#date').value, time: $('#time').value
    });
    await show();
    say(info.canPay ? 'Asked. Approve and pay above to book it.' : 'Asked. We emailed your parent or guardian to approve and pay.');
  } catch (err) { say(err.message); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  const url = `/api/bookings/${id}/`;
  try {
    // Ask twice before anything that moves money or cannot be undone.
    if (['cancel', 'refund', 'report'].includes(act) && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to confirm'; return; }
    b.disabled = true;
    say('Please wait…');
    let done = '';
    if (act === 'approve' || act === 'pack') {
      const out = await api(url + 'approve', { acceptRules: $('#ok' + id).checked, pack: act === 'pack' });
      if (out.url) return location.assign(out.url);
      done = 'Booked. We have asked the tutor to confirm.';
    } else if (act === 'cancel') done = (await api(url + 'cancel', {})).refunded ? 'Cancelled. You will be refunded.' : 'Cancelled.';
    else if (act === 'report') { await api(url + 'report', {}); done = 'Thank you. We will look into it.'; }
    else if (act === 'refund') { await api(url + 'choose', { choice: 'refund' }); done = 'You will be refunded in full.'; }
    else if (act === 'move') {
      await api(url + 'choose', { choice: 'move', tutor: $('#tutor').value, date: $('#date').value, time: $('#time').value });
      done = 'Moved. We have asked the tutor to confirm.';
    }
    await show();
    say(done);
  } catch (err) { say(err.message); b.disabled = false; }
});

show().then(() => {
  if (wanted.has('paid')) say('Thank you. It can take a minute to show as paid. Refresh the page if it does not.');
}).catch(err => {
  if (err.status === 401 || err.status === 403) $('#signin').hidden = false; else say(err.message);
});
