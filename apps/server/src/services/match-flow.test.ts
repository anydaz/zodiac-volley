import { readFileSync } from 'node:fs';

import {
  decodeInputRuns,
  encodeInputPacket,
  Msg,
  PROTOCOL_VERSION,
  type InputPacket,
  type ProtocolCharacterId,
  type Seat,
} from '@zodiac/protocol';
import { parseReplay, type InputFrame, type Replay } from '@zodiac/sim';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';

import { createMatchFlow, type FlowSettings } from './match-flow.ts';

const SETTINGS: FlowSettings = {
  selectMs: 30_000,
  countdownMs: 3000,
  reconnectWindowMs: 10_000,
  winScore: 15,
  maxLeadFrames: 30,
  maxStrikes: 3,
};

type Sent = { seat: Seat; name: string; payload: unknown };

/** A flow with a manual clock and ports that record everything. */
function harness(settings: FlowSettings = SETTINGS, seed = 42) {
  let nowMs = 0;
  let timers: { at: number; run: () => void; isCancelled: boolean }[] = [];
  const sent: Sent[] = [];
  const bytes: { seat: Seat; bytes: Uint8Array }[] = [];
  const kicked: Seat[] = [];
  const closed: string[] = [];
  let isJoinable = true;
  const flow = createMatchFlow({
    settings,
    ports: {
      send: (seat, name, payload) => sent.push({ seat, name, payload }),
      sendBytes: (seat, _name, b) => bytes.push({ seat, bytes: b }),
      setJoinable: (j) => (isJoinable = j),
      close: (code) => closed.push(code),
      kick: (seat) => kicked.push(seat),
    },
    clock: {
      now: () => nowMs,
      after: (ms, run) => {
        const t = { at: nowMs + ms, run, isCancelled: false };
        timers.push(t);
        return { cancel: () => (t.isCancelled = true) };
      },
    },
    logger: pino({ level: 'silent' }),
    randomSeed: () => seed,
    randomCharacter: () => 'snake',
    code: null,
  });
  const advance = (ms: number): void => {
    const until = nowMs + ms;
    for (;;) {
      const due = timers
        .filter((t) => !t.isCancelled && t.at <= until)
        .sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      nowMs = due.at;
      due.isCancelled = true;
      due.run();
    }
    nowMs = until;
    timers = timers.filter((t) => !t.isCancelled);
  };
  /** Joins and sends room:ready, like a real client. */
  const enter = (): Seat | null => {
    const seat = flow.join();
    if (seat !== null) flow.message(seat, Msg.RoomReady, {});
    return seat;
  };
  const last = (seat: Seat, name: string): unknown =>
    sent.filter((m) => m.seat === seat && m.name === name).at(-1)?.payload;
  const startMatch = (
    characters: [ProtocolCharacterId, ProtocolCharacterId] = ['ox', 'dragon'],
  ) => {
    enter();
    enter();
    for (const seat of [0, 1] as const) {
      flow.message(seat, Msg.SelectCharacter, { character: characters[seat] });
      flow.message(seat, Msg.SelectLock, {});
    }
    advance(settings.countdownMs);
  };
  return {
    flow,
    enter,
    sent,
    bytes,
    kicked,
    closed,
    advance,
    last,
    startMatch,
    get isJoinable() {
      return isJoinable;
    },
  };
}

const packet = (startFrame: number, inputs: number[], frame = startFrame): Uint8Array =>
  encodeInputPacket({
    startFrame,
    inputs,
    ackFrame: -1,
    frame,
    advantageFrames: 0,
    tick: frame,
    echoTick: -1,
    echoHeldTicks: 0,
    checkpoint: null,
  } satisfies InputPacket);

