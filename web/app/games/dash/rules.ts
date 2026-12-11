/**
 * Ball Dash rules. Plain ids and numbers only: no names, art or flavour. Those live in
 * the theme layer (`theme.ts`).
 *
 * The board is a side view, BOARD_W x BOARD_H board pixels, y pointing down. The ball
 * stays at HERO_X on screen and the hallway scrolls past it. Distances are board pixels,
 * time is seconds. PX_PER_METRE turns pixels into the metres the player reads.
 */

export const TICK = 1 / 60;
export const BOARD_W = 480;
export const BOARD_H = 270;
export const PX_PER_METRE = 10;

/** Top of the floorboards: the ball rolls with its bottom on this line. */
export const FLOOR_Y = 238;
/** The highest the ball can go; it stops there instead of leaving the screen. */
export const CEILING_Y = 14;
/** Where the ball sits on screen, from the left edge. */
export const HERO_X = 110;

export const BALL = {
  /** Hit radius. The sprite is a little bigger, so near misses look like misses. */
  radius: 10,
  gravity: 1100,
  /** A hop sets the upward speed to this, in the air too (it does not add up). */
  hop: 330,
  /** Fastest fall. */
  maxFall: 560,
};

/**
 * The rider standing on the ball: a hit box on top of the ball, centred on it. A little
 * smaller than the sprite, like the ball's.
 */
export const RIDER = { w: 10, h: 20 };

/**
 * Forward speed is the pace plus the roll.
 * - The pace rises with distance, from `start` to `top` over `rampMetres`.
 * - The roll builds up while the ball is on the floor and fades in the air.
 */
export const SPEED = {
  start: 140,
  top: 320,
  rampMetres: 1200,
  rollMax: 60,
  /** Roll gained per second on the floor: a second of rolling from nothing to bowling speed. */
  rollGain: 36,
  /** Roll lost per second in the air: one full hop from full roll leaves just enough to bowl. */
  rollAirLoss: 40,
};

/** Rolling this fast (or faster) on the floor bowls a Scamp over. */
export const BOWL_ROLL = 36;

export const SCORE = {
  /** Points per bowled Scamp, times the combo (1, 2, 3 ... up to comboMax). */
  bowl: 10,
  comboMax: 5,
  /** Seconds a combo stays open after a bowl. */
  comboTime: 3,
};

/** Bouncing off a Scamp: an upward kick, and the roll is gone. */
export const BOUNCE = 220;

export type ObstacleKind = 'scamp' | 'gnawer' | 'trap' | 'pilot' | 'gate';
export type GateStyle = 'table' | 'chair' | 'radiator';
export type CrashCause = Exclude<ObstacleKind, 'scamp' | 'gate'> | GateStyle;

/**
 * Hit boxes of the things in the hallway, in board pixels. Floor things stand on the
 * floor; a pilot's box is centred on its lane. `speed` is how fast it moves towards the
 * ball once awake (see COURSE.wake).
 */
export const THINGS: Record<Exclude<ObstacleKind, 'gate'>, { w: number; h: number; speed: number }> = {
  scamp: { w: 22, h: 16, speed: 20 },
  gnawer: { w: 24, h: 20, speed: 30 },
  trap: { w: 26, h: 18, speed: 0 },
  pilot: { w: 24, h: 10, speed: 60 },
};

/** Paper Pilot lanes: centre heights above the floor. The low lane clears the rider on a rolling ball. */
export const PILOT_LANES = [52, 100, 148];
/** How far a pilot bobs up and down. */
export const PILOT_BOB = 4;

/**
 * Furniture gates. Each leaves one gap:
 * - table: a cloth hangs from the table edge, and the gap is under it, on the floor;
 * - chair: something on the floor below and the chair above, a gap in the middle;
 * - radiator: the radiator below and the windowsill above, a gap up high.
 * `centre` is the gap's middle as height above the floor (table: the gap's height).
 */
export const GATES: Record<GateStyle, { width: [number, number]; centre: [number, number] }> = {
  table: { width: [70, 96], centre: [52, 58] },
  chair: { width: [34, 44], centre: [80, 106] },
  radiator: { width: [46, 56], centre: [122, 150] },
};

/**
 * How the course is laid out. All spacing is clear floor between one thing and the next,
 * chosen so the course can be played at top speed (a test plays 2,000 m of it).
 */
export const COURSE = {
  /** Empty floor at the start. */
  warmup: 420,
  /** Hardest spacing and smallest gaps from here on. */
  rampMetres: 1500,
  /** The course is laid out this far ahead of the ball. */
  lookahead: BOARD_W + 240,
  /** Moving things stand still until the ball is this close. */
  wake: 300,
  /** Clear floor after each kind of thing, at the very least. */
  spacingAfter: { scamp: 150, gnawer: 170, trap: 170, pilot: 170, gate: 250 } as Record<ObstacleKind, number>,
  /** Random extra spacing on top: easy at the start, hard at rampMetres. */
  extra: { easy: 260, hard: 80 },
  /** Gap height of chair and radiator gates. */
  gap: { easy: 120, hard: 100 },
  /** Space between Scamps in one line. */
  scampStep: 36,
  /** Gates and pilots only show up after this many metres. */
  gatesFrom: 60,
  pilotsFrom: 150,
};

/** Pace at a distance travelled (board pixels). */
export function paceAt(x: number): number {
  const t = Math.min(1, x / PX_PER_METRE / SPEED.rampMetres);
  return SPEED.start + (SPEED.top - SPEED.start) * t;
}

/** Course difficulty, 0 at the start to 1 at COURSE.rampMetres. */
export function difficultyAt(x: number): number {
  return Math.min(1, Math.max(0, x / PX_PER_METRE / COURSE.rampMetres));
}

export function metresOf(x: number): number {
  return Math.floor(x / PX_PER_METRE);
}

export function comboPoints(combo: number): number {
  return SCORE.bowl * Math.min(combo, SCORE.comboMax);
}
