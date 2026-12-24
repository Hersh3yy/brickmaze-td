import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore } from '~/storage/store'
import { NAMESPACE } from '~/storage/record'
import {
  BOWL_ROLL,
  FLOOR_Y,
  BALL,
  RIDER,
  PILOT_LANES,
  PX_PER_METRE,
  SCORE,
  SPEED,
  TICK,
  comboPoints,
  type GateStyle,
} from '~/games/dash/rules'
import { addObstacle, createRun, press, score, step, type RunEvent, type RunState } from '~/games/dash/simulation'
import { bestRecord, loadBest, recordRun } from '~/games/dash/saves'

const R = BALL.radius
const REST_Y = FLOOR_Y - R

/** Step a number of ticks and collect the events. */
function run(state: RunState, ticks: number): RunEvent[] {
  const events: RunEvent[] = []
  for (let i = 0; i < ticks && !state.crash; i++) {
    step(state)
    events.push(...state.events)
    state.events = []
  }
  return events
}

/** Roll on the floor until the ball has its full roll. */
function rollUp(state: RunState) {
  run(state, Math.ceil(SPEED.rollMax / SPEED.rollGain / TICK) + 1)
  expect(state.roll).toBe(SPEED.rollMax)
}

/** A run with nothing in the hallway, so only what a test places is there. */
function quietRun() {
  return createRun({ seed: 1, empty: true })
}

function gate(state: RunState, style: GateStyle, x: number, top: number, bottom: number, w = 40) {
  return addObstacle(state, 'gate', x, { w, gate: { style, top, bottom } })
}

/**
 * A player that never misses, to prove the course can be played: it tries "no hop" and
 * "hop" every few ticks and backs up when a choice ends the run (depth-first search). It
 * tries the likelier choice first: climb towards the next gate's gap, otherwise stay low.
 * Returns the run at the goal, or null when no way through was found.
 */
function autopilot(start: RunState, goalX: number, budget = 300_000): RunState | null {
  const DECIDE = 3
  const nextGap = (s: RunState) => {
    const g = s.obstacles.find((o) => o.gate && o.x + o.w > s.x - R && o.x < s.x + 260)
    if (!g?.gate) return REST_Y
    // Aim the whole toy at the gap: the ball's middle sits half the rider's height below it.
    return g.gate.bottom >= FLOOR_Y ? REST_Y : (g.gate.top + g.gate.bottom) / 2 + RIDER.h / 2
  }
  const order = (s: RunState) => (s.y > nextGap(s) + 4 && s.vy > -120 ? [true, false] : [false, true])
  const stack: { s: RunState; options: boolean[] }[] = [{ s: structuredClone(start), options: order(start) }]
  let work = 0
  while (stack.length) {
    const top = stack[stack.length - 1]!
    if (top.s.x >= goalX) return top.s
    const hop = top.options.shift()
    if (hop === undefined) {
      stack.pop()
      continue
    }
    if (++work > budget) return null
    const next = structuredClone(top.s)
    if (hop) press(next)
    for (let i = 0; i < DECIDE && !next.crash; i++) {
      step(next)
      next.events.length = 0
    }
    if (!next.crash) stack.push({ s: next, options: order(next) })
  }
  return null
}

describe('Ball Dash: gravity and the hop', () => {
  it('rests on the floor and rolls forward, faster the longer it rolls', () => {
    const s = quietRun()
    run(s, 60)
    expect(s.y).toBe(REST_Y)
    expect(s.grounded).toBe(true)
    expect(s.roll).toBeGreaterThan(0)
    expect(s.x).toBeGreaterThan(SPEED.start * 1)
  })

  it('a hop bounces the ball up, gravity brings it back to the floor', () => {
    const s = quietRun()
    press(s)
    const events = run(s, 1)
    expect(events).toContainEqual({ kind: 'hop' })
    expect(s.grounded).toBe(false)
    let highest = s.y
    let ticks = 0
    while (!s.grounded && ticks < 200) {
      run(s, 1)
      highest = Math.min(highest, s.y)
      ticks++
    }
    // Peak height v^2 / 2g, give or take the fixed step.
    const peak = BALL.hop ** 2 / (2 * BALL.gravity)
    expect(REST_Y - highest).toBeGreaterThan(peak - 4)
    expect(REST_Y - highest).toBeLessThanOrEqual(peak)
    expect(s.y).toBe(REST_Y)
    // Up and down takes about 2v / g.
    expect(ticks * TICK).toBeCloseTo((2 * BALL.hop) / BALL.gravity, 1)
  })

  it('a hop in the air sets the upward speed again instead of adding to it', () => {
    const s = quietRun()
    press(s)
    run(s, 1)
    press(s)
    run(s, 1)
    expect(s.vy).toBeCloseTo(-BALL.hop + BALL.gravity * TICK)
    expect(s.hops).toBe(2)
  })

  it('loses roll in the air and builds it back on the floor', () => {
    const s = quietRun()
    rollUp(s)
    press(s)
    run(s, 20)
    expect(s.roll).toBeLessThan(SPEED.rollMax)
    run(s, 200)
    expect(s.roll).toBe(SPEED.rollMax)
  })

  it('the pace rises with distance', () => {
    const s = quietRun()
    run(s, 60)
    const early = s.pace
    s.x = 900 * PX_PER_METRE
    run(s, 1)
    expect(s.pace).toBeGreaterThan(early)
    s.x = 5000 * PX_PER_METRE
    run(s, 1)
    expect(s.pace).toBe(SPEED.top)
  })
})

