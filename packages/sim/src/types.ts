import type { CharacterId } from './characters/roster.ts';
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
      /** Ox: the net slides toward the owner, shrinking their court. */
      kind: 'plow';
      readonly owner: Side;
      framesLeft: number;
      /** Where the net slides to. */
      readonly targetX: number;
      /** Net slide speed, px per frame. */
      readonly slideSpeed: number;
    }
  | {
      /** Dragon: a gale pushes the ball toward the opponent. */
      kind: 'stormWind';
      readonly owner: Side;
      framesLeft: number;
      readonly dir: Direction;
      /** Added to the ball's vx every live frame, px per frame². */
      readonly accel: number;
    }
  | {
      /** Rabbit: a buff with higher jumps and steeper spikes. Holds the owner's cooldown. */
      kind: 'moonLeap';
      readonly owner: Side;
      framesLeft: number;
      readonly jumpScale: number;
      readonly spikeSpeedScale: number;
      readonly spikeDropBoost: number;
      readonly slamFromAboveNetPx: number;
      readonly slamDropPerPx: number;
      readonly slamMaxDrop: number;
    }
  | {
      /**
       * Horse: a show-jumping fence standing in the middle of the opponent's half, on their
       * floor. Solid for the opponent's players (they must jump it) and for the ball. Counts down
       * in live play.
       */
      kind: 'showFence';
      readonly owner: Side;
      framesLeft: number;
      /** Height of the top pole above the floor, px. */
      readonly heightPx: number;
      /** Half the fence's width, stand to stand, px. */
      readonly halfWidthPx: number;
    }
  | {
      /**
       * Rat: armed. The next time the ball crosses the net away from the Rat it splits in two.
       * Used up if the rally ends first.
       */
      kind: 'decoyArmed';
      readonly owner: Side;
      readonly spreadVxScale: number;
      readonly spreadVy: number;
    }
  | {
      /**
       * Goat: the owner's whole side is a raised floor, and the net top rises with it. The height
       * ramps up over `rampFrames`, holds, then ramps back down over the last `rampFrames`.
       */
      kind: 'mountain';
      readonly owner: Side;
      framesLeft: number;
      /** `framesLeft` when it was cast: the rise is timed from it. */
      readonly totalFrames: number;
      readonly rampFrames: number;
      /** Full rise of the floor and net, px. */
      readonly heightPx: number;
    }
  | ({
      /**
       * Rooster: on (or getting on or off) the net post. It flaps up along a fixed path, stands
       * on the net top for its duration (live play only), then hops down to its own side.
       */
      kind: 'perch';
      readonly owner: Side;
      /** Frames left in this stage; while perched, live-play frames left on the post. */
      framesLeft: number;
    } & PerchStage)
  | {
      /**
       * Tiger: the roar's shockwave rolling along the ground at `x`, toward the opponent's wall.
       * The first time it passes the opponent on the ground, they panic.
       */
      kind: 'roarWave';
      readonly owner: Side;
      /** The wave front, px. */
      x: number;
      readonly dir: Direction;
      /** px per live frame. */
      readonly speedPx: number;
      /** Set once it has panicked the opponent: it hits at most once. */
      hasHit: boolean;
      readonly panicFrames: number;
      readonly panicRunScale: number;
    }
  | {
      /**
       * Tiger: the owner's opponent is panicked by the roar. Their left and right are swapped
       * and they run at `runScale` of their speed. Counts down in live play.
       */
      kind: 'roarPanic';
      readonly owner: Side;
      framesLeft: number;
      readonly runScale: number;
    }
  | {
      /**
       * Monkey: its Hair Clone tower. The clones stand on the Monkey's head, one on another
       * (`clones[0]` lowest, the last one on top; `body.side` is the owner). Their touches are
       * the Monkey's. Counts down in live play.
       */
      kind: 'hairCloneTower';
      readonly owner: Side;
      framesLeft: number;
      /** Frames left of the clones rising into place; nobody in the tower touches the ball. */
      riseFramesLeft: number;
      readonly clones: readonly PlayerState[];
    }
  | {
      /**
       * Pig: mud covers the owner's opponent's half. Once they stand in it they run slower, jump
       * only a tiny hop (no spike) and dive a short belly-slide. Counts down in live play.
       */
      kind: 'mudBath';
      readonly owner: Side;
      framesLeft: number;
      /** Set once the opponent has stood in it: a player in the air when it lands isn't muddy yet. */
      hasLandedIn: boolean;
      readonly runScale: number;
      /** Multiplies the jump take-off speed: the square root of the hop's height share. */
      readonly hopVelocityScale: number;
      readonly slideScale: number;
    }
  | ({
      /**
       * Dog: Fetch!, armed (its next touch on its side is a catch) or carrying the ball in its
       * mouth. Ends with the rally.
       */
      kind: 'fetch';
      readonly owner: Side;
    } & FetchStage)
  | ({
      /**
       * Rat: the fake ball of a split, a ball like `SimState.ball` that can't score. It pops when
       * a player touches it, when it lands, or when the real ball is touched or lands.
       */
      kind: 'decoyBall';
      readonly owner: Side;
    } & BallState);

/** Where a Rooster's perch is: each stage of the move carries what its path needs. */
export type PerchStage =
  | {
      /** Flapping up from (fromX, fromY) onto the net top. Untouchable. */
      readonly stage: 'flap';
      readonly fromX: number;
      readonly fromY: number;
    }
  | { readonly stage: 'perched' }
  | {
      /** Hopping down from (fromX, fromY) to `toX` on its own floor. Input is ignored. */
      readonly stage: 'hop';
      readonly fromX: number;
      readonly fromY: number;
      readonly toX: number;
    };

/** Where a Dog's Fetch! is: waiting for the ball, or carrying it with `framesLeft` live frames. */
export type FetchStage =
  { readonly stage: 'armed' } | { readonly stage: 'carry'; framesLeft: number };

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
