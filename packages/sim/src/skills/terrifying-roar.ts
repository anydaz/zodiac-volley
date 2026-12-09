import { physicsOf } from '../characters/stats.ts';
import { WORLD_WIDTH } from '../constants.ts';
import type { Emit } from '../events.ts';
import { secToFrames } from '../time.ts';
import type { Side, SimState } from '../types.ts';
import { perchOf } from './roosters-perch.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type RoarWave = EffectOf<'roarWave'>;
type RoarPanic = EffectOf<'roarPanic'>;

/**
 * Tiger: roars, and a shockwave rolls along the ground from the Tiger across the net and
 * through the opponent's half. An opponent on the ground when it passes panics: left and right
 * swap and they run slower. Any time in live play, ball on either side.
 */
export const terrifyingRoarSkill: SkillModule<'terrifyingRoar'> = {
  id: 'terrifyingRoar',
  fire({ state, self }, spec) {
    state.effects = state.effects.filter((e) => !(e.kind === 'roarWave' && e.owner === self.side));
    state.effects.push({
      kind: 'roarWave',
      owner: self.side,
      x: self.x,
      dir: self.side === 0 ? 1 : -1,
      speedPx: spec.waveSpeedPx,
      hasHit: false,
      panicFrames: secToFrames(spec.panicSec),
      panicRunScale: spec.panicRunScale,
    });
  },
};

// Moved by `updateRoarWave`; like every effect but a Rabbit's buff, it ends with the rally.
export const roarWaveEffect: EffectModule<'roarWave'> = { kind: 'roarWave', countdown: 'never' };

export const roarPanicEffect: EffectModule<'roarPanic'> = {
  kind: 'roarPanic',
  countdown: 'livePlay',
};

/** The panic `side` is in (from the opponent's roar), if any. */
export function panicOn(state: SimState, side: Side): RoarPanic | undefined {
  return state.effects.find((e): e is RoarPanic => e.kind === 'roarPanic' && e.owner !== side);
}

/** The Tiger's shockwave rolling from `side`, if any (for the renderer and the CPU). */
export function roarWaveOf(state: SimState, side: Side): RoarWave | undefined {
  return state.effects.find((e): e is RoarWave => e.kind === 'roarWave' && e.owner === side);
}

/** `side`'s run speed multiplier: slower while panicked. */
export function runScaleOf(state: SimState, side: Side): number {
  return panicOn(state, side)?.runScale ?? 1;
}

/**
 * Called once per frame for the Tiger's side: rolls its shockwave on in live play, and ends it
 * and its panic once the rally is over. The first
 * time the front passes the opponent while they're on the ground (and not on a Rooster's
 * perch), they panic. The wave is gone once it reaches the far wall.
 */
export function updateRoarWave(state: SimState, side: Side, emit: Emit): void {
  if (state.phase.kind !== 'play') {
    // The rally is over: the wave and the panic end on its first frame out of play.
    state.effects = state.effects.filter(
      (e) => !((e.kind === 'roarWave' || e.kind === 'roarPanic') && e.owner === side),
    );
    return;
  }
  const wave = roarWaveOf(state, side);
  if (!wave) return;
  const prevX = wave.x;
  wave.x += wave.dir * wave.speedPx;
  const target = state.players[side === 0 ? 1 : 0];
  if (!wave.hasHit && !target.isAirborne && perchOf(state, target.side) === undefined) {
    const { radius } = physicsOf(target.character);
    const lo = Math.min(prevX, wave.x) - radius;
    const hi = Math.max(prevX, wave.x) + radius;
    if (target.x >= lo && target.x <= hi) {
      wave.hasHit = true;
      state.effects = state.effects.filter(
        (e) => !(e.kind === 'roarPanic' && e.owner !== target.side),
      );
      state.effects.push({
        kind: 'roarPanic',
        owner: side,
        framesLeft: wave.panicFrames,
        runScale: wave.panicRunScale,
      });
      emit({ type: 'roarPanic', side: target.side });
    }
  }
  if (wave.x < 0 || wave.x > WORLD_WIDTH) {
    state.effects = state.effects.filter((e) => e !== wave);
  }
}
