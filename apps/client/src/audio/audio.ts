import type { SimEvent } from '@zodiac/sim';

import { soundsForEvent } from './event-sounds';
import { SOUNDS, type SoundId, type Tone } from './sounds';

/** Lowest pitch a slide may reach (exponential ramps can't reach 0). */
const MIN_SLIDE_HZ = 40;
const SILENT_GAIN = 0.0001;

export type AudioSettings = {
  /** 0–1, multiplies every sound. */
  readonly volume: number;
  readonly isMuted: boolean;
};

export type Audio = {
  play: (id: SoundId) => void;
  /** Presenter sink (P2.4): the sounds of a sim event. */
  playEvent: (event: SimEvent) => void;
  apply: (settings: AudioSettings) => void;
  destroy: () => void;
};

/** Makes the `AudioContext`; replaced in tests. */
export type AudioContextFactory = () => AudioContext;

const browserContext: AudioContextFactory = () => new AudioContext();

/**
 * Synthesised sound effects over one master gain. Browsers only allow audio after a user
 * gesture, so the context is created on the first key or pointer press on `gestureTarget`.
 */
export function createAudio(
  initial: AudioSettings,
  gestureTarget: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
  makeContext: AudioContextFactory = browserContext,
): Audio {
  let settings = initial;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;

  const masterGain = (): number => (settings.isMuted ? 0 : settings.volume);

  const unlock = (): void => {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return;
    }
    try {
      ctx = makeContext();
      master = ctx.createGain();
      master.gain.value = masterGain();
      master.connect(ctx.destination);
    } catch (error) {
      console.warn('audio: Web Audio unavailable, playing silently', error);
      ctx = null;
      master = null;
    }
  };
  const gestures = ['keydown', 'pointerdown'] as const;
  for (const type of gestures) gestureTarget.addEventListener(type, unlock);

  const playTone = (t: Tone, context: AudioContext, out: GainNode): void => {
    const start = context.currentTime + t.delaySec;
    const end = start + t.durationSec;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = t.wave;
    osc.frequency.setValueAtTime(t.freqHz, start);
    if (t.slideHz !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(MIN_SLIDE_HZ, t.freqHz + t.slideHz), end);
    }
    gain.gain.setValueAtTime(t.gain, start);
    gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, end);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(end + 0.02);
  };

  const play = (id: SoundId): void => {
    if (!ctx || !master || masterGain() === 0) return;
    for (const t of SOUNDS[id]) playTone(t, ctx, master);
  };

  return {
    play,
    playEvent: (event) => {
      for (const id of soundsForEvent(event)) play(id);
    },
    apply: (next) => {
      settings = next;
      if (master) master.gain.value = masterGain();
    },
    destroy: () => {
      for (const type of gestures) gestureTarget.removeEventListener(type, unlock);
      void ctx?.close();
      ctx = null;
      master = null;
    },
  };
}
