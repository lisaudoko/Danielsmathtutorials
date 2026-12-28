const $ = s => document.querySelector(s);
$('#delete').addEventListener('submit', async e => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  $('#note').textContent = 'Please wait…';
  try {
    const r = await fetch('/api/account/delete', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: $('#password').value, sure: $('#sure').checked })
    });
    const out = await r.json().catch(() => ({}));
    if (r.status === 401 && !out.error?.includes('password')) throw new Error('Sign in with your email first.');
    if (!r.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
    try { localStorage.clear(); } catch {}
    e.target.hidden = true;
    $('#note').textContent = 'Your account has been deleted.';
  } catch (err) {
    $('#note').textContent = err.message;
    button.disabled = false;
  }
});
