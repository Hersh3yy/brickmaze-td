/**
 * Button Run simulation: pure, headless and deterministic. No DOM, no Vue, no Math.random.
 *
 * The run only changes through `step(state, input)`, where `input` is what the driver does
 * during that one step. With the same seed and the same inputs at the same ticks, two
 * runs play exactly the same. A score server can lean on that: it only needs the seed and
 * the inputs to replay a run and check its score.
 */
import {
  BOARD_H,
  BOARD_W,
  BUTTON,
  BUTTON_KINDS,
  BUTTON_MARGIN,
  BUTTON_MIN_FROM_CAR,
  BUTTON_POINTS,
  CAR,
  HOLES,
  KNOT,
  MOUSE,
  SCORING,
  TICK,
  TOP,
  WALL,
  doubleChance,
  hourOf,
  mouseCap,
  mouseSpeed,
  mouseTurnRate,
  multiplierFor,
  type ButtonKind,
} from './rules';

/** What the driver does during one step. */
export interface DriveInput {
  /** Keyboard driving: 1 is full gas, -1 brakes and then reverses. */
  gas: number;
  /** Keyboard driving: -1 is full left, 1 full right. */
  steer: number;
  /** Finger-follow: drive towards this board point. When set, `gas` and `steer` are ignored. */
  point: { x: number; y: number } | null;
  /** Call the top onto the car (once per run). */
  callTop: boolean;
}

export const NO_INPUT: DriveInput = { gas: 0, steer: 0, point: null, callTop: false };

export interface Car {
  x: number;
  y: number;
  /** Position and angle at the previous tick, so the renderer can draw between ticks. */
  px: number;
  py: number;
  angle: number;
  pangle: number;
  /** Along its own nose: negative while reversing. */
  speed: number;
}

export interface Mouse {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  angle: number;
  /** Its own share of the pack's pace, -1 (slowest) to 1 (fastest). */
  pace: number;
  bornAt: number;
}

/** Mice with their tails knotted together. They sit still until they drag each other home. */
export interface Knot {
  id: number;
  x: number;
  y: number;
  /** The way each knotted mouse faces, pulling away from the middle. */
  angles: number[];
  bornAt: number;
  until: number;
}

export interface FloorButton {
  x: number;
  y: number;
  kind: ButtonKind;
  bornAt: number;
}

/** A mouse about to step out of a hole. */
export interface Emerging {
  hole: number;
  at: number;
}

export interface SpinningTop {
  x: number;
  y: number;
  /** It lands and starts pulling at this time; before that only its shadow shows. */
  startsAt: number;
  endsAt: number;
  landed: boolean;
  called: boolean;
}

export type OverCause = 'caught' | 'spun';

export type Fx =
  | { kind: 'points'; x: number; y: number; points: number; mult: number; button: ButtonKind; ttl: number; life: number }
  | { kind: 'knot'; x: number; y: number; ttl: number; life: number }
  | { kind: 'home'; x: number; y: number; mice: number; ttl: number; life: number }
  | { kind: 'flung'; x: number; y: number; angle: number; ttl: number; life: number }
  | { kind: 'bump'; x: number; y: number; ttl: number; life: number }
  | { kind: 'over'; x: number; y: number; cause: OverCause; ttl: number; life: number };

export type SimEvent =
  | { kind: 'button'; button: ButtonKind; points: number; mult: number }
  | { kind: 'hole'; hole: number }
  | { kind: 'mouse' }
  | { kind: 'knot'; mice: number }
  | { kind: 'join'; mice: number }
  | { kind: 'hour'; hour: number }
  | { kind: 'topWarn'; called: boolean }
  | { kind: 'topLands' }
  | { kind: 'flung' }
  | { kind: 'bump' }
  | { kind: 'over'; cause: OverCause };

export interface RunStats {
  /** Mice that ended up in a knot. */
  knotted: number;
  knots: number;
  biggestKnot: number;
  /** Mice the top threw off the floor. */
  flung: number;
  bestButton: number;
}

