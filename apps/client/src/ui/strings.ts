import { CHARACTER_IDS, type CharacterId, type Direction, type Side } from '@zodiac/sim';

// Every user-facing string, in one place (frontend.md → Svelte UI). Ready for translation.

export type CharacterText = {
  readonly name: string;
  readonly skillName: string;
  readonly skillDescription: string;
};

export const CHARACTER_TEXT: Readonly<Record<CharacterId, CharacterText>> = {
  rat: {
    name: 'Rat',
    skillName: 'Decoy Split',
    skillDescription:
      'Ball on your side: as it next crosses the net it splits in two. Only one is real.',
  },
  ox: {
    name: 'Ox',
    skillName: 'Plow the Field',
    skillDescription: 'Stomp! The net slides toward you: your court 1/4, theirs 3/4 for 4s.',
  },
  tiger: {
    name: 'Tiger',
    skillName: 'Terrifying Roar',
    skillDescription:
      'Roar any time: a shockwave rolls across the court. No dodging it: left and right swap for 2s!',
  },
  rabbit: {
    name: 'Rabbit',
    skillName: 'Moon Leap',
    skillDescription: 'For 8s: higher jumps, and spikes that slam down steeper from up high.',
  },
  dragon: {
    name: 'Dragon',
    skillName: 'Storm Wind',
    skillDescription: 'A 4s gale blows the ball toward the opponent’s side.',
  },
  snake: {
    name: 'Snake',
    skillName: 'Stone Gaze',
    skillDescription: 'One glare and the opponent instantly turns to stone for 1s.',
  },
  horse: {
    name: 'Horse',
    skillName: 'Show Jump',
    skillDescription:
      'Neigh! A show-jumping fence drops in the middle of their court for 5s. Jump it or bonk!',
  },
  goat: {
    name: 'Goat',
    skillName: 'Mountain',
    skillDescription: 'Stomp! Your whole side and the net rise up for 5s. Hit over that!',
  },
  monkey: {
    name: 'Monkey',
    skillName: 'Hair Clone',
    skillDescription:
      'Any time: two clones pop onto your head for 6s. A monkey tower tall enough to spike over the net!',
  },
  rooster: {
    name: 'Rooster',
    skillName: 'Rooster’s Perch',
    skillDescription:
      'From the sand: flap onto a nest on the net for 6s. Jump, bump and spike from up there!',
  },
  dog: {
    name: 'Dog',
    skillName: 'Fetch!',
    skillDescription:
      'Catch the next ball in your mouth and jump extra high. Spit it back with a 1.5× Tiger-power spike. Good boy!',
  },
  pig: {
    name: 'Pig',
    skillName: 'Mud Bath',
    skillDescription:
      'Belly-flop any time: mud covers their court for 4s. They run slower and can only squelch-hop. No spikes!',
  },
};

/** Who's who in a match: "You" and "CPU", or "Player 1" and "Player 2". */
export function sideName(side: Side, isVsCpu: boolean): string {
  if (isVsCpu) return side === 0 ? 'You' : 'CPU';
  return `Player ${side + 1}`;
}

/** Text drawn inside a match (the renderer's `MatchText`). */
export function matchText(isVsCpu: boolean) {
  return withScoreText((scorer) =>
    isVsCpu && scorer === 0 ? 'You score!' : `${sideName(scorer, isVsCpu)} scores!`,
  );
}

/** Match text online: we play `seat`, the other side is the rival. */
export function onlineMatchText(seat: Side) {
  return withScoreText((scorer) => (scorer === seat ? 'You score!' : 'Rival scores!'));
}

function withScoreText(pointScored: (scorer: Side) => string) {
  return {
    firstTo: (winScore: number) => `First to ${winScore}`,
    ready: 'Ready?',
    pointScored,
    characterName: (id: CharacterId) => CHARACTER_TEXT[id].name,
    skillName: (id: CharacterId) => CHARACTER_TEXT[id].skillName,
    // "Fetch!" already shouts.
    skillShout: (id: CharacterId) => {
      const name = CHARACTER_TEXT[id].skillName;
      return name.endsWith('!') ? name : `${name}!`;
    },
    skillReady: 'READY',
    skillArmed: 'ARMED',
    seconds: (value: string) => `${value}s`,
    plowBanner: (owner: CharacterId, secondsLeft: number) =>
      `${CHARACTER_TEXT[owner].name} plows the field! ${secondsLeft}s`,
    windBanner: (dir: Direction, secondsLeft: number) =>
      `Storm Wind ${dir > 0 ? '→' : '←'} ${secondsLeft}s`,
    petrified: 'Petrified!',
    panicked: 'Panic!',
    chomp: 'Chomp!',
    ptoo: 'Ptoo!',
    goodBoy: 'Good boy!',
  };
}

