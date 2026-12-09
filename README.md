# Veedu+

Parents and the house in Kerala, looked after by the family abroad.

Phase 1 covers the parent's daily check-in, medicine reminders, SOS, the house
bills calendar, a shared document vault and the family group. Worker booking
and house visits come in phase 2.

## Layout

| Path | What |
| --- | --- |
| `apps/mobile` | The Veedu+ app for Android and iOS (Expo): parent, family and home nurse modes |
| `apps/web` | Admin panel for Nathora: families, users, subscriptions (Next.js, Vercel) |
| `supabase/functions/pair-parent` | Links a parent's phone with a 6-digit code, no password |
| `packages/shared` | Types, Malayalam/English strings, check-in and bill logic |
| `supabase/migrations` | Database schema, row-level security, server functions, storage |
| `supabase/tests` | RLS tests that run on plain Postgres |
| `docs/TASKS.md` | Phase 1 task list by role |

## Getting started

```sh
pnpm install
cp .env.example apps/web/.env.local     # fill in Supabase URL and anon key
pnpm --filter @veedu/web dev            # http://localhost:3000
pnpm --filter @veedu/mobile dev         # scan the QR code with Expo Go
pnpm --filter @veedu/shared test
```

Database tests (needs a local Postgres 16):

```sh
PGHOST=localhost PGUSER=postgres ./supabase/tests/run_local.sh
```

## How the data is protected

Every row belongs to a house. Row-level security lets people read only the
houses they are members of. Parents can see their own check-ins, medicines and
SOS contacts but not bills or documents. Documents marked restricted are visible
only to the uploader and the siblings they share with. The vault bucket is
private and checks the same rules.

The parent's phone never logs in with a password. A child creates a 6-digit
code in their app; the parent's phone signs in anonymously and redeems the code
once.
