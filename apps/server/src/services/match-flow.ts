import {
  decodeInputPacket,
  encodeInputRuns,
  MAX_INPUTS_PER_PACKET,
  Msg,
  parseClientMessage,
  PROTOCOL_VERSION,
  type ClientMessageName,
  type ErrorCode,
  type MatchEnd,
  type MatchStart,
  type ProtocolCharacterId,
  type RoomPhase,
  type RoomPlayer,
  type Seat,
  type ServerMessage,
  type ServerMessageName,
} from '@zodiac/protocol';
import { constants, FRAMES_PER_SECOND } from '@zodiac/sim';

import type { Logger } from '../lib/logger.ts';
import { createMatchReferee, type MatchReferee } from './match-referee.ts';

/** Timings and limits of one room. All durations are configurable (backend.md → Rooms). */
export type FlowSettings = {
  /** Time to pick and lock a character; then the server picks for whoever hasn't. */
  readonly selectMs: number;
  /** From both locked to `match:start`. */
  readonly countdownMs: number;
  /** How long a dropped player's seat is held during a match (P4.6). */
  readonly reconnectWindowMs: number;
  readonly winScore: number;
  /** Frames an input packet may reach past the room's clock (P4.8). */
  readonly maxLeadFrames: number;
  /** Invalid messages a player may send before being disconnected. */
  readonly maxStrikes: number;
};

export const DEFAULT_FLOW_SETTINGS: FlowSettings = {
  selectMs: 30_000,
  countdownMs: 3000,
  reconnectWindowMs: 10_000,
  winScore: constants.DEFAULT_WIN_SCORE,
  // Clients run behind the room clock (they start on receipt); half a second covers input delay
  // and clock skew with room to spare.
  maxLeadFrames: 30,
  maxStrikes: 10,
};

/** How the flow reaches players and the room. Implemented by the Colyseus room. */
export type FlowPorts = {
  send: <N extends ServerMessageName>(seat: Seat, name: N, payload: ServerMessage<N>) => void;
  sendBytes: (seat: Seat, name: string, bytes: Uint8Array) => void;
  /** Whether matchmaking may put a new player in this room. */
  setJoinable: (isJoinable: boolean) => void;
  /** Tells everyone why, then disconnects them. */
  close: (code: ErrorCode, message: string) => void;
  /** Disconnects one player who broke the rules. */
  kick: (seat: Seat, reason: string) => void;
};

export type FlowClock = {
  readonly now: () => number;
  readonly after: (ms: number, run: () => void) => { cancel: () => void };
};

export type FlowDeps = {
  readonly settings: FlowSettings;
  readonly ports: FlowPorts;
  readonly clock: FlowClock;
  readonly logger: Logger;
  /** A fresh uint32 match seed. */
  readonly randomSeed: () => number;
  /** A character for a player who didn't pick in time. */
  readonly randomCharacter: () => ProtocolCharacterId;
  /** The private room's code, or `null` for quick match. */
  readonly code: string | null;
};

type Player = {
  isConnected: boolean;
  /** Sent `room:ready` on this connection: its handlers are in place. */
  isReady: boolean;
  character: ProtocolCharacterId | null;
  isLocked: boolean;
  wantsRematch: boolean;
  strikes: number;
};

type Playing = {
  readonly start: MatchStart;
  readonly referee: MatchReferee;
  readonly startedAtMs: number;
};

/** What happened to an incoming message. */
export type Verdict = 'ok' | 'rejected';

export type MatchFlow = {
  /** Seats a new player; `null` if both seats are taken. */
  join: () => Seat | null;
  /** The player left for good (or their reconnect window ran out). */
  leave: (seat: Seat) => void;
  /** The connection dropped. Returns how long to hold the seat, or `null` to free it now. */
  drop: (seat: Seat) => number | null;
  /** A dropped player is back; they get the match so far. */
  reconnect: (seat: Seat) => void;
  /** A JSON message from `seat`. */
  message: (seat: Seat, name: string, payload: unknown) => Verdict;
  /** A binary input packet from `seat`. */
  input: (seat: Seat, bytes: Uint8Array) => Verdict;
  /** The server is shutting down: close now unless a match is being played. */
  drain: () => void;
  /** Stops every timer. */
  dispose: () => void;
  readonly phase: RoomPhase;
};

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const SEATS = [0, 1] as const;

