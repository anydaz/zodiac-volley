/** Bump on every breaking message change. The server rejects clients on another version. */
<<<<<<< HEAD
export const PROTOCOL_VERSION = 10;
=======
export const PROTOCOL_VERSION = 12;
>>>>>>> origin/main

/** True when a client on `clientVersion` may join this server. */
export function isCompatibleProtocol(clientVersion: number): boolean {
  return clientVersion === PROTOCOL_VERSION;
}
