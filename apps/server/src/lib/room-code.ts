import { randomInt } from 'node:crypto';

import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@zodiac/protocol';

/**
 * A private room code (P4.5): 6 characters from a 31-letter alphabet, about 887 million codes.
 * Unpredictable (crypto), so codes can't be guessed in order; guessing at random is rate-limited.
 */
export function randomRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}
