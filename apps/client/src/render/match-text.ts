import type { CharacterId, Direction, Side } from '@zodiac/sim';

/**
 * Every string the match renderer shows. The instance comes from `ui/strings.ts` through
 * `main.ts`, so all user-facing text stays in one place and `render` never imports `ui`.
 */
export type MatchText = {
  readonly firstTo: (winScore: number) => string;
  readonly ready: string;
  /** "You score!", "CPU scores!", "Player 2 scores!". */
  readonly pointScored: (scorer: Side) => string;
  readonly characterName: (id: CharacterId) => string;
  readonly skillName: (id: CharacterId) => string;
  /** Popup over a player who starts their skill. */
  readonly skillShout: (id: CharacterId) => string;
  readonly skillReady: string;
  /** A skill armed and waiting for its moment (the Rat's trick). */
  readonly skillArmed: string;
  /** A duration in seconds, already formatted ("3", "0.6"). */
  readonly seconds: (value: string) => string;
  readonly plowBanner: (owner: CharacterId, secondsLeft: number) => string;
  readonly windBanner: (dir: Direction, secondsLeft: number) => string;
  readonly petrified: string;
  /** Popup over a player a Tiger's roar has panicked. */
  readonly panicked: string;
  /** Popups for a Dog's Fetch!: the catch, the spit, and a spit that scores. */
  readonly chomp: string;
  readonly ptoo: string;
  readonly goodBoy: string;
};
