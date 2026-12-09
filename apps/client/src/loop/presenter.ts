import type { SimEvent, SimState } from '@zodiac/sim';

import { assertNever } from '../lib/assert-never';

/** Something that reacts to sim events: sounds, particles, popups. */
export type EventSink = (event: SimEvent, state: SimState) => void;

/**
 * Frames of history kept for de-duplication. Must exceed the netcode's rollback window
 * (8 frames, PLAN P3.3) so a re-simulated frame is still remembered.
 */
export const DEDUP_WINDOW_FRAMES = 60;

/** Who or what an event is about, so two players' jumps on one frame stay distinct. */
function subjectOf(event: SimEvent): string {
  switch (event.type) {
    case 'jump':
    case 'mudHop':
    case 'dive':
    case 'bump':
    case 'spike':
    case 'deflect':
    case 'decoySplit':
    case 'decoyPop':
    case 'roarPanic':
    case 'fenceBonk':
    case 'fenceVanish':
    case 'fetchCatch':
    case 'fetchSpit':
      return String(event.side);
    case 'hairCloneVanish':
      // Both clones vanish on the same frame: tell them apart by where they stood.
      return `${event.side}:${event.y}`;
    case 'skillCast':
    case 'skillFire':
      return `${event.side}:${event.skill}`;
    case 'bounce':
      return event.surface;
    case 'point':
      return String(event.scorer);
    case 'roundStart':
      return String(event.servingSide);
    case 'matchOver':
      return String(event.winner);
    case 'rallyStart':
      return '';
    default:
      return assertNever(event);
  }
}

export type EventDeduper = {
  /**
   * The events of one simulated frame that haven't been presented yet. Re-simulating a frame
   * after a rollback yields the same events again; those are dropped.
   */
  fresh: (events: readonly SimEvent[]) => SimEvent[];
  /** Forget everything (a new match starts again at frame 0). */
  reset: () => void;
};

export function createEventDeduper(windowFrames: number = DEDUP_WINDOW_FRAMES): EventDeduper {
  const seenByFrame = new Map<number, Set<string>>();
  let newestFrame = -Infinity;

  return {
    fresh: (events) => {
      const result: SimEvent[] = [];
      // The same event twice in one batch is real (two wall bounces): count occurrences.
      const occurrences = new Map<string, number>();
      for (const event of events) {
        const base = `${event.type}|${subjectOf(event)}`;
        const n = occurrences.get(`${event.frame}|${base}`) ?? 0;
        occurrences.set(`${event.frame}|${base}`, n + 1);
        const key = `${base}#${n}`;

        let seen = seenByFrame.get(event.frame);
        if (!seen) {
          seen = new Set();
          seenByFrame.set(event.frame, seen);
        }
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(event);
        newestFrame = Math.max(newestFrame, event.frame);
      }
      for (const frame of seenByFrame.keys()) {
        if (frame < newestFrame - windowFrames) seenByFrame.delete(frame);
      }
      return result;
    },
    reset: () => {
      seenByFrame.clear();
      newestFrame = -Infinity;
    },
  };
}

export type Presenter = {
  /** Sends the frame's not-yet-seen events to every sink, with the state after that frame. */
  present: (events: readonly SimEvent[], state: SimState) => void;
  reset: () => void;
};

/** De-duplicates events, then hands each to every sink (audio, VFX). */
export function createPresenter(sinks: readonly EventSink[]): Presenter {
  const deduper = createEventDeduper();
  return {
    present: (events, state) => {
      for (const event of deduper.fresh(events)) {
        for (const sink of sinks) sink(event, state);
      }
    },
    reset: deduper.reset,
  };
}
