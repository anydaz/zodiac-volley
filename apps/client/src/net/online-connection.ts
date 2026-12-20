import type { Client, Room } from '@colyseus/sdk';
import {
  decodeInputRuns,
  ERROR_CODES,
  Msg,
  parseServerMessage,
  PROTOCOL_VERSION,
  type ErrorCode,
  type MatchEnd,
  type MatchResult,
  type MatchStart,
  type ProtocolCharacterId,
  type RoomMode,
  type RoomState,
  type Seat,
  type ServerMessage,
  type ServerMessageName,
} from '@zodiac/protocol';

import { createColyseusTransport, type ColyseusTransport } from './colyseus-transport';

/** Matchmaking name of the server's match room. */
const MATCH_ROOM = 'match';

/** How often we measure the round trip to the server while in a room. */
const PING_INTERVAL_MS = 1000;
/** Round trips kept; the input delay of the next match is chosen from them. */
const PING_SAMPLES = 10;

/** Why online play stopped, for the UI. */
export type OnlineError = ErrorCode | 'unreachable' | 'connection-lost';

/** What the online screens show. Rebuilt and pushed on every change. */
export type OnlineView = {
  readonly status: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  readonly error: OnlineError | null;
  readonly seat: Seat | null;
  /** The private room's code to share; `null` in quick match. */
  readonly code: string | null;
  readonly room: RoomState | null;
  readonly isOpponentConnected: boolean;
  /** The last match's official result, until the next one starts. */
  readonly end: MatchEnd | null;
};

export const IDLE_VIEW: OnlineView = {
  status: 'idle',
  error: null,
  seat: null,
  code: null,
  room: null,
  isOpponentConnected: true,
  end: null,
};

/** A match to play: from its start, or resumed after a reconnect with every logged input. */
export type MatchBegin = {
  readonly start: MatchStart;
  readonly seat: Seat;
  readonly history: readonly [number[], number[]] | null;
};

export type OnlineEvents = {
  readonly onView: (view: OnlineView) => void;
  readonly onMatchBegin: (match: MatchBegin) => void;
  /** The opponent rejoined with a fresh session (their tick count restarted). */
  readonly onOpponentBack: () => void;
  readonly onMatchEnd: (end: MatchEnd) => void;
};

export type OnlineConnection = {
  quickMatch: () => Promise<void>;
  createRoom: () => Promise<void>;
  joinRoom: (code: string) => Promise<void>;
  selectCharacter: (character: ProtocolCharacterId) => void;
  lock: () => void;
  rematch: () => void;
  reportResult: (result: MatchResult) => void;
  /** Leaves the room for good (a forfeit mid-match) and goes back to idle. */
  leave: () => void;
  /** The netcode transport of the current room, or `null` when not in one. */
  readonly transport: ColyseusTransport | null;
  /** Recent round trips to the server in ms, newest last; empty until the first returns. */
  readonly pingSamplesMs: readonly number[];
  readonly view: OnlineView;
};

/**
 * The client's side of online play (P4.9): matchmaking, the match room and its messages, and
 * reconnecting after a drop (P4.6). Every server message is checked against the protocol
 * schemas; bad ones are dropped and logged. The Colyseus SDK loads on first use, so offline
 * players never download it.
 */
