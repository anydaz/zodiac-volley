# Simulation Guidelines (`packages/sim`, `packages/netcode`)

The simulation is shared by the browser client and the Node server, and rollback netcode
re-runs it many times per second. If two machines ever compute a different state from the
same inputs, the match desyncs. Every rule here exists to prevent that.

## The contract

```ts
step(state: SimState, inputs: readonly [InputFrame, InputFrame]): StepResult
// StepResult = { state: SimState; events: SimEvent[] }
```

- **Pure**: same `state` + same `inputs` → same result, on every browser and on Node.
- **Complete**: `SimState` contains _everything_ that affects the future — positions, timers,
  cooldowns, RNG state, previous inputs, phase, score. Nothing lives in module-level variables.
- **Serializable**: plain objects, arrays and numbers only. No classes, `Map`, `Set`, functions, `Date`.
- **Cheap to clone**: rollback clones state every frame. Keep it small and flat.

Mutating a freshly cloned state inside `step` is fine for performance; never mutate the
input argument the caller still holds.

## Determinism rules (lint-enforced)

| Forbidden                                         | Use instead                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| `Math.random()`                                   | `rng.next(state)` — seeded PRNG stored in `state.rng`            |
| `Date`, `performance.now()`, timers               | `state.frame` (integer frame counter)                            |
| `Math.sin/cos/tan/atan2/exp/log/pow/hypot`        | `Math.sqrt`, `+ - * /`, lookup tables in `math.ts`               |
| Iterating object keys for logic                   | Arrays with fixed order                                          |
| `Array.prototype.sort` without a total comparator | Explicit comparator that never returns 0 for different items     |
| Reading input devices, DOM, `window`, Node APIs   | Data passed in through `InputFrame` and `MatchConfig`            |
| Seconds or milliseconds                           | Frames (60 per second). Convert in data tables: `secToFrames(4)` |

`+ - * /` and `Math.sqrt` are IEEE-754 exact and identical everywhere; transcendental functions
are not guaranteed to be. Visual-only code (particles, shake, bobbing) is **not** in the sim and
may use anything.

## Inputs

- `InputFrame` is a bitfield of **held** buttons: `LEFT | RIGHT | UP | DOWN | HIT | SKILL`.
- "Just pressed" is computed inside the sim from `state.players[i].prevInput`. Clients never
  send edge events — that would break when inputs are predicted or replayed.
- The sim never knows whether a player is human, CPU or remote.

## Structure

```
packages/sim/src/
├─ index.ts              public API: createMatch, step, cloneState, hashState, types
├─ types.ts              SimState, PlayerState, BallState, InputFrame, SimEvent
├─ constants.ts          world size, gravity, net, ball radius…
├─ math.ts               deterministic helpers (len, clamp, sign, lookup tables)
├─ rng.ts                seeded PRNG (pure: takes and returns state)
├─ step.ts               orchestrates one frame in a fixed order
├─ systems/              player.ts, ball.ts, net.ts, scoring.ts, phase.ts
├─ characters/
│  ├─ stats.ts           stat → physics formulas (STAT table from the prototype)
│  └─ roster.ts          readonly data table of all characters
├─ skills/
│  ├─ registry.ts        id → SkillModule
│  ├─ plow.ts, gaze.ts, moon-leap.ts, storm-wind.ts …
└─ ai/                   CPU opponent: (state, side, aiRng) → InputFrame
```

### Fixed system order

`step` runs the same systems in the same order every frame and that order is documented in
`step.ts`. Changing the order is a gameplay change and needs a test.

### Skills

Each skill is a module implementing one interface; adding an animal never edits `step.ts`.

```ts
export type SkillModule<P> = {
  id: SkillId;
  activate(ctx: SkillCtx, params: P): void; // after wind-up completes
  tick?(ctx: SkillCtx, params: P): void; // every frame while active
  onBallStep?(ctx: SkillCtx, params: P): void; // modify ball after physics
  canActivate?(ctx: SkillCtx, params: P): boolean; // extra conditions beyond cooldown
};
```

- Skill numbers (cooldown, duration, strength) come from `roster.ts`, never hard-coded in the module.
- Active effects are stored in state as a tagged union (`{ kind: 'wind', dir, framesLeft }`), not as ad-hoc fields on players.

## Events

- `step` returns `SimEvent[]` (e.g. `{ type: 'spike', frame, side }`). The sim never plays sound or spawns particles.
- Each event carries `frame` so the presentation layer can de-duplicate after rollbacks.

## Netcode package rules

- `packages/netcode` depends only on `sim`. It knows nothing about WebSocket, Colyseus or the DOM.
- Network access goes through a `Transport` interface; `FakeTransport` (tests) and the real
  transport (client) both implement it.
- Snapshots live in a fixed-size ring buffer; no unbounded growth.
- All tunables (input delay, max rollback, snapshot count, hash interval) in one `NetConfig` object.

## Tests that must exist

- Unit tests for each system and each skill.
- **Golden replays**: checked-in input logs (`fixtures/*.replay.json`) with expected final hash,
  plus CPU-vs-CPU match hashes (`fixtures/cpu-matches.json`, also checked in a real browser by
  `apps/client/e2e/sim-determinism.spec.ts`). If a gameplay change intentionally alters them,
  regenerate them in the same PR (`pnpm --filter @zodiac/sim fixtures:record`) and say so.
- **Fuzz determinism**: N random-input matches run twice → identical hashes.
- **Clone safety**: `step(clone(s))` never mutates `s`.
- Netcode: two peers via `FakeTransport` under latency/loss end with identical hashes.

## Performance budget

- `step` < 0.1 ms on a mid-range phone (rollback may run it 8+ times per rendered frame).
- No allocations in hot loops beyond the state clone; reuse scratch arrays.
