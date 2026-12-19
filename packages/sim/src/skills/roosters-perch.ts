import { CHARACTERS } from '../characters/roster.ts';
import { physicsOf } from '../characters/stats.ts';
import { PLAYER_GRAVITY, SPIKE_WINDOW_FRAMES } from '../constants.ts';
import type { Emit } from '../events.ts';
import { clamp } from '../math.ts';
import { feetRangeX, floorYOf, netPostTopYOf } from '../systems/court.ts';
import type { Intent } from '../systems/intent.ts';
import { secToFrames } from '../time.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';
import type { SpecOf } from './skill-spec.ts';

type Perch = EffectOf<'perch'>;

/** The perch `side` is on, if any. */
export function perchOf(state: SimState, side: Side): Perch | undefined {
  return state.effects.find((e): e is Perch => e.kind === 'perch' && e.owner === side);
}

/** True while `side`'s Rooster stands on (or jumps from) the net post. */
export function isPerched(state: SimState, side: Side): boolean {
  return perchOf(state, side)?.stage === 'perched';
}

// From the roster, not `skillOf`: activation.ts imports the registry, which imports this module.
function perchSpecOf(p: PlayerState): SpecOf<'roostersPerch'> {
  const spec = CHARACTERS[p.character].skill;
  if (spec.id !== 'roostersPerch') throw new Error(`${p.character} can't perch`);
  return spec;
}

/**
 * y of the top of a Rooster's nest on the net post: where it stands while perched. It rides the
 * net when an Ox's Plow moves it or a Goat's Mountain lifts it.
 */
export function nestTopYOf(state: SimState, spec: SpecOf<'roostersPerch'>): number {
  return netPostTopYOf(state) - spec.nestHeightPx;
}

/** Replaces `side`'s perch with the next stage (or ends it with `null`). */
function setPerch(state: SimState, side: Side, next: Perch | null): void {
  state.effects = state.effects.filter((e) => !(e.kind === 'perch' && e.owner === side));
  if (next) state.effects.push(next);
}

/**
 * Point `t` (0..1) along an arc from (x0, y0) to (x1, y1) that bulges `arcPx` above the
 * straight line at its middle.
 */
function arcPoint(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  arcPx: number,
  t: number,
): { x: number; y: number } {
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t - arcPx * 4 * t * (1 - t) };
}

/**
 * Rooster: flaps up onto a nest on the net post (untouchable on the way), stands on it for
 * `durationSec` of live play, then hops down to its own side. While it stands there the nest
 * is part of the net: the net is `nestHeightPx` taller for the ball and players. On the post left and right do
 * nothing and the jump lands back on the post; it can bump and spike the ball on either side.
 * Only from the floor. The cooldown starts once the perch ends.
 */
export const roostersPerchSkill: SkillModule<'roostersPerch'> = {
  id: 'roostersPerch',
  canActivate: ({ state, self }) => !self.isAirborne && perchOf(state, self.side) === undefined,
  fire({ state, self }, spec) {
    self.dive = null;
    self.spikeFrames = 0;
    setPerch(state, self.side, {
      kind: 'perch',
      owner: self.side,
      framesLeft: spec.flapFrames,
      stage: 'flap',
      fromX: self.x,
      fromY: self.y,
    });
  },
};

export const perchEffect: EffectModule<'perch'> = {
  kind: 'perch',
  // Each stage runs its own clock (`updatePercher`); the perch ends with the rally.
  countdown: 'never',
  holdsOwnerCooldown: true,
  ignoresOwnerTouches: (effect) => effect.stage === 'flap',
  // The nest is up from landing on it until the hop down starts.
  netRise: (effect, owner) => (effect.stage === 'perched' ? perchSpecOf(owner).nestHeightPx : 0),
};

/**
 * One frame for a Rooster on its perch (flap up, on the post, hop down), instead of its own
 * legs. Timers and the skill press were already handled. Returns false if `side` isn't perched.
 */
