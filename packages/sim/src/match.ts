import { isCharacterId, type CharacterId } from './characters/roster.ts';
import {
  GROUND_Y,
  NET_CENTER_X,
  PLAYER_START_INSET_X,
  SERVE_BALL_Y,
  SERVE_FRAMES,
  WORLD_WIDTH,
} from './constants.ts';
import { NO_INPUT } from './input.ts';
import { seedRng } from './rng.ts';
import { initialCooldownFramesOf, skillOf } from './skills/activation.ts';
import { endRallyEffects } from './systems/effects.ts';
import type { MatchConfig, PlayerState, Side, SimState } from './types.ts';

/** A player standing at their start position with everything reset. */
export function createPlayer(side: Side, character: CharacterId): PlayerState {
  const player: PlayerState = {
    side,
    character,
    x: side === 0 ? PLAYER_START_INSET_X : WORLD_WIDTH - PLAYER_START_INSET_X,
    y: GROUND_Y,
    vy: 0,
    isAirborne: false,
    spikeFrames: 0,
    dive: null,
    hitCooldownFrames: 0,
    skillCooldownFrames: 0,
    castFrames: 0,
    stoneFrames: 0,
    prevInput: NO_INPUT,
  };
  player.skillCooldownFrames = initialCooldownFramesOf(skillOf(player));
  return player;
}

/**
 * Resets players, net, effects and ball for the next rally, served by `state.servingSide`.
 * Skill cooldowns, held buttons and effects that outlast a rally (Moon Leap) carry over;
 * positions and everything else reset.
 */
export function startRound(state: SimState): void {
  state.players = [
    carryOver(state.players[0], createPlayer(0, state.players[0].character)),
    carryOver(state.players[1], createPlayer(1, state.players[1].character)),
  ];
  state.net = { x: NET_CENTER_X };
  endRallyEffects(state);
  state.ball = {
    x: state.players[state.servingSide].x,
    y: SERVE_BALL_Y,
    vx: 0,
    vy: 0,
    isPowered: false,
  };
  state.phase = { kind: 'serve', framesLeft: SERVE_FRAMES };
}

const carryOver = (old: PlayerState, fresh: PlayerState): PlayerState => ({
  ...fresh,
  skillCooldownFrames: old.skillCooldownFrames,
  prevInput: old.prevInput,
});

/** Throws if `config` can't start a match (programmer or protocol error upstream). */
export function assertValidConfig(config: MatchConfig): void {
  for (const id of config.characters) {
    if (!isCharacterId(id)) throw new RangeError(`Unknown character: ${String(id)}`);
  }
  if (!Number.isInteger(config.winScore) || config.winScore < 1) {
    throw new RangeError(`winScore must be a positive integer, got ${config.winScore}`);
  }
  seedRng(config.seed);
}

/** The state at frame 0: side 0 serves first, both skills half charged. */
export function createMatch(config: MatchConfig): SimState {
  assertValidConfig(config);
  const players: [PlayerState, PlayerState] = [
    createPlayer(0, config.characters[0]),
    createPlayer(1, config.characters[1]),
  ];
  const state: SimState = {
    config,
    frame: 0,
    phase: { kind: 'serve', framesLeft: SERVE_FRAMES },
    players,
    ball: { x: players[0].x, y: SERVE_BALL_Y, vx: 0, vy: 0, isPowered: false },
    net: { x: NET_CENTER_X },
    effects: [],
    score: [0, 0],
    servingSide: 0,
    rng: seedRng(config.seed),
  };
  return state;
}
