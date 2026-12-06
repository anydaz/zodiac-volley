import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@zodiac/protocol';

export { ROOM_CODE_LENGTH };

const ALLOWED = new Set(ROOM_CODE_ALPHABET);

/** What the code field keeps of what was typed: upper case, code letters only, 6 at most. */
export function cleanRoomCode(raw: string): string {
  return [...raw.toUpperCase()]
    .filter((c) => ALLOWED.has(c))
    .join('')
    .slice(0, ROOM_CODE_LENGTH);
}
