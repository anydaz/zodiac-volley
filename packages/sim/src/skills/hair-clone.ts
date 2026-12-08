import type { Emit } from '../events.ts';
import { feetRangeX } from '../systems/court.ts';
import { secToFrames } from '../time.ts';
import type { PlayerState, Side, SimState } from '../types.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type MonkeyDouble = EffectOf<'monkeyDouble'>;

/** The double `side`'s Monkey has out, if any. */
export function monkeyDoubleOf(state: SimState, side: Side): MonkeyDouble | undefined {
  return state.effects.find(
    (e): e is MonkeyDouble => e.kind === 'monkeyDouble' && e.owner === side,
  );
}

/**
 * x mirrored around the centre of `p`'s half: near the net becomes near the wall. Under Plow
 * the half is smaller, and so is the mirror.
 */
export function mirroredXOf(state: SimState, p: PlayerState): number {
  const range = feetRangeX(state, p);
  return range.min + range.max - p.x;
}

/**
 * Monkey: a double appears on the Monkey's side, mirrored around the centre of its half, and
 * copies the Monkey's moves with left and right swapped for `durationSec` of live play. It
 * bumps and spikes like the Monkey; its touches are the Monkey's. Ground or air, ball on either
 * side. The cooldown starts once it vanishes.
 */
export const hairCloneSkill: SkillModule<'hairClone'> = {
  id: 'hairClone',
  fire({ state, self }, spec) {
    state.effects.push({
      kind: 'monkeyDouble',
      owner: self.side,
      framesLeft: secToFrames(spec.durationSec),
      body: {
        ...self,
        x: mirroredXOf(state, self),
        dive:
          self.dive === null
            ? null
            : { framesLeft: self.dive.framesLeft, dir: self.dive.dir === 1 ? -1 : 1 },
        skillCooldownFrames: 0,
        castFrames: 0,
      },
    });
  },
};

// Counted down by `tickMonkeyDouble`, which also ends it with the rally (with a vanish event).
export const monkeyDoubleEffect: EffectModule<'monkeyDouble'> = {
  kind: 'monkeyDouble',
  countdown: 'never',
  holdsOwnerCooldown: true,
};

/**
 * Called once per frame after the Monkey moved: counts the double down in live play and ends it
 * when its time is up or the rally is over, with a puff where it stood. Returns the double if it
 * is still out, to be moved.
 */
export function tickMonkeyDouble(
  state: SimState,
  side: Side,
  emit: Emit,
): MonkeyDouble | undefined {
  const double = monkeyDoubleOf(state, side);
  if (!double) return undefined;
  const isLive = state.phase.kind === 'play';
  if (isLive) double.framesLeft -= 1;
  if (isLive && double.framesLeft > 0) return double;
  state.effects = state.effects.filter((e) => e !== double);
  emit({ type: 'doubleVanish', side, x: double.body.x, y: double.body.y });
  return undefined;
}
