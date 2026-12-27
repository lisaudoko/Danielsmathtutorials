# Start here

This folder holds the finished student app and the plan for the paid site around it.

## Do this
1. Unzip the folder and open it in Claude Code.
2. Paste Prompt 1 from `BUILD-PLAN.md`. Test what it builds, then paste the next prompt. Do one at a time.
3. When Prompt 1 works on your computer, push the folder to a **private** GitHub repository.
4. In Replit, choose import from GitHub. Add the values listed in `.env.example` under Secrets.
5. Keep Stripe in **test mode** until every item in the launch checklist is ticked.

## What you need
- A Replit account with a database and a deployment that stays on
- A Stripe account in the name of the business that will sell this
- A Claude API key from the Claude Console, with a monthly spending limit
- An email service for receipts and tutor alerts
- A Zoom account that can record, for live sessions

## What is in the folder
- `public/` the whole app, ready to serve
- `config/pricing.json` suggested prices and tutor hours, all in one place
- `CLAUDE.md` rules that Claude Code reads every time
- `BUILD-PLAN.md` six prompts, the database, the API and the launch checklist
- `checks/` scripts that test the questions and answers
