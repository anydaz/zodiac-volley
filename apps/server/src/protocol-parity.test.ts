import { PROTOCOL_CHARACTER_IDS } from '@zodiac/protocol';
import { CHARACTER_IDS } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

// protocol may only depend on zod, so it keeps its own copy of the roster; the server sees both.
describe('protocol and sim', () => {
  it('accept the same characters', () => {
    expect([...PROTOCOL_CHARACTER_IDS]).toEqual([...CHARACTER_IDS]);
  });
});
