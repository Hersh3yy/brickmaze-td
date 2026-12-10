import { describe, expect, it } from 'vitest'
import {
  BOARD_H,
  BOARD_W,
  BUTTON_POINTS,
  CAR,
  HOLES,
  HOURS,
  KNOT,
  MOUSE,
  TICK,
  TOP,
  WALL,
  hourOf,
  mouseCap,
  mouseSpeed,
  multiplierFor,
} from '~/games/button-run/rules'
import {
  NO_INPUT,
  addMouse,
  createRun,
  dropTop,
  miceOut,
  step,
  type DriveInput,
  type RunState,
  type SimEvent,
} from '~/games/button-run/simulation'
import { restoreRun, snapshotRun } from '~/games/button-run/saves'

const seconds = (s: number) => Math.round(s / TICK)
const drive = (over: Partial<DriveInput>): DriveInput => ({ ...NO_INPUT, ...over })

/** Step a number of ticks with one input (or one per tick) and collect the events. */
function run(state: RunState, ticks: number, input: DriveInput | ((s: RunState) => DriveInput) = NO_INPUT) {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) {
    step(state, typeof input === 'function' ? input(state) : input)
    events.push(...state.events)
    state.events = []
  }
  return events
}

/** A run with the random top pushed far away, so a test only meets what it sets up. */
function quietRun(seed = 1): RunState {
  const s = createRun(seed)
  s.nextTopAt = 1e9
  return s
}

/** Put the car on the button, so the next step takes it. */
function parkOnButton(s: RunState) {
  s.car.x = s.button.x
  s.car.y = s.button.y
  s.car.speed = 0
}

/** A driver that heads for the button, with a swerve to somewhere else every other second. */
const wander = (s: RunState): DriveInput => {
  const k = Math.floor(s.tick / 60)
  const point = k % 2 ? { x: 100 + ((k * 197) % 680), y: 100 + ((k * 131) % 460) } : { x: s.button.x, y: s.button.y }
  return drive({ point, callTop: s.tick === 900 })
}

describe('Button Run: replays', () => {
  it('plays the same run from the same seed and inputs', () => {
    const a = createRun(4242)
    const b = createRun(4242)
    run(a, seconds(40), wander)
    run(b, seconds(40), wander)
    expect(a.buttons).toBeGreaterThan(0)
    expect(snapshotRun(a)).toEqual(snapshotRun(b))
  })

  it('plays a different run from a different seed', () => {
    const a = createRun(1)
    const b = createRun(2)
    expect(a.button).not.toEqual(b.button)
  })

  it('a saved and restored run plays on exactly as the original', () => {
    const a = createRun(99)
    run(a, seconds(12), wander)
    const b = restoreRun(JSON.parse(JSON.stringify(snapshotRun(a))))
    run(a, seconds(12), wander)
    run(b, seconds(12), wander)
    expect(snapshotRun(b)).toEqual(snapshotRun(a))
  })
})

describe('Button Run: the car', () => {
  it('gets to full speed on the gas and rolls out without it', () => {
    const s = quietRun()
    s.car.x = 200
    s.car.y = BOARD_H / 2
    s.car.angle = 0
    run(s, seconds(1), drive({ gas: 1 }))
    expect(s.car.speed).toBeCloseTo(CAR.maxSpeed)
    run(s, seconds(2), NO_INPUT)
    expect(s.car.speed).toBe(0)
  })

  it('cannot turn at a standstill', () => {
    const s = quietRun()
    const before = s.car.angle
    run(s, seconds(1), drive({ steer: 1 }))
    expect(s.car.angle).toBe(before)
  })

  it('stops dead against a skirting board head on, and keeps its speed along one', () => {
    const headOn = quietRun()
    headOn.car.x = WALL + CAR.radius + 4
    headOn.car.y = 300
    headOn.car.angle = Math.PI
    headOn.car.speed = CAR.maxSpeed
    const events = run(headOn, 6, drive({ gas: 1 }))
    expect(Math.abs(headOn.car.speed)).toBeLessThan(10)
    expect(events.some((e) => e.kind === 'bump')).toBe(true)
    expect(headOn.over).toBeNull()

    const along = quietRun()
    along.car.x = WALL + CAR.radius
    along.car.y = 400
    along.car.angle = -Math.PI / 2
    along.car.speed = CAR.maxSpeed
    run(along, 6, drive({ gas: 1 }))
    expect(along.car.speed).toBeCloseTo(CAR.maxSpeed)
  })

  it('drives to a finger and stops there', () => {
    const s = quietRun()
    // Well away from the button, so nothing else happens on the way.
    const point = { x: s.button.x > BOARD_W / 2 ? 150 : BOARD_W - 150, y: BOARD_H / 2 }
    s.car.x = point.x
    s.car.y = BOARD_H / 2 + 150
    run(s, seconds(4), drive({ point }))
    expect(Math.hypot(s.car.x - point.x, s.car.y - point.y)).toBeLessThan(CAR.arrive + 25)
    expect(s.car.speed).toBe(0)
  })
})

