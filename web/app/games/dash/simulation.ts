/**
 * Ball Dash simulation: pure, headless and deterministic. No DOM, no Vue, no Math.random.
 *
 * One run is one plain object. The only randomness is the course, drawn from a seeded
 * generator whose state lives inside the run, so the same seed and the same presses at the
 * same ticks play exactly the same run. The only input is `press` (a hop).
 */
import {
  BOUNCE,
  BOWL_ROLL,
  CEILING_Y,
  COURSE,
  FLOOR_Y,
  HERO_X,
  BALL,
  RIDER,
  PILOT_BOB,
  SCORE,
  SPEED,
  THINGS,
  TICK,
  comboPoints,
  metresOf,
  paceAt,
  type CrashCause,
  type GateStyle,
  type ObstacleKind,
} from './rules';
import { layAhead } from './course';

export interface Gate {
  style: GateStyle;
  /** Bottom edge of the part above the gap (board y). Everything above it is solid. */
  top: number;
  /** Top edge of the part below the gap. FLOOR_Y means nothing below (the table). */
  bottom: number;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  /** Left edge, in course x. */
  x: number;
  /** Floor things: FLOOR_Y. Pilots: the middle of their lane. */
  y: number;
  w: number;
  h: number;
  /** Towards the ball, once awake. */
  speed: number;
  awake: boolean;
  /** Where in its bob a pilot starts, 0 to 1. */
  phase: number;
  gate?: Gate;
  /** Set when the ball touches a Scamp: bowled over, or spooked by a bounce. */
  hit: { how: 'bowled' | 'spooked'; at: number } | null;
}

export type RunEvent =
  | { kind: 'hop' }
  | { kind: 'land' }
  | { kind: 'bowl'; id: number; combo: number; points: number }
  | { kind: 'bounce'; id: number }
  | { kind: 'crash'; cause: CrashCause }
  | { kind: 'metres'; metres: number };

export interface RunState {
  seed: number;
  rng: number;
  tick: number;
  time: number;
  /** Keep the pace at its top from the start (tests and practice). */
  topSpeed: boolean;

  /** Distance rolled, in course x. The ball is always at this x. */
  x: number;
  /** Middle of the ball, board y. */
  y: number;
  vy: number;
  grounded: boolean;
  roll: number;
  pace: number;
  hopQueued: boolean;

  points: number;
  bowled: number;
  combo: number;
  comboLeft: number;
  bestCombo: number;
  hops: number;
  bounces: number;
  crash: { cause: CrashCause; time: number } | null;

  obstacles: Obstacle[];
  /** Course layout cursor: where the next thing goes, and what came last. */
  nextX: number;
  nextId: number;
  lastKind: ObstacleKind | null;
  /** Gap middle of the last gate, as height above the floor. */
  lastGateCentre: number;

  /** Filled by `step`; the caller reads and clears it. */
  events: RunEvent[];
}

/** Mulberry32, its state kept in the run so a copy of a run plays on the same. */
export function random(state: RunState): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createRun(opts: { seed: number; topSpeed?: boolean; empty?: boolean }): RunState {
  const state: RunState = {
    seed: opts.seed,
    rng: opts.seed >>> 0,
    tick: 0,
    time: 0,
    topSpeed: opts.topSpeed ?? false,
    x: 0,
    y: FLOOR_Y - BALL.radius,
    vy: 0,
    grounded: true,
    roll: 0,
    pace: opts.topSpeed ? SPEED.top : SPEED.start,
    hopQueued: false,
    points: 0,
    bowled: 0,
    combo: 0,
    comboLeft: 0,
    bestCombo: 0,
    hops: 0,
    bounces: 0,
    crash: null,
    obstacles: [],
    // An empty run never lays out a course; tests place things by hand.
    nextX: opts.empty ? Infinity : COURSE.warmup,
    nextId: 1,
    lastKind: null,
    lastGateCentre: 0,
    events: [],
  };
  layAhead(state);
  return state;
}

/** The one input: hop on the next tick. */
export function press(state: RunState): void {
  if (!state.crash) state.hopQueued = true;
}

export function score(state: RunState): number {
  return metresOf(state.x) + state.points;
}

export function speedOf(state: RunState): number {
  return state.pace + state.roll;
}

/** Fast enough to bowl a Scamp over, if the ball were on the floor. */
export function canBowl(state: RunState): boolean {
  return state.roll >= BOWL_ROLL;
}

