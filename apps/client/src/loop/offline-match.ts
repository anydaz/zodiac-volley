import {
  cpuInput,
  createCpuBrain,
  createMatch,
  step,
  type InputFrame,
  type MatchConfig,
  type PerSide,
  type Side,
  type SimEvent,
  type SimState,
} from '@zodiac/sim';

/** Where one side's input comes from each frame: a local player's devices, or the CPU. */
export type InputSource = (state: SimState) => InputFrame;

/** The CPU opponent for `side`, with its own RNG stream derived from the match seed. */
export function cpuInputSource(matchSeed: number, side: Side): InputSource {
  const brain = createCpuBrain(matchSeed, side);
  return (state) => cpuInput(state, side, brain);
}

export type OfflineMatch = {
  /** The latest state. Read-only for everyone but this module. */
  readonly state: SimState;
  /** Advances one frame and returns its events. */
  step: () => readonly SimEvent[];
};

/**
 * A local match (1P vs CPU, 2P one keyboard): the loop calls `step` directly, no netcode.
 * Online play will swap this for the netcode session, which also calls `sim.step`.
 */
export function createOfflineMatch(
  config: MatchConfig,
  sources: PerSide<InputSource>,
): OfflineMatch {
  let state = createMatch(config);
  return {
    get state() {
      return state;
    },
    step: () => {
      const result = step(state, [sources[0](state), sources[1](state)]);
      state = result.state;
      return result.events;
    },
  };
}