describe('match flow', () => {
  it('seats two players, then opens character select', () => {
    const h = harness();
    expect(h.enter()).toBe(0);
    expect(h.last(0, Msg.RoomWelcome)).toEqual({
      seat: 0,
      protocolVersion: PROTOCOL_VERSION,
      code: null,
    });
    expect(h.flow.phase).toBe('lobby');
    expect(h.isJoinable).toBe(true);
    expect(h.enter()).toBe(1);
    expect(h.enter()).toBeNull();
    expect(h.flow.phase).toBe('select');
    expect(h.isJoinable).toBe(false);
    expect(h.last(1, Msg.RoomState)).toMatchObject({ phase: 'select', selectTimeLeftMs: 30_000 });
  });

  it('counts down once both lock in, then starts the same match for both', () => {
    const h = harness();
    h.startMatch(['ox', 'dragon']);
    expect(h.last(0, Msg.MatchCountdown)).toEqual({ startsInMs: 3000 });
    const start = { seed: 42, characters: ['ox', 'dragon'], winScore: 15, startFrame: 0 };
    expect(h.last(0, Msg.MatchStart)).toEqual(start);
    expect(h.last(1, Msg.MatchStart)).toEqual(start);
    expect(h.flow.phase).toBe('playing');
  });

  it('picks for a player who runs out of time', () => {
    const h = harness();
    h.enter();
    h.enter();
    h.flow.message(0, Msg.SelectCharacter, { character: 'rabbit' });
    h.advance(30_000);
    expect(h.flow.phase).toBe('countdown');
    h.advance(3000);
    expect(h.last(0, Msg.MatchStart)).toMatchObject({ characters: ['rabbit', 'snake'] });
  });

  it('can only lock a picked character, and not change it after', () => {
    const h = harness();
    h.enter();
    h.enter();
    expect(h.flow.message(0, Msg.SelectLock, {})).toBe('rejected');
    h.flow.message(0, Msg.SelectCharacter, { character: 'ox' });
    expect(h.flow.message(0, Msg.SelectLock, {})).toBe('ok');
    expect(h.flow.message(0, Msg.SelectCharacter, { character: 'snake' })).toBe('rejected');
  });

  it('sends the remaining player back to the lobby if the other leaves before the match', () => {
    const h = harness();
    h.enter();
    h.enter();
    h.flow.message(0, Msg.SelectCharacter, { character: 'ox' });
    h.flow.leave(1);
    expect(h.flow.phase).toBe('lobby');
    expect(h.isJoinable).toBe(true);
    expect(h.last(0, Msg.RoomState)).toMatchObject({
      phase: 'lobby',
      players: [{ seat: 0, character: null }],
    });
    expect(h.enter()).toBe(1);
  });

  it('relays valid input packets to the opponent and logs them', () => {
    const h = harness();
    h.startMatch();
    const bytes = packet(0, [0, 0, 1, 2]);
    expect(h.flow.input(0, bytes)).toBe('ok');
    expect(h.bytes).toEqual([{ seat: 1, bytes }]);
  });

  it('refuses bad packets and disconnects a player who keeps sending them', () => {
    const h = harness();
    h.startMatch();
    expect(h.flow.input(0, new Uint8Array([9, 9, 9]))).toBe('rejected');
    expect(h.flow.input(0, packet(5, [0]))).toBe('rejected'); // gap
    expect(h.kicked).toEqual([]);
    // 30 frames of lead allowed at 0 ms elapsed.
    expect(h.flow.input(0, packet(0, new Array<number>(40).fill(0)))).toBe('rejected');
    expect(h.kicked).toEqual([0]);
    expect(h.bytes).toEqual([]);
  });

  it('rejects messages that make no sense in the current phase', () => {
    const h = harness();
    h.enter();
    expect(h.flow.message(0, Msg.MatchRematch, {})).toBe('rejected');
    expect(h.flow.message(0, 'match:teleport', {})).toBe('rejected');
    expect(h.flow.input(0, packet(0, [0]))).toBe('rejected');
  });

  it('ends the match on the referee result, the same for both players', () => {
    const url = new URL('../fixtures/ox-vs-snake.replay.json', import.meta.resolve('@zodiac/sim'));
    const replay: Replay = parseReplay(JSON.parse(readFileSync(url, 'utf8')));
    const h = harness({ ...SETTINGS, winScore: replay.config.winScore }, replay.config.seed);
    h.startMatch([replay.config.characters[0], replay.config.characters[1]]);
    const logs: [InputFrame[], InputFrame[]] = [[], []];
    for (const [frames, left, right] of replay.inputs) {
      for (let i = 0; i < frames; i++) {
        logs[0].push(left);
        logs[1].push(right);
      }
    }
    for (let f = 0; f < logs[0].length && h.flow.phase === 'playing'; f += 10) {
      h.advance(1000 / 6);
      for (const seat of [0, 1] as const) {
        expect(h.flow.input(seat, packet(f, logs[seat].slice(f, f + 10)))).toBe('ok');
      }
    }
    expect(h.flow.phase).toBe('finished');
    expect(h.last(0, Msg.MatchEnd)).toEqual({ winner: 0, reason: 'score', score: [5, 2] });
    expect(h.last(1, Msg.MatchEnd)).toEqual(h.last(0, Msg.MatchEnd));
  });

  it('holds a dropped player’s seat and resumes them with the logged inputs', () => {
    const h = harness();
    h.startMatch();
    h.advance(100);
    h.flow.input(0, packet(0, [0, 0, 3, 3, 3]));
    h.flow.input(1, packet(0, [0, 0, 1]));
    expect(h.flow.drop(1)).toBe(10_000);
    expect(h.last(0, Msg.OpponentStatus)).toEqual({
      isConnected: false,
      reconnectWindowMs: 10_000,
    });
    // Inputs keep being logged while the opponent is away, but aren't relayed to nobody.
    h.flow.input(0, packet(5, [7]));
    expect(h.bytes.filter((b) => b.seat === 1)).toHaveLength(1);

    h.flow.reconnect(1);
    expect(h.last(0, Msg.OpponentStatus)).toEqual({ isConnected: true, reconnectWindowMs: null });
    h.flow.message(1, Msg.RoomReady, {});
    const resume = h.last(1, Msg.MatchResume) as {
      inputs: [[number, number][], [number, number][]];
    };
    expect(resume).toMatchObject({ seed: 42, characters: ['ox', 'dragon'] });
    expect(decodeInputRuns(resume.inputs[0])).toEqual([0, 0, 3, 3, 3, 7]);
    expect(decodeInputRuns(resume.inputs[1])).toEqual([0, 0, 1]);
  });

  it('gives the match to the player who stayed when the other never comes back', () => {
    const h = harness();
    h.startMatch();
    h.flow.drop(1);
    h.flow.leave(1);
    expect(h.last(0, Msg.MatchEnd)).toEqual({ winner: 0, reason: 'disconnect', score: [0, 0] });
  });

  it('counts quitting mid-match as a forfeit', () => {
    const h = harness();
    h.startMatch();
    h.flow.leave(0);
    expect(h.last(1, Msg.MatchEnd)).toEqual({ winner: 1, reason: 'forfeit', score: [0, 0] });
  });

  it('frees the seat at once when a player drops outside a match', () => {
    const h = harness();
    h.enter();
    expect(h.flow.drop(0)).toBeNull();
  });

  it('ends a desynced match without a winner and passes the report on', () => {
    const h = harness();
    h.startMatch();
    h.flow.message(0, Msg.NetDesync, { frame: 30, snapshot: { any: 'thing' } });
    expect(h.last(1, Msg.NetDesync)).toEqual({ frame: 30, snapshot: { any: 'thing' } });
    expect(h.last(1, Msg.MatchEnd)).toMatchObject({ winner: null, reason: 'desync' });
  });

  it('goes back to character select when both want a rematch', () => {
    const h = harness();
    h.startMatch();
    h.flow.leave(0);
    expect(h.flow.message(1, Msg.MatchRematch, {})).toBe('ok');
    expect(h.flow.phase).toBe('finished'); // the opponent is gone

    const r = harness();
    r.startMatch();
    r.flow.message(0, Msg.NetDesync, { frame: 1, snapshot: null });
    r.flow.message(0, Msg.MatchRematch, {});
    expect(r.last(1, Msg.RoomState)).toMatchObject({
      phase: 'finished',
      players: [{ wantsRematch: true }, { wantsRematch: false }],
    });
    r.flow.message(1, Msg.MatchRematch, {});
    expect(r.flow.phase).toBe('select');
    expect(r.last(0, Msg.RoomState)).toMatchObject({
      players: [
        { character: 'ox', isLocked: false },
        { character: 'dragon', isLocked: false },
      ],
    });
  });

  it('on drain closes at once outside a match, else after it ends', () => {
    const idle = harness();
    idle.enter();
    idle.flow.drain();
    expect(idle.closed).toEqual(['server-restarting']);

    const busy = harness();
    busy.startMatch();
    busy.flow.drain();
    expect(busy.closed).toEqual([]);
    busy.flow.leave(0);
    expect(busy.closed).toEqual(['server-restarting']);
  });

  it('sends a player nothing until they are ready for it', () => {
    const h = harness();
    h.flow.join();
    expect(h.sent).toEqual([]);
    h.flow.message(0, Msg.RoomReady, {});
    expect(h.sent.map((m) => m.name)).toEqual([Msg.RoomWelcome, Msg.RoomState]);
  });
});
