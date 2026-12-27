// Writes the account emails to supabase/emails/. Run with: npm run emails
// Each file is pasted into Supabase under Authentication, then Emails.
// Email apps ignore style sheets and SVG, so this uses tables, inline styles and
// two PNG pictures from the public "brand" bucket in Supabase Storage.
import { mkdirSync, writeFileSync } from 'node:fs';

const pictures = 'https://ilyflfplqonsiifcreph.supabase.co/storage/v1/object/public/brand';
const font = "font-family:'Public Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

const button = (words) => `
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td bgcolor="#0a6c86" style="border-radius:10px;"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:14px 28px;${font}font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${words}</a></td>
            </tr></table>
            <p style="margin:28px 0 0;${font}font-size:14px;line-height:1.5;color:#456071;">Button not working? Copy this link into your browser:<br><a href="{{ .ConfirmationURL }}" style="color:#0a6c86;word-break:break-all;">{{ .ConfirmationURL }}</a></p>`;

const code = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
              <td align="center" bgcolor="#dcf1f2" style="border-radius:10px;padding:20px 8px;${font}font-size:34px;font-weight:bold;letter-spacing:6px;color:#0b2a3b;">{{ .Token }}</td>
            </tr></table>`;

const emails = {
  'confirm-sign-up': {
    heading: 'Confirm your email address',
    text: "Welcome to Daniel's Math Tutorials. Confirm your email address to finish signing up.",
    action: button('Confirm email address'),
    ignore: 'If you did not sign up, you can ignore this email.',
  },
  'reopen-code': {
    heading: 'Your verification code',
    text: 'Enter this code on the website to reopen your account. Do not share it with anyone.',
    action: code,
    ignore: 'If you did not ask for this code, you can ignore this email.',
  },
  'reset-password': {
    heading: 'Choose a new password',
    text: 'We received a request to reset the password for your account.',
    action: button('Choose a new password'),
    ignore: 'If you did not ask for this, you can ignore this email. Your password will stay the same.',
  },
};

const page = ({ heading, text, action, ignore }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#eff8f8;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eff8f8">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border-collapse:separate;">
          <tr>
            <td bgcolor="#06324b" style="padding:26px 32px 14px;border-radius:16px 16px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                <td style="padding-right:12px;"><img src="${pictures}/email-logo.png" width="44" height="44" alt="" style="display:block;border:0;"></td>
                <td style="${font}font-size:19px;font-weight:bold;color:#ffffff;">Daniel's Math Tutorials</td>
              </tr></table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#06324b" style="font-size:0;line-height:0;"><img src="${pictures}/email-waves.png" width="560" alt="" style="display:block;width:100%;height:auto;border:0;"></td>
          </tr>
          <tr>
            <td bgcolor="#ffffff" style="padding:32px 32px 36px;">
            <h1 style="margin:0 0 12px;${font}font-size:26px;line-height:1.2;color:#0b2a3b;">${heading}</h1>
            <p style="margin:0 0 24px;${font}font-size:16px;line-height:1.6;color:#0b2a3b;">${text}</p>${action}
            </td>
          </tr>
          <tr>
            <td bgcolor="#dcf1f2" style="padding:20px 32px;border-radius:0 0 16px 16px;${font}font-size:14px;line-height:1.5;color:#456071;">${ignore}<br><br><strong style="color:#0b2a3b;">Daniel's Math Tutorials</strong><br>Math lessons and tutoring from kindergarten to college</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

const folder = new URL('../../supabase/emails/', import.meta.url);
mkdirSync(folder, { recursive: true });
for (const [name, email] of Object.entries(emails)) {
  writeFileSync(new URL(`${name}.html`, folder), page(email));
  console.log(`supabase/emails/${name}.html`);
}
