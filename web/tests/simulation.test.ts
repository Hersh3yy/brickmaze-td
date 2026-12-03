import { describe, expect, it } from 'vitest'
import {
  DIFFICULTY_DEFS,
  GREAT_HORDE_COUNT,
  WAVE_LENGTH_MULT,
  getWaveDefinition,
} from '~/game/domain/constants'
import { computeMazePath, createInitialGrid, walkRouteFor } from '~/game/domain/pathfinding'
import {
  beginWave,
  cachedTileModifiers,
  canBecomeElite,
  createSimState,
  eliteCount,
  eliteModifiers,
  flightPathFor,
  stepSimulation,
} from '~/game/domain/simulation'
import type { SimWorld } from '~/game/domain/simulation'
import type { DifficultyId, GridCell, Tower, TowerType } from '~/game/domain/types'

// Small seeded PRNG so every run of a test is identical.
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function tower(id: string, type: TowerType, x: number, y: number): Tower {
  return {
    id, type, level: 1, x, y, targeting: 'first',
    angle: 0, cooldown: 0, recoil: 0, muzzleFlash: 0,
    totalDamage: 0, kills: 0, investedGold: 0,
  }
}

/** Plays one wave headlessly at 60 steps per simulated second and reports the outcome. */
function runWave(opts: { wave: number; difficulty: DifficultyId; grid: GridCell[][]; towers: Tower[] }) {
  const path = computeMazePath(opts.grid, 'crossroad')
  const sim = createSimState(path.length)
  const world: SimWorld = {
    grid: opts.grid,
    phase: 'COMBAT',
    wave: opts.wave,
    difficulty: opts.difficulty,
    endlessMode: false,
    lives: DIFFICULTY_DEFS[opts.difficulty].startingLives,
    gold: 0,
    towers: opts.towers,
    path: path.path,
    speed: 1,
  }
  const rng = mulberry32(42)
  let cleared = false
  beginWave(sim, opts.wave, opts.difficulty)

  const dt = 1 / 60
  for (let step = 0; step < 60 * 600 && !cleared && world.lives > 0; step++) {
    stepSimulation(sim, world, dt, step * dt * 1000, {
      waveCleared: () => { cleared = true },
      defeat: () => { sim.matchEnded = true },
    }, rng)
  }
  return { cleared, lives: world.lives, gold: world.gold, kills: sim.totalKills }
}

describe('combat simulation', () => {
  it('leaks the whole wave when nothing defends the path', () => {
    const def = getWaveDefinition(1, 'standard')
    const res = runWave({ wave: 1, difficulty: 'standard', grid: createInitialGrid('crossroad'), towers: [] })
    expect(res.kills).toBe(0)
    expect(res.lives).toBe(DIFFICULTY_DEFS.standard.startingLives - def.count)
  })

  it('accounts for every creep: killed or leaked, with matching gold', () => {
    const grid = createInitialGrid('crossroad')
    // Put a red brick on an open tile right beside the first stretch creeps walk (they
    // cut straight across open floor, not along the tile path) and mount a Repeater on it.
    const route = walkRouteFor(grid, computeMazePath(grid, 'crossroad').path)
    const [a, b] = [route[0]!, route[1]!]
    const share = 4 / Math.hypot(b.x - a.x, b.y - a.y)
    const spot = { x: Math.round(a.x + (b.x - a.x) * share) + 1, y: Math.round(a.y + (b.y - a.y) * share) }
    expect(grid[spot.y]![spot.x]!.kind).toBe('OPEN')
    grid[spot.y]![spot.x] = { x: spot.x, y: spot.y, kind: 'ACTIVE_BRICK', color: 'red' }

    const def = getWaveDefinition(1, 'standard')
    const res = runWave({
      wave: 1, difficulty: 'standard', grid, towers: [tower('t1', 'repeater', spot.x, spot.y)],
    })
    const leaked = DIFFICULTY_DEFS.standard.startingLives - res.lives
    expect(res.cleared).toBe(true)
    // One tower alone does not hold wave 1 (by design since the Nov 2026 tuning); it must still kill some.
    expect(res.kills).toBeGreaterThan(0)
    expect(res.kills + leaked).toBe(def.count)
    expect(res.gold).toBe(res.kills * def.bounty + def.clearBonus)
  })
})

