import { z } from 'zod';

import type { Result } from './result.ts';

/**
 * Every JSON message name, `noun:verb`. Never reuse a name with a different shape: add a new name
 * or bump `PROTOCOL_VERSION`. Input packets are binary (`input-codec.ts`), not listed here.
 */
export const Msg = {
  // Client → server
  SelectCharacter: 'select:character',
  SelectLock: 'select:lock',
  MatchResult: 'match:result',
  MatchRematch: 'match:rematch',
  // Client → server, relayed to the opponent
  NetDesync: 'net:desync',
  // Server → client
  RoomWelcome: 'room:welcome',
  RoomState: 'room:state',
  RoomError: 'room:error',
  MatchCountdown: 'match:countdown',
  MatchStart: 'match:start',
  MatchEnd: 'match:end',
} as const;

export type MsgName = (typeof Msg)[keyof typeof Msg];

/**
 * Character ids the protocol accepts. Kept here because `protocol` may depend on nothing but zod;
 * a server test checks it matches `@zodiac/sim`'s `CHARACTER_IDS`.
 */
export const PROTOCOL_CHARACTER_IDS = ['ox', 'snake', 'rabbit', 'dragon'] as const;

const uint32 = z.int().min(0).max(0xffff_ffff);
const frame = uint32;
const durationMs = z.int().min(0).max(600_000);

export const seatSchema = z.union([z.literal(0), z.literal(1)]);
export type Seat = z.infer<typeof seatSchema>;

export const characterIdSchema = z.enum(PROTOCOL_CHARACTER_IDS);
export type ProtocolCharacterId = z.infer<typeof characterIdSchema>;

/** Room phases, in order. Messages not allowed in the current phase are rejected. */
export const ROOM_PHASES = ['lobby', 'select', 'countdown', 'playing', 'finished'] as const;
export const roomPhaseSchema = z.enum(ROOM_PHASES);
export type RoomPhase = z.infer<typeof roomPhaseSchema>;