/**
 * One room's life (P4.3): two seats, lobby → select → countdown → playing → finished, and back
 * to select on a rematch. Relays input packets and keeps the authoritative log (P4.4), holds a
 * dropped player's seat during a match (P4.6) and ends it on the referee's result (P4.7).
 * Free of Colyseus, so it's tested with a fake clock and ports.
 */
export function createMatchFlow(deps: FlowDeps): MatchFlow {
  const { settings, ports, clock, logger } = deps;
  const players: [Player | null, Player | null] = [null, null];
  let phase: RoomPhase = 'lobby';
  let timer: { cancel: () => void } | null = null;
  let selectDeadlineMs: number | null = null;
  let playing: Playing | null = null;
  let isDraining = false;

  const setTimer = (ms: number, run: () => void): void => {
    timer?.cancel();
    timer = clock.after(ms, () => {
      timer = null;
      run();
    });
  };
  const clearTimer = (): void => {
    timer?.cancel();
    timer = null;
  };

  /** Sends to `seat` if it's connected and ready for messages. */
  const sendTo = <N extends ServerMessageName>(
    seat: Seat,
    name: N,
    payload: ServerMessage<N>,
  ): void => {
    const p = players[seat];
    if (p?.isConnected && p.isReady) ports.send(seat, name, payload);
  };
  const broadcast = <N extends ServerMessageName>(name: N, payload: ServerMessage<N>): void => {
    for (const seat of SEATS) sendTo(seat, name, payload);
  };

  const roomPlayers = (): RoomPlayer[] =>
    SEATS.flatMap((seat) => {
      const p = players[seat];
      return p === null
        ? []
        : [
            {
              seat,
              character: p.character,
              isLocked: p.isLocked,
              isConnected: p.isConnected,
              wantsRematch: p.wantsRematch,
            },
          ];
    });

  const roomState = (): ServerMessage<typeof Msg.RoomState> => ({
    phase,
    players: roomPlayers(),
    selectTimeLeftMs:
      phase === 'select' && selectDeadlineMs !== null
        ? Math.max(0, selectDeadlineMs - clock.now())
        : null,
  });
  const sendState = (): void => broadcast(Msg.RoomState, roomState());

  /** Everything a (re)connected player needs to catch up, once their handlers are ready. */
  const greet = (seat: Seat): void => {
    sendTo(seat, Msg.RoomWelcome, { seat, protocolVersion: PROTOCOL_VERSION, code: deps.code });
    if (phase === 'countdown') sendTo(seat, Msg.MatchCountdown, { startsInMs: 0 });
    if (playing && phase === 'playing') {
      const [log0, log1] = playing.referee.logs;
      sendTo(seat, Msg.MatchResume, {
        ...playing.start,
        inputs: [encodeInputRuns(log0), encodeInputRuns(log1)],
      });
    }
    sendTo(seat, Msg.RoomState, roomState());
  };

  const setPhase = (next: RoomPhase): void => {
    phase = next;
    ports.setJoinable(next === 'lobby' && !isDraining);
    logger.debug({ phase: next }, 'room phase');
  };

  const enterLobby = (): void => {
    clearTimer();
    selectDeadlineMs = null;
    playing = null;
    for (const p of players) {
      if (p) Object.assign(p, { character: null, isLocked: false, wantsRematch: false });
    }
    setPhase('lobby');
    sendState();
  };

  const enterSelect = (): void => {
    for (const p of players) if (p) Object.assign(p, { isLocked: false, wantsRematch: false });
    playing = null;
    setPhase('select');
    selectDeadlineMs = clock.now() + settings.selectMs;
    setTimer(settings.selectMs, () => {
      // Time's up: whoever hasn't picked gets a random animal; everyone is locked in.
      for (const p of players) {
        if (p)
          Object.assign(p, { character: p.character ?? deps.randomCharacter(), isLocked: true });
      }
      enterCountdown();
    });
    sendState();
  };

  const enterCountdown = (): void => {
    selectDeadlineMs = null;
    setPhase('countdown');
    broadcast(Msg.MatchCountdown, { startsInMs: settings.countdownMs });
    sendState();
    setTimer(settings.countdownMs, enterPlaying);
  };

  const enterPlaying = (): void => {
    const [a, b] = players;
    if (!a?.character || !b?.character) {
      enterLobby();
      return;
    }
    const start: MatchStart = {
      seed: deps.randomSeed(),
      characters: [a.character, b.character],
      winScore: settings.winScore,
      startFrame: 0,
    };
    playing = {
      start,
      referee: createMatchReferee(
        { seed: start.seed, characters: start.characters, winScore: start.winScore },
        { maxLeadFrames: settings.maxLeadFrames, maxResendFrames: MAX_INPUTS_PER_PACKET },
      ),
      startedAtMs: clock.now(),
    };
    setPhase('playing');
    logger.info({ seed: start.seed, characters: start.characters }, 'match started');
    broadcast(Msg.MatchStart, start);
    sendState();
  };

  const finish = (winner: Seat | null, reason: MatchEnd['reason']): void => {
    if (phase !== 'playing') return;
    clearTimer();
    const score = playing?.referee.outcome?.score ?? playing?.referee.score ?? [0, 0];
    setPhase('finished');
    logger.info({ winner, reason, score, frame: playing?.referee.frame }, 'match finished');
    broadcast(Msg.MatchEnd, { winner, reason, score: [score[0], score[1]] });
    sendState();
    // A draining server lets running matches end, then closes the room.
    if (isDraining) ports.close('server-restarting', 'The server is restarting.');
  };

  const strike = (seat: Seat, why: string, details: object): Verdict => {
    const p = players[seat];
    logger.warn({ seat, ...details }, why);
    if (p) {
      p.strikes += 1;
      if (p.strikes >= settings.maxStrikes) ports.kick(seat, 'too many invalid messages');
    }
    return 'rejected';
  };

  const onPlayerGone = (seat: Seat, wasDropped: boolean): void => {
    switch (phase) {
      case 'lobby':
        sendState();
        break;
      case 'select':
      case 'countdown':
        // Too early to forfeit: the one left waits for a new opponent.
        enterLobby();
        break;
      case 'playing': {
        // Nobody wins if the opponent is gone too.
        const winner = players[other(seat)]?.isConnected ? other(seat) : null;
        finish(winner, wasDropped ? 'disconnect' : 'forfeit');
        break;
      }
      case 'finished':
        for (const p of players) if (p) p.wantsRematch = false;
        sendState();
        break;
    }
  };

  const handle = (seat: Seat, name: ClientMessageName, payload: unknown): Verdict => {
    const p = players[seat];
    if (!p) return 'rejected';
    const wrongPhase = (): Verdict => strike(seat, 'message not allowed now', { name, phase });
    switch (name) {
      case Msg.RoomReady: {
        if (!parseClientMessage(name, payload).ok) return strike(seat, 'invalid message', { name });
        if (p.isReady) return 'ok';
        p.isReady = true;
        greet(seat);
        return 'ok';
      }
      case Msg.SelectCharacter: {
        const parsed = parseClientMessage(name, payload);
        if (!parsed.ok) return strike(seat, 'invalid message', { name, error: parsed.error });
        if (phase !== 'select' || p.isLocked) return wrongPhase();
        p.character = parsed.value.character;
        sendState();
        return 'ok';
      }
      case Msg.SelectLock: {
        if (!parseClientMessage(name, payload).ok) return strike(seat, 'invalid message', { name });
        if (phase !== 'select' || p.character === null) return wrongPhase();
        p.isLocked = true;
        if (players.every((q) => q?.isLocked)) enterCountdown();
        else sendState();
        return 'ok';
      }
      case Msg.MatchResult: {
        const parsed = parseClientMessage(name, payload);
        if (!parsed.ok) return strike(seat, 'invalid message', { name, error: parsed.error });
        if (!playing) return wrongPhase();
        const verdict = playing.referee.checkReport(parsed.value);
        // The server's result stands either way; a disagreement means a desync or a cheat.
        if (verdict === 'differs') {
          logger.warn(
            { seat, report: parsed.value, server: playing.referee.outcome },
            'client result differs',
          );
        }
        return 'ok';
      }
      case Msg.MatchRematch: {
        if (!parseClientMessage(name, payload).ok) return strike(seat, 'invalid message', { name });
        if (phase !== 'finished') return wrongPhase();
        p.wantsRematch = true;
        if (players.every((q) => q?.isConnected && q.wantsRematch)) enterSelect();
        else sendState();
        return 'ok';
      }
      case Msg.NetDesync: {
        const parsed = parseClientMessage(name, payload);
        if (!parsed.ok) return strike(seat, 'invalid message', { name, error: parsed.error });
        if (phase !== 'playing') return 'ok';
        logger.warn({ seat, frame: parsed.value.frame }, 'clients desynced');
        sendTo(other(seat), Msg.NetDesync, parsed.value);
        finish(null, 'desync');
        return 'ok';
      }
    }
  };

  const isClientMessage = (name: string): name is ClientMessageName =>
    name === Msg.RoomReady ||
    name === Msg.SelectCharacter ||
    name === Msg.SelectLock ||
    name === Msg.MatchResult ||
    name === Msg.MatchRematch ||
    name === Msg.NetDesync;

  return {
    join: () => {
      const seat = SEATS.find((s) => players[s] === null);
      if (seat === undefined || phase !== 'lobby') return null;
      players[seat] = {
        isConnected: true,
        isReady: false,
        character: null,
        isLocked: false,
        wantsRematch: false,
        strikes: 0,
      };
      if (players.every((p) => p !== null)) enterSelect();
      else sendState();
      return seat;
    },
    leave: (seat) => {
      const p = players[seat];
      if (p === null) return;
      players[seat] = null;
      logger.info({ seat, phase }, 'player left');
      onPlayerGone(seat, !p.isConnected);
    },
    drop: (seat) => {
      const p = players[seat];
      if (!p) return null;
      if (phase !== 'playing') return null;
      p.isConnected = false;
      p.isReady = false;
      logger.info({ seat }, 'player dropped, holding their seat');
      sendTo(other(seat), Msg.OpponentStatus, {
        isConnected: false,
        reconnectWindowMs: settings.reconnectWindowMs,
      });
      sendState();
      return settings.reconnectWindowMs;
    },
    reconnect: (seat) => {
      const p = players[seat];
      if (!p) return;
      p.isConnected = true;
      logger.info({ seat, phase }, 'player reconnected');
      // The player catches up once they send room:ready; the opponent hears now.
      sendTo(other(seat), Msg.OpponentStatus, { isConnected: true, reconnectWindowMs: null });
      sendState();
    },
    message: (seat, name, payload) => {
      if (!isClientMessage(name)) return strike(seat, 'unknown message', { name });
      return handle(seat, name, payload);
    },
    input: (seat, bytes) => {
      if (phase !== 'playing' || !playing) {
        // Late packets right after the match ends are normal; anything else is not.
        return phase === 'finished' ? 'ok' : strike(seat, 'input outside a match', { phase });
      }
      const packet = decodeInputPacket(bytes);
      if (!packet.ok) return strike(seat, 'malformed input packet', { error: packet.error });
      const elapsedMs = clock.now() - playing.startedAtMs;
      const expectedFrame = Math.floor((elapsedMs * FRAMES_PER_SECOND) / 1000);
      const { startFrame, inputs } = packet.value;
      const added = playing.referee.addInputs(seat, startFrame, inputs, expectedFrame);
      if (!added.ok) {
        return strike(seat, 'input packet refused', {
          error: added.error,
          startFrame,
          expectedFrame,
        });
      }
      const opponent = players[other(seat)];
      if (opponent?.isConnected && opponent.isReady) {
        ports.sendBytes(other(seat), Msg.NetInput, bytes);
      }
      const outcome = playing.referee.outcome;
      if (outcome) finish(outcome.winner, 'score');
      return 'ok';
    },
    drain: () => {
      isDraining = true;
      ports.setJoinable(false);
      if (phase !== 'playing') ports.close('server-restarting', 'The server is restarting.');
    },
    dispose: clearTimer,
    get phase() {
      return phase;
    },
  };
}