describe('fresh targeting', () => {
  function fireOnce(targeting: 'first' | 'fresh') {
    const grid = createInitialGrid('crossroad')
    const path = computeMazePath(grid, 'crossroad').path
    // An open tile beside path[6] that is not itself on the path.
    const spot = [
      { x: path[6]!.x, y: path[6]!.y + 1 },
      { x: path[6]!.x, y: path[6]!.y - 1 },
      { x: path[6]!.x + 1, y: path[6]!.y },
      { x: path[6]!.x - 1, y: path[6]!.y },
    ].find((c) => grid[c.y]?.[c.x]?.kind === 'OPEN' && !path.some((p) => p.x === c.x && p.y === c.y))!
    grid[spot.y]![spot.x] = { x: spot.x, y: spot.y, kind: 'ACTIVE_BRICK', color: 'green' }

    const sim = createSimState(path.length)
    const creep = (id: string, pathIndex: number, poisoned: boolean) => {
      const tile = path[pathIndex]!
      return {
        id, wave: 1, trait: 'normal' as const,
        x: tile.x * 36 + 18, y: tile.y * 36 + 18,
        path, pathIndex, hp: 500, maxHp: 500, speed: 0, armor: 0, bounty: 1,
        slowTimer: poisoned ? 2 : 0, slowFactor: poisoned ? 0.35 : 0,
        poisonTimer: poisoned ? 3 : 0, poisonDps: poisoned ? 5 : 0,
        burnTimer: 0, burnDps: 0, shredTimer: 0, animTime: 0, radius: 8,
      }
    }
    // The creep further along is already poisoned; the one behind it is clean.
    sim.creeps.push(creep('ahead-poisoned', 7, true), creep('behind-clean', 5, false))

    const t = tower('t1', 'repeater', spot.x, spot.y)
    t.targeting = targeting
    const world: SimWorld = {
      grid, phase: 'COMBAT', wave: 1, difficulty: 'standard', endlessMode: false,
      lives: 20, gold: 0, towers: [t], path, speed: 1,
    }
    stepSimulation(sim, world, 1 / 60, 0, {}, mulberry32(1))
    return sim.projectiles[0]?.targetId
  }

  it('first targets the front creep even when it is already poisoned', () => {
    expect(fireOnce('first')).toBe('ahead-poisoned')
  })

  it('fresh skips the poisoned creep and spreads venom to the clean one', () => {
    expect(fireOnce('fresh')).toBe('behind-clean')
  })
})

