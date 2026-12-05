import { PROTOCOL_VERSION } from '@zodiac/protocol';

export type HealthResponse = {
  status: 'ok' | 'draining';
  protocolVersion: number;
};

/**
 * Body of `GET /healthz`: the process is up, and which protocol it speaks. Stays 200 while
 * draining for shutdown, so the platform doesn't restart a server that is finishing matches.
 */
export function healthResponse(isDraining: boolean): HealthResponse {
  return { status: isDraining ? 'draining' : 'ok', protocolVersion: PROTOCOL_VERSION };
}
