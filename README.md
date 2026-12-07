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

### Deploys

The client runs on Cloudflare Pages. The staging game server runs on Fly.io in Singapore; the
production one on its own VPS (Sumopod, Tencent Cloud Jakarta) at `https://game.andydarmawan.com`.

| When                                | Server                          | Client (Pages)                    |
| ----------------------------------- | ------------------------------- | --------------------------------- |
| Pull request                        | (uses staging)                  | `pr-<number>.<project>.pages.dev` |
| Push to `main`, CI green            | Fly app `zodiac-volley-staging` | `staging.<project>.pages.dev`     |
| Tag `v*` (`git push origin v0.4.0`) | VPS, deployed by hand first     | production branch                 |

Each server is a single process, because rooms live in memory. On deploy, the old one stops taking
new players and lets running matches finish (up to 4 minutes). Fly starts the new machine
alongside it; on the VPS new players wait until the restart is done.

Staging settings are in `apps/server/fly.staging.toml`, with the image in `apps/server/Dockerfile`.
Setup, once: `fly apps create zodiac-volley-staging` and add the repo secret `FLY_API_TOKEN` (an
org token, or a deploy token for the staging app).

**Production server (VPS).** Players connect straight to it: the DNS record `game` is an A
record to the VPS's public IP with the Cloudflare proxy **off** (a proxied route added ~35 ms and
most of the lag spikes). The files are in `apps/server/deploy/`: a systemd unit (env vars such as
`ALLOWED_ORIGINS` are set there), the nginx site (TLS, WebSocket proxy to `127.0.0.1:2567`) and
`deploy.sh`. The first run installs nginx and certbot and gets a Let's Encrypt certificate for
`GAME_HOST` (default `game.andydarmawan.com`; the name must already resolve to the VPS); certbot's
timer renews it. The server uses its own Node in `/opt/zodiac-volley/.node`. ufw allows 22, 80
and 443 only.

```sh
ssh ubuntu@<vps-ip>
cd /opt/zodiac-volley && sudo git pull && sudo apps/server/deploy/deploy.sh
```

First time: `sudo git clone https://github.com/anydaz/zodiac-volley.git /opt/zodiac-volley` and
`sudo git config --global --add safe.directory /opt/zodiac-volley` (the checkout belongs to the
`zodiac` user). Deploy the server before tagging when the protocol changed. Logs:
`journalctl -u zodiac-volley -f`. Rollback: `git checkout <sha>` and run `deploy.sh` again.

Optional repo variables: `STAGING_SERVER_URL` and `PRODUCTION_SERVER_URL` if the servers move, and
`CLOUDFLARE_PRODUCTION_BRANCH` if the Pages project's production branch isn't `main`.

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
