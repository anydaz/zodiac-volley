import { PROTOCOL_VERSION } from '@zodiac/protocol';
import { describe, expect, it } from 'vitest';

import { healthResponse } from './health.ts';

describe('healthResponse', () => {
  it('reports ok and the protocol version the server speaks', () => {
    expect(healthResponse(false)).toEqual({ status: 'ok', protocolVersion: PROTOCOL_VERSION });
  });

  it('says when the server is draining for shutdown', () => {
    expect(healthResponse(true).status).toBe('draining');
  });
});
