import type { CharacterId, Direction, Side } from '@zodiac/sim';

// Every user-facing string, in one place (frontend.md → Svelte UI). Ready for translation.

export type CharacterText = {
  readonly name: string;
  readonly skillName: string;
  readonly skillDescription: string;
};

export const CHARACTER_TEXT: Readonly<Record<CharacterId, CharacterText>> = {
  ox: {
    name: 'Ox',
    skillName: 'Plow the Field',
    skillDescription: 'Stomp! The net slides toward you: your court ¼, theirs ¾ for 4s.',
  },
  snake: {
    name: 'Snake',
    skillName: 'Stone Gaze',
    skillDescription: 'One glare and the opponent instantly turns to stone for 0.6s.',
  },
  rabbit: {
    name: 'Rabbit',
    skillName: 'Moon Leap',
    skillDescription: 'A floaty super jump for a high, steep spike. Use on the ground.',
  },
  dragon: {
    name: 'Dragon',
    skillName: 'Storm Wind',
    skillDescription: 'A 3s gale blows the ball toward the opponent’s side.',
  },
};

/** Who's who in a match: "You" and "CPU", or "Player 1" and "Player 2". */
export function sideName(side: Side, isVsCpu: boolean): string {
  if (isVsCpu) return side === 0 ? 'You' : 'CPU';
  return `Player ${side + 1}`;
}

/** Text drawn inside a match (the renderer's `MatchText`). */
export function matchText(isVsCpu: boolean) {
  return {
    firstTo: (winScore: number) => `First to ${winScore}`,
    ready: 'Ready?',
    pointScored: (scorer: Side) =>
      isVsCpu && scorer === 0 ? 'You score!' : `${sideName(scorer, isVsCpu)} scores!`,
    characterName: (id: CharacterId) => CHARACTER_TEXT[id].name,
    skillName: (id: CharacterId) => CHARACTER_TEXT[id].skillName,
    skillShout: (id: CharacterId) => `${CHARACTER_TEXT[id].skillName}!`,
    skillReady: 'READY',
    seconds: (value: string) => `${value}s`,
    plowBanner: (owner: CharacterId, secondsLeft: number) =>
      `${CHARACTER_TEXT[owner].name} plows the field! ${secondsLeft}s`,
    windBanner: (dir: Direction, secondsLeft: number) =>
      `Storm Wind ${dir > 0 ? '→' : '←'} ${secondsLeft}s`,
    petrified: 'Petrified!',
  };
}
