/** One synthesised beep: an oscillator with a gain envelope and optional pitch slide. */
export type Tone = {
  readonly freqHz: number;
  readonly durationSec: number;
  readonly wave: OscillatorType;
  /** Peak gain before the master volume. */
  readonly gain: number;
  /** Pitch change over the tone, Hz (exponential ramp). */
  readonly slideHz: number;
  readonly delaySec: number;
};

const tone = (
  freqHz: number,
  durationSec: number,
  wave: OscillatorType = 'square',
  gain = 0.07,
  slideHz = 0,
  delaySec = 0,
): Tone => ({ freqHz, durationSec, wave, gain, slideHz, delaySec });

/**
 * The prototype's sound effects, as data. Short synthesised tones until real audio files
 * exist (then they move to the asset manifest as .ogg + .m4a).
 */
export const SOUNDS = {
  hit: [tone(540, 0.07, 'square', 0.06, 120)],
  spike: [tone(160, 0.28, 'sawtooth', 0.09, -100), tone(1100, 0.14, 'square', 0.05, -700)],
  jump: [tone(280, 0.12, 'triangle', 0.08, 260)],
  dive: [tone(220, 0.16, 'triangle', 0.08, -120)],
  wall: [tone(330, 0.05, 'triangle', 0.05)],
  point: [tone(660, 0.1), tone(880, 0.16, 'square', 0.07, 0, 0.11)],
  win: [523, 659, 784, 1047].map((f, i) => tone(f, 0.18, 'square', 0.07, 0, i * 0.14)),
  select: [tone(700, 0.05, 'square', 0.05)],
  cast: [tone(440, 0.25, 'sine', 0.08, 440)],
  stomp: [tone(90, 0.35, 'sawtooth', 0.12, -40), tone(60, 0.4, 'square', 0.08, -20, 0.05)],
  beam: [tone(900, 0.3, 'sine', 0.06, -500)],
  stone: [tone(200, 0.2, 'square', 0.08, -150), tone(120, 0.25, 'triangle', 0.08, -60, 0.05)],
  moon: [tone(500, 0.4, 'sine', 0.08, 700)],
  wind: [tone(300, 0.6, 'sawtooth', 0.04, 200)],
  // Rat: a sly little trill when the trick is armed, a poof when the ball splits, a pop for a fake.
  trick: [tone(700, 0.12, 'triangle', 0.06, 300), tone(1000, 0.12, 'triangle', 0.05, -300, 0.1)],
  split: [tone(240, 0.25, 'sawtooth', 0.05, -120), tone(900, 0.15, 'sine', 0.05, 400, 0.05)],
  pop: [tone(1200, 0.08, 'square', 0.06, -800)],
  // Goat: a deep rumble rising in pitch as the ground heaves up.
  quake: [tone(55, 0.5, 'sawtooth', 0.1, 40), tone(80, 0.45, 'square', 0.06, 60, 0.08)],
  // Horse: a whinny on the cast, a heavy thud as the fence lands, a hollow bonk off the poles.
  neigh: [
    tone(620, 0.12, 'sawtooth', 0.05, 260),
    tone(880, 0.1, 'sawtooth', 0.05, -300, 0.1),
    tone(700, 0.1, 'sawtooth', 0.04, -250, 0.19),
    tone(560, 0.14, 'sawtooth', 0.035, -200, 0.27),
  ],
  thud: [tone(70, 0.3, 'square', 0.11, -30), tone(140, 0.12, 'triangle', 0.06, -80)],
  bonk: [tone(420, 0.09, 'triangle', 0.08, -220), tone(210, 0.08, 'square', 0.04, -60, 0.02)],
  // Rooster: two quick wing beats on the way up to the post.
  flap: [tone(320, 0.08, 'triangle', 0.07, 200), tone(380, 0.08, 'triangle', 0.07, 240, 0.12)],
  // Tiger: a big roar on the cast, the shockwave rumbling off along the ground, and a scared
  // yelp from whoever it panics.
  roar: [
    tone(160, 0.45, 'sawtooth', 0.11, -90),
    tone(95, 0.5, 'square', 0.08, -40, 0.03),
    tone(240, 0.3, 'sawtooth', 0.05, -150, 0.06),
  ],
  rumble: [tone(50, 0.6, 'sawtooth', 0.1, 20), tone(75, 0.5, 'square', 0.05, -25, 0.05)],
  yelp: [tone(900, 0.08, 'square', 0.06, 500), tone(1300, 0.1, 'triangle', 0.05, -400, 0.08)],
  // Monkey: a soft puff of smoke when the double appears and when it vanishes.
  poof: [tone(520, 0.14, 'triangle', 0.06, -380), tone(260, 0.12, 'sine', 0.04, -120, 0.04)],
  // Pig: an oink as it rears up, a big wet SPLOOSH as it belly-flops, and a squelch for every
  // hop (and step burst) in the mud.
  oink: [tone(260, 0.1, 'sawtooth', 0.06, -60), tone(220, 0.14, 'sawtooth', 0.06, -80, 0.11)],
  sploosh: [
    tone(110, 0.4, 'sawtooth', 0.11, -60),
    tone(600, 0.25, 'triangle', 0.05, -480, 0.03),
    tone(70, 0.45, 'square', 0.06, -20, 0.06),
  ],
  squelch: [tone(180, 0.09, 'triangle', 0.07, -110), tone(340, 0.06, 'sine', 0.04, -200, 0.05)],
  // Dog: a happy yip when it arms Fetch!, a chomp on the catch and a wet ptoo! on the spit.
  yip: [tone(780, 0.07, 'square', 0.05, 420), tone(1040, 0.09, 'triangle', 0.05, 300, 0.07)],
  chomp: [tone(160, 0.06, 'square', 0.08, -60), tone(120, 0.08, 'triangle', 0.06, -40, 0.05)],
  ptoo: [tone(420, 0.05, 'sawtooth', 0.05, 900), tone(300, 0.12, 'triangle', 0.05, -220, 0.04)],
} as const satisfies Record<string, readonly Tone[]>;

export type SoundId = keyof typeof SOUNDS;
