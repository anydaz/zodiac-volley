import { hitboxCentreAboveFeet, physicsOf } from '../characters/stats.ts';
import { PLAYER_GRAVITY, SPIKE_WINDOW_FRAMES } from '../constants.ts';
import type { Emit } from '../events.ts';
import { NO_INTENT, type Intent } from '../systems/intent.ts';
import { secToFrames } from '../time.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

/** Clones stacked on the Monkey's head. 1 makes a 2-high tower. */
export const HAIR_CLONE_COUNT = 2;
/** The tower's run speed, as a share of the Monkey's. Lower = a clumsier tower. */
export const TOWER_SPEED_SCALE = 0.6;
/** Frames the clones take to rise into place; nobody in the tower touches the ball meanwhile. */
export const TOWER_RISE_FRAMES = 12;

type HairCloneTower = EffectOf<'hairCloneTower'>;

/** The Hair Clone tower `side`'s Monkey has up, if any. */
export function hairCloneTowerOf(state: SimState, side: Side): HairCloneTower | undefined {
  return state.effects.find(
    (e): e is HairCloneTower => e.kind === 'hairCloneTower' && e.owner === side,
  );
}

/** The top clone of `side`'s tower, the one that spikes and jumps, if a tower is up. */
export function topCloneOf(state: SimState, side: Side): PlayerState | undefined {
  return hairCloneTowerOf(state, side)?.clones.at(-1);
}

/**
 * Who can touch the ball for `p`'s side, highest first: the tower's bodies top-down, ending with
 * the Monkey, nobody while the clones rise, or just `p` without a tower.
 */
export function touchBodiesOf(state: SimState, p: PlayerState): readonly PlayerState[] {
  const tower = hairCloneTowerOf(state, p.side);
  if (!tower) return [p];
  if (tower.riseFramesLeft > 0) return [];
  return [...tower.clones].reverse().concat(p);
}

/** Height of one storey: feet on the hitbox top of the body below. */
const storeyPxOf = (p: PlayerState): number =>
  hitboxCentreAboveFeet(p.character, false) + physicsOf(p.character).radius;

/** y of the feet of the clone on `level` (1 = on the Monkey's head), rising in at the start. */
function feetYOf(tower: HairCloneTower, base: PlayerState, level: number): number {
  const risen = 1 - tower.riseFramesLeft / TOWER_RISE_FRAMES;
  return base.y - level * storeyPxOf(base) * risen;
}

/**
 * Monkey: two clones pop up and stand on its head, one on another, for `durationSec` of live
 * play. The tower walks slower; the top clone spikes without jumping, every body can bump, and
 * all touches are the Monkey's. Ground or air, ball on either side. The cooldown starts once it
 * ends.
 */
export const hairCloneSkill: SkillModule<'hairClone'> = {
  id: 'hairClone',
  fire({ state, self }, spec) {
    // Standing in a tower is no time for a dive or a half-swung spike.
    self.dive = null;
    self.spikeFrames = 0;
    const clone: PlayerState = {
      ...self,
      vy: 0,
      isAirborne: false,
      hitCooldownFrames: 0,
      skillCooldownFrames: 0,
      castFrames: 0,
    };
    state.effects.push({
      kind: 'hairCloneTower',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      riseFramesLeft: TOWER_RISE_FRAMES,
      clones: Array.from({ length: HAIR_CLONE_COUNT }, () => ({ ...clone })),
    });
  },
};

// Counted down by `updateHairCloneTower`, which also ends it with the rally (with vanish events).
export const hairCloneTowerEffect: EffectModule<'hairCloneTower'> = {
  kind: 'hairCloneTower',
  countdown: 'never',
  holdsOwnerCooldown: true,
};

/**
 * Called once per frame after the Monkey (the tower's base) moved: counts the tower down in live
 * play and ends it when its time is up or the rally is over, with a puff per clone. Otherwise
 * stacks the clones on the Monkey and moves the top clone: hit arms a spike standing or in the
 * air, jump leaves the tower and lands back on top. The clones are frozen while the Monkey is
 * stone.
 */
export function updateHairCloneTower(state: SimState, side: Side, act: Intent, emit: Emit): void {
  const tower = hairCloneTowerOf(state, side);
  if (!tower) return;
  const isLive = state.phase.kind === 'play';
  if (isLive) tower.framesLeft -= 1;
  if (!isLive || tower.framesLeft <= 0) {
    state.effects = state.effects.filter((e) => e !== tower);
    for (const body of tower.clones) {
      emit({ type: 'hairCloneVanish', side, x: body.x, y: body.y });
    }
    return;
  }
  if (tower.riseFramesLeft > 0) tower.riseFramesLeft -= 1;

  const base = state.players[side];
  tower.clones.forEach((body, i) => {
    body.x = base.x;
    body.stoneFrames = base.stoneFrames;
    // Not read by the sim for a clone; the renderer's run animation looks at it.
    body.prevInput = base.prevInput;
    if (body.hitCooldownFrames > 0) body.hitCooldownFrames -= 1;
    const feetY = feetYOf(tower, base, i + 1);
    if (i < tower.clones.length - 1) {
      body.y = feetY;
      body.isAirborne = base.isAirborne;
      return;
    }
    const isStill = base.stoneFrames > 0 || tower.riseFramesLeft > 0;
    stepTopClone(body, isStill ? NO_INTENT : act, feetY, emit);
  });
}

/** The top clone: stands on `feetY` or jumps from it, and arms spikes. */
function stepTopClone(body: PlayerState, act: Intent, feetY: number, emit: Emit): void {
  if (!body.isAirborne) {
    body.y = feetY;
    if (act.up) {
      body.vy = physicsOf(body.character).jumpVelocity;
      body.isAirborne = true;
      emit({ type: 'jump', side: body.side });
    }
  }
  if (act.hitPressed && body.spikeFrames === 0) body.spikeFrames = SPIKE_WINDOW_FRAMES;
  if (body.isAirborne) {
    body.vy += PLAYER_GRAVITY;
    body.y += body.vy;
    if (body.y >= feetY) {
      body.y = feetY;
      body.vy = 0;
      body.isAirborne = false;
      body.spikeFrames = 0;
    }
  }
  if (body.spikeFrames > 0) body.spikeFrames -= 1;
}
