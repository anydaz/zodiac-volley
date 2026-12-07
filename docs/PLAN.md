# Zodiac Volley — Production Plan

Turns the single-file prototype (`prototype/zodiac-volley.html`) into a production web game with
online 1v1 matchmaking. Game design lives in [`idea.md`](../idea.md); coding rules live in
[`docs/guidelines/`](guidelines/).

Task IDs (`P1.3`) are stable — reference them in branches, commits and PRs.
Size: **S** ≤ ½ day · **M** 1–2 days · **L** 3–5 days.

---

## 0. Decisions

| Area          | Decision                                                                           |
| ------------- | ---------------------------------------------------------------------------------- |
| Language      | TypeScript (strict) everywhere                                                     |
| Repo          | pnpm workspaces monorepo                                                           |
| Client        | Vite + PixiJS v8 (game) + Svelte 5 (menus, lobby, account screens)                 |
| Simulation    | Pure TS package, deterministic, fixed 60 Hz, shared by client and server           |
| Netcode       | Rollback, inputs-only. WebSocket relay first, WebRTC later                         |
| Game server   | Node (current LTS) + Colyseus — rooms, matchmaking, input relay, result validation |
| Data / auth   | Supabase (Postgres + Auth)                                                         |
| Hosting       | Fly.io, Singapore region (`sin`) to start. Client on Cloudflare Pages              |
| Tests         | Vitest (unit, determinism), Playwright (e2e)                                       |
| Lint / format | ESLint (typescript-eslint) + Prettier                                              |
| Observability | Sentry (client + server), pino structured logs                                     |

Change a decision only by editing this table in a PR that says why.

## 1. Target repo layout

```
zodiac-volley/
├─ apps/
│  ├─ client/            Vite app: Pixi renderer, Svelte UI, input, audio, net client
│  └─ server/            Colyseus server: matchmaking, rooms, relay, validation, persistence
├─ packages/
│  ├─ sim/               Deterministic game simulation + character/skill data (no DOM, no Node APIs)
│  ├─ netcode/           Rollback engine (input buffers, prediction, resim, time sync) — pure TS
│  ├─ protocol/          Network message schemas (zod) + binary input encoding, shared by client/server
│  └─ config/            Shared tsconfig, eslint, prettier presets
├─ supabase/             SQL migrations, seed, RLS policies
├─ prototype/            The original HTML prototypes (reference only, not built)
├─ docs/                 PLAN.md, guidelines/, ADRs
└─ .github/workflows/    CI
```

Dependency direction (enforced by lint): `client → netcode → sim`, `client → protocol`,
`server → sim`, `server → protocol`. **`sim` depends on nothing.**

---

## Phase A — Art pipeline and launch art (start first, runs alongside Phases 0–2)

Goal: a repeatable Aseprite → game pipeline, an inspector to check sprites against hitboxes,
and final art for Ox, Snake, Rabbit, Dragon.

Dependencies: A1–A3 need no code. A4–A7 need P0.1–P0.4 (repo + `client` package).
Hitbox sizes come from `@zodiac/sim` (`hitboxRadius`, `hitboxCentreAboveFeet`); the asset lint
checks that `characters.json` sizes match the sim roster.

- [x] **A1 (S)** Art spec, written to `docs/guidelines/art.md` (machine-readable: `tools/aseprite/spec.json`, `characters.json`):
  - Frame 64×64 art px, rendered at **2×** (1 art px = 2 world px → 128 world px per frame).
  - Hitbox fit: radius `28 + size × 4` world px → diameter 64 (size 1) to 96 (size 5) world px = 32–48 art px. Ox (size 5) is the largest.
  - Anchor point (feet, centre-bottom), facing direction (draw facing right, flip for left side).
  - Shared base palette + per-character palette slots (body, belly, dark, accent, cheek — same as prototype `pal`).
  - Required tags and frame counts: `idle` (2–4), `run` (4–6), `jump` (3), `spike` (3–4), `dive-forward` (2–3), `dive-back` (2–3), `win` (2–4), `lose` (2–4), `skill` (~0.3 s wind-up at 60 fps).
  - Naming: `<character>.aseprite`, tags lowercase, layers `body`, `details`, `fx`.
