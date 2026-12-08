/** Bump on every breaking message change. The server rejects clients on another version. */
export const PROTOCOL_VERSION = 13;

/** True when a client on `clientVersion` may join this server. */
export function isCompatibleProtocol(clientVersion: number): boolean {
  return clientVersion === PROTOCOL_VERSION;
}
