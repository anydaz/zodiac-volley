# Zodiac Volley

A 2D arcade volleyball game starring the 12 animals of the Chinese zodiac, each with its own stats
and a special skill. Online 1v1 with rollback netcode.

- Game design: [`idea.md`](idea.md)
- What we're building next: [`docs/PLAN.md`](docs/PLAN.md)
- Coding rules: [`docs/guidelines/`](docs/guidelines/general.md)
- Playable prototype: open [`prototype/zodiac-volley.html`](prototype/zodiac-volley.html) in a browser

## Setup

Requires **Node 26+** and **pnpm 12** (Node 26 ships without corepack).

```sh
nvm install          # reads .nvmrc
npm i -g pnpm@12     # once
pnpm i && pnpm dev   # http://localhost:5173
```

Art work also needs [Aseprite](https://www.aseprite.org/) (see the [art guide](docs/guidelines/art.md)).

## Commands

| Command                   | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm dev`                | Game client with hot reload; re-exports `.aseprite` files on save                            |
| `pnpm dev:server`         | Game server on `ws://localhost:2567` (restarts on change); env in `apps/server/.env.example` |
| `pnpm storybook`          | Storybook with the Sprite Lab for inspecting character sprites                               |
| `pnpm test`               | Unit tests in every package (Vitest)                                                         |
| `pnpm lint`               | ESLint (incl. package boundary and determinism rules) + asset lint                           |
| `pnpm typecheck`          | TypeScript in every package                                                                  |
| `pnpm format`             | Prettier                                                                                     |
| `pnpm build`              | Production build                                                                             |
| `pnpm test:visual`        | Browser tests (Playwright): every sprite frame, sim determinism vs Node, game smoke test     |
| `pnpm test:visual:update` | Accept new sprite screenshots after an art change                                            |

CI runs format, lint, typecheck, test, build and the visual test on every push to `main` and every
pull request.

Every pull request also deploys the client to its own Cloudflare Pages preview
(`pr-<number>.<project>.pages.dev`), linked in a PR comment. Setup, once: create a Pages project
(direct upload), then add the repo secrets `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages
Edit) and `CLOUDFLARE_ACCOUNT_ID`, and the variable `CLOUDFLARE_PAGES_PROJECT` if the project
isn't called `zodiac-volley`. Without the secrets the workflow builds and skips the deploy.

Visual baselines are per platform: `darwin` locally, `linux` in CI. To regenerate the Linux ones,
run the CI workflow manually with **update visual baselines** ticked.

## Layout

```
apps/client         Vite + Svelte 5 (menus) + PixiJS v8 (game)
apps/server         Colyseus matchmaker, input relay and referee
packages/sim        Deterministic simulation shared by client and server (zero dependencies)
packages/netcode    Rollback netcode around sim
packages/protocol   Messages shared by client and server
packages/config     Shared TypeScript, ESLint and Prettier presets
tools/aseprite      Art spec and Aseprite scripts
tools/asset-lint    Checks sprite exports against the art spec
art/characters      Aseprite sources
prototype/          Original single-file prototypes (reference only)
```

Dependency direction: `sim` ← `netcode` ← `client`; `sim` ← `server`; `protocol` is shared.
ESLint enforces it.