describe('Ball Dash: what the ball runs into', () => {
  it('rolling fast into a Scamp bowls it over for points', () => {
    const s = quietRun()
    rollUp(s)
    addObstacle(s, 'scamp', s.x + 60)
    const events = run(s, 60)
    expect(events).toContainEqual(expect.objectContaining({ kind: 'bowl', combo: 1, points: SCORE.bowl }))
    expect(s.crash).toBeNull()
    expect(s.bowled).toBe(1)
    expect(s.points).toBe(SCORE.bowl)
  })

  it('bowling Scamps one after another builds a combo', () => {
    const s = quietRun()
    rollUp(s)
    for (let i = 0; i < 3; i++) addObstacle(s, 'scamp', s.x + 60 + i * 36)
    const bowls = run(s, 90).filter((e) => e.kind === 'bowl')
    expect(bowls.map((e) => (e as { combo: number }).combo)).toEqual([1, 2, 3])
    expect(s.points).toBe(comboPoints(1) + comboPoints(2) + comboPoints(3))
  })

  it('a slow ball bounces off a Scamp: no points, no roll, but the run goes on', () => {
    const s = quietRun()
    run(s, 10)
    expect(s.roll).toBeLessThan(BOWL_ROLL)
    addObstacle(s, 'scamp', s.x + 30)
    const events = run(s, 30)
    expect(events.some((e) => e.kind === 'bounce')).toBe(true)
    expect(events.some((e) => e.kind === 'bowl')).toBe(false)
    expect(s.points).toBe(0)
    expect(s.crash).toBeNull()
    expect(s.bounces).toBe(1)
  })

  it('a rat or a trap ends the run', () => {
    for (const kind of ['gnawer', 'trap'] as const) {
      const s = quietRun()
      addObstacle(s, kind, s.x + 80)
      const events = run(s, 120)
      expect(events).toContainEqual({ kind: 'crash', cause: kind })
      expect(s.crash?.cause).toBe(kind)
      // A crashed run stands still.
      const x = s.x
      run(s, 10)
      expect(s.x).toBe(x)
    }
  })

  it('hopping over a rat in time clears it', () => {
    const s = quietRun()
    addObstacle(s, 'gnawer', s.x + 90)
    run(s, 15)
    press(s)
    run(s, 120)
    expect(s.crash).toBeNull()
  })

  it('a rolling ball and its rider pass under a low Paper Pilot, but a hop into it ends the run', () => {
    const under = quietRun()
    addObstacle(under, 'pilot', under.x + 120, { lane: PILOT_LANES[0] })
    run(under, 120)
    expect(under.crash).toBeNull()

    const into = quietRun()
    const pilot = addObstacle(into, 'pilot', into.x + 120, { lane: PILOT_LANES[0] })
    while (pilot.x - into.x > 30) run(into, 1)
    press(into)
    run(into, 120)
    expect(into.crash?.cause).toBe('pilot')
  })

  it('rolls under the table cloth through the gap on the floor', () => {
    const s = quietRun()
    gate(s, 'table', s.x + 80, FLOOR_Y - 46, FLOOR_Y, 90)
    run(s, 120)
    expect(s.crash).toBeNull()
  })

  it('the rider counts too: a cloth low enough to clear the ball still catches his helmet', () => {
    const s = quietRun()
    gate(s, 'table', s.x + 80, FLOOR_Y - 2 * R - RIDER.h / 2, FLOOR_Y, 90)
    run(s, 120)
    expect(s.crash?.cause).toBe('table')
  })

  it('hops into the cloth above that gap and ends the run', () => {
    const s = quietRun()
    gate(s, 'table', s.x + 80, FLOOR_Y - 46, FLOOR_Y, 90)
    run(s, 15)
    press(s)
    run(s, 120)
    expect(s.crash?.cause).toBe('table')
  })

  it('rolling into the lower part of a chair gate ends the run', () => {
    const s = quietRun()
    gate(s, 'chair', s.x + 80, FLOOR_Y - 130, FLOOR_Y - 40)
    run(s, 120)
    expect(s.crash?.cause).toBe('chair')
  })

  it('threads a gap up high', () => {
    const s = quietRun()
    gate(s, 'radiator', s.x + 200, FLOOR_Y - 180, FLOOR_Y - 90)
    const through = autopilot(s, s.x + 400)
    expect(through).not.toBeNull()
    expect(through!.hops).toBeGreaterThan(0)
  })
})