/** Menu, overlay and settings text. */
export const STRINGS = {
  title: {
    logo: 'ZODIAC VOLLEY',
    tagline: `${CHARACTER_IDS.length} of 12 animals`,
    play: 'Play',
    account: 'Account',
    settings: 'Settings',
    hint: '↑ ↓ to choose · Enter to start',
  },
  modeSelect: {
    heading: 'Choose a mode',
    vsCpu: '1 Player  vs  CPU',
    versus: '2 Players',
    online: 'Online',
    back: 'Back',
  },
  online: {
    heading: 'Online',
    quickMatch: 'Quick match',
    createRoom: 'Create private room',
    joinRoom: 'Join with code',
    back: 'Back',
    joinHeading: 'Join a friend',
    codeLabel: 'Room code',
    codeHint: '6 letters and numbers',
    join: 'Join',
    connecting: 'Connecting…',
    searching: 'Looking for an opponent…',
    shareCode: 'Share this code with a friend',
    waitingFriend: 'Waiting for your friend to join…',
    you: 'YOU',
    rival: 'RIVAL',
    timeLeft: (seconds: number) => `${seconds}s to choose`,
    rivalPicking: 'Rival is choosing…',
    rivalReady: 'Rival is ready',
    getReady: 'Get ready!',
    selectHint: 'WASD or arrows to choose · Enter to confirm · Esc to leave',
    leave: 'Leave',
    reconnecting: 'Connection lost · reconnecting…',
    rivalDropped: 'Rival lost connection · waiting…',
    youWin: 'You win!',
    youLose: 'You lose!',
    noContest: 'No contest',
    reasons: {
      score: '',
      forfeit: 'Your rival left the match',
      disconnect: 'Your rival lost connection',
      desync: 'The match went out of sync',
    },
    rematch: 'Rematch',
    rematchSent: 'Waiting for rival…',
    rivalWantsRematch: 'Rival wants a rematch!',
    rivalLeft: 'Your rival has left',
    mainMenu: 'Main menu',
    errors: {
      'protocol-mismatch': 'A new version is out. Please refresh the page.',
      'room-full': 'That room is already full.',
      'room-not-found': 'No room with that code.',
      'invalid-message': 'Something went wrong in the match.',
      'wrong-phase': 'Something went wrong in the match.',
      'rate-limited': 'Too many tries. Wait a minute and try again.',
      'server-restarting': 'The server is restarting. Try again in a moment.',
      'auth-failed': 'Couldn’t check your account. Reload the page and try again.',
      'account-required': 'Sign in with Google or Discord to play this mode.',
      unreachable: 'Can’t reach the game server.',
      'connection-lost': 'Lost the connection to the server.',
    },
  },
  select: {
    heading: 'Choose your animal',
    stats: { speed: 'SPD', power: 'POW', size: 'SIZE' },
    statLabel: (name: string, value: number) => `${name} ${value} of 5`,
    cooldown: (seconds: number) => `${seconds}s`,
    you: 'YOU',
    cpu: 'CPU',
    p1: 'P1',
    p2: 'P2',
    locked: '✓',
    hintVsCpu: 'WASD or arrows to choose · Enter to confirm · Esc to go back',
    hintVersus: 'P1: WASD + Z  ·  P2: arrows + Enter  ·  Esc to go back',
  },
  pause: {
    heading: 'Paused',
    resume: 'Resume',
    settings: 'Settings',
    quit: 'Quit to menu',
    hint: 'P to resume · Q to quit to menu',
  },
  results: {
    youWin: 'You win!',
    cpuWins: 'CPU wins!',
    playerWins: (side: Side) => `Player ${side + 1} wins!`,
    score: (left: number, right: number) => `${left} – ${right}`,
    rematch: 'Rematch',
    pickAgain: 'Pick animals again',
    mainMenu: 'Main menu',
  },
  settings: {
    heading: 'Settings',
    sound: 'Sound',
    volume: 'Volume',
    mute: 'Mute (M)',
    controls: 'Controls',
    player: (slot: number) => `Player ${slot + 1}`,
    action: 'Action',
    actions: {
      left: 'Move left',
      right: 'Move right',
      up: 'Jump',
      down: 'Aim down',
      hit: 'Spike / dive',
      skill: 'Skill',
    },
    unbound: '—',
    pressKey: 'Press a key…',
    rebindLabel: (action: string, slot: number) =>
      `${action} for player ${slot + 1}. Activate, then press the new key.`,
    resetControls: 'Reset controls',
    gamepad: 'Gamepad: d-pad or stick to move, A jump, X spike / dive, B skill, Start pause',
    back: 'Back',
  },
  account: {
    heading: 'Account',
    connecting: 'Signing in…',
    unreachable: 'Can’t reach the account server. You can still play offline.',
    retry: 'Try again',
    guestNote: 'You’re playing as a guest. Sign in to choose a name and play ranked.',
    guestKeeps: 'Your guest progress comes with you.',
    linkConflict:
      'That account already has a player. Sign in again to switch to it; this guest stays behind.',
    signedInNote: 'Choose your name: 3 to 16 letters, numbers or _.',
    google: 'Sign in with Google',
    discord: 'Sign in with Discord',
    nameLabel: 'Name',
    save: 'Save name',
    signOut: 'Sign out',
    back: 'Back',
    notices: {
      renamed: 'Name saved.',
      invalid: 'Use 3 to 16 letters, numbers or _.',
      taken: 'That name is taken. Try another.',
      'not-allowed': 'Sign in with Google or Discord to choose a name.',
      network: 'Can’t reach the account server. Try again.',
      'already-linked': 'That account already has a player.',
      'sign-in-failed': 'Sign-in was cancelled or failed.',
    },
  },
  muted: 'Sound off',
} as const;

const KEY_NAMES: Readonly<Record<string, string>> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Num Enter',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  Slash: '/',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Tab: 'Tab',
  Backspace: 'Backspace',
};

/** A readable name for a `KeyboardEvent.code` ("KeyA" → "A", "ArrowLeft" → "←"). */
export function keyLabel(code: string): string {
  const named = KEY_NAMES[code];
  if (named) return named;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}
