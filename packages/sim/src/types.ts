import type { InputFrame } from './input.ts';

// Everything here must stay plain data: numbers, strings, booleans, null, arrays and object
// types (no classes, Map, Set, functions or Date). `types.test.ts` enforces it, because rollback
// clones and hashes this state every frame. Units: world px (800×500, y grows downward), px per
// frame for velocities, frames for durations.

/** 0 = left court, 1 = right court. */
export type Side = 0 | 1;

/** Horizontal direction: -1 = toward x = 0, 1 = toward x = 800. */
export type Direction = -1 | 1;

/** One value per side, indexed by `Side`. */
export type PerSide<T> = readonly [T, T];

/** Playable animals. The roster data table (P1.6) will own this list. */
export type CharacterId = 'ox' | 'snake' | 'rabbit' | 'dragon';

/** Fixed for the whole match; agreed by both clients before frame 0. */
export type MatchConfig = {
  /** uint32 seed for the match RNG. Picked by the server online. */
  readonly seed: number;
  readonly characters: PerSide<CharacterId>;
  /** Points needed to win. */
  readonly winScore: number;
};

export type DiveState = {
  framesLeft: number;
  dir: Direction;
};

/**
 * One animal. Speed, power, hitbox radius and jump strength are not stored: they come from the
 * character table by `character`, so cloning and hashing stay cheap.
 */
export type PlayerState = {
  readonly side: Side;
  readonly character: CharacterId;
  /** Feet position. */
  x: number;
  y: number;
  vy: number;
  isAirborne: boolean;
  /** Frames left in the spike window after pressing hit in the air; 0 = not spiking. */
  spikeFrames: number;
  dive: DiveState | null;
  /** Frames before this player can touch the ball again. */
  hitCooldownFrames: number;
  /** Frames until the skill is ready; 0 = ready. Ticks only during live play. */
  skillCooldownFrames: number;
  /** Wind-up frames left before the skill fires; 0 = not casting. */
  castFrames: number;
  /** Petrified by Stone Gaze for this many frames; 0 = free. */
  stoneFrames: number;
  /** In a Moon Leap: lower gravity until landing. */
  isMoonLeaping: boolean;
  /** Last frame's held buttons, for deriving "just pressed" (P1.5). */
  prevInput: InputFrame;
};

export type BallState = {
  /** Centre. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Last touched by a spike and not yet slowed by a wall, net or ground. Drives the trail. */
  isPowered: boolean;
};

export type NetState = {
  /** Centre line of the net. 400 unless a skill moves it. */
  x: number;
};

/**
 * Skill effects that outlive the cast, as a tagged union so a new skill adds a variant instead
 * of a field (docs/guidelines/simulation.md → Skills). Kept in cast order.
 */
export type ActiveEffect =
  | {
      kind: 'plow';
      readonly owner: Side;
      framesLeft: number;
      /** Where the net slides to. */
      readonly targetX: number;
      /** Net slide speed, px per frame. */
      readonly slideSpeed: number;
    }
  | {
      kind: 'wind';
      readonly owner: Side;
      framesLeft: number;
      /** Blows toward the opponent. */
      readonly dir: Direction;
      /** Added to the ball's vx every frame, px per frame². */
      readonly accel: number;
    };

/** Match flow. Menus, character select and pause live in the client, not the sim. */
export type MatchPhase =
  | { kind: 'serve'; framesLeft: number }
  | { kind: 'play' }
  | { kind: 'point'; framesLeft: number; readonly scorer: Side }
  | { kind: 'over'; readonly winner: Side };

/** Match RNG state: one uint32 (mulberry32, see `rng.ts`). */
export type RngState = number;

/** Everything that affects the future of a match. Same state + same inputs = same next state. */
export type SimState = {
  readonly config: MatchConfig;
  /** Frames since the match started (60 per second). The sim's only clock. */
  frame: number;
  phase: MatchPhase;
  players: [PlayerState, PlayerState];
  ball: BallState;
  net: NetState;
  effects: ActiveEffect[];
  score: [number, number];
  /** Who serves the current or next rally: the last scorer. */
  servingSide: Side;
  rng: RngState;
};

/** The two players' inputs for one frame, indexed by `Side`. */
export type FrameInputs = PerSide<InputFrame>;
