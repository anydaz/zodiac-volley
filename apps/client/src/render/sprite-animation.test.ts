import { createMatch, type PlayerState, type SimState } from '@zodiac/sim';
import { Button } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import { animationFor, frameIndexAt, jumpFrameIndex, spinFrameIndex } from './sprite-animation';

const base = createMatch({ seed: 1, characters: ['ox', 'snake'], winScore: 3 });
const playing: SimState = { ...base, phase: { kind: 'play' } };

const withPlayer = (side: 0 | 1, change: Partial<PlayerState>, state = playing) => {
  const players = [...state.players] as [PlayerState, PlayerState];
  players[side] = { ...players[side], ...change };
  return { state: { ...state, players }, player: players[side] };
};

describe('animationFor', () => {
  it('idles on the ground and runs while steering', () => {
    expect(animationFor(playing.players[0], playing)).toBe('idle');
    const { state, player } = withPlayer(0, { prevInput: Button.Right });
    expect(animationFor(player, state)).toBe('run');
  });

  it('jumps, then spikes while the spike window is open', () => {
    const jumping = withPlayer(1, { isAirborne: true, y: 300 });
    expect(animationFor(jumping.player, jumping.state)).toBe('jump');
    const spiking = withPlayer(1, { isAirborne: true, spikeFrames: 10 });
    expect(animationFor(spiking.player, spiking.state)).toBe('spike');
  });

  it('dives forward toward the net and back away from it, on either side', () => {
    const leftToNet = withPlayer(0, { dive: { framesLeft: 20, dir: 1 } });
    const leftAway = withPlayer(0, { dive: { framesLeft: 20, dir: -1 } });
    const rightToNet = withPlayer(1, { dive: { framesLeft: 20, dir: -1 } });
    const rightAway = withPlayer(1, { dive: { framesLeft: 20, dir: 1 } });
    expect(animationFor(leftToNet.player, leftToNet.state)).toBe('dive-forward');
    expect(animationFor(leftAway.player, leftAway.state)).toBe('dive-back');
    expect(animationFor(rightToNet.player, rightToNet.state)).toBe('dive-forward');
    expect(animationFor(rightAway.player, rightAway.state)).toBe('dive-back');
  });

  it('lunges during a Blazing Dash, in the spike pose once hit is pressed', () => {
    const dash = (vx: number, framesLeft = 20) => ({
      ...playing,
      effects: [
        {
          kind: 'blazingDash',
          owner: 1,
          framesLeft,
          comboFrames: 14,
          vx,
          vy: -3,
          isHitBuffered: false,
        } as const,
      ],
    });
    const toNet = withPlayer(1, { isAirborne: true }, dash(-12));
    expect(animationFor(toNet.player, toNet.state)).toBe('dive-forward');
    const away = withPlayer(1, { isAirborne: true }, dash(12));
    expect(animationFor(away.player, away.state)).toBe('dive-back');
    const spiking = withPlayer(1, { isAirborne: true, spikeFrames: 14 }, dash(-12));
    expect(animationFor(spiking.player, spiking.state)).toBe('spike');
    // The combo window after the dash: back to the normal poses.
    const after = withPlayer(1, { isAirborne: true, y: 300 }, dash(-12, 14));
    expect(animationFor(after.player, after.state)).toBe('jump');
  });

  it('winds up a skill', () => {
    const { state, player } = withPlayer(0, { castFrames: 10 });
    expect(animationFor(player, state)).toBe('skill');
  });

  it('celebrates or sulks when the match is over', () => {
    const over: SimState = { ...base, phase: { kind: 'over', winner: 1 } };
    expect(animationFor(over.players[1], over)).toBe('win');
    expect(animationFor(over.players[0], over)).toBe('lose');
  });
});

describe('frameIndexAt', () => {
  const durations = [100, 100, 200];

  it('advances by each frame’s duration', () => {
    expect(frameIndexAt(durations, 0, true)).toBe(0);
    expect(frameIndexAt(durations, 99, true)).toBe(0);
    expect(frameIndexAt(durations, 100, true)).toBe(1);
    expect(frameIndexAt(durations, 250, true)).toBe(2);
  });

  it('wraps a looping animation', () => {
    expect(frameIndexAt(durations, 400, true)).toBe(0);
    expect(frameIndexAt(durations, 520, true)).toBe(1);
  });

  it('holds the last frame of a one-shot', () => {
    expect(frameIndexAt(durations, 5_000, false)).toBe(2);
  });

  it('copes with an empty animation', () => {
    expect(frameIndexAt([], 50, true)).toBe(0);
  });
});

describe('jumpFrameIndex', () => {
  it('shows rise, apex and fall from vertical speed', () => {
    expect(jumpFrameIndex(-12, 3)).toBe(0);
    expect(jumpFrameIndex(-2, 3)).toBe(1);
    expect(jumpFrameIndex(0, 3)).toBe(1);
    expect(jumpFrameIndex(2.5, 3)).toBe(1);
    expect(jumpFrameIndex(8, 3)).toBe(2);
  });
});

describe('spinFrameIndex', () => {
  it('rounds the spin to the nearest of the frames, both ways round', () => {
    const step = (Math.PI * 2) / 12;
    expect(spinFrameIndex(0, 12)).toBe(0);
    expect(spinFrameIndex(step * 0.6, 12)).toBe(1);
    expect(spinFrameIndex(step * 13, 12)).toBe(1);
    expect(spinFrameIndex(-step, 12)).toBe(11);
    expect(spinFrameIndex(-step * 25, 12)).toBe(11);
  });
});
