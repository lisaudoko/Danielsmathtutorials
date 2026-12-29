const test = require('node:test');
const assert = require('node:assert');
const nodemailer = require('nodemailer');
const { mailer } = require('../server/mail');

test('mail goes out from the alias, with the backup file attached', async () => {
  const real = nodemailer.createTransport({ streamTransport: true, buffer: true });
  let out;
  const send = mailer({ user: 'box@example.com', password: 'x', from: 'Ackee Prep <hello@example.com>',
    transport: { sendMail: async m => { out = await real.sendMail(m); } } });
  await send({ to: 'a@example.com', subject: 'Backup', text: 'Here', attachments: [{ filename: 'b.bin', content: Buffer.from('secret bytes').toString('base64') }] });
  const raw = out.message.toString();
  assert.match(raw, /From: Ackee Prep <hello@example.com>/);
  assert.match(raw, /filename=b\.bin/);
  assert.match(raw, new RegExp(Buffer.from('secret bytes').toString('base64')));
});

test('the live server will not start without a mailbox', () => {
  assert.throws(() => mailer({ production: true }), /SMTP_USER/);
});