/** Error codes the server reports, in `room:error` or as a rejected join. */
export const ERROR_CODES = [
  'protocol-mismatch',
  'room-full',
  'room-not-found',
  'invalid-message',
  'wrong-phase',
  'rate-limited',
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Options a client passes when joining a room. `protocolVersion` is checked first. */
export const joinOptionsSchema = z.strictObject({
  protocolVersion: z.int(),
});
export type JoinOptions = z.infer<typeof joinOptionsSchema>;

// ---- Client → server ----

export const selectCharacterSchema = z.strictObject({ character: characterIdSchema });
export type SelectCharacter = z.infer<typeof selectCharacterSchema>;

export const selectLockSchema = z.strictObject({});
export type SelectLock = z.infer<typeof selectLockSchema>;

/** What a client saw at the end of the match. Only used to detect desync or cheating (P4.7). */
export const matchResultSchema = z.strictObject({
  /** Frame the match ended on. */
  frame,
  /** The client's `hashState` at `frame`. */
  hash: uint32,
  winner: seatSchema,
});
export type MatchResult = z.infer<typeof matchResultSchema>;

export const matchRematchSchema = z.strictObject({});
export type MatchRematch = z.infer<typeof matchRematchSchema>;

/**
 * A peer's state at a checkpoint whose hash differed (netcode's desync report). The snapshot is
 * debug data the server only forwards and logs, so its shape is not checked here; the server
 * caps its size (P4.8).
 */
export const netDesyncSchema = z.strictObject({
  frame,
  snapshot: z.unknown(),
});
export type NetDesync = z.infer<typeof netDesyncSchema>;

// ---- Server → client ----

/** Sent once after joining: which side of the court this client plays. */
export const roomWelcomeSchema = z.strictObject({
  seat: seatSchema,
  protocolVersion: z.int(),
});
export type RoomWelcome = z.infer<typeof roomWelcomeSchema>;

export const roomPlayerSchema = z.strictObject({
  seat: seatSchema,
  character: characterIdSchema.nullable(),
  isLocked: z.boolean(),
  isConnected: z.boolean(),
});
export type RoomPlayer = z.infer<typeof roomPlayerSchema>;

/** The lobby picture, sent whenever it changes. Not sent per frame. */
export const roomStateSchema = z.strictObject({
  phase: roomPhaseSchema,
  players: z.array(roomPlayerSchema).max(2),
  /** Time left to pick in `select`; `null` in other phases. */
  selectTimeLeftMs: durationMs.nullable(),
});
export type RoomState = z.infer<typeof roomStateSchema>;

export const roomErrorSchema = z.strictObject({
  code: errorCodeSchema,
  message: z.string().max(200),
});
export type RoomError = z.infer<typeof roomErrorSchema>;

export const matchCountdownSchema = z.strictObject({ startsInMs: durationMs });
export type MatchCountdown = z.infer<typeof matchCountdownSchema>;

/** Everything both clients need to build the same `MatchConfig` and start simulating. */
export const matchStartSchema = z.strictObject({
  /** uint32 seed for the match RNG, picked by the server. */
  seed: uint32,
  /** Characters by seat. */
  characters: z.tuple([characterIdSchema, characterIdSchema]),
  winScore: z.int().min(1).max(99),
  /** First frame both peers simulate. */
  startFrame: frame,
});
export type MatchStart = z.infer<typeof matchStartSchema>;

export const MATCH_END_REASONS = ['score', 'forfeit', 'disconnect', 'desync'] as const;

/** The official result, decided by the server's re-simulation (P4.7). */
export const matchEndSchema = z.strictObject({
  /** `null` when nobody won, e.g. after a desync. */
  winner: seatSchema.nullable(),
  reason: z.enum(MATCH_END_REASONS),
  score: z.tuple([z.int().min(0), z.int().min(0)]),
});
export type MatchEnd = z.infer<typeof matchEndSchema>;

const clientSchemas = {
  [Msg.SelectCharacter]: selectCharacterSchema,
  [Msg.SelectLock]: selectLockSchema,
  [Msg.MatchResult]: matchResultSchema,
  [Msg.MatchRematch]: matchRematchSchema,
  [Msg.NetDesync]: netDesyncSchema,
} as const;

const serverSchemas = {
  [Msg.RoomWelcome]: roomWelcomeSchema,
  [Msg.RoomState]: roomStateSchema,
  [Msg.RoomError]: roomErrorSchema,
  [Msg.MatchCountdown]: matchCountdownSchema,
  [Msg.MatchStart]: matchStartSchema,
  [Msg.MatchEnd]: matchEndSchema,
  [Msg.NetDesync]: netDesyncSchema,
} as const;

export type ClientMessageName = keyof typeof clientSchemas;
export type ServerMessageName = keyof typeof serverSchemas;

/** Payload type of the client message `N`. */
export type ClientMessage<N extends ClientMessageName> = z.infer<(typeof clientSchemas)[N]>;
/** Payload type of the server message `N`. */
export type ServerMessage<N extends ServerMessageName> = z.infer<(typeof serverSchemas)[N]>;

// Typed as mapped types so indexing with a generic name keeps its payload type.
/** Schemas of messages clients send, by name. The server validates every one with these. */
export const clientMessageSchemas: {
  readonly [N in ClientMessageName]: z.ZodType<ClientMessage<N>>;
} = clientSchemas;

/** Schemas of messages the server sends, by name. Clients validate with these too. */
export const serverMessageSchemas: {
  readonly [N in ServerMessageName]: z.ZodType<ServerMessage<N>>;
} = serverSchemas;

/** Validates the payload of client message `name`. Never throws. */
export function parseClientMessage<N extends ClientMessageName>(
  name: N,
  payload: unknown,
): Result<ClientMessage<N>, string> {
  return toResult(clientMessageSchemas[name].safeParse(payload));
}

/** Validates the payload of server message `name`. Never throws. */
export function parseServerMessage<N extends ServerMessageName>(
  name: N,
  payload: unknown,
): Result<ServerMessage<N>, string> {
  return toResult(serverMessageSchemas[name].safeParse(payload));
}

/** Validates a client's join options. Never throws. */
export function parseJoinOptions(options: unknown): Result<JoinOptions, string> {
  return toResult(joinOptionsSchema.safeParse(options));
}

function toResult<T>(parsed: z.ZodSafeParseResult<T>): Result<T, string> {
  return parsed.success
    ? { ok: true, value: parsed.data }
    : { ok: false, error: z.prettifyError(parsed.error) };
}
