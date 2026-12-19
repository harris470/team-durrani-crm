# Team Durrani CRM

Commercial real estate CRM for Team Durrani (Toronto GTA).

## What Phase 1 includes

- Google sign-in, limited to the team's email domain. Each agent gets a profile automatically.
- Clients with commercial criteria: property type, lease or buy, size range, budget, areas, requirements.
- **Private by default.** An agent only sees clients they own, plus clients shared with them.
- **Lead sharing with ownership kept.** The owner shares at *View* or *Collaborate* level and can stop sharing at any time. Ownership can never be changed (enforced in the database).
- **2-day red flag.** Active clients with no logged engagement for 48 hours are shown in red at the top. Logging a call, email, text, meeting or showing clears it. Private notes don't count.
- Activity timeline, with each entry credited to the agent who logged it.
- Properties (manual, MLS, teamdurrani.com, off-market) and automatic matching to client criteria.
- CASL consent recorded per client.

All privacy rules live in Postgres row-level security (`supabase/migrations/0001_core.sql`), so they hold even if the UI has a bug.

## AI assistant

- **AI assistant tab** and an **Ask AI** panel on every client page, powered by Claude (`claude-opus-5-5`) through the Anthropic API.
- Summaries and next steps, follow-up drafts, reports, business plans, and zoning/by-law answers with web sources.
- **Same privacy as the rest of the CRM.** Its lookups run with the signed-in agent's own Supabase session, so row-level security limits it to that agent's clients and the ones shared with them.
- **Read-only.** It drafts; the agent reviews and sends. It cannot send email or change records.
- Conversations are kept only in the browser tab (sessionStorage), not in the database.
- Setup: add `ANTHROPIC_API_KEY` to Vercel (type Secret, not `NEXT_PUBLIC_`) and redeploy. Code: `src/app/api/assistant/route.ts`, `src/lib/assistant/tools.ts`, `src/components/Assistant.tsx`.

## Stack

Next.js 15 (App Router) · Supabase (Postgres, Auth, RLS) · Tailwind CSS 4 · Vercel hosting.

## Setup

1. Create a Supabase project (Canada Central region recommended for client data).
2. Run `supabase/migrations/0001_core.sql` in the SQL editor (or `supabase db push`).
3. In Supabase, Authentication > Providers > Google: enable it with a Google Cloud OAuth client.
   Use an **Internal** OAuth consent screen in the team's Google Workspace so only team accounts can sign in.
4. Copy `.env.example` to `.env.local` and fill in the values.
5. `npm install && npm run dev`, then open http://localhost:3000.

## Testing the privacy rules

`supabase/tests/rls_test.sql` checks the sharing and red-flag rules against a plain Postgres 16
(with `supabase/tests/local_auth_shim.sql` standing in for Supabase Auth):

```
psql -f supabase/tests/local_auth_shim.sql -f supabase/migrations/0001_core.sql -f supabase/tests/rls_test.sql
```

Expected: the agent who isn't shared sees 0 clients, a view-only teammate can't log activity or re-share,
nobody can change ownership, and logging a call clears the red flag.

## Roadmap

- Phase 2: Gmail send and reply sync, Twilio two-way texting and click-to-call, AI drafts, morning red-flag digest, approve-then-send property emails.
- Phase 3: teamdurrani.com listing sync, off-market finder, Toronto zoning lookup (By-law 569-2013) then other GTA cities, MLS feed once the brokerage approves.
- Phase 4: AI client reports and business plans, team dashboards.
