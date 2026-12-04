import { describe, expect, it } from 'vitest';

import { createAudio } from './audio';
import { SOUNDS } from './sounds';

/** Just enough Web Audio to count scheduled oscillators. */
function fakeContext() {
  const param = () => ({
    value: 1,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  });
  const node = <T extends object>(extra: T) => ({
    ...extra,
    connect: <N>(next: N) => next,
  });
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: {},
    oscillators: 0,
    master: null as null | { gain: { value: number } },
    createGain() {
      const gain = node({ gain: param() });
      ctx.master ??= gain;
      return gain;
    },
    createOscillator() {
      ctx.oscillators += 1;
      return node({
        type: 'sine',
        frequency: param(),
        start: () => undefined,
        stop: () => undefined,
      });
    },
    resume: async () => undefined,
    close: async () => undefined,
  };
  return ctx;
}

function setup(isMuted = false) {
  const target = new EventTarget();
  const ctx = fakeContext();
  const audio = createAudio(
    { volume: 0.5, isMuted },
    target as unknown as Window,
    () => ctx as unknown as AudioContext,
  );
  const gesture = () => target.dispatchEvent(new Event('keydown'));
  return { audio, ctx, gesture };
}

describe('createAudio', () => {
  it('stays silent until the first user gesture', () => {
    const { audio, ctx, gesture } = setup();
    audio.play('jump');
    expect(ctx.oscillators).toBe(0);
    gesture();
    audio.play('jump');
    expect(ctx.oscillators).toBe(SOUNDS.jump.length);
  });

  it('plays every tone of a sound', () => {
    const { audio, ctx, gesture } = setup();
    gesture();
    audio.play('win');
    expect(ctx.oscillators).toBe(4);
  });

  it('plays nothing while muted, and again when unmuted', () => {
    const { audio, ctx, gesture } = setup(true);
    gesture();
    audio.play('spike');
    expect(ctx.oscillators).toBe(0);
    audio.apply({ volume: 0.5, isMuted: false });
    audio.play('spike');
    expect(ctx.oscillators).toBe(2);
  });

  it('sets the master volume', () => {
    const { audio, ctx, gesture } = setup();
    gesture();
    expect(ctx.master?.gain.value).toBe(0.5);
    audio.apply({ volume: 0.2, isMuted: false });
    expect(ctx.master?.gain.value).toBe(0.2);
    audio.apply({ volume: 0.2, isMuted: true });
    expect(ctx.master?.gain.value).toBe(0);
  });

  it('plays the sounds of a sim event', () => {
    const { audio, ctx, gesture } = setup();
    gesture();
    audio.playEvent({ type: 'skillFire', side: 0, skill: 'stoneGaze', frame: 3 });
    expect(ctx.oscillators).toBe(SOUNDS.beam.length + SOUNDS.stone.length);
  });
});
