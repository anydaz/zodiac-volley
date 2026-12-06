import { describe, expect, it } from 'vitest';

import {
  clientMessageSchemas,
  Msg,
  parseClientMessage,
  parseJoinOptions,
  parseServerMessage,
  serverMessageSchemas,
} from './messages.ts';

describe('message names', () => {
  it('are unique noun:verb strings', () => {
    const names = Object.values(Msg);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+:[a-z]+$/);
  });

  it('each have a schema on the side that receives them', () => {
    const withSchema = new Set([
      ...Object.keys(clientMessageSchemas),
      ...Object.keys(serverMessageSchemas),
    ]);
    for (const name of Object.values(Msg)) {
      if (name !== Msg.NetInput) expect(withSchema).toContain(name);
    }
  });
});

describe('parseClientMessage', () => {
  it('accepts a valid character pick', () => {
    expect(parseClientMessage(Msg.SelectCharacter, { character: 'dragon' })).toEqual({
      ok: true,
      value: { character: 'dragon' },
    });
  });

  it('rejects unknown characters, extra fields and non-objects with a readable error', () => {
    for (const payload of [
      { character: 'cat' },
      { character: 'ox', seat: 1 },
      'ox',
      null,
      undefined,
    ]) {
      const result = parseClientMessage(Msg.SelectCharacter, payload);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it('accepts a match result and rejects a hash outside uint32', () => {
    expect(parseClientMessage(Msg.MatchResult, { frame: 9000, hash: 123, winner: 1 }).ok).toBe(
      true,
    );
    expect(
      parseClientMessage(Msg.MatchResult, { frame: 9000, hash: 0x1_0000_0000, winner: 1 }).ok,
    ).toBe(false);
    expect(parseClientMessage(Msg.MatchResult, { frame: 9000, hash: 1, winner: 2 }).ok).toBe(false);
  });

  it('accepts empty payloads for lock and rematch', () => {
    expect(parseClientMessage(Msg.SelectLock, {}).ok).toBe(true);
    expect(parseClientMessage(Msg.MatchRematch, {}).ok).toBe(true);
  });
});

describe('parseServerMessage', () => {
  it('accepts a match start and rejects a fractional seed', () => {
    const start = { seed: 0xffff_ffff, characters: ['ox', 'snake'], winScore: 7, startFrame: 0 };
    expect(parseServerMessage(Msg.MatchStart, start)).toEqual({ ok: true, value: start });
    expect(parseServerMessage(Msg.MatchStart, { ...start, seed: 1.5 }).ok).toBe(false);
  });

  it('accepts a room state with an empty seat still to fill', () => {
    const state = {
      phase: 'lobby',
      players: [
        { seat: 0, character: null, isLocked: false, isConnected: true, wantsRematch: false },
      ],
      selectTimeLeftMs: null,
    };
    expect(parseServerMessage(Msg.RoomState, state).ok).toBe(true);
    expect(parseServerMessage(Msg.RoomState, { ...state, phase: 'paused' }).ok).toBe(false);
  });

  it('accepts a forfeit with a winner and a desync without one', () => {
    expect(
      parseServerMessage(Msg.MatchEnd, { winner: 0, reason: 'forfeit', score: [3, 5] }).ok,
    ).toBe(true);
    expect(
      parseServerMessage(Msg.MatchEnd, { winner: null, reason: 'desync', score: [3, 5] }).ok,
    ).toBe(true);
  });
});

describe('parseJoinOptions', () => {
  it('needs an integer protocol version', () => {
    expect(parseJoinOptions({ protocolVersion: 1, mode: 'quick' }).ok).toBe(true);
    expect(parseJoinOptions({ protocolVersion: 1, mode: 'ranked' }).ok).toBe(false);
    expect(parseJoinOptions({}).ok).toBe(false);
    expect(parseJoinOptions({ protocolVersion: '1', mode: 'quick' }).ok).toBe(false);
  });
});

describe('room codes', () => {
  it('are six characters without look-alikes', () => {
    expect(
      parseServerMessage(Msg.RoomWelcome, { seat: 0, protocolVersion: 1, code: 'K7PQ2M' }).ok,
    ).toBe(true);
    for (const code of ['K7PQ2', 'K7PQ2MM', 'K7PQ0M', 'k7pq2m', 'K7PQ1M']) {
      expect(parseServerMessage(Msg.RoomWelcome, { seat: 0, protocolVersion: 1, code }).ok).toBe(
        false,
      );
    }
  });
});

describe('match:resume', () => {
  it('carries both input logs as runs', () => {
    const resume = {
      seed: 7,
      characters: ['ox', 'dragon'],
      winScore: 7,
      startFrame: 0,
      inputs: [
        [
          [120, 0],
          [3, 17],
        ],
        [[123, 0]],
      ],
    };
    expect(parseServerMessage(Msg.MatchResume, resume).ok).toBe(true);
    expect(parseServerMessage(Msg.MatchResume, { ...resume, inputs: [[[0, 1]], []] }).ok).toBe(
      false,
    );
    expect(parseServerMessage(Msg.MatchResume, { ...resume, inputs: [[[1, 64]], []] }).ok).toBe(
      false,
    );
  });
});
