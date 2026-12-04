import { cloneState } from './clone.ts';
import type { Emit, SimEvent } from './events.ts';
import { startRound } from './match.ts';
import { Button, NO_INPUT } from './input.ts';
import { updateDeadBall, updateLiveBall } from './systems/ball.ts';
import { countDownEffects, holdsCooldownOf } from './systems/effects.ts';
import { intentOf, type Intent } from './systems/intent.ts';
import { updateNet } from './systems/net.ts';
import { updatePlayer } from './systems/player.ts';
import type { FrameInputs, PerSide, SimState } from './types.ts';

/**
 * Advances the match by one frame. Pure: `prev` is not modified; the result is a new state plus
 * the events of this frame.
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
export type StepResult = {
  readonly state: SimState;
  /** What happened this frame, in order; each carries the frame it happened on. */
  readonly events: SimEvent[];
};

export function step(prev: SimState, inputs: FrameInputs): StepResult {
  const state = cloneState(prev);
  const events: SimEvent[] = [];
  const frame = prev.frame;
  const emit: Emit = (event) => events.push({ ...event, frame });
  const intents = intentsFor(state, inputs);
  state.players[0].prevInput = inputs[0];
  state.players[1].prevInput = inputs[1];

  updatePlayer(state, 0, intents[0], emit);
  updatePlayer(state, 1, intents[1], emit);
  updateNet(state);

  const phase = state.phase;
  switch (phase.kind) {
    case 'serve':
      phase.framesLeft -= 1;
      if (phase.framesLeft <= 0) {
        state.phase = { kind: 'play' };
        emit({ type: 'rallyStart' });
      }
      break;
    case 'play':
      for (const p of state.players) {
        const isHeld = p.castFrames > 0 || holdsCooldownOf(state, p.side);
        if (p.skillCooldownFrames > 0 && !isHeld) p.skillCooldownFrames -= 1;
      }
      countDownEffects(state, 'livePlay');
      updateLiveBall(state, intents, emit);
      break;
    case 'point':
      updateDeadBall(state);
      phase.framesLeft -= 1;
      if (phase.framesLeft <= 0) endPoint(state, emit);
      break;
    case 'over':
      updateDeadBall(state);
      break;
  }

  state.frame += 1;
  return { state, events };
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

function endPoint(state: SimState, emit: Emit): void {
  const [left, right] = state.score;
  if (Math.max(left, right) >= state.config.winScore) {
    const winner = left > right ? 0 : 1;
    state.phase = { kind: 'over', winner };
    state.effects = [];
    emit({ type: 'matchOver', winner });
  } else {
    startRound(state);
    emit({ type: 'roundStart', servingSide: state.servingSide });
  }
}
