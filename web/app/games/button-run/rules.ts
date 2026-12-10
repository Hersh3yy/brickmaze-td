/**
 * Button Run rules. Plain ids and numbers only: no names, art or flavour. Those live in
 * the theme layer (`theme.ts`), so the look can be swapped without touching balance.
 *
 * Distances are in board pixels (the board is BOARD_W x BOARD_H), time in seconds, angles
 * in radians (0 = right, π/2 = down the screen).
 */

export const TICK = 1 / 60;
export const BOARD_W = 880;
export const BOARD_H = 660;
/** Thickness of the skirting board on every side. The floor is everything inside it. */
export const WALL = 22;

export const CAR = {
  radius: 13,
  maxSpeed: 230,
  /** Speed gained per second on the gas. */
  accel: 430,
  /** Speed lost per second on the brake. */
  brake: 720,
  /** Speed lost per second with no gas: the car rolls out. */
  drag: 210,
  reverseSpeed: 70,
  /** Radians per second at full lock. */
  turnRate: 3.5,
  /** Below this speed the car turns less, down to nothing at a standstill. */
  turnFullAt: 80,
  /** Finger-follow: the car stops this close to the finger, and gives full gas this far away. */
  arrive: 12,
  fullGasAt: 110,
} as const;

export const MOUSE = {
  radius: 9,
  /** Speed as a share of the car's top speed, in the first hour. */
  speedShare: 0.78,
  speedPerHour: 0.03,
  /** Never faster than this: a car at full speed always gets away. */
  speedCap: 0.97,
  /** Each mouse is this much faster or slower than the rest, so a pack strings out. */
  speedSpread: 0.04,
  /** Radians per second. A mouse cannot turn on the spot, so a sharp cut shakes it off. */
  turnRate: 2.1,
  turnPerHour: 0.12,
  turnCap: 3.4,
  /** A mouse hole glows this long before the mouse comes out. */
  warn: 0.6,
} as const;

/** Tails that touch get knotted. A knot sits still, then the mice drag each other home. */
export const KNOT = {
  life: 2.4,
  /** A mouse that runs into a knot joins it and keeps it on the floor at least this long. */
  joinExtends: 1.2,
  radius: 13,
  radiusPerMouse: 1.5,
} as const;

export const HOURS = {
  buttonsPerHour: 8,
  /** Most mice on the floor (running or about to come out) in the first hour, and at most. */
  capStart: 3,
  capMax: 10,
  /** From this hour, one button can bring out two mice. */
  doubleFromHour: 3,
  doubleChance: 0.25,
  doubleChancePerHour: 0.05,
  doubleChanceCap: 0.6,
} as const;

/**
 * How knots score. The build uses the multiplier: every mouse knotted since your last
 * button adds one to the next button's multiplier. Set `multPerMouse` to 0 and only
 * buttons score; set `pointsPerMouse` above 0 and a knot pays points straight away.
 */
export const SCORING = {
  multPerMouse: 1,
  multCap: 5,
  pointsPerMouse: 0,
} as const;

export type ButtonKind = 'shirt' | 'coat' | 'brass' | 'pearl' | 'cufflink' | 'brooch';

export const BUTTON = { radius: 11 } as const;

/** Rarer buttons are worth more. `weight` is its share out of 100. */
export const BUTTON_KINDS: { kind: ButtonKind; points: number; weight: number }[] = [
  { kind: 'shirt', points: 1, weight: 40 },
  { kind: 'coat', points: 3, weight: 26 },
  { kind: 'brass', points: 6, weight: 16 },
  { kind: 'pearl', points: 12, weight: 10 },
  { kind: 'cufflink', points: 30, weight: 6 },
  { kind: 'brooch', points: 75, weight: 2 },
];

export const BUTTON_POINTS = Object.fromEntries(BUTTON_KINDS.map((b) => [b.kind, b.points])) as Record<ButtonKind, number>;

/** The spinning top: pulls in everything inside its ring, mice and car alike. */
export const TOP = {
  ring: 120,
  /** Touching this ends the run for the car; a mouse that reaches it is flung off the floor. */
  core: 15,
  life: 5,
  /** A shadow shows where a top will land this long before it does. */
  warn: 1,
  /** The top you call yourself lands on the car, after a shorter beat. */
  callWarn: 0.7,
  firstAfter: [20, 30],
  every: [30, 45],
  /** Pull on the car at the ring's edge and next to the core, in pixels per second. */
  pullCar: [30, 170],
  pullMouse: [70, 260],
  /** A top that falls by itself never lands closer to the car than this. */
  minFromCar: 170,
  callsPerRun: 1,
} as const;

/** Mouse holes in the skirting board: where a mouse steps out, and which way it faces. */
export const HOLES: { x: number; y: number; angle: number }[] = [
  { x: BOARD_W * 0.27, y: WALL, angle: Math.PI / 2 },
  { x: BOARD_W * 0.73, y: WALL, angle: Math.PI / 2 },
  { x: BOARD_W - WALL, y: BOARD_H * 0.5, angle: Math.PI },
  { x: BOARD_W * 0.73, y: BOARD_H - WALL, angle: -Math.PI / 2 },
  { x: BOARD_W * 0.27, y: BOARD_H - WALL, angle: -Math.PI / 2 },
  { x: WALL, y: BOARD_H * 0.5, angle: 0 },
];

/** A new button never lies closer to the car than this, or closer to a wall than `buttonMargin`. */
export const BUTTON_MIN_FROM_CAR = 190;
export const BUTTON_MARGIN = 46;

/** The hour (0 = the first) after `buttons` buttons. */
export function hourOf(buttons: number): number {
  return Math.floor(buttons / HOURS.buttonsPerHour);
}

/** Most mice on the floor in this hour. */
export function mouseCap(hour: number): number {
  return Math.min(HOURS.capMax, HOURS.capStart + hour);
}

/** A mouse's speed in this hour. `pace` is its own share, from -1 (slowest) to 1 (fastest). */
export function mouseSpeed(hour: number, pace: number): number {
  const share = Math.min(MOUSE.speedCap, MOUSE.speedShare + hour * MOUSE.speedPerHour);
  // The spread only ever slows a mouse down from the hour's pace, so the cap holds.
  return CAR.maxSpeed * share * (1 - MOUSE.speedSpread * (1 - pace));
}

export function mouseTurnRate(hour: number): number {
  return Math.min(MOUSE.turnCap, MOUSE.turnRate + hour * MOUSE.turnPerHour);
}

/** Chance that one button brings out a second mouse. */
export function doubleChance(hour: number): number {
  if (hour < HOURS.doubleFromHour) return 0;
  return Math.min(HOURS.doubleChanceCap, HOURS.doubleChance + (hour - HOURS.doubleFromHour) * HOURS.doubleChancePerHour);
}

/** What the next button is multiplied by, with `knotted` mice knotted since the last one. */
export function multiplierFor(knotted: number): number {
  return Math.min(SCORING.multCap, 1 + knotted * SCORING.multPerMouse);
}
