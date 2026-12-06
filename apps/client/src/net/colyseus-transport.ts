import type { DesyncMessage, InputMessage, NetMessage, Transport } from '@zodiac/netcode';
import {
  decodeInputPacket,
  encodeInputPacket,
  Msg,
  parseServerMessage,
  type InputPacket,
} from '@zodiac/protocol';

/** The two calls the transport needs from a joined Colyseus room. */
export type RoomSender = {
  readonly send: (type: string, payload: unknown) => void;
  readonly sendBytes: (type: string, bytes: Uint8Array) => void;
};

/** Ticks one packet can say an echo was held: the field is a uint16. */
const MAX_ECHO_HELD_TICKS = 0xffff;

/**
 * The netcode `Transport` over the match room (P4.9): input messages travel as binary packets
 * the server logs and relays, desync reports as JSON. The room's message handlers feed
 * `deliverInput` and `deliverDesync`; the peer session drains them each tick.
 */
export type ColyseusTransport = Transport & {
  /** A `net:input` packet from the opponent. Malformed ones are dropped and logged. */
  deliverInput: (bytes: Uint8Array) => void;
  /** A `net:desync` report from the opponent. */
  deliverDesync: (payload: unknown) => void;
  /** Forgets anything queued, before a new match or a resume. */
  reset: () => void;
};

export function createColyseusTransport(room: RoomSender): ColyseusTransport {
  let inbox: NetMessage[] = [];

  return {
    send: (message) => {
      if (message.type === 'input') {
        room.sendBytes(Msg.NetInput, encodeInputPacket(toPacket(message)));
      } else {
        room.send(Msg.NetDesync, { frame: message.frame, snapshot: message.snapshot });
      }
    },
    receive: () => {
      const arrived = inbox;
      inbox = [];
      return arrived;
    },
    deliverInput: (bytes) => {
      const packet = decodeInputPacket(bytes);
      if (!packet.ok) {
        console.warn('Dropped a malformed input packet:', packet.error);
        return;
      }
      inbox.push({ type: 'input', ...packet.value, inputs: [...packet.value.inputs] });
    },
    deliverDesync: (payload) => {
      const parsed = parseServerMessage(Msg.NetDesync, payload);
      if (!parsed.ok) {
        console.warn('Dropped a malformed desync report:', parsed.error);
        return;
      }
      // Debug data from the other peer, only ever logged next to our own state.
      inbox.push({
        type: 'desync',
        frame: parsed.value.frame,
        snapshot: parsed.value.snapshot as DesyncMessage['snapshot'],
      });
    },
    reset: () => {
      inbox = [];
    },
  };
}

function toPacket(message: InputMessage): InputPacket {
  return {
    startFrame: message.startFrame,
    inputs: message.inputs,
    ackFrame: message.ackFrame,
    frame: message.frame,
    advantageFrames: Number.isFinite(message.advantageFrames) ? message.advantageFrames : 0,
    tick: message.tick,
    echoTick: message.echoTick,
    echoHeldTicks: Math.min(message.echoHeldTicks, MAX_ECHO_HELD_TICKS),
    checkpoint: message.checkpoint,
  };
}