describe('wave specials', () => {
  it('schedules rally every 3rd wave and escorts in between, never on boss waves', () => {
    expect(getWaveDefinition(3).modifier).toBe('rally')
    expect(getWaveDefinition(4).modifier).toBe('escort')
    expect(getWaveDefinition(5).modifier).toBeUndefined()
    expect(getWaveDefinition(15).modifier).toBeUndefined()
    expect(getWaveDefinition(2).modifier).toBeUndefined()
    // Armored waves (3, 8, 13, 18, 23, 28) never get heroes on top.
    expect(getWaveDefinition(13).modifier).toBeUndefined()
    expect(getWaveDefinition(28).modifier).toBeUndefined()
  })

  it('makes the wave before every boss a horde with double the creeps', () => {
    // Pre-boss waves are always the swift kind: 14 + min(14, wave/2) creeps, lengthened, then doubled.
    for (const w of [4, 14, 24]) {
      const def = getWaveDefinition(w)
      expect(def.horde).toBe(true)
      expect(def.greatHorde).toBeUndefined()
      expect(def.count).toBe(2 * Math.round(WAVE_LENGTH_MULT * (14 + Math.min(14, Math.floor(w * 0.5)))))
    }
    expect(getWaveDefinition(8).horde).toBeUndefined()
    expect(getWaveDefinition(10).horde).toBeUndefined()
  })

  it('makes the horde before every 10th wave a great horde of a hundred', () => {
    for (const w of [9, 19, 29]) {
      const def = getWaveDefinition(w)
      expect(def.horde).toBe(true)
      expect(def.greatHorde).toBe(true)
      expect(def.count).toBe(GREAT_HORDE_COUNT)
    }
  })

  it('lengthens plain waves without making them much tougher in total', () => {
    // Wave 1 is plain: 12 creeps of 78 HP (times the difficulty's hpMult), now 1.5x the
    // creeps at 1/1.5 the health each.
    const plainTotal = 12 * Math.round(78 * DIFFICULTY_DEFS.standard.hpMult)
    const def = getWaveDefinition(1)
    expect(def.count).toBe(18)
    const total = def.count * def.hp
    expect(total).toBeGreaterThan(plainTotal * 0.97)
    expect(total).toBeLessThan(plainTotal * 1.03)
  })

  function startWave(wave: number) {
    const grid = createInitialGrid('crossroad')
    const path = computeMazePath(grid, 'crossroad').path
    const sim = createSimState(path.length)
    const total = beginWave(sim, wave, 'standard')
    const world: SimWorld = {
      grid, phase: 'COMBAT', wave, difficulty: 'standard', endlessMode: false,
      lives: 20, gold: 0, towers: [], path, speed: 1,
    }
    // Spawn the whole wave without anyone shooting.
    for (let step = 0; step < 60 * 60 && sim.spawnQueueLeft > 0; step++) {
      stepSimulation(sim, world, 1 / 60, step * 16, {}, mulberry32(3))
    }
    return { sim, world, total }
  }

  it('escort waves add a vanguard first and a warden last, with 2.5x health', () => {
    const def = getWaveDefinition(4)
    const { sim, total } = startWave(4)
    expect(total).toBe(def.count + 2)
    const spawnedInOrder = [...sim.creeps].sort((a, b) => b.pathIndex - a.pathIndex)
    expect(spawnedInOrder[0]!.hero).toBe('vanguard')
    expect(spawnedInOrder.at(-1)!.hero).toBe('warden')
    expect(spawnedInOrder[0]!.maxHp).toBe(def.hp * 2.5)
  })

  it('the warden heals the wave 1%/s, but not creeps poisoned by Venom', () => {
    const { sim, world } = startWave(16)
    const [poisoned, clean] = sim.creeps.filter((c) => !c.hero)
    for (const c of [poisoned!, clean!]) c.hp = c.maxHp / 2
    poisoned!.poisonTimer = 5
    poisoned!.poisonDps = 0
    const before = { p: poisoned!.hp, c: clean!.hp }
    stepSimulation(sim, world, 1, 99999, {}, mulberry32(9))
    expect(poisoned!.hp).toBe(before.p)
    expect(clean!.hp).toBeCloseTo(before.c + clean!.maxHp * 0.01, 3)
  })

  it('spreads stacked creeps sideways without moving them along the path', () => {
    const { sim, world } = startWave(2)
    const [a, b] = sim.creeps
    b!.x = a!.x; b!.y = a!.y; b!.pathIndex = a!.pathIndex
    b!.ox = 0; b!.oy = 0; a!.ox = 0; a!.oy = 0
    for (let k = 0; k < 30; k++) stepSimulation(sim, world, 1 / 60, 200000 + k * 16, {}, mulberry32(11))
    const gap = Math.hypot(a!.x + a!.ox! - (b!.x + b!.ox!), a!.y + a!.oy! - (b!.y + b!.oy!))
    expect(gap).toBeGreaterThan(8)
    // Same spot on the path: crowding is drawn only.
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeLessThan(1e-6)
  })

  it('rally waves make the rest of the wave 2% tougher per kill, capped at +40%', () => {
    const { sim, world } = startWave(3)
    const [victim, ...rest] = sim.creeps
    const before = rest.map((c) => c.maxHp)
    // Poison the first creep to death on the next step.
    victim!.hp = 0.01
    victim!.poisonTimer = 1
    victim!.poisonDps = 100
    stepSimulation(sim, world, 1 / 60, 99999, {}, mulberry32(4))
    rest.forEach((c, i) => expect(c.maxHp).toBeCloseTo(before[i]! * 1.02, 5))
    expect(sim.rallyMult).toBeCloseTo(1.02, 5)

    // Kill 30 more: the bonus adds up and stops at +40%.
    for (let k = 0; k < 30 && sim.creeps.length > 1; k++) {
      const c = sim.creeps[0]!
      c.hp = 0.01
      c.poisonTimer = 1
      c.poisonDps = 100
      stepSimulation(sim, world, 1 / 60, 99999 + k, {}, mulberry32(5 + k))
    }
    expect(sim.rallyMult).toBeLessThanOrEqual(1.4 + 1e-9)
  })
})

