// World and rule constants, from prototype/zodiac-volley.html. World px: 800×500, y grows down.
// Velocities are px per frame, accelerations px per frame², durations frames (60 per second).

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 500;
/** y of the sand surface: feet rest here, the ball scores when it reaches it. */
export const GROUND_Y = 440;

export const NET_CENTER_X = 400;
export const NET_TOP_Y = 290;
export const NET_HALF_WIDTH = 5;
/** How fast the net slides back to the centre when no skill holds it. */
export const NET_RETURN_SPEED = 8.5;

/** Higher = shorter, snappier jumps. */
export const PLAYER_GRAVITY = 0.75;
/** Distance of each player's start position from their back wall. */
export const PLAYER_START_INSET_X = 110;
/** Players stay this fraction of their radius away from walls and net. */
export const PLAYER_EDGE_MARGIN = 0.8;

export const BALL_RADIUS = 20;
/** Higher = the ball drops faster, rallies get quicker. */
export const BALL_GRAVITY = 0.42;
/** Height the ball is dropped from at each serve. */
export const SERVE_BALL_Y = 150;

/** Frames after pressing hit in the air during which touching the ball spikes it. */
export const SPIKE_WINDOW_FRAMES = 14;
export const DIVE_FRAMES = 24;
/** Frames after a touch before the same player can touch the ball again. */
export const HIT_COOLDOWN_FRAMES = 12;

/** "Ready?" pause before each rally. */
export const SERVE_FRAMES = 55;
/** Celebration pause after a point. */
export const POINT_FRAMES = 95;
export const DEFAULT_WIN_SCORE = 15;
