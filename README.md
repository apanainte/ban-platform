# BAN members platform

A members platform for the BEST Alumni Network (BAN). BEST alumni apply on the website. An admin reviews each application. If it is accepted, the applicant pays a yearly membership through Stripe and becomes a member. Only members with a paid, current membership can sign in. Members choose their mailing lists and join the WhatsApp community. Admins see who is a member, until when, and who is on which list.

**Agents working in this repo (Claude Code, Grok Build, Grok Bot, Cursor, Gemini or any other) read [AGENTS.md](AGENTS.md) first.** It holds the git rules and the data rules.

Owner: Andrei Panainte. Time: about 2 hours a week, as a hobby.

## Status

The MVP is complete: milestones M0 to M7 are merged (the last on 2026-12-09). The demo runs at https://ban-platform.vercel.app, with synthetic people and Stripe in test mode ([docs/deploy.md](docs/deploy.md)). The production requirements that came out of testing the demo (feedback of 2026-12-18) are proposed in the PRD as R26 to R40, in three phases.

## Documents

| Document | What it holds |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Every requirement, MVP and production, numbered R1 onwards, with its status and "Done when"; the findings from BAN's data; the milestones; the rules for changing requirements |
| [docs/ADR.md](docs/ADR.md) | The architecture decisions: why, decision, trade-off; the stack, environment variables and data model |
| [docs/emails.md](docs/emails.md) | The text of every email, word for word |
| [docs/test-cases.md](docs/test-cases.md) | Which tests check each requirement, the gaps, and manual test cases for the demo |
| [docs/deploy.md](docs/deploy.md) | The online demo: what was set up, how to keep it running, the steps to go live |
| [docs/minutes/2026-12-23-board-meeting.md](docs/minutes/2026-12-23-board-meeting.md) | The minutes of the 2026-12-23 meeting: decisions, actions and open points |
| [docs/presentations/2026-12-23-board-meeting.html](docs/presentations/2026-12-23-board-meeting.html) | The presentation of the 2026-12-23 board meeting, as shown that day and not updated since (download it and open it in a browser) |
| [docs/go-live-decisions.md](docs/go-live-decisions.md) | A note for the BAN board: where the platform stands and what it must decide |
| [docs/members-list-cleanup.md](docs/members-list-cleanup.md) | What the secretary and treasurer fix in the members list before a real import (no counts or names) |
| [AGENTS.md](AGENTS.md) | The rules for every agent: data, git, how to work |

## Stack

Next.js on Vercel (the demo only; production moves to Google Cloud Run, ADR-021), Supabase (Postgres and Auth) in Frankfurt, Stripe in test mode, Vitest, GitHub Actions. Why, and the details: [ADR-006](docs/ADR.md#adr-006-the-stack) and "System reference" in [docs/ADR.md](docs/ADR.md).

## Running it locally

With Node.js and Docker running:

```sh
npm ci
npm run db:reset      # Supabase local stack: migrations and synthetic seed
npm run dev           # http://127.0.0.1:3000
```

The checks before a pull request are listed in [AGENTS.md](AGENTS.md). Other scripts: `npm run stripe:setup` (test mode only), `npm run import:members -- <csv>` (dry run unless `--write`), `npm run admin:grant -- <email>` (adds an admin, R42), `npm run scan:secrets`, `npm run test:e2e` (browser tests of the manual cases, on demand only: [ADR-024](docs/ADR.md#adr-024-end-to-end-tests-run-on-demand-only)). The environment variables are listed in `.env.example` and explained in [docs/ADR.md](docs/ADR.md).
