import { describe, expect, it } from 'vitest';

import { cleanRoomCode } from './room-code';

describe('cleanRoomCode', () => {
  it('upper-cases and drops what a code can’t contain', () => {
    expect(cleanRoomCode(' k7-pq 2m ')).toBe('K7PQ2M');
    expect(cleanRoomCode('O0I1L')).toBe('');
  });

  it('stops at six characters', () => {
    expect(cleanRoomCode('ABCDEFGH')).toBe('ABCDEF');
  });
});