/** A pilot's lane middle right now: it bobs a little. */
export function pilotY(o: Obstacle, time: number): number {
  return o.y + Math.sin((time * 3 + o.phase) * Math.PI * 2 * 0.25) * PILOT_BOB;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The solid boxes of a thing, in course x and board y. */
export function boxesOf(o: Obstacle, time: number): Box[] {
  if (o.gate) {
    const boxes: Box[] = [{ x: o.x, y: CEILING_Y - 200, w: o.w, h: o.gate.top - (CEILING_Y - 200) }];
    if (o.gate.bottom < FLOOR_Y) boxes.push({ x: o.x, y: o.gate.bottom, w: o.w, h: FLOOR_Y - o.gate.bottom + 20 });
    return boxes;
  }
  if (o.kind === 'pilot') return [{ x: o.x, y: pilotY(o, time) - o.h / 2, w: o.w, h: o.h }];
  return [{ x: o.x, y: o.y - o.h, w: o.w, h: o.h }];
}

function touches(cx: number, cy: number, r: number, b: Box): boolean {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/** The rider's hit box, standing on top of the ball. */
export function riderBox(state: RunState): Box {
  return { x: state.x - RIDER.w / 2, y: state.y - BALL.radius - RIDER.h, w: RIDER.w, h: RIDER.h };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Does the ball or its rider touch this box? */
function hits(state: RunState, b: Box): boolean {
  return touches(state.x, state.y, BALL.radius, b) || overlaps(riderBox(state), b);
}

function bowl(state: RunState, o: Obstacle) {
  state.combo = state.comboLeft > 0 ? state.combo + 1 : 1;
  state.comboLeft = SCORE.comboTime;
  const points = comboPoints(state.combo);
  state.points += points;
  state.bowled++;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  o.hit = { how: 'bowled', at: state.time };
  state.events.push({ kind: 'bowl', id: o.id, combo: state.combo, points });
}

function bounce(state: RunState, o: Obstacle) {
  state.vy = -BOUNCE;
  state.grounded = false;
  state.roll = 0;
  state.combo = 0;
  state.comboLeft = 0;
  state.bounces++;
  o.hit = { how: 'spooked', at: state.time };
  state.events.push({ kind: 'bounce', id: o.id });
}

function crash(state: RunState, cause: CrashCause) {
  state.crash = { cause, time: state.time };
  state.events.push({ kind: 'crash', cause });
}

/** One fixed step of TICK seconds. */
export function step(state: RunState): void {
  if (state.crash) return;
  const dt = TICK;
  const r = BALL.radius;
  state.tick++;
  state.time = state.tick * TICK;
  state.pace = state.topSpeed ? SPEED.top : paceAt(state.x);

  if (state.hopQueued) {
    state.hopQueued = false;
    state.vy = -BALL.hop;
    state.grounded = false;
    state.hops++;
    state.events.push({ kind: 'hop' });
  }

  if (!state.grounded) {
    state.vy = Math.min(BALL.maxFall, state.vy + BALL.gravity * dt);
    state.y += state.vy * dt;
    if (state.y - r - RIDER.h < CEILING_Y) {
      state.y = CEILING_Y + r + RIDER.h;
      state.vy = Math.max(0, state.vy);
    }
    if (state.y + r >= FLOOR_Y) {
      state.y = FLOOR_Y - r;
      state.vy = 0;
      state.grounded = true;
      state.events.push({ kind: 'land' });
    }
  }

  state.roll = state.grounded
    ? Math.min(SPEED.rollMax, state.roll + SPEED.rollGain * dt)
    : Math.max(0, state.roll - SPEED.rollAirLoss * dt);

  const before = metresOf(state.x);
  state.x += (state.pace + state.roll) * dt;
  const after = metresOf(state.x);
  if (Math.floor(after / 100) > Math.floor(before / 100)) state.events.push({ kind: 'metres', metres: Math.floor(after / 100) * 100 });

  if (state.comboLeft > 0) {
    state.comboLeft = Math.max(0, state.comboLeft - dt);
    if (state.comboLeft === 0) state.combo = 0;
  }

  layAhead(state);

  for (const o of state.obstacles) {
    if (!o.awake && o.x - state.x < COURSE.wake) o.awake = true;
    if (o.awake && !o.hit) o.x -= o.speed * dt;
  }

  for (const o of state.obstacles) {
    if (o.hit) continue;
    if (o.x > state.x + r || o.x + o.w < state.x - r) continue;
    if (!boxesOf(o, state.time).some((b) => hits(state, b))) continue;
    if (o.kind === 'scamp') {
      if (state.grounded && state.roll >= BOWL_ROLL) bowl(state, o);
      else bounce(state, o);
      continue;
    }
    crash(state, o.gate ? o.gate.style : (o.kind as CrashCause));
    return;
  }

  // Forget what has left the screen on the left (a tumbling Scamp gets a moment longer).
  const gone = state.x - HERO_X - 120;
  if (state.obstacles.some((o) => o.x + o.w < gone)) state.obstacles = state.obstacles.filter((o) => o.x + o.w >= gone);
}

/** Put a thing in the hallway by hand (tests, and nothing else). */
export function addObstacle(
  state: RunState,
  kind: ObstacleKind,
  x: number,
  opts: { lane?: number; gate?: Gate; w?: number } = {}
): Obstacle {
  const o = makeObstacle(state, kind, x, opts);
  state.obstacles.push(o);
  return o;
}

/** A new thing at course x. Pilots take a lane (height above the floor), gates their gap. */
export function makeObstacle(
  state: RunState,
  kind: ObstacleKind,
  x: number,
  opts: { lane?: number; gate?: Gate; w?: number; phase?: number } = {}
): Obstacle {
  const id = state.nextId++;
  if (kind === 'gate') {
    return { id, kind, x, y: FLOOR_Y, w: opts.w ?? 40, h: 0, speed: 0, awake: false, phase: 0, gate: opts.gate, hit: null };
  }
  const t = THINGS[kind];
  const y = kind === 'pilot' ? FLOOR_Y - (opts.lane ?? 82) : FLOOR_Y;
  return { id, kind, x, y, w: t.w, h: t.h, speed: t.speed, awake: false, phase: opts.phase ?? 0, hit: null };
}
