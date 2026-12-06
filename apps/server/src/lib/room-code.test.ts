import { roomCodeSchema } from '@zodiac/protocol';
import { describe, expect, it } from 'vitest';

import { randomRoomCode } from './room-code.ts';

describe('randomRoomCode', () => {
  it('makes valid, varied codes', () => {
    const codes = Array.from({ length: 200 }, randomRoomCode);
    for (const code of codes) expect(roomCodeSchema.safeParse(code).success).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(195);
  });
});
