# Odklik

Daily operations app for small cafés, restaurants and bakeries: task checklists, shift handovers,
staff training, issue reports and hygiene logs. Installable as a PWA. UI in Slovak.

**Live:** https://odklik.vercel.app

## Tech stack

- React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router
- Supabase: PostgreSQL with row-level security, Auth, Storage, Realtime, Edge Functions
- Vercel (hosting), Vitest (tests)

## Getting started

Requirements: Node.js 20+, Docker Desktop.

```bash
npm install
npx supabase start          # local Postgres, Auth, Storage, Realtime + migrations
cp .env.example .env.local  # fill in API URL and anon key printed by `supabase start`
npm run dev                 # http://localhost:5173
```

Optional, AI setup function: `npx supabase functions serve --env-file supabase/functions/.env`
(see `supabase/functions/.env.example`). Without an AI key the app falls back to built-in templates.

On Windows you can also double-click `Odklik.cmd` (start everything), `Odklik-telefony.cmd`
(accessible from phones on the same Wi-Fi) and `Odklik-zastavit.cmd` (stop).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type check + production build |
| `npm test` | Unit tests |
| `npm run test:integration` | Integration tests against the local Supabase |
| `npm run db:reset` | Recreate the local database from migrations |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` |

## Workflow

1. Create a branch and open a pull request into `main`.
2. CI runs type check, unit tests and build. Vercel posts a preview link to the PR.
3. After merge to `main`, Vercel deploys to production automatically.

Database changes go into a new file in `supabase/migrations/`. They are **not** applied
automatically; after merging, run:

```bash
npx supabase db push --remote=<project-ref>
```

## Project structure

```
src/app/              auth, current location, realtime sync, layout, routing
src/features/<area>/  screens: tasks, checklists, dashboard, handover, shifts, staff,
                      training, issues, logs, setup, settings
src/components/       shared UI
src/i18n/             UI strings (sk)
src/lib/              Supabase client, generated DB types, helpers
supabase/migrations/  schema, RLS policies, RPC functions
supabase/functions/   ai-setup Edge Function + shared Zod schema
tests/integration/    end-to-end scenario against a real database
scripts/              local launcher and deploy script (Windows)
```

More details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
