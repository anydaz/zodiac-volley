import { PROTOCOL_VERSION } from '@zodiac/protocol';

export type HealthResponse = {
  status: 'ok';
  protocolVersion: number;
};

/** Body of `GET /health`: lets Fly.io checks and clients see the server is up and which protocol it speaks. */
export function healthResponse(): HealthResponse {
  return { status: 'ok', protocolVersion: PROTOCOL_VERSION };
}