describe('Button Run: buttons and mice', () => {
  it('a button scores its points and brings one mouse out of a far hole', () => {
    const s = quietRun(7)
    const kind = s.button.kind
    parkOnButton(s)
    const car = { x: s.car.x, y: s.car.y }
    const events = run(s, 1)
    expect(s.score).toBe(BUTTON_POINTS[kind])
    expect(s.buttons).toBe(1)
    expect(s.emerging).toHaveLength(1)
    const hole = events.find((e) => e.kind === 'hole')
    expect(hole).toBeDefined()
    // Never one of the two holes nearest the car.
    const nearest = HOLES.map((h, i) => ({ i, d: Math.hypot(h.x - car.x, h.y - car.y) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .map((h) => h.i)
    expect(nearest).not.toContain(s.emerging[0]!.hole)
    // The hole glows first; the mouse steps out after the warning.
    expect(s.mice).toHaveLength(0)
    s.car.x = -500 // out of everyone's way
    run(s, seconds(MOUSE.warn) + 1)
    expect(s.mice).toHaveLength(1)
  })

  it('a mouse chases the car and catching it ends the run', () => {
    const s = quietRun()
    s.car.x = 300
    s.car.y = 300
    addMouse(s, 500, 300, Math.PI)
    const events = run(s, seconds(3))
    expect(s.over).toBe('caught')
    expect(events.at(-1)).toEqual({ kind: 'over', cause: 'caught' })
    const tick = s.tick
    step(s)
    expect(s.tick).toBe(tick)
  })

  it('a car at full speed is never caught from behind, in any hour', () => {
    for (const hour of [0, 6, 30]) {
      expect(mouseSpeed(hour, 1)).toBeLessThan(CAR.maxSpeed)
      expect(mouseSpeed(hour, -1)).toBeLessThan(mouseSpeed(hour, 1))
    }
    expect(mouseSpeed(6, 0)).toBeGreaterThan(mouseSpeed(0, 0))
  })

  it('never has more mice out than the hour allows', () => {
    const s = quietRun(5)
    for (let i = 0; i < 6; i++) {
      // Park far from every mouse hole's reach by taking mice off as they come: only count.
      parkOnButton(s)
      step(s)
      s.events = []
      expect(miceOut(s)).toBeLessThanOrEqual(mouseCap(s.hour))
    }
    expect(miceOut(s)).toBe(mouseCap(0))
    expect(s.buttons).toBe(6)
  })

  it('the clock strikes the next hour every few buttons', () => {
    expect(hourOf(HOURS.buttonsPerHour - 1)).toBe(0)
    expect(hourOf(HOURS.buttonsPerHour)).toBe(1)
    const s = quietRun(3)
    const events: SimEvent[] = []
    for (let i = 0; i < HOURS.buttonsPerHour; i++) {
      s.mice = []
      s.emerging = []
      parkOnButton(s)
      events.push(...run(s, 1))
    }
    expect(s.hour).toBe(1)
    expect(events.filter((e) => e.kind === 'hour')).toEqual([{ kind: 'hour', hour: 1 }])
  })
})

describe('Button Run: knotted tails', () => {
  /** Two mice running at each other, far from a parked car. */
  function twoMice(s: RunState) {
    s.car.x = 700
    s.car.y = 560
    addMouse(s, 200, 200, 0)
    addMouse(s, 200 + MOUSE.radius * 2 + 6, 200, Math.PI)
  }

  it('two mice that touch knot their tails and leave the floor after a while', () => {
    const s = quietRun()
    twoMice(s)
    // They steer for the car, so they close in on each other only by a little: give them a nudge.
    s.mice[1]!.x = s.mice[0]!.x + MOUSE.radius * 2 - 1
    const events = run(s, 1)
    expect(events).toContainEqual({ kind: 'knot', mice: 2 })
    expect(s.mice).toHaveLength(0)
    expect(s.knots).toHaveLength(1)
    expect(s.stats.knotted).toBe(2)
    run(s, seconds(KNOT.life) + 1)
    expect(s.knots).toHaveLength(0)
    expect(s.over).toBeNull()
  })

  it('a knot is harmless to the car, and a mouse that runs into it joins', () => {
    const s = quietRun()
    twoMice(s)
    s.mice[1]!.x = s.mice[0]!.x + MOUSE.radius * 2 - 1
    run(s, 1)
    const knot = s.knots[0]!
    s.car.x = knot.x
    s.car.y = knot.y
    run(s, 5)
    expect(s.over).toBeNull()

    s.car.x = 700
    s.car.y = 560
    addMouse(s, knot.x - 20, knot.y, 0)
    const events = run(s, seconds(0.5))
    expect(events).toContainEqual({ kind: 'join', mice: 3 })
    expect(s.knots[0]!.angles).toHaveLength(3)
    expect(s.stats.biggestKnot).toBe(3)
  })

  it('knotted mice multiply the next button, once', () => {
    expect(multiplierFor(0)).toBe(1)
    expect(multiplierFor(2)).toBe(3)
    expect(multiplierFor(40)).toBe(5)

    const s = quietRun(11)
    twoMice(s)
    s.mice[1]!.x = s.mice[0]!.x + MOUSE.radius * 2 - 1
    run(s, 1)
    expect(s.pending).toBe(2)
    const first = BUTTON_POINTS[s.button.kind]
    parkOnButton(s)
    const events = run(s, 1)
    expect(s.score).toBe(first * 3)
    expect(events).toContainEqual({ kind: 'button', button: expect.any(String), points: first * 3, mult: 3 })
    expect(s.pending).toBe(0)

    s.mice = []
    s.emerging = []
    const second = BUTTON_POINTS[s.button.kind]
    parkOnButton(s)
    run(s, 1)
    expect(s.score).toBe(first * 3 + second)
  })
})

describe('Button Run: the top', () => {
  it('shows a shadow first, then pulls mice in and flings them off the floor', () => {
    const s = quietRun()
    s.car.x = 760
    s.car.y = 560
    dropTop(s, 300, 300, TOP.warn, false)
    const early = run(s, seconds(TOP.warn) - 3)
    expect(early.some((e) => e.kind === 'topLands')).toBe(false)
    // A mouse inside the ring as the top lands, with the top between it and the car.
    addMouse(s, 300 - TOP.ring / 2, 280, 0)
    const events = run(s, seconds(TOP.life) + 4)
    expect(events.filter((e) => e.kind === 'topLands')).toHaveLength(1)
    expect(events.some((e) => e.kind === 'flung')).toBe(true)
    expect(s.mice).toHaveLength(0)
    expect(s.stats.flung).toBe(1)
    // Flung mice were not knotted: no multiplier for them.
    expect(s.pending).toBe(0)
    run(s, 2)
    expect(s.top).toBeNull()
  })

  it('spins out a car that touches it', () => {
    const s = quietRun()
    s.car.x = 300
    s.car.y = 300
    dropTop(s, 300 + TOP.core + CAR.radius + 30, 300, 0, false)
    run(s, seconds(2))
    expect(s.over).toBe('spun')
  })

  it('can be called once, lands on the car, and a moving car gets away from it', () => {
    const s = quietRun()
    s.car.x = 200
    s.car.y = BOARD_H / 2
    s.car.angle = 0
    s.car.speed = CAR.maxSpeed
    const gasAndCall = drive({ gas: 1, callTop: true })
    const events = run(s, seconds(TOP.callWarn + TOP.life) + 2, gasAndCall)
    expect(events.filter((e) => e.kind === 'topWarn')).toEqual([{ kind: 'topWarn', called: true }])
    expect(s.over).toBeNull()
    expect(s.topCalls).toBe(0)
    expect(s.top).toBeNull()
  })

  it('catches a car that calls it and stays put', () => {
    const s = quietRun()
    run(s, seconds(TOP.callWarn) + 2, drive({ callTop: true }))
    expect(s.over).toBe('spun')
  })

  it('falls by itself now and then, never right on the car', () => {
    const s = createRun(21)
    s.car.x = 440
    s.car.y = 330
    // Keep taking nothing: the car stands still in the middle until a top is announced.
    const events = run(s, seconds(TOP.firstAfter[1]) + 2)
    expect(events).toContainEqual({ kind: 'topWarn', called: false })
    expect(Math.hypot(s.top!.x - BOARD_W / 2, s.top!.y - BOARD_H / 2)).toBeGreaterThanOrEqual(TOP.ring)
  })
})
