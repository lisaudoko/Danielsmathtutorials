// Buying, receipts and cancelling.
const $ = s => document.querySelector(s);
const say = text => { $('#note').textContent = text; };
const wanted = new URLSearchParams(location.search);

async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined :
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'Something went wrong. Please try again.'), { status: r.status });
  return out;
}
const el = (tag, text, props) => Object.assign(document.createElement(tag), text !== undefined && { textContent: text }, props);
const date = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Jamaica' });

async function show() {
  const [plans, mine] = await Promise.all([api('/api/plans'), api('/api/billing')]);
  $('#shop').hidden = false;
  const chosen = $('#who').value;
  $('#who').replaceChildren(...mine.students.map(s => el('option', s.firstName, { value: s.id })));
  if (chosen) $('#who').value = chosen;
  if (!mine.students.length) say('Add a student first, under My students.');

  // What the student asked for in the app comes first.
  const products = [...plans.products].sort((a, b) => (b.id === wanted.get('product')) - (a.id === wanted.get('product')));
  $('#products').replaceChildren(...products.map(p => {
    const row = el('div', undefined, { className: 'li' });
    const button = el('button', `Buy ${p.name}`, { disabled: !mine.students.length });
    button.dataset.product = p.id;
    if (p.id === wanted.get('product')) button.className = 'go';
    row.append(el('b', p.name), el('span', p.label), button);
    return row;
  }));

  const premium = mine.students.filter(s => s.premium);
  $('#plans').replaceChildren(...(premium.length ? premium.map(s => {
    const row = el('div', undefined, { className: 'li' }), p = s.premium;
    const renews = p.plan === 'month' && p.status === 'active';
    row.append(el('b', s.firstName), el('span', p.status === 'past_due'
      ? 'The last payment did not go through.'
      : `${renews ? 'Renews on' : 'Ends on'} ${date(p.endsAt)}.`));
    if (renews || p.status === 'past_due') {
      const button = el('button', 'Cancel Premium');
      button.dataset.cancel = p.id;
      row.append(button);
    }
    return row;
  }) : [el('p', 'Nobody has Premium yet.', { className: 'mut' })]));

  $('#receipts').replaceChildren(...(mine.payments.length ? mine.payments.map(p => {
    const row = el('div', undefined, { className: 'li' });
    const status = { paid: 'Paid', refunded: 'Refunded', partly_refunded: 'Partly refunded', disputed: 'Disputed' }[p.status] || p.status;
    row.append(el('b', `${p.name}${p.student ? ' for ' + p.student : ''}`),
      el('span', `${date(p.date)}. J$${(p.amount / 100).toLocaleString('en-US')}. ${status}.`));
    if (p.receipt?.startsWith('https://')) row.append(el('a', 'Open receipt', { href: p.receipt, className: 'tap', target: '_blank', rel: 'noopener' }));
    return row;
  }) : [el('p', 'No payments yet.', { className: 'mut' })]));
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.product) {
      b.disabled = true;
      say('Opening the payment page…');
      location.href = (await api('/api/checkout', { product: b.dataset.product, studentId: Number($('#who').value) })).url;
    } else if (b.dataset.cancel) {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to stop future payments'; return; }
      await api('/api/billing/cancel', { id: Number(b.dataset.cancel) });
      await show();
      say('Cancelled. Premium stays on until the date shown.');
    }
  } catch (err) { say(err.message); b.disabled = false; }
});

show().then(() => {
  if (wanted.has('paid')) say('Thank you. It can take a minute to show here. Refresh the page if it does not.');
}).catch(err => {
  if (err.status === 401 || err.status === 403) $('#signin').hidden = false; else say(err.message);
});
