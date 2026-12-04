# Frontend Guidelines (`apps/client`)

Stack: Vite · TypeScript · PixiJS v8 (game rendering) · Svelte 5 (menus and account screens) ·
Web Audio / Howler · Playwright.

## Layers

```
apps/client/src/
├─ main.ts               bootstraps app, wires modules together (the only place that knows everything)
├─ loop/                 fixed-timestep game loop (60 Hz update, rAF render)
├─ input/                keyboard / gamepad / touch → InputFrame; bindings
├─ net/                  ColyseusTransport (implements netcode Transport), session, matchmaking API
├─ render/               Pixi: scene, sprites, HUD, VFX, camera shake
├─ audio/                sound bank, music, volume
├─ ui/                   Svelte screens and components
├─ state/                app-level stores (screen, settings, session) — NOT gameplay state
├─ assets/               manifest + loaders (sprite sheets, sounds, fonts)
└─ lib/                  small shared helpers (format, storage, logger)
```

Allowed imports:

| Layer    | May import                                       |
| -------- | ------------------------------------------------ |
| `render` | `sim` (types + read-only state), `assets`, `lib` |
| `audio`  | `sim` (event types), `assets`, `lib`             |
| `input`  | `sim` (InputFrame), `state` (bindings), `lib`    |
| `net`    | `netcode`, `protocol`, `lib`                     |
| `ui`     | `state`, `net` (via stores/actions), `lib`       |
| `loop`   | `sim`, `netcode`, `input`, `render`, `audio`     |

`render` and `ui` never import each other. `ui` never touches Pixi; `render` never touches the DOM outside its canvas.

## Golden rules

1. **Rendering is read-only.** Render code receives `SimState` and draws it. It never mutates it
   and never decides gameplay ("is the ball in?" belongs to the sim).
2. **Gameplay state lives only in the sim.** Svelte stores hold app state (current screen,
   settings, user) — never ball positions or scores of an ongoing match except as display copies.
3. **Presentation reacts to `SimEvent`s.** Sounds, particles and shake are triggered by events,
   de-duplicated by `(frame, type, side)` so rollbacks don't replay them twice.
4. **Visual-only randomness is fine** (`Math.random` for particle spread) — but it lives in `render`/`audio`, never in `sim`.
5. **No global mutable singletons.** Create modules in `main.ts` and pass dependencies in.

## Game loop

- Update at a fixed 60 Hz with an accumulator; render on every `requestAnimationFrame`.
- Clamp accumulated time (≤ 100 ms) so a background tab doesn't fast-forward the game.
- Offline: loop calls `sim.step` directly. Online: loop calls the netcode session, which calls `sim.step`.
- Pause on `visibilitychange` offline; online, keep sending inputs (or idle input) and show a warning.

## Rendering (Pixi)

- One `Application`, one stage. Scene graph built once per match; per frame, update positions/visibility only.
- **No object creation per frame.** Pool particles, popups and trail sprites.
- Logical resolution is 800×500; scale the stage to fit, letterbox, respect `devicePixelRatio` (cap at 2).
- Each visual entity is a small class/function pair: `createPlayerView(char) → { update(state), destroy() }`.
- Character visuals come from the asset manifest by character id; no character-specific `if`s in shared render code.
- Z-order defined in one place (`render/layers.ts`).
- Destroy Pixi objects and textures when leaving a match; check for leaks with the Pixi devtools.

## Assets

- All assets registered in `assets/manifest.ts` with typed keys; never load by string path inline.
- Sprite sheets are Aseprite exports (PNG + JSON, tags = animation names). Animation names are a
  shared enum: `idle | run | jump | spike | dive-forward | dive-back | win | lose | skill`.
- Load per screen in bundles (title bundle, match bundle) with a progress indicator.
- Compress images (PNG via oxipng, or WebP); keep audio short and in `.ogg` + `.m4a` fallback.

## Input

- Map physical keys to actions in `input/bindings.ts`; game code only sees `InputFrame`.
- Bindings are user-editable and persisted (`localStorage`, versioned key).
- Support keyboard + Gamepad API from day one; touch controls behind a feature flag until mobile phase.
- Use `KeyboardEvent.code` (layout-independent), `preventDefault` only for keys the game uses.
- Clear held keys on `blur`.

## Svelte UI

- One component per file, `PascalCase.svelte`. Screens in `ui/screens/`, reusable pieces in `ui/components/`.
- Screen routing is a single store with a discriminated union (`{ name: 'select', mode } | { name: 'match', ... }`) — no ad-hoc booleans.
- Components are dumb by default: props in, events out. Side effects (network, storage) live in `state/` actions.
- UI overlays the canvas; the canvas is never re-created when screens change.
- Every interactive element works with keyboard and gamepad focus; visible focus styles; text meets WCAG AA contrast.
- All user-facing strings in `ui/strings.ts` (ready for translation later).

## Networking (client side)

- `net/` implements the netcode `Transport` interface; it does not run game logic.
- Validate every incoming message with the `protocol` zod schemas; drop and log invalid ones.
- Never trust local time for gameplay; display ping and connection quality from netcode stats.
- Handle every connection state in the UI: connecting, searching, found, playing, reconnecting, opponent left, error.

## Styling

- CSS custom properties for the palette and spacing in one `theme.css`; no hard-coded colors in components.
- All UI text is in the pixel font (`Zodiac Pixel`, built from the HUD font). Sizes are only
  `--text-1/2/3` (1, 2, 3 stage px per font px) or `Headline`'s whole-number `scale`, so pixels stay
  even. Outline text with `text-shadow: var(--outline-pixel)`, not `-webkit-text-stroke`. Animate
  text in whole font px (stepped), never rotate or scale it.
- Boxes are pixel frames, not CSS borders, radii or shadows: `border: 0 solid transparent;
border-image: var(--frame-…)`. The stage sets `image-rendering: pixelated`.
- Svelte scoped styles; no global CSS beyond reset + theme.

## Performance budgets

| Metric                        | Budget                       |
| ----------------------------- | ---------------------------- |
| Initial JS (gzip)             | < 300 KB                     |
| Time to title screen on 4G    | < 3 s                        |
| Frame time (incl. rollback)   | < 8 ms on a mid-range laptop |
| Memory growth over 10 matches | ~0 (no leaks)                |

## Testing

- Unit tests (Vitest) for input mapping, event de-duplication, stores and helpers.
- Rendering is checked by Playwright smoke tests + screenshots of key screens, not by unit tests.
- Expose a debug handle (like the prototype's `window.__zv`) **only in dev builds** for e2e tests.

## Don'ts

- Don't put physics, scoring or skill logic in the client.
- Don't call `fetch`/Colyseus from components directly.
- Don't use `setTimeout`/`setInterval` for gameplay timing.
- Don't import from `apps/server`.