export interface RunState {
  seed: number;
  rng: number;
  tick: number;
  time: number;
  nextId: number;
  over: OverCause | null;
  score: number;
  /** Buttons taken. */
  buttons: number;
  hour: number;
  /** Mice knotted since the last button: they multiply the next one. */
  pending: number;
  car: Car;
  mice: Mouse[];
  knots: Knot[];
  emerging: Emerging[];
  button: FloorButton;
  top: SpinningTop | null;
  nextTopAt: number;
  topCalls: number;
  stats: RunStats;
  /** Per-frame leftovers: not part of a save. */
  fx: Fx[];
  events: SimEvent[];
}

/** mulberry32, kept in the state so a run can be saved and replayed. */
export function random(state: RunState): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const between = (state: RunState, [lo, hi]: readonly [number, number]) => lo + random(state) * (hi - lo);
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** The difference between two angles, from -π to π. */
export function angleDiff(to: number, from: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function knotRadius(k: Knot): number {
  return KNOT.radius + k.angles.length * KNOT.radiusPerMouse;
}

/** Mice that count towards the hour's limit: running ones and those about to come out. */
export function miceOut(state: RunState): number {
  return state.mice.length + state.emerging.length;
}

export function createRun(seed: number): RunState {
  const state: RunState = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    tick: 0,
    time: 0,
    nextId: 1,
    over: null,
    score: 0,
    buttons: 0,
    hour: 0,
    pending: 0,
    car: { x: BOARD_W / 2, y: BOARD_H / 2, px: BOARD_W / 2, py: BOARD_H / 2, angle: -Math.PI / 2, pangle: -Math.PI / 2, speed: 0 },
    mice: [],
    knots: [],
    emerging: [],
    button: { x: 0, y: 0, kind: 'shirt', bornAt: 0 },
    top: null,
    nextTopAt: 0,
    topCalls: TOP.callsPerRun,
    stats: { knotted: 0, knots: 0, biggestKnot: 0, flung: 0, bestButton: 0 },
    fx: [],
    events: [],
  };
  state.nextTopAt = between(state, TOP.firstAfter);
  state.button = newButton(state);
  return state;
}

function pickKind(state: RunState): ButtonKind {
  let roll = random(state) * 100;
  for (const b of BUTTON_KINDS) {
    roll -= b.weight;
    if (roll < 0) return b.kind;
  }
  return BUTTON_KINDS[0]!.kind;
}