describe('elite towers', () => {
  it('allows at most two Elites, and only from tier 3', () => {
    const t3a = { ...tower('a', 'repeater', 1, 1), level: 3 as const }
    const t3b = { ...tower('b', 'cannon', 2, 1), level: 3 as const }
    const t2 = { ...tower('c', 'sniper', 3, 1), level: 2 as const }
    expect(canBecomeElite(t3a, [t3a, t3b, t2])).toBe(true)
    expect(canBecomeElite(t2, [t3a, t3b, t2])).toBe(false)
    const e1 = { ...t3a, level: 4 as const }
    const e2 = { ...t3b, level: 4 as const }
    const t3c = { ...tower('d', 'pulse', 4, 1), level: 3 as const }
    expect(eliteCount([e1, e2, t3c])).toBe(2)
    expect(canBecomeElite(t3c, [e1, e2, t3c])).toBe(false)
  })

  it('amplifies only abilities the tower already has', () => {
    const grid = createInitialGrid('crossroad')
    const spot = { x: 5, y: 6 }
    grid[spot.y]![spot.x] = { x: spot.x, y: spot.y, kind: 'ACTIVE_BRICK', color: 'yellow' }
    const base = cachedTileModifiers(grid, spot.x, spot.y)
    const elite = eliteModifiers(base)
    expect(elite.chainCount).toBe(base.chainCount + 2) // lightning already chains
    expect(elite.fireRateMult - 1).toBeCloseTo((base.fireRateMult - 1) * 1.5, 5)
    expect(elite.slowFactor).toBe(0) // a lightning brick never slows, Elite or not
    expect(elite.critChance).toBeCloseTo(base.critChance + 0.1, 5)
  })
})

