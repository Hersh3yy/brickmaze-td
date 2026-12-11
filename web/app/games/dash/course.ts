/**
 * Marble Dash course: lays out the hallway ahead of the marble, one beat at a time, from
 * the run's own seeded random numbers. A beat is one thing to deal with: a line of Scamps,
 * a rat, a trap, a Paper Pilot or a furniture gate.
 *
 * Fairness comes from spacing, not luck. Every beat is followed by at least
 * COURSE.spacingAfter of clear floor, measured for top speed, and two more rules cover what
 * spacing alone does not:
 * - a moving thing is placed further out by as far as it can walk towards the marble, so
 *   its walk never eats into the spacing;
 * - a gate after a gate gets extra room for the climb or drop between the two gaps.
 * A test plays 2,000 m at top speed on several seeds to prove it.
 */
import { COURSE, FLOOR_Y, CEILING_Y, GATES, PILOT_LANES, SPEED, THINGS, difficultyAt, metresOf, type GateStyle, type ObstacleKind } from './rules';
import { makeObstacle, random, type RunState } from './simulation';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function pick<T extends string>(state: RunState, weights: [T, number][]): T {
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let roll = random(state) * total;
  for (const [k, w] of weights) {
    roll -= w;
    if (roll < 0) return k;
  }
  return weights[weights.length - 1]![0];
}

/** How far a moving thing can walk towards the marble before the marble reaches it. */
function drift(kind: Exclude<ObstacleKind, 'gate'>): number {
  return Math.ceil((THINGS[kind].speed * COURSE.wake) / SPEED.start);
}

function placeBeat(state: RunState) {
  const at = state.nextX;
  const d = difficultyAt(at);
  const m = metresOf(at);
  const kind = pick<ObstacleKind>(state, [
    ['scamp', 3 - d],
    ['trap', 1 + 0.6 * d],
    ['gnawer', 0.8 + 1.2 * d],
    ['pilot', m >= COURSE.pilotsFrom ? 0.6 + 1.2 * d : 0],
    ['gate', m >= COURSE.gatesFrom ? 1.2 + 1.4 * d : 0],
  ]);

  let end = at;
  if (kind === 'scamp') {
    const x = at + drift('scamp');
    const count = Math.min(3, 1 + Math.floor(random(state) * (1 + 2.2 * d)));
    for (let i = 0; i < count; i++) state.obstacles.push(makeObstacle(state, 'scamp', x + i * COURSE.scampStep));
    end = x + (count - 1) * COURSE.scampStep + THINGS.scamp.w;
  } else if (kind === 'gnawer' || kind === 'trap') {
    const x = at + drift(kind);
    state.obstacles.push(makeObstacle(state, kind, x));
    end = x + THINGS[kind].w;
  } else if (kind === 'pilot') {
    const x = at + drift('pilot');
    // The low lane (roll under it) is the most common.
    const lane = PILOT_LANES[Number(pick(state, [['0', 3], ['1', 2], ['2', 1]]))]!;
    state.obstacles.push(makeObstacle(state, 'pilot', x, { lane, phase: random(state) }));
    end = x + THINGS.pilot.w;
  } else {
    const style = pick<GateStyle>(state, [
      ['table', 1],
      ['chair', 1.3],
      ['radiator', 1],
    ]);
    const spec = GATES[style];
    const w = Math.round(lerp(spec.width[0], spec.width[1], random(state)));
    const centre = Math.round(lerp(spec.centre[0], spec.centre[1], random(state)));
    let top: number;
    let bottom: number;
    if (style === 'table') {
      top = FLOOR_Y - centre;
      bottom = FLOOR_Y;
    } else {
      const gap = lerp(COURSE.gap.easy, COURSE.gap.hard, d);
      top = Math.max(CEILING_Y + 8, Math.round(FLOOR_Y - centre - gap / 2));
      bottom = Math.round(top + gap);
    }
    const middle = style === 'table' ? centre / 2 : FLOOR_Y - (top + bottom) / 2;
    // Room to climb or drop from the last gate's gap to this one.
    const x = at + (state.lastKind === 'gate' ? Math.round(Math.abs(middle - state.lastGateCentre) * 1.4) : 0);
    state.obstacles.push(makeObstacle(state, 'gate', x, { w, gate: { style, top, bottom } }));
    state.lastGateCentre = middle;
    end = x + w;
  }

  state.lastKind = kind;
  state.nextX = Math.round(end + COURSE.spacingAfter[kind] + random(state) * lerp(COURSE.extra.easy, COURSE.extra.hard, d));
}

/** Lay the course out up to COURSE.lookahead ahead of the marble. */
export function layAhead(state: RunState): void {
  while (state.nextX < state.x + COURSE.lookahead) placeBeat(state);
}
