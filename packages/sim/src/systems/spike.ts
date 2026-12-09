import { physicsOf } from '../characters/stats.ts';
import type { SpikeBoost } from '../skills/skill-module.ts';
import type { PlayerState } from '../types.ts';
import type { Intent } from './intent.ts';

const NO_SPIKE_BOOST: SpikeBoost = { speedScale: 1, dropBoost: 0 };

/** Direction a player hits toward: 1 for the left player, -1 for the right one. */
export const towardNetOf = (p: PlayerState): -1 | 1 => (p.side === 0 ? 1 : -1);

/** Ball velocity from a spike, aimed with the held direction; `boost` makes it heavier. */
export function spikeVelocity(
  p: PlayerState,
  aim: Pick<Intent, 'x' | 'up' | 'down'>,
  boost: SpikeBoost = NO_SPIKE_BOOST,
): { vx: number; vy: number } {
  const dir = towardNetOf(p);
  const power = physicsOf(p.character).power;
  let vx = dir * 13;
  let vy = 3;
  if (aim.down) {
    vx = dir * 11;
    vy = 11;
  }
  if (aim.up) {
    vx = dir * 8;
    vy = -11;
  }
  if (aim.x === dir) vx = dir * 17;
  else if (aim.x === -dir) vx = dir * 6;
  const scale = power * boost.speedScale;
  return { vx: vx * scale, vy: vy * scale + boost.dropBoost };
}