/** A spot on the open floor at least `minFromCar` from the car; failing that, the furthest one tried. */
function freeSpot(state: RunState, margin: number, minFromCar: number): { x: number; y: number } {
  let best = { x: BOARD_W / 2, y: BOARD_H / 2 };
  let bestDist = -1;
  for (let i = 0; i < 16; i++) {
    const x = WALL + margin + random(state) * (BOARD_W - 2 * (WALL + margin));
    const y = WALL + margin + random(state) * (BOARD_H - 2 * (WALL + margin));
    const d = Math.hypot(x - state.car.x, y - state.car.y);
    if (d >= minFromCar) return { x, y };
    if (d > bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  return best;
}

function newButton(state: RunState): FloorButton {
  const kind = pickKind(state);
  const spot = freeSpot(state, BUTTON_MARGIN, BUTTON_MIN_FROM_CAR);
  return { x: spot.x, y: spot.y, kind, bornAt: state.time };
}

/** Sends a mouse to a hole: never one of the two nearest the car, never one already in use. */
function callMouse(state: RunState) {
  if (miceOut(state) >= mouseCap(state.hour)) return;
  const { car } = state;
  const byDistance = HOLES.map((h, i) => ({ i, d: Math.hypot(h.x - car.x, h.y - car.y) })).sort((a, b) => a.d - b.d || a.i - b.i);
  const free = byDistance.slice(2).filter((h) => !state.emerging.some((e) => e.hole === h.i));
  if (!free.length) return;
  const hole = free[Math.floor(random(state) * free.length)]!.i;
  state.emerging.push({ hole, at: state.time + MOUSE.warn });
  state.events.push({ kind: 'hole', hole });
}

/** Puts a running mouse on the floor. Exported so tests can set up a scene. */
export function addMouse(state: RunState, x: number, y: number, angle = 0, pace = 0): Mouse {
  const m: Mouse = { id: state.nextId++, x, y, px: x, py: y, angle, pace, bornAt: state.time };
  state.mice.push(m);
  return m;
}

/** Drops a top. Exported so tests can set up a scene. */
export function dropTop(state: RunState, x: number, y: number, warn: number, called: boolean): SpinningTop {
  const top: SpinningTop = { x, y, startsAt: state.time + warn, endsAt: state.time + warn + TOP.life, landed: false, called };
  state.top = top;
  state.events.push({ kind: 'topWarn', called });
  return top;
}

function endRun(state: RunState, cause: OverCause) {
  state.over = cause;
  state.fx.push({ kind: 'over', x: state.car.x, y: state.car.y, cause, ttl: 1.2, life: 1.2 });
  state.events.push({ kind: 'over', cause });
}

// --- One step ------------------------------------------------------------------------

function driveCar(state: RunState, input: DriveInput) {
  const car = state.car;
  car.px = car.x;
  car.py = car.y;
  car.pangle = car.angle;

  let gas = clamp(input.gas, -1, 1);
  let steer = clamp(input.steer, -1, 1);
  if (input.point) {
    const dx = input.point.x - car.x;
    const dy = input.point.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= CAR.arrive) {
      gas = 0;
      steer = 0;
    } else {
      const off = angleDiff(Math.atan2(dy, dx), car.angle);
      steer = clamp(off * 2.5, -1, 1);
      gas = clamp((dist - CAR.arrive) / (CAR.fullGasAt - CAR.arrive), 0.3, 1);
      // Pointing well away from the finger: ease off, so the car turns tighter.
      if (Math.abs(off) > 1.4) gas = Math.min(gas, 0.6);
    }
  }

  const target = gas > 0 ? CAR.maxSpeed * gas : gas < 0 ? -CAR.reverseSpeed * -gas : 0;
  if (car.speed < target) {
    const rate = car.speed < 0 ? CAR.brake : CAR.accel;
    car.speed = Math.min(target, car.speed + rate * TICK);
  } else if (car.speed > target) {
    const rate = gas < 0 && car.speed > 0 ? CAR.brake : CAR.drag;
    car.speed = Math.max(target, car.speed - rate * TICK);
  }

  const grip = clamp(Math.abs(car.speed) / CAR.turnFullAt, 0, 1);
  car.angle += steer * CAR.turnRate * grip * TICK * (car.speed < 0 ? -1 : 1);
  car.x += Math.cos(car.angle) * car.speed * TICK;
  car.y += Math.sin(car.angle) * car.speed * TICK;
}

/** The skirting boards: the car keeps only the part of its speed that runs along the wall. */
function hitWalls(state: RunState) {
  const car = state.car;
  const lo = WALL + CAR.radius;
  const hiX = BOARD_W - WALL - CAR.radius;
  const hiY = BOARD_H - WALL - CAR.radius;
  const dir = car.speed < 0 ? -1 : 1;
  const hx = Math.cos(car.angle) * dir;
  const hy = Math.sin(car.angle) * dir;
  // How squarely the car drives into a wall it touches, 0 (along it) to 1 (head on).
  let into = 0;
  if (car.x < lo) {
    car.x = lo;
    into = Math.max(into, -hx);
  } else if (car.x > hiX) {
    car.x = hiX;
    into = Math.max(into, hx);
  }
  if (car.y < lo) {
    car.y = lo;
    into = Math.max(into, -hy);
  } else if (car.y > hiY) {
    car.y = hiY;
    into = Math.max(into, hy);
  }
  if (into <= 0) return;
  const kept = Math.abs(car.speed) * (1 - into);
  if (Math.abs(car.speed) - kept > 90) {
    state.fx.push({ kind: 'bump', x: car.x + hx * CAR.radius, y: car.y + hy * CAR.radius, ttl: 0.3, life: 0.3 });
    state.events.push({ kind: 'bump' });
  }
  car.speed = kept * dir;
}

function runTop(state: RunState, input: DriveInput) {
  if (input.callTop && state.topCalls > 0 && !state.top) {
    state.topCalls--;
    dropTop(state, state.car.x, state.car.y, TOP.callWarn, true);
  }
  if (!state.top && state.time >= state.nextTopAt) {
    const spot = freeSpot(state, TOP.ring * 0.5, TOP.minFromCar);
    dropTop(state, spot.x, spot.y, TOP.warn, false);
  }
  const top = state.top;
  if (!top) return;
  if (state.time >= top.endsAt) {
    state.top = null;
    state.nextTopAt = state.time + between(state, TOP.every);
    return;
  }
  if (!top.landed && state.time >= top.startsAt) {
    top.landed = true;
    state.events.push({ kind: 'topLands' });
  }
}

/** True while the top is on the floor and pulling. */
export function topSpinning(state: RunState): boolean {
  return !!state.top && state.top.landed;
}

function pullCar(state: RunState) {
  const top = state.top!;
  const car = state.car;
  const dx = top.x - car.x;
  const dy = top.y - car.y;
  const d = Math.hypot(dx, dy);
  if (d < TOP.core + CAR.radius) {
    endRun(state, 'spun');
    return;
  }
  if (d >= TOP.ring) return;
  const near = 1 - d / TOP.ring;
  const pull = TOP.pullCar[0] + (TOP.pullCar[1] - TOP.pullCar[0]) * near;
  car.x += (dx / d) * pull * TICK;
  car.y += (dy / d) * pull * TICK;
}

function moveMice(state: RunState) {
  const { car } = state;
  const turn = mouseTurnRate(state.hour) * TICK;
  const spinning = topSpinning(state);
  const top = state.top;
  const lo = WALL + MOUSE.radius;
  for (let i = state.mice.length - 1; i >= 0; i--) {
    const m = state.mice[i]!;
    m.px = m.x;
    m.py = m.y;
    const want = Math.atan2(car.y - m.y, car.x - m.x);
    m.angle += clamp(angleDiff(want, m.angle), -turn, turn);
    const speed = mouseSpeed(state.hour, m.pace);
    m.x += Math.cos(m.angle) * speed * TICK;
    m.y += Math.sin(m.angle) * speed * TICK;

    if (spinning && top) {
      const dx = top.x - m.x;
      const dy = top.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < TOP.core + MOUSE.radius) {
        state.mice.splice(i, 1);
        state.stats.flung++;
        state.fx.push({ kind: 'flung', x: m.x, y: m.y, angle: Math.atan2(-dy, -dx) + 1.2, ttl: 0.7, life: 0.7 });
        state.events.push({ kind: 'flung' });
        continue;
      }
      if (d < TOP.ring) {
        const near = 1 - d / TOP.ring;
        const pull = TOP.pullMouse[0] + (TOP.pullMouse[1] - TOP.pullMouse[0]) * near;
        m.x += (dx / d) * pull * TICK;
        m.y += (dy / d) * pull * TICK;
      }
    }
    m.x = clamp(m.x, lo, BOARD_W - lo);
    m.y = clamp(m.y, lo, BOARD_H - lo);
  }
}

