import type { PlayerState, SimState } from './types.ts';

const clonePlayer = (p: PlayerState): PlayerState => ({
  ...p,
  dive: p.dive === null ? null : { ...p.dive },
});

/**
 * Deep copy for rollback snapshots and for `step`, which mutates its own copy. Written out
 * field by field because it runs every frame; phases and effects are flat (but for a
 * Monkey's tower), so a spread copies them. `config` is shared: it never changes.
 * `clone.test.ts` catches a nested field added later.
 */
export function cloneState(s: SimState): SimState {
  return {
    config: s.config,
    frame: s.frame,
    phase: { ...s.phase },
    players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])],
    ball: { ...s.ball },
    net: { ...s.net },
    // A Monkey's tower carries whole player bodies.
    effects: s.effects.map((e) =>
      e.kind === 'hairCloneTower' ? { ...e, clones: e.clones.map(clonePlayer) } : { ...e },
    ),
    score: [s.score[0], s.score[1]],
    servingSide: s.servingSide,
    rng: s.rng,
  };
}