describe('Ball Dash: the course', () => {
  /** Hop every `every` ticks, for a fixed number of ticks. */
  function scripted(seed: number, every: number, ticks: number) {
    const s = createRun({ seed })
    const events: RunEvent[] = []
    for (let t = 0; t < ticks && !s.crash; t++) {
      if (t % every === 0) press(s)
      step(s)
      events.push(...s.events)
      s.events = []
    }
    return { s, events }
  }

  it('plays the same run twice from the same seed and the same presses', () => {
    const a = scripted(42, 37, 3000)
    const b = scripted(42, 37, 3000)
    expect(b.events).toEqual(a.events)
    expect(b.s).toEqual(a.s)
  })

  it('lays out a different hallway from another seed', () => {
    const a = createRun({ seed: 1 })
    const b = createRun({ seed: 2 })
    const layout = (s: RunState) => s.obstacles.map((o) => [o.kind, o.x])
    expect(layout(b)).not.toEqual(layout(a))
  })

  it('starts with clear floor, then brings in gates and Paper Pilots later', () => {
    const s = createRun({ seed: 3 })
    expect(Math.min(...s.obstacles.map((o) => o.x))).toBeGreaterThanOrEqual(400)
    expect(s.obstacles.some((o) => o.kind === 'pilot')).toBe(false)
  })

  it('can be played for 2,000 m at top speed', () => {
    const goal = 2000 * PX_PER_METRE
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const end = autopilot(createRun({ seed, topSpeed: true }), goal)
      expect(end, `seed ${seed}`).not.toBeNull()
      expect(end!.x).toBeGreaterThanOrEqual(goal)
    }
  })

  it('can be played at the normal pace too, from the start', () => {
    const goal = 800 * PX_PER_METRE
    for (const seed of [7, 8, 9]) {
      expect(autopilot(createRun({ seed }), goal), `seed ${seed}`).not.toBeNull()
    }
  })

  it('scores a metre per metre plus the bowling points', () => {
    const s = quietRun()
    rollUp(s)
    addObstacle(s, 'scamp', s.x + 60)
    run(s, 120)
    expect(score(s)).toBe(Math.floor(s.x / PX_PER_METRE) + SCORE.bowl)
  })
})

describe('Ball Dash: best scores', () => {
  let store: MemoryStore
  beforeEach(() => {
    store = new MemoryStore()
    setStore(store)
  })
  afterEach(() => setStore(null))

  const result = (score: number) => ({ score, metres: score - 20, bowled: 2, bestCombo: 2 })

  it('saves the first run as the best and loads it back', () => {
    expect(loadBest('Hiren')).toBeNull()
    const first = recordRun('Hiren', result(300), new Date('2026-12-11T10:00:00Z'))
    expect(first.isNew).toBe(true)
    expect(loadBest('Hiren')).toEqual({ ...result(300), at: '2026-12-11T10:00:00.000Z' })
    expect(store.get(`${NAMESPACE}dash:best`)).not.toBeNull()
  })

  it('keeps the best: a lower score does not replace it, a higher one does', () => {
    recordRun('Hiren', result(300))
    expect(recordRun('Hiren', result(250)).isNew).toBe(false)
    expect(loadBest('Hiren')!.score).toBe(300)
    expect(recordRun('Hiren', result(410)).isNew).toBe(true)
    expect(loadBest('Hiren')!.score).toBe(410)
  })

  it('keeps one best per player, whatever the case of the name', () => {
    recordRun('Hiren', result(300))
    recordRun('Nami', result(120))
    expect(loadBest('hiren ')!.score).toBe(300)
    expect(loadBest('NAMI')!.score).toBe(120)
    expect(loadBest('Someone')).toBeNull()
  })

  it('drops a broken entry and keeps the rest', () => {
    store.set(
      `${NAMESPACE}dash:best`,
      JSON.stringify({ v: 1, savedAt: '', data: { players: { hiren: { score: 'lots' }, nami: { ...result(90), at: 'x' } } } })
    )
    expect(loadBest('Hiren')).toBeNull()
    expect(loadBest('Nami')!.score).toBe(90)
    expect(bestRecord.load()!.players).not.toHaveProperty('hiren')
  })
})
