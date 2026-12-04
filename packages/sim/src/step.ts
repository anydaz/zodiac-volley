import { cloneState } from './clone.ts';
import { startRound } from './match.ts';
import { Button, NO_INPUT } from './input.ts';
import { updateDeadBall, updateLiveBall } from './systems/ball.ts';
import { countDownEffects } from './systems/effects.ts';
import { intentOf, type Intent } from './systems/intent.ts';
import { updateNet } from './systems/net.ts';
import { updatePlayer } from './systems/player.ts';
import type { FrameInputs, PerSide, SimState } from './types.ts';

/**
 * Advances the match by one frame. Pure: `state` is not modified; the result is a new state.
 *
 * Fixed order (changing it changes gameplay, and needs a test):
 * 1. Decode inputs (presses = edges against last frame), then store them as `prevInput`.
 *    After the match is over, inputs are ignored and the winner keeps jumping.
 * 2. Player 0, then player 1: timers, skills, movement, gravity, court bounds.
 * 3. Net: follows skill pulls (counting down `everyFrame` effects), drags the ball.
 * 4. Phase:
 *    - serve: count down, then the rally goes live.
 *    - play: skill cooldowns tick (not while winding up), `livePlay` effects count down,
 *      then the ball moves, bounces, gets touched, and may score.
 *    - point: the dead ball bounces; when the pause ends, the match ends or the next rally
 *      is set up, served by the scorer.
 *    - over: the dead ball bounces.
 * 5. `frame` advances.
 */
export function step(prev: SimState, inputs: FrameInputs): SimState {
  const state = cloneState(prev);
  const intents = intentsFor(state, inputs);
  state.players[0].prevInput = inputs[0];
  state.players[1].prevInput = inputs[1];

  updatePlayer(state, 0, intents[0]);
  updatePlayer(state, 1, intents[1]);
  updateNet(state);

  const phase = state.phase;
  switch (phase.kind) {
    case 'serve':
      phase.framesLeft -= 1;
      if (phase.framesLeft <= 0) state.phase = { kind: 'play' };
      break;
    case 'play':
      for (const p of state.players) {
        if (p.skillCooldownFrames > 0 && p.castFrames === 0) p.skillCooldownFrames -= 1;
      }
      countDownEffects(state, 'livePlay');
      updateLiveBall(state, intents);
      break;
    case 'point':
      updateDeadBall(state);
      phase.framesLeft -= 1;
      if (phase.framesLeft <= 0) endPoint(state);
      break;
    case 'over':
      updateDeadBall(state);
      break;
  }

  state.frame += 1;
  return state;
}

function intentsFor(state: SimState, inputs: FrameInputs): PerSide<Intent> {
  const phase = state.phase;
  if (phase.kind === 'over') {
    // Celebration: the winner bounces, the loser stands still.
    const jump = (side: 0 | 1): Intent =>
      intentOf(side === phase.winner ? Button.Up : NO_INPUT, NO_INPUT);
    return [jump(0), jump(1)];
  }
  return [
    intentOf(inputs[0], state.players[0].prevInput),
    intentOf(inputs[1], state.players[1].prevInput),
  ];
}

function endPoint(state: SimState): void {
  const [left, right] = state.score;
  if (Math.max(left, right) >= state.config.winScore) {
    state.phase = { kind: 'over', winner: left > right ? 0 : 1 };
    state.effects = [];
  } else {
    startRound(state);
  }
}
