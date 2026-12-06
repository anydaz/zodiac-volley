# Backend Guidelines (`apps/server`, `packages/protocol`, `supabase/`)

Stack: Node (current LTS) · TypeScript · Colyseus · zod · pino · Supabase (Postgres + Auth) · Fly.io (staging) and a VPS (production).

## What the server does (and doesn't)

The server is a **matchmaker, relay and referee**, not a physics host.

- ✅ Matchmaking, rooms, private codes, reconnects.
- ✅ Relays input packets between the two players and records the full input log.
- ✅ Picks the match seed and start frame.
- ✅ Re-simulates finished matches with `packages/sim` to decide the official result.
- ✅ Writes results, ratings and history to the database.
- ❌ Does not stream game state each frame (rollback clients simulate locally).
- ❌ Does not use Colyseus schema state for gameplay — only for small lobby/room metadata.

## Layers

```
apps/server/src/
├─ main.ts               bootstrap: config → logger → db → Colyseus → HTTP routes
├─ config.ts             zod-validated env (single source of truth)
├─ rooms/                Colyseus rooms — thin: parse message, call a service, send reply
│  ├─ match-room.ts
│  └─ lobby-room.ts
├─ services/             business logic, no Colyseus/HTTP types
│  ├─ matchmaking.ts
│  ├─ match-referee.ts   re-simulation + result decision
│  └─ rating.ts          Glicko-2
├─ repos/                database access only (Supabase client / SQL)
│  ├─ matches-repo.ts
│  └─ profiles-repo.ts
├─ http/                 health, version, admin endpoints
├─ auth/                 JWT verification
└─ lib/                  logger, errors, rate-limit, ids
```

Dependency direction: `rooms/http → services → repos`. Services never import Colyseus;
repos never contain business rules. This keeps services unit-testable without a network or DB.

## Protocol (`packages/protocol`)

- Every message type has a zod schema and an inferred TS type; client and server import the same file.
- One `PROTOCOL_VERSION` constant. Client sends it on join; server rejects mismatches with a clear "please refresh" error.
- Message names are `noun:verb` strings in one `as const` object: `match:ready`, `select:character`, `match:result`.
- Hot-path input packets use a compact binary encoding (documented byte layout in `input-codec.ts` + round-trip tests). Everything else is JSON.
- Breaking protocol changes bump the version; never reuse a message name with a different shape.

## Rooms

- A room handler does exactly: **validate → authorize → call service → respond/broadcast.**
- Validate every incoming message with zod. Invalid → log at `warn` with session id, drop; repeated → disconnect.
- Room phases are an explicit state machine (`lobby | select | countdown | playing | finished`); messages not allowed in the current phase are rejected.
- All timers (select timeout, reconnect grace) use the room's clock, are cleared on dispose, and are configurable.
- `onDispose` must release everything: timers, references, pending DB writes (await them).

## Trust & security

- **Never trust the client.** Identity comes from the verified Supabase JWT, never from a message field.
- Inputs: reject frames too far behind/ahead of the room's expected frame, oversized packets, and rates above limit.
- Results: the server's re-simulation is final. Client-reported hashes are only used to detect desync/cheating.
- Service-role DB key lives only on the server (Fly secrets). Client uses the anon key with RLS.
- Rate-limit room creation, joins and private-code lookups per IP and per user.
- Check `Origin` on WebSocket upgrade; CORS allowlist for HTTP.
- Log user ids, never tokens or emails.

## Database (Supabase / Postgres)

- Schema changes only via migrations in `supabase/migrations/` (Supabase CLI). Never edit production by hand.
- Migrations are forward-only and reviewed like code. Destructive changes happen in two steps (stop using → drop later).
- **RLS on every table.** Default deny; policies written and tested explicitly.
- `snake_case` tables and columns, plural table names, `id uuid primary key default gen_random_uuid()`, `created_at timestamptz default now()`.
- Foreign keys and indexes for every lookup path (e.g. `match_players(user_id, created_at desc)`).
- Results and rating updates in one transaction (or one Postgres function) so they can't half-apply.
- Store replays (input logs) compressed; keep them out of hot tables (separate table or storage bucket).
- Generate TS types from the schema (`supabase gen types`) and commit them; repos use those types.

## Configuration

- `config.ts` parses `process.env` with zod at startup and crashes with a clear message if anything is missing.
- No `process.env` access anywhere else.
- `.env.example` lists every variable with a comment.

## Logging & errors

- pino JSON logs; include `roomId`, `matchId`, `userId` (when known) via child loggers.
- Levels: `error` (needs a human), `warn` (bad client behavior, recoverable), `info` (lifecycle: match start/end), `debug` (off in prod).
- Uncaught errors in a room must not crash the process: catch at the room boundary, log, end that match cleanly.
- Sentry for errors with release tags.

## Operations

- `/healthz` (process up) and `/readyz` (DB reachable) endpoints.
- Graceful shutdown on `SIGTERM`: stop accepting matches, let running matches finish (with a max timeout), then exit.
- Stateless across instances except live rooms; anything that must survive a restart goes to Postgres.
- Staging (Fly app) and production (dalang.io VPS) are separate servers and separate Supabase projects.
- Staging deploys from CI. The production server is deployed on the VPS with `apps/server/deploy/deploy.sh`, then a tag deploys the client; staging must be green first.

## Testing

- **Services**: unit tests with fake repos (no DB, no network).
- **Repos**: integration tests against a local Supabase (`supabase start`) in CI.
- **Rooms**: Colyseus test utilities with two fake clients — full match flow, reconnect, forfeit, invalid messages.
- **Referee**: golden replays from `packages/sim` must produce the expected result.
- **Load**: bot clients (headless sim + AI) for concurrency tests before launch.

## Don'ts

- Don't put game rules in the server — call `packages/sim`.
- Don't access the DB from room handlers directly — go through a service.
- Don't block the event loop (no sync crypto/compression on large data in rooms; use async APIs).
- Don't import from `apps/client`.