export function updatePercher(state: SimState, side: Side, act: Intent, emit: Emit): boolean {
  const perch = perchOf(state, side);
  if (!perch) return false;
  const p = state.players[side];
  const spec = perchSpecOf(p);
  p.dive = null;

  switch (perch.stage) {
    case 'flap': {
      // A statue hangs where it is; the flap goes on once it thaws.
      if (p.stoneFrames > 0) return true;
      perch.framesLeft -= 1;
      const t = 1 - perch.framesLeft / spec.flapFrames;
      const top = nestTopYOf(state, spec);
      const at = arcPoint(perch.fromX, perch.fromY, state.net.x, top, spec.flapArcPx, t);
      p.x = at.x;
      p.y = at.y;
      p.vy = 0;
      p.isAirborne = true;
      if (perch.framesLeft <= 0) {
        p.x = state.net.x;
        p.y = top;
        p.isAirborne = false;
        const framesLeft = secToFrames(spec.durationSec);
        setPerch(state, side, { kind: 'perch', owner: side, framesLeft, stage: 'perched' });
      }
      return true;
    }
    case 'perched':
      stepOnPost(state, p, nestTopYOf(state, spec), act, emit);
      if (state.phase.kind === 'play' && perch.framesLeft > 0) perch.framesLeft -= 1;
      // Time's up: hop down, unless petrified (then as soon as it thaws).
      if (perch.framesLeft <= 0 && p.stoneFrames === 0) {
        const range = feetRangeX(state, p);
        const awayFromNet = side === 0 ? -1 : 1;
        const toX = clamp(state.net.x + awayFromNet * spec.hopDistancePx, range.min, range.max);
        p.spikeFrames = 0;
        setPerch(state, side, {
          kind: 'perch',
          owner: side,
          framesLeft: spec.hopFrames,
          stage: 'hop',
          fromX: p.x,
          fromY: p.y,
          toX,
        });
      }
      return true;
    case 'hop': {
      if (p.stoneFrames > 0) return true;
      perch.framesLeft -= 1;
      const t = 1 - perch.framesLeft / spec.hopFrames;
      const floorY = floorYOf(state, side);
      const at = arcPoint(perch.fromX, perch.fromY, perch.toX, floorY, spec.hopArcPx, t);
      p.x = at.x;
      p.y = at.y;
      p.vy = 0;
      p.isAirborne = true;
      if (perch.framesLeft <= 0) {
        p.y = floorY;
        p.isAirborne = false;
        setPerch(state, side, null);
      }
      return true;
    }
  }
}

/**
 * On the post: x follows the net, the jump is the normal one and lands back on the nest (its
 * top at `top`), and hit arms a spike whether it stands or jumps.
 */
function stepOnPost(state: SimState, p: PlayerState, top: number, act: Intent, emit: Emit): void {
  p.x = state.net.x;
  if (!p.isAirborne) {
    p.y = top;
    if (act.up) {
      p.vy = physicsOf(p.character).jumpVelocity;
      p.isAirborne = true;
      emit({ type: 'jump', side: p.side });
    }
  }
  // Hit arms a spike on the post, standing or in the air.
  if (act.hitPressed && p.spikeFrames === 0) p.spikeFrames = SPIKE_WINDOW_FRAMES;
  if (p.isAirborne) {
    p.vy += PLAYER_GRAVITY;
    p.y += p.vy;
    if (p.y >= top) {
      p.y = top;
      p.vy = 0;
      p.isAirborne = false;
      p.spikeFrames = 0;
    }
  }
  if (p.spikeFrames > 0) p.spikeFrames -= 1;
}

/**
 * Keeps perched Roosters on the post after the net moved this frame (an Ox's Plow) or its top
 * rose or sank (a Goat's Mountain).
 */
export function keepPerchersOnNet(state: SimState): void {
  for (const effect of state.effects) {
    if (effect.kind !== 'perch' || effect.stage !== 'perched') continue;
    const p = state.players[effect.owner];
    p.x = state.net.x;
    const top = nestTopYOf(state, perchSpecOf(p));
    // Standing, it rides the nest; in the air, a rising top it falls below lands it.
    if (!p.isAirborne || p.y >= top) {
      p.y = top;
      p.vy = 0;
      p.isAirborne = false;
    }
  }
}
