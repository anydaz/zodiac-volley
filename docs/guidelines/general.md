# General Guidelines (all packages)

Read this first, then the guide for the area you're touching:
[simulation](simulation.md) · [frontend](frontend.md) · [backend](backend.md) · [art](art.md).

## Principles

1. **The simulation is the product.** Everything else (rendering, UI, network, database) is a
   view or a transport around `packages/sim`. Keep it pure and boring.
2. **Data over code.** Characters, skills' numbers, tuning constants and bindings live in data
   tables, not scattered literals.
3. **One direction of dependencies.** `sim` ← `netcode` ← `client`; `sim` ← `server`;
   `protocol` is shared. Never import "up" or sideways between apps.
4. **Make illegal states unrepresentable.** Prefer discriminated unions over flags + optional fields.
5. **Small modules, clear names.** If a file needs a table of contents, split it.

## TypeScript

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` are on. Don't turn them off.
- No `any`. Use `unknown` and narrow. `// @ts-expect-error` needs a comment explaining why.
- Prefer `type` for data shapes, `interface` only for things meant to be implemented (e.g. `Transport`).
- Discriminated unions with an exhaustive `switch` + `assertNever(x)` default.
- `readonly` on data that must not be mutated (config, character tables).
- No default exports. Named exports only, so renames are tracked.
- No barrel files deeper than the package root `index.ts` (they hide cycles and slow builds).
- Enums: use `as const` objects + union types, not TS `enum`.

## Naming

| Thing           | Style                                | Example             |
| --------------- | ------------------------------------ | ------------------- |
| Files           | `kebab-case.ts`                      | `skill-registry.ts` |
| Types           | `PascalCase`                         | `PlayerState`       |
| Functions, vars | `camelCase`                          | `stepBall`          |
| Constants       | `SCREAMING_SNAKE` for true constants | `BALL_RADIUS`       |
| Booleans        | `is/has/can` prefix                  | `isAirborne`        |
| Frame counts    | suffix `Frames`                      | `cooldownFrames`    |
| Pixel values    | suffix `Px` when ambiguous           | `radiusPx`          |

Units go in names, never in comments only: `durationFrames`, not `duration // in frames`.

## Formatting & lint

- Prettier owns formatting — never argue about it in review. 100-column width, single quotes, trailing commas.
- ESLint must pass with zero warnings in CI (`--max-warnings 0`).
- No commented-out code. Delete it; git remembers.
- `TODO(name): ...` must link to an issue or task ID (`TODO(P4.6)`).

## Comments

- Explain **why**, not what. Code says what.
- Every exported function in `sim`, `netcode` and `protocol` gets a one-line TSDoc.
- Gameplay tuning numbers get a short note on their effect (`// higher = floatier jump`).

## Errors

- Throw `Error` subclasses with a clear message for programmer errors; return `Result`-style
  values (`{ ok: true, value } | { ok: false, error }`) for expected failures (bad network message, auth failure).
- Never swallow errors silently. Log with context or rethrow.

## Testing

- Vitest for unit and integration tests, colocated as `*.test.ts` next to the file.
- Playwright for end-to-end, in `apps/client/e2e/`.
- Test behavior, not implementation. Name tests as sentences: `it('pushes the ball along when the net slides')`.
- Every bug fix starts with a failing test.
- Determinism tests (replay hashes) are mandatory in CI and must never be skipped.

## Git workflow

- `main` is always deployable. Work on short-lived branches: `feat/P1.6-skill-registry`, `fix/net-ball-stuck`.
- Conventional Commits: `feat(sim): add Storm Wind skill`, `fix(server): reject future inputs`.
  Scopes: `sim`, `netcode`, `protocol`, `client`, `server`, `db`, `ci`, `docs`.
- PRs: small (aim < 400 changed lines), describe what + why + how tested, link the task ID.
- Squash merge. CI green and one review (or self-review checklist when solo) required.

## Dependencies

- Add a dependency only if it saves real work; check size, maintenance and license.
- `sim` has **zero** runtime dependencies. `netcode` and `protocol` stay minimal (`zod` only for protocol).
- Pin versions via the lockfile; update in dedicated PRs (Renovate or Dependabot).

## Secrets & config

- Never commit secrets. `.env*` is gitignored except `.env.example`.
- Every env var is declared and validated in one `config.ts` per app.
- Client-side env vars (`VITE_*`) are public by definition — never put secrets there.

## Documentation

- `docs/PLAN.md` — what we're building next.
- `idea.md` — game design. Update it when design changes.
- `docs/adr/NNNN-title.md` — one short Architecture Decision Record per significant decision
  (context, decision, consequences).