function countKnotted(state: RunState, mice: number) {
  state.pending += mice;
  state.stats.knotted += mice;
  if (SCORING.pointsPerMouse > 0) state.score += mice * SCORING.pointsPerMouse;
}

/** Tails: a mouse that runs into a knot joins it, and two running mice that touch make a new one. */
function knotTails(state: RunState) {
  const mice = state.mice;
  const gone = new Set<number>();

  for (const m of mice) {
    for (const k of state.knots) {
      if (Math.hypot(m.x - k.x, m.y - k.y) >= knotRadius(k) + MOUSE.radius) continue;
      gone.add(m.id);
      k.angles.push(Math.atan2(m.y - k.y, m.x - k.x));
      k.until = Math.max(k.until, state.time + KNOT.joinExtends);
      countKnotted(state, 1);
      state.stats.biggestKnot = Math.max(state.stats.biggestKnot, k.angles.length);
      state.fx.push({ kind: 'knot', x: k.x, y: k.y, ttl: 0.4, life: 0.4 });
      state.events.push({ kind: 'join', mice: k.angles.length });
      break;
    }
  }

  for (let i = 0; i < mice.length; i++) {
    const a = mice[i]!;
    if (gone.has(a.id)) continue;
    for (let j = i + 1; j < mice.length; j++) {
      const b = mice[j]!;
      if (gone.has(b.id)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) >= MOUSE.radius * 2) continue;
      gone.add(a.id);
      gone.add(b.id);
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      // The two pull straight away from each other.
      const pullA = Math.atan2(a.y - b.y, a.x - b.x);
      state.knots.push({ id: state.nextId++, x, y, angles: [pullA, pullA + Math.PI], bornAt: state.time, until: state.time + KNOT.life });
      countKnotted(state, 2);
      state.stats.knots++;
      state.stats.biggestKnot = Math.max(state.stats.biggestKnot, 2);
      state.fx.push({ kind: 'knot', x, y, ttl: 0.4, life: 0.4 });
      state.events.push({ kind: 'knot', mice: 2 });
      break;
    }
  }

  if (gone.size) state.mice = mice.filter((m) => !gone.has(m.id));

  for (let i = state.knots.length - 1; i >= 0; i--) {
    const k = state.knots[i]!;
    if (state.time < k.until) continue;
    state.knots.splice(i, 1);
    state.fx.push({ kind: 'home', x: k.x, y: k.y, mice: k.angles.length, ttl: 0.5, life: 0.5 });
  }
}

