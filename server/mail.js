// Sends email through Resend. On your own computer, without a key, it prints the message instead.
function mailer({ apiKey, from, production }) {
  if (apiKey && from) {
    return async ({ to, subject, text, attachments }) => {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, subject, text, attachments })
      });
      if (!r.ok) throw new Error(`Email service answered ${r.status}`);
    };
  }
  if (production) throw new Error('Set EMAIL_API_KEY and EMAIL_FROM.');
  return async ({ to, subject, text }) => console.log(`\n--- email to ${to}: ${subject}\n${text}\n---\n`);
}

module.exports = { mailer };