export function createOnlineConnection(
  server: {
    readonly url: string;
    /** Sent on every join; the server takes our user id from it (P5.3). */
    readonly accessToken: () => Promise<string | null>;
  },
  events: OnlineEvents,
): OnlineConnection {
  let view: OnlineView = IDLE_VIEW;
  let room: Room | null = null;
  let transport: ColyseusTransport | null = null;
  let isLeaving = false;
  const pingSamplesMs: number[] = [];
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  const stopPinging = (): void => {
    if (pingTimer !== null) clearInterval(pingTimer);
    pingTimer = null;
  };

  /** Measures the round trip now and then, so a match starts with a recent ping. */
  const startPinging = (r: Room): void => {
    stopPinging();
    pingSamplesMs.length = 0;
    const measure = (): void => {
      if (!r.connection.isOpen) return;
      r.ping((ms) => {
        pingSamplesMs.push(ms);
        if (pingSamplesMs.length > PING_SAMPLES) pingSamplesMs.shift();
      });
    };
    measure();
    pingTimer = setInterval(measure, PING_INTERVAL_MS);
  };
  /** Bumped by every join and leave; a join that finds it changed has been replaced. */
  let joinAttempt = 0;

  const update = (changes: Partial<OnlineView>): void => {
    view = { ...view, ...changes };
    events.onView(view);
  };

  const on = <N extends ServerMessageName>(
    r: Room,
    name: N,
    handle: (payload: ServerMessage<N>) => void,
  ): void => {
    r.onMessage(name, (payload: unknown) => {
      const parsed = parseServerMessage(name, payload);
      if (parsed.ok) handle(parsed.value);
      else console.warn(`Dropped an invalid ${name} message:`, parsed.error);
    });
  };

  const attach = (r: Room): void => {
    room = r;
    transport = createColyseusTransport({
      send: (type, payload) => r.send(type, payload),
      sendBytes: (type, bytes) => r.sendBytes(type, bytes),
    });
    const t = transport;
    on(r, Msg.RoomWelcome, ({ seat, code }) => update({ status: 'connected', seat, code }));
    on(r, Msg.RoomState, (state) =>
      update({ room: state, ...(state.phase === 'finished' ? {} : { end: null }) }),
    );
    on(r, Msg.MatchCountdown, () => undefined);
    on(r, Msg.MatchStart, (start) => {
      t.reset();
      if (view.seat !== null) events.onMatchBegin({ start, seat: view.seat, history: null });
    });
    on(r, Msg.MatchResume, ({ inputs, ...start }) => {
      t.reset();
      if (view.seat === null) return;
      const history = [decodeInputRuns(inputs[0]), decodeInputRuns(inputs[1])] as const;
      events.onMatchBegin({ start, seat: view.seat, history: [history[0], history[1]] });
    });
    on(r, Msg.MatchEnd, (end) => {
      update({ end });
      events.onMatchEnd(end);
    });
    on(r, Msg.OpponentStatus, ({ isConnected }) => {
      update({ isOpponentConnected: isConnected });
      if (isConnected) events.onOpponentBack();
    });
    on(r, Msg.RoomError, ({ code, message }) => {
      console.warn('Server closed the room:', code, message);
      update({ status: 'error', error: code });
    });
    r.onMessage(Msg.NetInput, (bytes: Uint8Array) => t.deliverInput(bytes));
    on(r, Msg.NetDesync, (report) => t.deliverDesync(report));

    r.onDrop(() => update({ status: 'reconnecting' }));
    r.onReconnect(() => {
      update({ status: 'connected' });
      // The SDK calls this before it acknowledges the rejoin; the server would drop a message
      // sent now, so `room:ready` waits a tick.
      setTimeout(() => r.send(Msg.RoomReady, {}), 0);
    });
    r.onLeave(() => {
      stopPinging();
      room = null;
      transport = null;
      if (isLeaving) return;
      if (view.status !== 'error') update({ status: 'error', error: 'connection-lost' });
    });
    // Handlers are in place: now the server may talk to us.
    r.send(Msg.RoomReady, {});
    startPinging(r);
  };

  const join = async (how: (client: Client) => Promise<Room>): Promise<void> => {
    leaveRoom();
    const attempt = ++joinAttempt;
    isLeaving = false;
    update({ ...IDLE_VIEW, status: 'connecting' });
    try {
      const [{ Client }, token] = await Promise.all([
        import('@colyseus/sdk'),
        server.accessToken(),
      ]);
      if (attempt !== joinAttempt) return;
      // A header on the matchmaking request, so the token never lands in a socket URL.
      const auth = token ? { headers: { authorization: `Bearer ${token}` } } : {};
      const joined = await how(new Client(server.url, auth));
      // Replaced by a newer join or a leave while connecting: give the seat back at once,
      // or the server keeps a player nobody controls (and may pair someone with them).
      if (attempt !== joinAttempt) {
        void joined.leave();
        return;
      }
      attach(joined);
    } catch (error) {
      if (attempt === joinAttempt) update({ status: 'error', error: joinError(error) });
    }
  };

  const options = (mode: RoomMode) => ({ protocolVersion: PROTOCOL_VERSION, mode });

  const leaveRoom = (): void => {
    stopPinging();
    joinAttempt++;
    isLeaving = true;
    void room?.leave();
    room = null;
    transport = null;
  };

  const send = (type: string, payload: object): void => room?.send(type, payload);

  return {
    quickMatch: () => join((client) => client.joinOrCreate(MATCH_ROOM, options('quick'))),
    createRoom: () => join((client) => client.create(MATCH_ROOM, options('private'))),
    joinRoom: (code) =>
      join((client) => client.joinById(code.trim().toUpperCase(), options('private'))),
    selectCharacter: (character) => send(Msg.SelectCharacter, { character }),
    lock: () => send(Msg.SelectLock, {}),
    rematch: () => send(Msg.MatchRematch, {}),
    reportResult: (result) => send(Msg.MatchResult, result),
    leave: () => {
      leaveRoom();
      update(IDLE_VIEW);
    },
    get transport() {
      return transport;
    },
    get pingSamplesMs() {
      return pingSamplesMs;
    },
    get view() {
      return view;
    },
  };
}

/** Our error codes travel as the join error's message; Colyseus' own failures are mapped. */
function joinError(error: unknown): OnlineError {
  const message = error instanceof Error ? error.message : String(error);
  const known = ERROR_CODES.find((code) => code === message);
  if (known) return known;
  if (/not found|invalid.*room/i.test(message)) return 'room-not-found';
  return 'unreachable';
}