- [x] **A2 (S)** Aseprite scripts in `tools/aseprite/`:
  - `new-character.sh` + `new-character.lua`: create `art/characters/<id>.aseprite` from the spec (indexed palette, layers, tags with default frames/durations, locked hitbox guide layer that's skipped on export).
  - `export.sh`: Aseprite CLI (`--batch`, `--ignore-layer guide`) exports every `.aseprite` to PNG + JSON (hash format, frame tags, no trim) into `apps/client/src/assets/sprites/`.
- [x] **A3 (M)** Placeholder characters end to end: Ox and Snake drawn by `tools/aseprite/draw-placeholder.sh`, exported with A2, shown at game scale with hitboxes in a temporary showcase scene (`render/sprite-showcase.ts`, replaced by P2.3 / A5).
- [x] **A4 (M)** Client asset loading: `assets/manifest.ts` (typed character ids), validated Aseprite JSON parser, tag → Pixi `AnimatedSprite` loader, animation list kept in sync with `spec.json` by a test. Dev server re-exports a character when its `.aseprite` is saved (and stale exports on startup), then reloads.
- [x] **A5 (M)** Storybook asset inspector (Svelte 5 renderer):
  - "Sprite Lab" story per character, loaded through `assets/manifest.ts` and the A4 loader. Controls: animation tag, playback speed, pause / frame step, zoom (1×/2×/4×, nearest-neighbour), background (court / dark / light / checkerboard), flip side.
  - **Hitbox overlay**: draw player and ball hitboxes over each frame to check sprite ↔ collision alignment, including the dive hitbox (centre drops to `r × 0.5`).
  - MDX docs pages: art spec (A1), animation checklist per character, palette.
  - Destroy the Pixi app on story unmount (no leaked WebGL contexts). Build as a static site for sharing.
  - Svelte UI component stories are added here later as P2.6 builds them.
- [x] **A6 (S)** Asset lint (`tools/asset-lint`, `pnpm lint:assets`, part of `pnpm lint`): every export checked for required tags and frame counts, unknown tags, 64×64 untrimmed frames, durations, colours outside the character palette, semi-transparent pixels, guide colour, and sources without exports (or the reverse). Runs in CI once P0.6 exists.
- [x] **A7 (S)** Visual regression (`pnpm test:visual`): Playwright opens the built Sprite Lab and screenshots every character × animation × frame (paused, hitbox on), zero pixel tolerance. Baselines per OS in `apps/client/e2e/__screenshots__/<platform>/`; macOS baselines committed; Linux baselines are generated by the CI workflow's manual “update visual baselines” run.
- [x] **A8 (L)** Final art for **Ox and Snake first**, checked in the Sprite Lab and passing A6/A7. Rabbit and Dragon follow (placeholder template, then final art) once these two are done. _Ox and Snake are drawn by a per-character rig script (`tools/aseprite/art/{kit,ox,snake}.lua`, `draw-art.sh`), not stamped from the chibi template. Shading is rounded, with 1 px outlines and pixel faces. Each tag has its own poses: a 6-frame run, wind-up → smash → follow-through spikes, flat dives inside the dive hitbox, readable skill casts (Ox rears up and stomps; Snake rears up and glares) and cheer / slump loops. The Snake is now a coiled serpent. Frame counts per character are in `characters.json` (`frames`). Both are match-ready (`MATCH_READY_SPRITES`). Jump frames are now picked by vertical speed, as art.md specifies. Rabbit (hops instead of running; Moon Leap is a deep crouch and spring under a crescent moon) and Dragon (horns, whiskers, back spikes, spade tail; Storm Wind is a puffed-cheek inhale, then a blow of wind gusts) followed the same way. All four are match-ready, so matches no longer draw vector animals (portraits and the title scene still do)._

- [x] **A9 (M)** Pixel-art beach court, so the background matches the sprites. _`tools/aseprite/art/court.lua` (`draw-court.sh`, `export-court.sh`) draws `art/court/{backdrop,clouds,foam,net}.aseprite`: dithered sky bands, sun with halo, two hill layers with bushes, sea bands with glints, speckled sand, three cloud sizes, a tileable foam line and the striped net. `render/court-view.ts` now builds the court from these textures (loaded before the scene by `assets/court-art.ts`): clouds drift and foam rows scroll at whole-art-pixel steps, the net and Plow furrows snap to art pixels. The vector court is gone. The dev server re-exports court files on save too._
- [x] **A10 (M)** Pixel-art HUD. _`tools/aseprite/art/font.lua` (`draw-hud.sh`, `export-hud.sh`) draws a pixel font with baked outlines into `art/hud/font.aseprite` (one slice per glyph); `assets/pixel-font.ts` loads it and `render/pixel-text.ts` lays out tinted text. Scores, banners, the serve/point message, popups and the petrify timer use it (`render/label.ts` is gone). Skill rings are drawn per art pixel with a blinking halo when ready, and show the animated idle head of the match sprite (emoji only without sprites). A test checks every match string has glyphs; the dev server re-exports HUD art on save._
- [x] **A11 (S)** Menus in the pixel font. _`tools/pixel-font` turns the HUD font export into `assets/hud/pixel-font.otf` (run by `export-hud.sh`); `theme.css` loads it as `Zodiac Pixel` with `--text-1/2/3` sizes and an 8-way `--outline-pixel` text-shadow in place of the text stroke. Every screen uses it; `Headline` takes a whole-number `scale`; the title logo and results message bob in whole font px instead of swaying/pulsing; the font gained the glyphs the menus need (brackets, arrows, dashes, ▶, ✓…). Fake bold is off (`font-synthesis: none`). The Ox description now says 1/4 and 3/4._
- [x] **A12 (S)** Pixel-art menu frames. _`tools/aseprite/art/ui.lua` (`draw-ui.sh`, `export-ui.sh`) draws 9-slice frames into `art/ui/`: character card, P1/P2 selection rings (normal and locked), player badges, dark panel, focused menu item (with a gold keyboard-focus variant) and settings key caps (idle, hover, waiting). `theme.css` exposes them as `--frame-*` border-images; cards, the settings panel, menu items, badges, key caps and the mute badge use them in place of CSS radii, borders and shadows. Stat pips are square. The stage renders images pixelated. The dev server re-exports menu frames on save._
- [x] **A13 (S)** Pixel-art ball, slider and checkbox. _`court.lua` draws `art/court/ball.aseprite`: 12 frames of the jade-and-gold ball turned in 30° steps (fixed light and outline); `render/ball-view.ts` picks the frame from the spin (`spinFrameIndex`) instead of rotating, snaps the ball to art pixels, and draws the spike trail and off-screen marker as pixel shapes. `ui.lua` adds the checkbox (off/on), slider thumb and slider track frame; the settings volume slider and mute checkbox use them (`appearance: none`), the track filled gold up to the value._
- [x] **A14 (S)** Pixel-art shadows and sand. _`court.lua` draws `art/court/shadow.aseprite`: 21 flat ellipses 4–44 art px wide with a paler rim on the bigger ones. `render/shadow.ts` makes shadows sprites that pick the closest size (`shadowFrameIndex`) and snap to art pixels, drawn see-through, a little lower so they stay on the sand. The backdrop sand gains a dithered sunlit band, a darker foreground and wind ripples; Plow furrows are a shaded groove with a lit lip._

**Done when:** Ox and Snake pass the asset lint, look right over their hitboxes in the Sprite Lab, and a new character can be started with one script.

## Phase 0 — Foundation

Goal: an empty but fully-wired monorepo where CI is green.

- [x] **P0.1 (S)** `git init`, `.gitignore`, `.editorconfig`, `.nvmrc`, move both HTML files into `prototype/`. Push to a private GitHub repo.
- [x] **P0.2 (S)** pnpm workspace (`pnpm-workspace.yaml`), root `package.json` scripts: `dev`, `build`, `test`, `lint`, `typecheck`, `format`.
- [x] **P0.3 (S)** `packages/config`: base `tsconfig` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint + Prettier presets.
- [x] **P0.4 (S)** Scaffold empty `sim`, `netcode`, `protocol`, `client`, `server` packages, each with one passing test. _Packages export `src/index.ts` directly (no build step: Vite and Node 26 run TypeScript). Seeds: `sim` `secToFrames`, `netcode` `DEFAULT_NET_CONFIG`, `protocol` `PROTOCOL_VERSION`, `server` `/health` body. Runtime deps (zod, Colyseus, pino) arrive with the phase that needs them._
- [x] **P0.5 (S)** ESLint boundary rules: `sim` may not import anything; banned globals in `sim`/`netcode` (`Math.random`, `Date`, `performance`, `Math.sin/cos/tan/hypot/pow/exp/log`, `window`, `document`). _In `packages/config/eslint-boundaries.js`, tested in `eslint-boundaries.test.js`. Also bans `**`, `sort()` without a comparator, `for…in`/`Object.keys` iteration and timers/Node globals in `sim`/`netcode`; allowed imports per package (`sim`: none, `netcode`: `@zodiac/sim`, `protocol`: `zod`; `client` ↛ `server`, `server` ↛ `client`/`netcode`); relative imports may not reach into another package._
- [x] **P0.6 (S)** GitHub Actions (`.github/workflows/ci.yml`): install → format → lint (+ asset lint) → typecheck → test → build on every push to `main` and every PR, plus the Sprite Lab visual regression job. Run the workflow manually with “update visual baselines” to regenerate Linux screenshots. _Branch protection on `main`: set by the repo owner in GitHub settings._
- [x] **P0.7 (S)** `README.md` with one-command setup (`pnpm i && pnpm dev`), and `CLAUDE.md`/`AGENTS.md` pointing to the guidelines. _`CLAUDE.md` imports `AGENTS.md`, so both tools read one file._

**Done when:** a fresh clone runs `pnpm i && pnpm test && pnpm build` green locally and in CI.

## Phase 1 — Deterministic simulation (`packages/sim`)

Goal: all game rules from the prototype run as a pure function with byte-identical replays.

- [x] **P1.1 (M)** Define types: `SimState`, `PlayerState`, `BallState`, `NetState`, `InputFrame` (bitfield: left, right, up, down, hit, skill), `MatchConfig` (seed, characters, win score). _In `src/types.ts` and `src/input.ts` (`Button` bits, `inputOf`, `isHeld`). Gameplay only: particles, shake, trail and beams are the renderer's; CPU state moves to the AI (P1.10). Phases and skill effects are tagged unions (`MatchPhase`, `ActiveEffect[]`); stats are looked up by `character`, not stored. A type test keeps `SimState` plain data._
- [x] **P1.2 (S)** Seeded PRNG (mulberry32 or sfc32) stored _in_ `SimState`, so rollback restores it. _mulberry32 in `src/rng.ts`: state is one uint32 (`SimState.rng`). `seedRng`, `nextUint32/Float/Range/Int/Chance` advance any `{ rng }` owner (a cloned state, later the CPU's own stream). Tests pin the reference sequence and rollback replay._
- [x] **P1.3 (S)** Deterministic math helpers: `len(dx,dy)` via `Math.sqrt`, clamp, sign. No trig in the sim. _`src/math.ts`: `len`, `clamp` (min wins when inverted, like the prototype), `sign` (never -0/NaN, so hashes stay stable), `moveToward` (net slide). The prototype's only trig is in visuals, so no lookup tables yet._
- [x] **P1.4 (M)** Port physics: player movement, jump, dive, spike, ball, walls, net (incl. moving net), scoring, serve/point/over phases — all counted in frames. _`step(state, inputs)` in `src/step.ts` (order documented there) with `systems/` player, net, ball and effects; tuning numbers named in `constants.ts` and at the top of each system. Same order of operations as the prototype; the bump jitter uses the seeded RNG. ~0.4 µs per frame in Node._
- [x] **P1.5 (S)** Edge-triggered inputs: derive "pressed" from `prevInput` stored in state, never from the client. _`justPressed(input, prevInput, button)` and `horizontalOf` in `src/input.ts`. A tap shorter than one frame can't be represented; the client keeps a pressed key held for at least one frame (P2)._
- [x] **P1.6 (M)** Character data table (`characters.ts`) and skill registry: each skill is a module with `activate`, `tick`, and optional hooks (`onBallStep`, `onPlayerStep`). Port Ox, Snake, Rabbit, Dragon. _`characters/roster.ts` (gameplay numbers only; names, text and colours stay in the client) and `stats.ts`. Each skill in `skills/` is a `SkillModule` (`canActivate`, `fire`); lasting effects (`plow`, `stormWind`, `moonLeap`) are data in `state.effects` with an `EffectModule` (net pull, ball accel, owner gravity, countdown timing). The client's temporary hitbox file is gone (uses `@zodiac/sim`), and the asset lint checks `characters.json` sizes against the roster._
- [x] **P1.7 (S)** Sim emits `SimEvent[]` per step (`hit`, `spike`, `skillCast`, `point`, `matchOver`…) for audio/VFX. No side effects. _`step` returns `{ state, events }`; types in `src/events.ts`: jump, dive, bump, spike, deflect, bounce (wall/net), skillCast (with wind-up), skillFire, rallyStart, point (with score), roundStart, matchOver. Each carries `frame` for de-duplication after rollback._
- [x] **P1.8 (S)** `cloneState`, `hashState` (FNV-1a over a canonical number walk). _`src/clone.ts` and `src/hash.ts`, both written field by field (fast, and no object-key iteration). Tests change every value in a full state one at a time: the hash must change and the original must not, so a new field can't be forgotten._
- [x] **P1.9 (M)** Tests: unit tests per mechanic; **replay test** (recorded input log → expected final hash), run 1,000 random-input matches twice and assert equal hashes. _Mechanic tests in `step.test.ts`, `events.test.ts`, `skills/`, `ai/`. Golden replays (`fixtures/*.replay.json`: two full CPU matches and a button-mash match, run-length encoded, validated by `parseReplay`) and CPU-match hashes in `fixtures/cpu-matches.json`; re-record with `pnpm --filter @zodiac/sim fixtures:record`. Fuzz: 1,000 random 30 s matches run twice (~2 s), also checking `step` never mutates its input._
- [x] **P1.10 (M)** Port the CPU as `packages/sim/ai` — a pure function `(state, side, rng) → InputFrame`, using its own RNG stream so it doesn't disturb match RNG. _`src/ai/cpu.ts`: `cpuInput(state, side, brain)`; the `CpuBrain` (aim offset, spike choice, spike aim) has its own RNG stream from `createCpuBrain(seed, side)` and never touches `SimState`. Re-rolls are detected from state (a full hit cooldown, a fresh serve timer). Presses are released for a frame first so they register as edges. `playCpuMatch(config)` plays a whole match headless (~15–40 ms)._
- [x] **P1.11 (S)** Fix prototype bug: wind prediction used `CHARS[3].skill.accel`; use the active wind's own value. _The port reads the active effect (`ballAccelXOf`) in `predictLandingX` and `spikeLandsIn`. Regression tests in `ai/cpu.test.ts` fail with the old behaviour put back._

**Done when:** a headless script plays a full CPU-vs-CPU match in Node and in the browser with the same final hash. ✓ _Node: `replay.test.ts`; browser: Storybook “Dev / Sim Determinism” + `apps/client/e2e/sim-determinism.spec.ts` (runs with `pnpm test:visual` and in CI)._

## Phase 2 — Offline client (parity with the prototype)

Goal: the new client plays exactly like the prototype, locally (1P vs CPU, 2P one keyboard).

- [x] **P2.1 (S)** Vite + Pixi app shell; fixed-timestep loop (accumulator, 60 Hz) separate from `requestAnimationFrame` rendering. _`loop/fixed-timestep.ts` (accumulator, 100 ms clamp, float-safe), `loop/game-loop.ts` (`tick`s then one `render` per rAF; Pixi's ticker is off so a frame never draws before its tick) and `loop/offline-match.ts` (steps the sim with per-side input sources: devices or `cpuInputSource`)._
- [x] **P2.2 (M)** Input module: keyboard → `InputFrame` per local player, remappable bindings, gamepad support (Gamepad API). _`input/bindings.ts` (prototype keys + standard-mapping pad defaults, `rebindKey` drops the key from other actions, validated `parseBindings`), `input/keyboard.ts` (by `code`; a tap shorter than a frame is held for one frame; clears on blur; `preventDefault` only for captured keys), `input/local-input.ts` (`solo`: every key and pad drives the one human; `versus`: own keys + pad 1 / pad 2). Persisted in `state/bindings.ts` (`localStorage`, versioned key)._
- [x] **P2.3 (L)** Renderer: background, net, ball, players (placeholder vector art ported to Pixi `Graphics`), HUD with cooldown rings, popups, particles, shake. Renderer reads `SimState` and is read-only. _`render/scene.ts` keeps the court (`court-view.ts`), layers (`layers.ts`, the only z-order) and shared animal drawings (`animal-art.ts`: the prototype template + per-animal features, one cached `GraphicsContext` per look) across screens. `match-view.ts` builds players, ball, VFX and HUD once per match: `afterStep(state, events)` per sim frame (trail, spin, particles, popups, shake; `event-visuals.ts` maps events to effects), `draw(state)` per animation frame. Particles and popups are pooled. All text comes in as `MatchText` from `ui/strings.ts`. Replaces the A3 sprite showcase._
- [x] **P2.4 (S)** Event-driven presentation: audio + VFX triggered from `SimEvent`s, de-duplicated by `(frame, type, id)` so rollback replays don't replay sounds. _`loop/presenter.ts`: the key is frame + type + subject (side, side:skill, surface, scorer…) + occurrence within the frame, so two wall bounces in one frame both play; 60 frames of history (> the 8-frame rollback window); `reset()` per match. Sinks get the state after the event's frame. Test: 600 CPU frames, each rolled back 8 frames and re-simulated, present every event exactly once._
- [x] **P2.5 (S)** Audio module (Howler or Web Audio wrapper), mute + volume settings persisted in `localStorage`. _Plain Web Audio, no dependency: `audio/sounds.ts` holds the prototype's synthesised effects as data (`Tone` lists), `audio/event-sounds.ts` maps each `SimEvent` to sounds (exhaustive), `audio/audio.ts` plays them through one master gain, creating the `AudioContext` on the first key or pointer press. `state/audio-settings.ts` persists volume + mute. Audio is the presenter's second sink. Real audio files (.ogg + .m4a) can replace the tones later._
- [x] **P2.6 (M)** Svelte UI layer: title, mode select, character select, pause, results, settings. Screen state machine in one store. _`state/screen.ts`: one store, a `Screen` union (`title | modeSelect | select | match | paused | results | settings`); `main.ts` implements `UiActions` and owns transitions. Character select is pure logic in `state/character-select.ts` (cursors, locks, the CPU's roll, start delay), driven by each player's own controls every tick like the prototype; cards also take clicks. `loop/game-session.ts` runs one match (sim + view + presenter); results appear on `matchOver` while the winner keeps celebrating. Settings: volume, mute, per-player key rebinding. Menus: arrow keys / W S, gamepad d-pad + A / B, Start pauses; prototype hotkeys (P, Esc, Q, M) kept. Card portraits are the in-game art rendered to images by Pixi (`render/portraits.ts`); the title screen keeps the prototype's hopping Ox and Rabbit (`render/title-view.ts`). Theme in `ui/theme.css`, strings in `ui/strings.ts`, screens in Storybook under UI/Screens._
- [x] **P2.7 (S)** Responsive scaling (letterboxed 800×500 logical), devicePixelRatio, visibility pause. _The canvas renders at the size it's shown (`renderResolution`: CSS scale × device pixel ratio, ratio capped at 2, at most 4K wide), so it stays sharp when scaled up; refits on resize and on pixel-ratio changes (media query). The Svelte stage uses the same `fitLetterbox`, so menus line up with the canvas. A hidden tab pauses an offline match; coming back, the loop drops the time it was away._
- [x] **P2.8 (S)** Playwright smoke test: boot → select → play 5s vs CPU → no console errors. _`apps/client/e2e/game.smoke.spec.ts` (Playwright project `game`, part of `pnpm test:visual` and the CI visual job): keyboard-only from the title to a match, 5 s of play, frames must advance, zero console errors; plus pause / quit. It runs against an `e2e`-mode production build (`dist-e2e/`, no clash with a running dev server) that keeps the `window.__zv` debug handle (`lib/debug-handle.ts`); real production builds drop it._
- [x] **P2.9 (S)** Deploy preview to Cloudflare Pages on every PR. _`.github/workflows/preview.yml`: builds the client and runs `wrangler pages deploy` (`cloudflare/wrangler-action@v4`) to the branch alias `pr-<number>`, then posts or updates one PR comment with the link. Skips the deploy (with a notice) when the secrets aren't available, e.g. on forks. `apps/client/public/_headers` caches hashed assets forever. Setup (secrets, Pages project) in the README; the repo owner creates the Pages project and secrets._
- [x] **P2.10 (S)** Swap placeholder `Graphics` players for Phase A sprites (when ready). Pick `dive-forward` when `diveDir` matches facing (toward the net), else `dive-back` (the prototype draws every dive as forward). In-game debug toggle (dev builds only): the Sprite Lab hitbox overlay during real matches. _Each player has a body: vector (`createVectorBody`) or sprite (`createSpriteBody`). The sprite body picks the animation with `animationFor` and times frames by sim frames (`frameIndexAt`), so pause and rollback stay in step. Stone tints the sprite grey and freezes it. `MATCH_READY_SPRITES` in the manifest decides who uses sprites. It's empty until A8 final art, so matches still draw vectors. Dev builds only: F3 previews every sheet in matches, F2 shows hitboxes, feet, ball and ground (`render/debug-overlay.ts`)._

**Done when:** side-by-side with the prototype, a playtester can't tell the gameplay apart.

## Phase 3 — Rollback netcode, offline (`packages/netcode`)

Goal: tune rollback without a server, using a simulated network.

- [x] **P3.1 (M)** Input buffer per player; local input delay (default 2 frames, configurable). _`input-buffer.ts`: inputs by frame, out of order allowed; `confirmedThrough` is the last frame with no gaps before it; `predict` repeats the last confirmed input. Duplicates are accepted, conflicting values keep the first, frames more than 255 past the confirmed one are refused. `createLocalInputBuffer(delayFrames)` plays the first `delayFrames` frames with nothing held and schedules each press `delayFrames` ahead (`NetConfig.inputDelayFrames`, default 2)._
- [x] **P3.2 (M)** Prediction (repeat last confirmed input) + rollback: on late/corrected remote input, restore snapshot at that frame and re-simulate to present. Snapshot ring buffer (e.g. 16 frames). _`rollback.ts`: `createRollbackSim(config, localSide, net)` keeps the local (delayed) and remote input buffers, steps with the remote input predicted, and remembers which remote input each recent frame used. A remote input that differs marks the earliest wrong frame; the next `rollback`/`advance` loads that snapshot and re-simulates to the present, returning every re-simulated frame's events (the presenter de-duplicates). `snapshot-ring.ts`: `NetConfig.snapshotCount` (16) states by frame, stored by reference since `step` never mutates its input. Transport-agnostic: the peer session (P3.4+) feeds it._
- [x] **P3.3 (S)** Max rollback window (8 frames); if exceeded, stall instead of rolling further. _`advance` steps frame F only while F − (remote's last confirmed frame) ≤ `maxRollbackFrames`; otherwise it returns `isStalled` and drops that tick's local input (it applies to no frame). Pending rollbacks still run while stalled. `createRollbackSim` refuses a snapshot ring that can't cover the window._
- [x] **P3.4 (M)** Time sync: exchange frame advantage; the client that is ahead slows down slightly (skip a frame every N) to keep both within ±1 frame. _`peer-session.ts`: `createPeerSession` wraps the rollback sim with a `Transport` (`transport.ts`). Every tick sends one `InputMessage`: all inputs the remote hasn't acked (≤ 64), our ack, present frame, advantage estimate, and tick echo for the round trip (`rttFrames`, counted in ticks, so netcode reads no clock). `time-sync.ts`: each peer averages `localFrame − (remoteFrame + rtt/2)`, both views are averaged, and while more than `syncToleranceFrames` (1) ahead the session skips one tick per `syncSkipIntervalFrames` (20). Tested: a peer that starts 30 ticks early ends within a frame of the other with no stalls; the test fails with skipping off._
- [x] **P3.5 (S)** Desync detection: exchange `hashState` every 30 confirmed frames; on mismatch log both snapshots + input log and end the match gracefully. _`desync.ts` pairs our checkpoints with the remote's (8 kept per side). Once every input before a multiple of `hashIntervalFrames` is confirmed, the session hashes that frame's snapshot; every `InputMessage` carries the newest checkpoint, so a lost message costs nothing. On a mismatch the session stops stepping (`outcome: 'desynced'`), builds `session.desync` (frame, both hashes, our snapshot, both sides' confirmed input logs) and sends its snapshot in a `DesyncMessage` for 30 ticks; the remote's snapshot fills `remoteSnapshot` when it arrives. The caller logs the report and ends the match (P3.6 client). `session.verifiedFrame` is the newest agreed checkpoint._
- [x] **P3.6 (M)** `FakeTransport`: two clients in one tab, configurable latency / jitter / loss / duplication. _`fake-transport.ts`: `createFakeNetwork(conditions, seed)` joins two `Transport`s on a virtual clock (`advance(ms)`): one-way delay, ±jitter (reorders), loss and duplication from a seeded stream, messages copied as JSON. Conditions can change mid-match. In the client, `?fakenet=rtt,jitter,loss%,dup%` (bare `?fakenet` = 150 ms, 5% loss) turns vs-CPU matches into `loop/net-test-match.ts`: two peer sessions in the tab, you on side 0 and the CPU on side 1 playing from its own predicted view; the fake network moves one frame per step. Only a confirmed win ends the match (a predicted one can still be rolled back). A desync logs the report (`console.error`) and returns to the title. The CPU decides from `sim.projectedState()` (the predicted state on the frame its press will apply to): acting on the present, its presses landed 2 frames late and it turned back and forth ~9 times a second instead of ~1._
- [x] **P3.7 (S)** Debug overlay: ping, rollback frames per second, max rollback depth, stalls, frame advantage. _`PeerSession.stats` (`PeerStats`): smoothed ping, frames re-simulated over the last second, deepest rollback, stalled and skipped ticks, agreed frame advantage. In fake-network matches the client shows them bottom-left with the network conditions (`net/net-stats-text.ts` formats, `render/net-overlay.ts` draws plain lines, so `render` never imports netcode); F4 toggles. At `?fakenet=150,10,5`, playing by hand: ping ≈ 166 ms (each way rounds up to whole frames), ~13 rollback frames/s, max depth 5, no stalls, advantage ≈ 0._
- [x] **P3.8 (M)** Tests: run both peers headless through FakeTransport at 0/50/150/250 ms + 5% loss; final hashes must match. _`net-match.ts`: `playNetMatch(config, conditions, networkSeed)` plays CPU vs CPU as two peers (each CPU decides from its own predicted state), lets the network settle, and hashes both peers' states on the last frame both confirmed. `net-match.test.ts` runs it at 0/50/150/250 ms round trip with 5% loss, plus 10% loss with 20% duplication and heavy jitter. `pnpm --filter @zodiac/netcode soak [matches] [rttMs] [loss%]` checks the phase goal: 100 full matches (first to 15) at 150 ms and 5% loss, 0 desyncs, deepest rollback 8, no stalls, ~16 s. Also 0 desyncs at 250 ms / 5% (some stalls: one-way latency is past delay + window) and at 150 ms / 10%._

**Done when:** at 150 ms RTT with 5% loss, play feels responsive and never desyncs over 100 simulated matches. _Desync half met: the `soak` script's 100 matches agree. "Feels responsive" still needs a hand playtest at `?fakenet=150,10,5`._

## Phase 4 — Online server (`apps/server`)

Goal: two strangers on different machines can play.

- [x] **P4.1 (S)** `packages/protocol`: zod schemas for every message, protocol version constant, compact binary input packet (`frame:uint32`, `count:uint8`, `inputs:uint8[]`, `ackFrame:uint32`). _`messages.ts`: `Msg` names, a zod schema and type per message, `clientMessageSchemas`/`serverMessageSchemas`, and `parseClientMessage`/`parseServerMessage`/`parseJoinOptions` returning `Result`s. Room phases, error codes and the roster are listed there too; protocol may only import zod, so a server test checks its roster matches sim's. `input-codec.ts`: the packet also carries what netcode's `InputMessage` needs for time sync and desync checks (sender frame, float32 advantage, tick echo, optional checkpoint). Byte layout is documented in the file: 29 bytes empty, 101 bytes at most (64 inputs, the same limit as netcode). Decoding never throws and rejects wrong lengths, tags, flags and input bits._
- [x] **P4.2 (S)** Colyseus server skeleton: env config validated with zod, pino logging, `/healthz`, graceful shutdown. _Colyseus 0.18 with its own router (no Express). `config.ts` validates `NODE_ENV`, `HOST`, `PORT`, `LOG_LEVEL`, `ALLOWED_ORIGINS`, `SHUTDOWN_DRAIN_MS`; every one has a local default, listed in `apps/server/.env.example`. Allowed origins gate both the socket upgrade (403) and matchmaking CORS; requests without `Origin` (bots, tests) pass. On SIGTERM/SIGINT the server refuses new matchmaking (reconnects still allowed), waits up to `SHUTDOWN_DRAIN_MS` (default 240 s) for rooms to finish, then closes; a second signal exits at once. `/healthz` says `draining` meanwhile and stays 200. `/readyz` waits for the database in Phase 5. `pnpm dev:server` runs it with `node --watch`._
- [x] **P4.3 (M)** `MatchRoom`: 2 seats, lobby → character select → countdown → playing → finished. Server picks the seed and start frame. _`services/match-flow.ts` is the room's state machine without Colyseus types (tested with a fake clock); `rooms/match-room.ts` only maps sessions to seats. Select has a 30 s limit (then the server picks), countdown 3 s, rematch returns to select. A player who leaves before the match sends the other back to the lobby. Clients send `room:ready` after every join or reconnect and get nothing before it: the SDK would drop messages sent while it joins. The seed comes from `crypto.randomInt`._
- [x] **P4.4 (M)** Input relay: forward input packets to the opponent, keep the full authoritative input log per match. Clients send the last ~5 frames per packet (redundancy). _The referee (`services/match-referee.ts`) keeps each seat's log; a packet is relayed byte-for-byte once it's logged. Clients resend all unacknowledged inputs (netcode, up to 64), not a fixed 5._
- [x] **P4.5 (M)** Quick match queue (FIFO, then region/rating later) and private rooms via 6-character codes. _Quick match is `joinOrCreate('match', { mode: 'quick' })`, filtered by mode and sorted oldest-first. A private room's id is its 6-character code (no look-alike characters, from crypto), the room is hidden from quick match and joined with `joinById(code)`._
- [x] **P4.6 (M)** Reconnect: 10 s grace period; on rejoin, server sends input log so the client re-simulates to present. Else forfeit. _A dropped player keeps the seat for 10 s (Colyseus `allowReconnection`); the opponent gets `opponent:status` with the window. On rejoin the server sends `match:resume`: the start info plus both input logs, run-length encoded. The client builds a fresh peer session from them (`createRollbackSim` history), which fast-forwards to just behind the logs, and the opponent calls `remoteRestarted()` so time sync forgets the old ticks. The SDK reconnects on its own. No return in time: the match ends as a forfeit._
- [x] **P4.7 (S)** Server-side validation: when the match ends, re-run `sim` on the input log, compare to client-reported hash, server's result is final. _The referee steps `sim` as soon as both seats' inputs for a frame are logged, rather than all at the end: no event-loop spike on long matches, and the result is ready the moment the last input lands. `match:end` comes from it; client `match:result` reports are compared and logged on mismatch. Tested on sim's three golden replays._
- [x] **P4.8 (S)** Abuse limits: per-connection message rate limit, max packet size, reject inputs too far in the future/past. _Colyseus `maxMessagesPerSecond` 120 (inputs are 60/s); WebSocket frames capped at 4 KB; the decoder refuses packets over 101 bytes before reading them. Packets with gaps, rewritten inputs, more than 64 frames behind their log or more than 30 frames past the room clock are refused; 10 refusals disconnect the player. Per IP: 30 matchmaking calls and 10 private-code lookups a minute._
- [x] **P4.9 (M)** Client net layer: `ColyseusTransport` implementing the same interface as `FakeTransport`; online UI (searching, opponent found, disconnected, rematch). _`net/colyseus-transport.ts` maps netcode messages to the binary packet; `net/online-connection.ts` owns the room, validates every server message with protocol's schemas and exposes one `OnlineView` for the UI. Online menu (quick match, create room, join by code), room screen (select with the server's timer), a banner for searching, opponent away and errors, and an online results screen with rematch. The match is the same rollback session as Phase 3 and reports its result to the referee. `@colyseus/sdk` loads lazily on first use (53 KB gzip chunk; main bundle 115 KB gzip). Server URL from `VITE_SERVER_URL`, defaulting to port 2567 on the page's host. F4 shows net stats online. Checked by hand: two tabs quick-match and play in step._
- [ ] **P4.10 (S)** Deploy to Fly.io `sin`, staging + production apps, deploy from CI on tag. _In progress: `apps/server/Dockerfile` (Node runs the sources; prod deps of server, sim, protocol only), `fly.staging.toml` (one machine, rooms are in memory; bluegreen deploys, the old machine drains up to 240 s). Staging (`zodiac-volley-staging`) deploys after every green push to main, with the client on the Pages branch `staging`. `ALLOWED_ORIGINS` takes `https://*.host` for Pages previews. Staging is up and a browser match ran on it. Production moved to the dalang.io VPS (ANDY-16): `apps/server/deploy/` (systemd unit, nginx location, `deploy.sh` with its own Node 26), served at `andydarmawan.com/zodiac`; deployed by hand, and a quick match between two clients ran on it. A `v*` tag deploys only the client. `v0.4.0` is live. Smoother opponent on that connection (ping ~50 ms, spikes to 150+): the input delay is chosen per match from the ping (`inputDelayForPing`, 2–4 frames from the 75th percentile of the pings taken in the room), and `loop/correction-smoother.ts` slides the remote player over rollback corrections instead of snapping them (drawing only). At 80 ± 40 ms in the fake network, the frames where the opponent visibly jerks went from 292 to 56 in two minutes (a perfect network: 27, from dives). Moved again to its own VPS with a public IP (Sumopod, Tencent Jakarta) at `game.andydarmawan.com`, DNS only: 12 ms instead of 46 ms from Jakarta, without the Cloudflare/dalang spikes; nginx site with a Let's Encrypt certificate, set up by `deploy.sh`. Left: the two-network test below._

**Done when:** two players on separate networks finish 10 matches in a row with no desync, and a pulled cable during a match reconnects or forfeits cleanly.

## Phase 5 — Accounts, ranked, history

- [ ] **P5.1 (M)** Supabase project, migrations in `supabase/`: `profiles`, `matches`, `match_players`, `ratings`. RLS on every table.
- [ ] **P5.2 (M)** Auth in client: guest (anonymous sign-in), then Google/Discord. Guest can upgrade without losing data.
- [ ] **P5.3 (S)** Server verifies Supabase JWT on room join; never trusts a client-sent user id.
- [ ] **P5.4 (M)** Persist results from the server only (service role key server-side). Store input log (compressed) for replays and dispute checks.
- [ ] **P5.5 (M)** Glicko-2 rating; ranked queue matches by rating window that widens over wait time.
- [ ] **P5.6 (M)** Profile page: rating, win/loss, per-animal stats, recent matches. Replay viewer from stored input logs.

## Phase 6 — Production hardening

- [ ] **P6.1 (S)** Sentry on client and server with release tags + source maps.
- [ ] **P6.2 (S)** Metrics: active rooms, queue time, desync rate, average rollback depth, disconnect rate.
- [ ] **P6.3 (M)** Load test: bot clients (headless sim + AI) running 500 concurrent matches against staging.
- [ ] **P6.4 (S)** Security pass: secrets only in Fly/Cloudflare env, dependency audit in CI, CORS + origin checks.
- [ ] **P6.5 (S)** Privacy policy, terms, account deletion flow.

## Phase 7 — Content and art

Art for the first four animals and the asset pipeline live in **Phase A**; this phase is the rest of the roster and content.

- [ ] **P7.1 (L, per wave)** Remaining 8 animals in waves of 2–4: skill module + data + art (using the Phase A pipeline) + AI skill heuristic + tests. Order suggestion: Tiger, Horse (simple) → Goat, Dog → Rooster, Monkey, Rat → Pig (depends on all others). _Wave 1 (Rat, Horse, Goat), art first: scripted art in `tools/aseprite/art/{rat,horse,goat}.lua` and exported sheets. They are `artOnly` in `characters.json` (Sprite Lab only, not in the sim roster or selectable) until their skills land: Horse blazing dash, Rat decoy split, Goat mountain. The asset lint skips the size check for `artOnly` animals and fails if a roster animal keeps the flag; `ART_ONLY_SIZES` in the client manifest gives the Sprite Lab their hitbox. **Horse** is playable: Blazing Dash (`skills/blazing-dash.ts`) plans a straight-line dash to the predicted meeting point (`planDash`), stored as a `blazingDash` effect with two new effect hooks, `ownerMotion` (moves the owner instead of their legs) and `letsOwnerSpikeFromGround` (the combo). The shared "ball on my side" rule is `ballOnOwnSide` in `skills/conditions.ts`; `skillConditionMet` greys a charged HUD ring. CPU dashes for high falling balls it would meet within 200 px of the net. Protocol version 2 (new character id). The select screens' card row (`CardRow.svelte`) scales down once the roster outgrows the stage; past ~6 animals the select screen needs a new layout. **Rat** is playable: Decoy Split (`skills/decoy-split.ts`) arms a `decoyArmed` effect; when the ball next crosses the net away from the Rat, it splits and the fake is a `decoyBall` effect (a full ball state, so it's rolled back and hashed). Ball flight and touch checks moved to `systems/ball-physics.ts` so both balls fly the same. The real one is picked with the match RNG; the renderer draws the fake with the real ball's spin and trail; the CPU guesses which to chase. Protocol version 3. **Goat** is playable, which completes wave 1: Mountain (`skills/mountain.ts`) is a `mountain` effect with a new `ownerFloorRise` hook. The sim now has a per-side floor: `floorYOf` / `floorYAt` / `netTopYOf` in `systems/court.ts` replace `GROUND_Y` / `NET_TOP_Y` for players (standing ones ride the floor, airborne ones land on it), ball landing and scoring, the net and the Horse's dash plan. The floor and net top rise 45 px (30% of the net) over 18 frames, hold for 5 s from the start of the rise, then sink over 18 frames, and end with the rally. The CPU raises it while the ball is on the opponent's side. The court draws a sandstone plateau and extends the net pole; shadows and dust follow the floor. Protocol version 4. Early CPU matches (one each) had the Goat winning 15–5 against Horse and Rat, so it needs a balance pass (P7.3)._
- [ ] **P7.2 (M)** Great Race arcade mode, Jade Emperor boss.
- [ ] **P7.3 (S)** Balance tooling: AI-vs-AI batch runner reporting win rates per matchup.
- [x] **P7.4 (S)** Moon Leap rework. _The Rabbit's skill was a single floaty super jump; CPU matches showed it cost the Rabbit about 2.5 points a match, because height didn't change the spike. It is now an 8 s buff, usable on the ground or in the air: jumps take off ×1.2 at normal gravity, and spikes are ×1.25 faster with 4 px/frame more drop plus up to 8 more the higher above the net they're hit (0.06 per px). The buff counts down only in live play and carries over to the next rally (`keepsBetweenRallies`); the 18 s cooldown waits for it to end. Effect hooks `holdsOwnerCooldown`, `keepsBetweenRallies`, `ownerJumpScale` and `spikeBoost` replace the owner-gravity and ends-on-landing hooks. The CPU casts it when a higher jump would meet the ball and plans its jumps with the buffed height. A double jump with a sideways hop was tried and dropped. CPU matches (600 each way): the skill is worth −0.1 ± 0.6 points, no longer negative; CPU receivers return steep spikes as well as flat ones, so a hand playtest is due. Moon sparkles and a bigger shake on heavy spikes._

## Phase 8 — Beta and launch

- [ ] **P8.1** Closed beta (friends, Discord), collect desync reports and feel feedback.
- [ ] **P8.2** Tune input delay / rollback window per measured RTT.
- [ ] **P8.3** Public launch. Afterwards: mobile (Capacitor, touch controls), desktop (Tauri), more regions.

---

## Milestones

| Milestone            | Phases | Outcome                                                 |
| -------------------- | ------ | ------------------------------------------------------- |
| MA — Art pipeline    | A      | 4 launch animals in final art, checked against hitboxes |
| M1 — Clean core      | 0–1    | Deterministic sim with replay tests                     |
| M2 — Local parity    | 2      | New client matches prototype                            |
| M3 — Netcode proven  | 3      | Rollback feels good on a fake bad network               |
| M4 — Playable online | 4      | Strangers can play                                      |
| M5 — Ranked          | 5–6    | Accounts, ratings, monitoring                           |
| M6 — Full roster     | 7      | 12 animals, arcade mode                                 |

## Risks

| Risk                                                       | Mitigation                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Desyncs from floating-point or hidden state                | Banned-API lint, all state in `SimState`, hash checks in CI and live                          |
| Rollback feels bad at high ping                            | Adaptive input delay, region expansion, test at 250 ms early                                  |
| Skills that teleport/freeze cause jarring rollbacks        | Wind-ups (already in design) give prediction time; tune per skill                             |
| Scope creep (12 animals × art)                             | Ship online with 4 animals first; add animals in waves                                        |
| Art doesn't match hitboxes or is redrawn when stats change | Hitbox guide layer in the template, Sprite Lab overlay, size stat fixed before final art (A1) |
| Cheating                                                   | Server re-simulates every ranked match; client hashes are advisory                            |

## Definition of done (every task)

- Code follows [`docs/guidelines/`](guidelines/).
- Tests added/updated; CI green.
- No new lint warnings or `any`.
- Docs updated if behavior, protocol or data schema changed.
- Reviewed in a PR (squash merge, conventional commit title).