describe('fliers, Arcane and the Harpoon', () => {
  function oneCreep(trait: 'flier' | 'normal', armor = 0) {
    const grid = createInitialGrid('crossroad')
    const path = computeMazePath(grid, 'crossroad').path
    const tile = path[6]!
    return {
      grid, path,
      creep: {
        id: 'c1', wave: 1, trait, x: tile.x * 36 + 18, y: tile.y * 36 + 18,
        path, pathIndex: 6, hp: 10000, maxHp: 10000, speed: 0, armor, bounty: 1,
        slowTimer: 0, slowFactor: 0, poisonTimer: 0, poisonDps: 0, burnTimer: 0, burnDps: 0,
        shredTimer: 0, pinTimer: 0, animTime: 0, radius: 8,
      },
      spot: { x: tile.x, y: tile.y + 1 },
    }
  }

  function fight(trait: 'flier' | 'normal', type: TowerType, color?: 'purple', armor = 0, seconds = 2) {
    const { grid, path, creep, spot } = oneCreep(trait, armor)
    grid[spot.y]![spot.x] = color
      ? { x: spot.x, y: spot.y, kind: 'ACTIVE_BRICK', color }
      : { x: spot.x, y: spot.y, kind: 'GRAY_WALL' }
    const sim = createSimState(path.length)
    sim.creeps.push(creep)
    const world: SimWorld = {
      grid, phase: 'COMBAT', wave: 1, difficulty: 'standard', endlessMode: false,
      lives: 20, gold: 0, towers: [tower('t1', type, spot.x, spot.y)], path, speed: 1,
    }
    let pinnedAtSomePoint = false
    for (let k = 0; k < seconds * 20; k++) {
      stepSimulation(sim, world, 0.05, k * 50, {}, mulberry32(9))
      if ((creep.pinTimer ?? 0) > 0) pinnedAtSomePoint = true
    }
    return { damage: 10000 - creep.hp, pinnedAtSomePoint }
  }

  it('flier waves start at wave 7 and fly a straight line through the checkpoints only', () => {
    expect(getWaveDefinition(2).trait).toBe('swarm')
    expect(getWaveDefinition(7).trait).toBe('flier')
    expect(getWaveDefinition(7).modifier).toBeUndefined() // no heroes on flier waves
    const grid = createInitialGrid('crossroad')
    const flight = flightPathFor(grid)
    expect(flight.length).toBe(7) // Start, five checkpoints, Exit
  })

  it('cannons cannot hit fliers', () => {
    expect(fight('flier', 'cannon').damage).toBe(0)
    expect(fight('normal', 'cannon').damage).toBeGreaterThan(0)
  })

  it('the Harpoon does double damage to fliers, half to ground, and pins', () => {
    const air = fight('flier', 'harpoon')
    const ground = fight('normal', 'harpoon')
    expect(air.damage).toBeGreaterThan(ground.damage * 3)
    expect(air.pinnedAtSomePoint).toBe(true)
  })

  it('Arcane damage ignores armor', () => {
    const plainVsArmor = fight('normal', 'repeater', undefined, 0.5).damage
    const arcaneVsArmor = fight('normal', 'repeater', 'purple', 0.5).damage
    expect(arcaneVsArmor).toBeGreaterThan(plainVsArmor * 1.6)
  })

  it('creeps walk straight lines across open floor and still stop at every checkpoint', () => {
    const grid = createInitialGrid('crossroad')
    const route = walkRouteFor(grid, computeMazePath(grid, 'crossroad').path)
    // Nothing in the way: Start, the three checkpoints and the Exit, joined directly.
    expect(route).toEqual(flightPathFor(grid))
  })

  it('a wall turns the walked route, which never cuts through or clips a brick', () => {
    const grid = createInitialGrid('crossroad')
    // A wall across the middle of the first stretch, with a gap at the bottom row only.
    for (let y = 0; y < grid.length - 1; y++) grid[y]![12] = { x: 12, y, kind: 'GRAY_WALL' }
    const path = computeMazePath(grid, 'crossroad')
    expect(path.valid).toBe(true)
    const route = walkRouteFor(grid, path.path)
    expect(route.length).toBeGreaterThan(7)
    // Sample every stretch finely: each point keeps clear of the wall column.
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1]!
      const b = route[i]!
      for (let s = 0; s <= 40; s++) {
        const x = a.x + ((b.x - a.x) * s) / 40
        const y = a.y + ((b.y - a.y) * s) / 40
        const insideWallColumn = Math.abs(x - 12) < 0.75 && y < grid.length - 1.75
        expect(insideWallColumn).toBe(false)
      }
    }
  })

  it('a creep rounds a corner instead of turning on the spot, and still reaches the exit', () => {
    const grid = createInitialGrid('crossroad')
    const path = computeMazePath(grid, 'crossroad')
    const sim = createSimState(path.length)
    const world: SimWorld = {
      grid, phase: 'COMBAT', wave: 1, difficulty: 'standard', endlessMode: false,
      lives: 20, gold: 0, towers: [], path: path.path, speed: 1,
    }
    const rng = mulberry32(5)
    beginWave(sim, 1, 'standard')
    let biggestTurn = 0
    let last: number | undefined
    let tracked: string | undefined
    for (let step = 0; step < 60 * 240 && (sim.creeps.length > 0 || sim.spawnQueueLeft > 0); step++) {
      stepSimulation(sim, world, 1 / 60, (step * 1000) / 60, {}, rng)
      const first = sim.creeps[0]
      if (first && first.id === tracked && first.heading !== undefined && last !== undefined) {
        let d = Math.abs(first.heading - last)
        if (d > Math.PI) d = Math.PI * 2 - d
        biggestTurn = Math.max(biggestTurn, d)
      }
      tracked = first?.id
      last = first?.heading
    }
    expect(world.lives).toBeLessThan(20) // nobody stopped them: they all walked out
    expect(biggestTurn).toBeLessThan(Math.PI / 2) // no quarter turn within one frame
  })
})

describe('boss army', () => {
  it('sends the army first and the boss last', () => {
    const def = getWaveDefinition(5)
    expect(def.trait).toBe('boss')
    expect(def.army!.count).toBeGreaterThan(30)
    const grid = createInitialGrid('crossroad')
    const path = computeMazePath(grid, 'crossroad').path
    const sim = createSimState(path.length)
    const total = beginWave(sim, 5, 'standard')
    expect(total).toBe(def.army!.count + def.count)
    const world: SimWorld = {
      grid, phase: 'COMBAT', wave: 5, difficulty: 'standard', endlessMode: false,
      lives: 20, gold: 0, towers: [], path, speed: 1,
    }
    let order: string[] = []
    for (let step = 0; step < 60 * 120 && sim.spawnQueueLeft > 0; step++) {
      const before = sim.creeps.length
      stepSimulation(sim, world, 1 / 60, step * 16, {}, mulberry32(5))
      // Leaks remove creeps too, so only read new ones off the end.
      if (sim.creeps.length > before) order.push(...sim.creeps.slice(before).map((c) => c.trait))
    }
    expect(order.length).toBe(total)
    expect(order.slice(0, def.army!.count).every((t) => t === 'normal')).toBe(true)
    expect(order.at(-1)).toBe('boss')
  })
})
