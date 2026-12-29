# Daniel Tutorial PEP: start here

This is the real version of the site, with parent and student logins. It is separate from Ackee Prep.

## Try it on your computer
1. Unzip this folder and open it in Claude Code.
2. Say: "Install this and run the tests, then start it."
3. Open http://localhost:3000, create a family account and add a child.

## Put it on Replit
1. Push the folder to a **new** GitHub repository, then import it into Replit.
2. In Replit, add a **PostgreSQL** database. Replit fills in DATABASE_URL.
3. Add these Secrets:
   - `NODE_ENV` = `production`
   - `APP_URL` = your site address, such as `https://pep.example.com`
   - `RESEND_API_KEY` and `MAIL_FROM` = for "forgot password" emails (an account at resend.com)
   - `ANTHROPIC_API_KEY` = turns on Daniel's AI assistant (from the Claude Console at platform.claude.com). Set a monthly spending limit there.
4. Run command: `npm start`. Use one server that is always on (a Reserved VM), so that the Sunday summaries and reminders go out.
5. Create a test family and check every page on a phone.
6. Until online payment is added, run these in the Replit shell:
   - Change a plan: `node admin.js plan parent@email.com plus 1 2` (1 month, 2 paid children)
   - Add 25 AI questions to one child: `node admin.js pack child_username 25`
   - Create Daniel's login: `node admin.js tutor daniel@email.com Daniel` (it shows a password once). He logs in from the "Tutor login" link on the front page. There he answers requests, marks requests as paid, confirms live sessions and sets days off.
7. Write how families should pay in `PAY_NOTE` in `public/plans.js` (a phone number, bank transfer or payment link). Parents see it when a request has a price.
8. Put the live address on Daniel's main website.

## Before real families join
- Confirm the plan prices and AI allowances in `public/plans.js`. 
- Read Anthropic's rules for products used by children, and meet them before you turn on the assistant: https://support.claude.com/en/articles/9307344
- Try the assistant yourself with at least 30 questions, including rude, off-topic and worrying ones.
- Ask a Grade 4, a Grade 5 and a Grade 6 teacher to review the lessons and questions.
- Ask a lawyer to check the privacy page and parent consent against Jamaica's Data Protection Act, and US children's privacy law (COPPA) if children in the US may use it. The wording here is a draft.
- Test "forgot password" with a real email.
- Turn on database backups in Replit.
- Agree with Daniel on his part: replies within 48 hours, 2 help requests a month for each Plus child and 2 a week for each Top Score child, and paid live sessions. Limits and live prices are in `public/plans.js`. His hours, the 48-hour notice, the refund time and the price of extra requests are in `public/requests.js`.
- Test offline study on a real phone: log in as a child on Plus, open the site once, turn on airplane mode, practise, then reconnect.
- Confirm the Grade 4 date (2 June 2027) with a school. The date is in `public/papers.js`.
- Check the 2027 exam dates and format again in early 2027.

## Adding Daniel's videos later
Upload each video to YouTube as Unlisted. In `public/papers.js`, add a line inside `VIDEOS`, such as `n4fr:{url:'https://youtu.be/XXXXXXXXXXX',free:true}`. Leave out `free:true` for videos that need Plus or Top Score. The video then shows at the top of that lesson.
