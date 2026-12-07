import { BALL_RADIUS } from '../constants.ts';
import type { Emit } from '../events.ts';
import { nextChance } from '../rng.ts';
import { canTouch, flyLiveBall, hasLanded } from '../systems/ball-physics.ts';
import { floorYAt } from '../systems/court.ts';
import type { ActiveEffect, SimState } from '../types.ts';
import { ballOnOwnSide } from './conditions.ts';
import type { EffectModule, EffectOf, SkillModule } from './skill-module.ts';

type DecoyBall = EffectOf<'decoyBall'>;

const isDecoyBall = (e: ActiveEffect): e is DecoyBall => e.kind === 'decoyBall';

/**
 * Rat: arms a trick. The next time the ball crosses the net away from the Rat, however many
 * touches later, it splits into two identical balls flying apart. One, picked by the match RNG,
 * is real; the other is a fake that can't score. Only usable with the ball on the Rat's side;
 * used up if the rally ends before the ball crosses.
 */
export const decoySplitSkill: SkillModule<'decoySplit'> = {
  id: 'decoySplit',
  canActivate: ballOnOwnSide,
  fire({ state, self }, spec) {
    state.effects = state.effects.filter(
      (e) => !(e.kind === 'decoyArmed' && e.owner === self.side),
    );
    state.effects.push({
      kind: 'decoyArmed',
      owner: self.side,
      spreadVxScale: spec.spreadVxScale,
      spreadVy: spec.spreadVy,
    });
  },
};

// Both end with the rally: an armed trick that never crossed is used up.
export const decoyArmedEffect: EffectModule<'decoyArmed'> = {
  kind: 'decoyArmed',
  countdown: 'never',
  isArmed: () => true,
};
export const decoyBallEffect: EffectModule<'decoyBall'> = { kind: 'decoyBall', countdown: 'never' };

/** One frame of flight for every fake ball, exactly like the real one. */
export function flyDecoys(state: SimState, emit: Emit): void {
  for (const effect of state.effects) {
    if (isDecoyBall(effect)) flyLiveBall(state, effect, emit);
  }
}

/**
 * Splits the ball if it just crossed the net (from `prevBallX`) away from a Rat who armed the
 * trick. Both balls start where the ball is: one flies longer and higher, the other shorter and
 * lower, and a coin flip on the match RNG decides which is real.
 */
export function splitArmedDecoys(state: SimState, prevBallX: number, emit: Emit): void {
  const ball = state.ball;
  const netX = state.net.x;
  for (const armed of state.effects) {
    if (armed.kind !== 'decoyArmed') continue;
    const crossed =
      armed.owner === 0 ? prevBallX < netX && ball.x >= netX : prevBallX > netX && ball.x <= netX;
    if (!crossed) continue;

    const far = { vx: ball.vx * (1 + armed.spreadVxScale), vy: ball.vy - armed.spreadVy };
    const short = { vx: ball.vx * (1 - armed.spreadVxScale), vy: ball.vy + armed.spreadVy };
    const isFarReal = nextChance(state, 0.5);
    const real = isFarReal ? far : short;
    const fake = isFarReal ? short : far;
    const decoy: DecoyBall = { kind: 'decoyBall', owner: armed.owner, ...ball, ...fake };
    ball.vx = real.vx;
    ball.vy = real.vy;
    state.effects = state.effects.filter((e) => e !== armed);
    state.effects.push(decoy);
    emit({ type: 'decoySplit', side: armed.owner });
    // At most one armed trick per Rat, and the ball crosses one way per frame.
    return;
  }
}

/**
 * Pops fake balls after the real ball's touches: all of them when the real ball was touched or
 * landed (`isRealResolved`), otherwise each one a player touches or that lands.
 */
export function resolveDecoys(state: SimState, isRealResolved: boolean, emit: Emit): void {
  if (!state.effects.some(isDecoyBall)) return;
  state.effects = state.effects.filter((effect) => {
    if (!isDecoyBall(effect)) return true;
    const lands = hasLanded(state, effect);
    const pops = isRealResolved || lands || state.players.some((p) => canTouch(state, p, effect));
    // A landing pops on the sand, like the real ball's bounce.
    const y = lands ? floorYAt(state, effect.x) - BALL_RADIUS : effect.y;
    if (pops) emit({ type: 'decoyPop', side: effect.owner, x: effect.x, y });
    return !pops;
  });
}

/** The fake balls in play, for the renderer and the CPU. */
export function decoyBallsOf(state: SimState): DecoyBall[] {
  return state.effects.filter(isDecoyBall);
}
