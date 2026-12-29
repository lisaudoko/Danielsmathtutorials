// Sends email through a Hostinger mailbox. On your own computer, without one, it prints the message instead.
const nodemailer = require('nodemailer');

// user is the mailbox itself. from may be that address or one of its aliases.
function mailer({ user, password, from, host = 'smtp.hostinger.com', production, transport }) {
  if (user && password && from) {
    const smtp = transport || nodemailer.createTransport({ host, port: 465, secure: true, auth: { user, pass: password },
      connectionTimeout: 15000, socketTimeout: 30000 });
    return async ({ to, subject, text, attachments }) => {
      await smtp.sendMail({ from, to, subject, text,
        attachments: attachments?.map(a => ({ filename: a.filename, content: a.content, encoding: 'base64' })) });
    };
  }
  if (production) throw new Error('Set SMTP_USER, SMTP_PASSWORD and EMAIL_FROM.');
  return async ({ to, subject, text }) => console.log(`\n--- email to ${to}: ${subject}\n${text}\n---\n`);
}

module.exports = { mailer };
