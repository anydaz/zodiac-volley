import { randomInt } from 'node:crypto';

import {
  CloseCode,
  matchMaker,
  Room,
  ServerError,
  type AuthContext,
  type Client,
} from '@colyseus/core';
import {
  isCompatibleProtocol,
  Msg,
  parseJoinOptions,
  PROTOCOL_CHARACTER_IDS,
  type ErrorCode,
  type ProtocolCharacterId,
  type RoomMode,
  type Seat,
} from '@zodiac/protocol';

import { authorizeJoin, type Identity, type VerifyToken } from '../auth/verify-token.ts';
import type { Logger } from '../lib/logger.ts';
import { randomRoomCode } from '../lib/room-code.ts';
import { createMatchFlow, type FlowSettings, type MatchFlow } from '../services/match-flow.ts';

/** Matchmaking name of the match room. */
export const MATCH_ROOM = 'match';

/** Messages a client may send per second before Colyseus disconnects it (inputs are 60/s). */
const MAX_MESSAGES_PER_SECOND = 120;

/** Tries at a free private code before giving up (a clash is already one in millions). */
const CODE_ATTEMPTS = 10;

export type MatchRoomDeps = {
  readonly logger: Logger;
  readonly settings: FlowSettings;
  /** Checks players' access tokens; null when accounts aren't configured (anyone may join). */
  readonly verifyToken: VerifyToken | null;
};

/** Client-facing join errors carry the protocol's error code as their message. */
const joinError = (status: number, code: ErrorCode): ServerError => new ServerError(status, code);

type SeatData = { seat: Seat };

/**
 * The Colyseus room class for one 1v1 match, closed over its dependencies. Thin by design
 * (backend.md → Rooms): it maps sessions to seats and hands everything to `MatchFlow`.
 */
export function createMatchRoomClass(deps: MatchRoomDeps) {
  return class MatchRoom extends Room {
    override maxClients = 2;
    override maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;
    private readonly seats = new Map<Seat, Client>();
    private flow: MatchFlow | null = null;
    private log: Logger = deps.logger;

    override async onCreate(options: unknown): Promise<void> {
      // No Colyseus state: gameplay goes through messages. The room clock still ticks.
      this.patchRate = null;
      const parsed = parseJoinOptions(options);
      const mode: RoomMode = parsed.ok ? parsed.value.mode : 'quick';
      let code: string | null = null;
      if (mode === 'private') {
        code = await this.freeCode();
        this.roomId = code;
        await this.setPrivate(true);
      }
      this.log = deps.logger.child({ roomId: this.roomId, mode });

      this.flow = createMatchFlow({
        settings: deps.settings,
        logger: this.log,
        code,
        randomSeed: () => randomInt(0, 0x1_0000_0000),
        randomCharacter: () =>
          PROTOCOL_CHARACTER_IDS[randomInt(PROTOCOL_CHARACTER_IDS.length)] as ProtocolCharacterId,
        clock: {
          now: () => this.clock.currentTime,
          after: (ms, run) => {
            const delayed = this.clock.setTimeout(run, ms);
            return { cancel: () => delayed.clear() };
          },
        },
        ports: {
          send: (seat, name, payload) => this.seats.get(seat)?.send(name, payload),
          sendBytes: (seat, name, bytes) => this.seats.get(seat)?.sendBytes(name, bytes),
          setJoinable: (isJoinable) => void (isJoinable ? this.unlock() : this.lock()),
          close: (errorCode, message) => {
            for (const client of this.clients)
              client.send(Msg.RoomError, { code: errorCode, message });
            void this.disconnect(CloseCode.SERVER_SHUTDOWN);
          },
          kick: (seat, reason) => {
            const client = this.seats.get(seat);
            client?.send(Msg.RoomError, { code: 'invalid-message', message: reason });
            client?.leave(CloseCode.WITH_ERROR, reason);
          },
        },
      });

      // Oversized packets are refused by the decoder before it reads them (P4.8).
      this.onMessageBytes(Msg.NetInput, (client, bytes: Uint8Array) => {
        const seat = this.seatOf(client);
        if (seat !== null) this.flow?.input(seat, bytes);
      });
      this.onMessage('*', (client, type, payload) => {
        const seat = this.seatOf(client);
        if (seat !== null) this.flow?.message(seat, String(type), payload);
      });
    }

    /**
     * Runs on the matchmaking request, before a seat is reserved. The token arrives in its
     * `Authorization` header (never the socket URL); the identity comes from it only.
     */
    static override async onAuth(
      token: string | undefined,
      options: unknown,
      _context: AuthContext,
    ): Promise<Identity | true> {
      const parsed = parseJoinOptions(options);
      if (!parsed.ok) throw joinError(400, 'invalid-message');
      if (!isCompatibleProtocol(parsed.value.protocolVersion)) {
        throw joinError(426, 'protocol-mismatch');
      }
      // Quick match and private rooms take guests; the ranked queue (P5.5) will require accounts.
      const auth = await authorizeJoin(token, deps.verifyToken, { requiresAccount: false });
      if (!auth.ok) throw joinError(auth.refusal === 'auth-failed' ? 401 : 403, auth.refusal);
      return auth.identity ?? true;
    }

    override onJoin(client: Client): void {
      const seat = this.flow?.join() ?? null;
      if (seat === null) throw joinError(409, 'room-full');
      client.userData = { seat } satisfies SeatData;
      this.seats.set(seat, client);
      const userId = (client.auth as Identity | undefined)?.userId ?? null;
      this.log.info({ seat, sessionId: client.sessionId, userId }, 'player joined');
    }

    override onDrop(client: Client): void {
      const seat = this.seatOf(client);
      if (seat === null) return;
      this.seats.delete(seat);
      const windowMs = this.flow?.drop(seat) ?? null;
      // Without a reconnect window Colyseus goes on to onLeave, which frees the seat.
      // A window that runs out (or a room closing) rejects; Colyseus then calls onLeave.
      if (windowMs !== null) this.allowReconnection(client, windowMs / 1000).catch(() => undefined);
    }

    override onReconnect(client: Client): void {
      const seat = this.seatOf(client);
      if (seat === null) return;
      this.seats.set(seat, client);
      this.flow?.reconnect(seat);
    }

    override onLeave(client: Client): void {
      const seat = this.seatOf(client);
      if (seat === null) return;
      if (this.seats.get(seat) === client) this.seats.delete(seat);
      this.flow?.leave(seat);
    }

    override onDispose(): void {
      this.flow?.dispose();
      this.log.debug('room disposed');
    }

    override onUncaughtException(error: unknown, methodName: string): void {
      // One broken room must not take the process down (backend.md → Logging & errors).
      this.log.error({ err: error, methodName }, 'room error, closing the room');
      for (const client of this.clients) {
        client.send(Msg.RoomError, { code: 'invalid-message', message: 'The match hit an error.' });
      }
      void this.disconnect(CloseCode.WITH_ERROR);
    }

    /** The server is shutting down (see app.ts). */
    drain(): void {
      this.flow?.drain();
    }

    private seatOf(client: Client): Seat | null {
      const data = client.userData as SeatData | undefined;
      return data?.seat ?? null;
    }

    private async freeCode(): Promise<string> {
      for (let i = 0; i < CODE_ATTEMPTS; i++) {
        const code = randomRoomCode();
        if ((await matchMaker.query({ roomId: code })).length === 0) return code;
      }
      throw new Error('no free private room code');
    }
  };
}