function stepOut(state: RunState) {
  for (let i = state.emerging.length - 1; i >= 0; i--) {
    const e = state.emerging[i]!;
    if (state.time < e.at) continue;
    state.emerging.splice(i, 1);
    const h = HOLES[e.hole]!;
    const out = MOUSE.radius + 2;
    addMouse(state, h.x + Math.cos(h.angle) * out, h.y + Math.sin(h.angle) * out, h.angle, random(state) * 2 - 1);
    state.events.push({ kind: 'mouse' });
  }
}

function takeButton(state: RunState) {
  const { car, button } = state;
  if (Math.hypot(car.x - button.x, car.y - button.y) >= CAR.radius + BUTTON.radius) return;
  const mult = multiplierFor(state.pending);
  const points = BUTTON_POINTS[button.kind] * mult;
  state.score += points;
  state.pending = 0;
  state.buttons++;
  state.stats.bestButton = Math.max(state.stats.bestButton, points);
  state.fx.push({ kind: 'points', x: button.x, y: button.y, points, mult, button: button.kind, ttl: 1, life: 1 });
  state.events.push({ kind: 'button', button: button.kind, points, mult });

  const hour = hourOf(state.buttons);
  if (hour !== state.hour) {
    state.hour = hour;
    state.events.push({ kind: 'hour', hour });
  }
  // The roll is made every time, so the sequence of random numbers does not depend on the limit.
  const two = random(state) < doubleChance(state.hour);
  callMouse(state);
  if (two) callMouse(state);
  state.button = newButton(state);
}

/** Effects fade by themselves. `step` does this; after the run is over the frame loop does. */
export function ageFx(state: RunState, dt: number) {
  for (let i = state.fx.length - 1; i >= 0; i--) {
    const f = state.fx[i]!;
    f.ttl -= dt;
    if (f.ttl <= 0) state.fx.splice(i, 1);
  }
}

export function step(state: RunState, input: DriveInput = NO_INPUT) {
  if (state.over) return;
  state.tick++;
  state.time = state.tick * TICK;

  ageFx(state, TICK);

  driveCar(state, input);
  runTop(state, input);
  if (topSpinning(state)) {
    pullCar(state);
    if (state.over) return;
  }
  hitWalls(state);

  stepOut(state);
  moveMice(state);
  knotTails(state);

  for (const m of state.mice) {
    if (Math.hypot(m.x - state.car.x, m.y - state.car.y) < CAR.radius + MOUSE.radius - 2) {
      endRun(state, 'caught');
      return;
    }
  }
  takeButton(state);
}
