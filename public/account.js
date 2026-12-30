// Sign-in, sign-up, confirm and family pages.
const $ = s => document.querySelector(s);
const say = text => { $('#note').textContent = text; };

async function api(url, body, method) {
  const r = await fetch(url, body === undefined ? undefined :
    { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
  return out;
}
const values = form => {
  const o = {};
  for (const el of form.elements) if (el.name) o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  return o;
};
const token = location.hash.slice(1);
if (/(confirm|reset)\.html$/.test(location.pathname) && token) history.replaceState(null, '', location.pathname);
// With a link from the email, the reset page asks for the new password.
if (token && $('#set')) { $('#ask').hidden = true; $('#set').hidden = false; $('#password').required = true; }

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, button = form.querySelector('button');
  button.disabled = true;
  say('Please wait…');
  try {
    if (form.id === 'add') {
      showCode(await api('/api/students', values(form)));
      form.reset();
      await list();
      say('');
    } else {
      const url = form.dataset.api, body = values(form);
      if (url === '/api/confirm' || url === '/api/password/reset') body.token = token;
      const out = await api(url, body);
      if (url === '/api/signup') { form.hidden = true; say('Check your email for a link. It works for 24 hours.'); }
      else if (url === '/api/password/forgot') { form.hidden = true; say('If that email has an account, a link is on its way. It works for one hour.'); }
      else location.href = out.role === 'parent' ? 'family.html' : out.role === 'tutor' ? 'tutor.html' : './';
    }
  } catch (err) { say(err.message); }
  button.disabled = false;
});

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.hasAttribute('data-logout')) { await api('/api/logout', {}); location.href = 'signin.html'; }
    else if (b.dataset.code) {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again. The old code will stop working.'; return; }
      showCode(await api(`/api/students/${b.dataset.code}/code`, {}));
      await list();
    }
  } catch (err) { say(err.message); }
});

document.addEventListener('change', async e => {
  const box = e.target;
  if (!box.dataset.ai) return;
  try {
    await api(`/api/students/${box.dataset.ai}/ai`, { allowed: box.checked }, 'PUT');
    say(box.checked ? 'The AI assistant is on.' : 'The AI assistant is off.');
  } catch (err) { box.checked = !box.checked; say(err.message); }
});

$('#role')?.addEventListener('change', e => {
  const adult = e.target.value === 'adult_student';
  $('#namebox').hidden = !adult;
  $('#firstName').required = adult;
});

function showCode({ firstName, code }) {
  $('#newcode').hidden = false;
  $('#newcode p').textContent = `Login code for ${firstName}:`;
  $('#newcode .code').textContent = code;
  $('#newcode').scrollIntoView({ block: 'nearest' });
}

async function list() {
  const students = await api('/api/students');
  $('#list').replaceChildren(...students.map(s => {
    const row = document.createElement('div'), name = document.createElement('b'), button = document.createElement('button');
    row.className = 'li';
    name.textContent = s.firstName;
    button.textContent = 'Get a new login code';
    button.dataset.code = s.id;
    const label = document.createElement('label'), box = document.createElement('input');
    label.className = 'ck';
    box.type = 'checkbox';
    box.checked = s.aiAllowed;
    box.dataset.ai = s.id;
    label.append(box, ' AI assistant (age 13 or over)');
    row.append(name, label, button);
    return row;
  }));
}

(async () => {
  if ($('#list')) {
    try { await list(); } catch { location.href = 'signin.html'; }
  } else if ($('#signedin')) {
    const me = await api('/api/me');
    if (!me.signedIn) return;
    $('#signedin').hidden = false;
    $('#signedin p').textContent = me.firstName ? `Signed in as ${me.firstName}.` : 'You are signed in.';
    if (me.role === 'parent') {
      const a = document.createElement('a');
      a.href = 'family.html'; a.className = 'tap'; a.textContent = 'Go to my students';
      $('#signedin p').append(document.createElement('br'), a);
    }
  }
})();
