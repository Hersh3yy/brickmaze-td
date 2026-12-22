import { describe, expect, it } from 'vitest'
import {
  BUILDING_STATS,
  ECONOMY,
  LIGHTS_ON_AT,
  MAX_LEVEL,
  PLOT_COLS,
  PLOT_ROWS,
  REPAIR,
  SPELL_STATS,
  SUDDEN_DEATH_AT,
  rechargeCost,
  repairCost,
  sendNowCost,
  UNIT_STATS,
  upgradeCost,
  type BuildingKind,
  type Difficulty,
  type UnitKind,
} from '~/games/siege/rules'
import { addUnit, createMatch, isCellFree, sendCommand, step, type MatchState } from '~/games/siege/simulation'

/** Play until the match ends; returns the final state. */
function playOut(state: MatchState): MatchState {
  while (state.winner === null) {
    step(state)
    state.events = []
  }
  return state
}

/** Step a number of ticks and collect the events. */
function run(state: MatchState, ticks: number) {
  const events = []
  for (let i = 0; i < ticks; i++) {
    step(state)
    events.push(...state.events)
    state.events = []
  }
  return events
}

/**
 * A steady but plain player in slot 0: builds a fixed mix every 3 s, upgrades once the plot
 * is full, and casts a spell now and then without aiming well. It never counters. A person
 * who reads the board should do better than this.
 */
function steadyPlayer(seed: number, difficulty: Difficulty, eachTick?: (s: MatchState) => void): MatchState {
  const s = createMatch({ seed, humans: [0], difficulty })
  const order: BuildingKind[] = ['melee', 'ranged', 'melee', 'heavy', 'ranged']
  let next = 0
  while (s.winner === null) {
    const p = s.players[0]!
    if (s.tick % 60 === 0) {
      let cell = -1
      for (let c = 0; c < PLOT_COLS * PLOT_ROWS && cell < 0; c++) if (isCellFree(s, 0, c)) cell = c
      if (cell >= 0) {
        const want = order[next % order.length]!
        if (p.gold >= BUILDING_STATS[want].cost) {
          sendCommand(s, { kind: 'build', player: 0, cell, building: want })
          next++
        }
      } else {
        const b = s.buildings.filter((x) => x.owner === 0 && upgradeCost(x.kind, x.level) !== null).sort((x, y) => x.level - y.level)[0]
        if (b && p.gold >= upgradeCost(b.kind, b.level)!) sendCommand(s, { kind: 'upgrade', player: 0, building: b.id })
      }
    }
    if (s.tick % 100 === 50) {
      const foes = s.units.filter((u) => u.team === 1).sort((a, b) => a.x - b.x)
      const friends = s.units.filter((u) => u.team === 0)
      if (p.spellCooldown.blast <= 0 && foes[0]) sendCommand(s, { kind: 'cast', player: 0, spell: 'blast', x: foes[0].x, y: foes[0].y })
      const hurt = [...friends].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
      if (p.spellCooldown.heal <= 0 && hurt && hurt.hp < hurt.maxHp * 0.6) sendCommand(s, { kind: 'cast', player: 0, spell: 'heal', x: hurt.x, y: hurt.y })
      const front = [...friends].sort((a, b) => b.x - a.x)[0]
      if (p.spellCooldown.rush <= 0 && front && foes.length) sendCommand(s, { kind: 'cast', player: 0, spell: 'rush', x: front.x, y: front.y })
    }
    step(s)
    s.events = []
    eachTick?.(s)
  }
  return s
}

/** A match where every slot is a person who does nothing, so nothing acts unless a test says so. */
function quietMatch(seed = 1) {
  return createMatch({ seed, humans: [0, 1, 2, 3] })
}

describe('Hallway Siege simulation', () => {
  it('plays the same match twice from the same seed', () => {
    const a = playOut(createMatch({ seed: 7, humans: [] }))
    const b = playOut(createMatch({ seed: 7, humans: [] }))
    expect(b.tick).toBe(a.tick)
    expect(b.winner).toBe(a.winner)
    expect(b.castles.map((c) => c.hp)).toEqual(a.castles.map((c) => c.hp))
    expect(b.players.map((p) => [p.gold, p.kills, p.sent])).toEqual(a.players.map((p) => [p.gold, p.kills, p.sent]))
  })

  it('plays a different match from another seed', () => {
    const a = playOut(createMatch({ seed: 1, humans: [] }))
    const b = playOut(createMatch({ seed: 2, humans: [] }))
    expect([b.tick, b.players[0]!.kills]).not.toEqual([a.tick, a.players[0]!.kills])
  })

  it('builds on a free cell, takes the price and raises income', () => {
    const s = quietMatch()
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    const events = run(s, 1)
    expect(events).toContainEqual({ kind: 'built', player: 0, building: 'melee' })
    expect(s.players[0]!.gold).toBe(ECONOMY.startGold - BUILDING_STATS.melee.cost)
    expect(s.players[0]!.income).toBeCloseTo(ECONOMY.baseIncome + BUILDING_STATS.melee.cost * ECONOMY.buildingIncomeShare)
  })

  it('refuses a taken cell and a building the player cannot pay for', () => {
    const s = quietMatch()
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'ranged' })
    sendCommand(s, { kind: 'build', player: 0, cell: 1, building: 'heavy' })
    const events = run(s, 1)
    expect(events.filter((e) => e.kind === 'rejected').map((e) => (e as { reason: string }).reason)).toEqual(['cell', 'gold'])
    expect(s.buildings).toHaveLength(1)
  })

  it('sends units from a building on its own', () => {
    const s = quietMatch()
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    run(s, 20 * 30)
    expect(s.players[0]!.sent).toBeGreaterThanOrEqual(2)
  })

  it('an upgraded building sends stronger units', () => {
    const s = quietMatch()
    s.players[0]!.gold = 1000
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    run(s, 1)
    sendCommand(s, { kind: 'upgrade', player: 0, building: s.buildings[0]!.id })
    run(s, 1)
    expect(s.buildings[0]!.level).toBe(2)
    run(s, 20 * 9)
    const unit = s.units.find((u) => u.owner === 0)!
    expect(unit.level).toBe(2)
    expect(unit.maxHp).toBeGreaterThan(UNIT_STATS.melee.hp)
  })

  describe('counter triangle: the counter wins an even fight', () => {
    const fights: [UnitKind, UnitKind][] = [
      ['melee', 'ranged'],
      ['ranged', 'heavy'],
      ['heavy', 'melee'],
      ['ranged', 'champion'],
      ['melee', 'artillery'],
    ]
    for (const [winner, loser] of fights) {
      it(`${winner} beats ${loser}`, () => {
        // Same gold on both sides: count units by their building's price. Scale the budget along
        // with prices, or rounding to whole units makes the fight uneven.
        const n = (kind: UnitKind) => Math.round(690 / BUILDING_STATS[kind].cost)
        for (const side of [0, 1] as const) {
          const s = quietMatch(3 + side)
          const [left, right] = side === 0 ? [winner, loser] : [loser, winner]
          for (let i = 0; i < n(left); i++) addUnit(s, left, 0, 420, 220 + i * 18)
          for (let i = 0; i < n(right); i++) addUnit(s, right, 2, 540, 220 + i * 18)
          for (let t = 0; t < 20 * 120 && s.units.some((u) => u.team === 0) && s.units.some((u) => u.team === 1); t++) {
            step(s)
            s.events = []
          }
          const survivors = s.units.map((u) => u.kind)
          expect(survivors.length).toBeGreaterThan(0)
          expect(survivors.every((k) => k === winner)).toBe(true)
        }
      })
    }
  })

  it('a champion bites the enemies around its target too', () => {
    const s = quietMatch()
    addUnit(s, 'champion', 0, 470, 270)
    const foes = [addUnit(s, 'melee', 2, 515, 262), addUnit(s, 'melee', 2, 515, 284), addUnit(s, 'melee', 2, 530, 273)]
    run(s, 20 * 4)
    expect(foes.filter((f) => f.hp < f.maxHp).length).toBeGreaterThanOrEqual(2)
  })

  it('a person and their computer teammate earn in full; only the opponents earn by difficulty', () => {
    const s = createMatch({ seed: 1, humans: [0], difficulty: 'hard' })
    expect(s.players.map((p) => p.earnsByDifficulty)).toEqual([false, false, true, true])
    run(s, 20 * ECONOMY.incomeEvery + 1)
    expect(s.players[0]!.gold).toBe(ECONOMY.startGold + ECONOMY.baseIncome)
  })

  it('Patch-Up on own buildings makes them take half damage for a while', () => {
    const s = quietMatch()
    s.players[0]!.gold = 1000
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    sendCommand(s, { kind: 'build', player: 0, cell: 11, building: 'melee' })
    run(s, 1)
    const [near, far] = s.buildings
    s.players[0]!.spellCooldown.heal = 0
    sendCommand(s, { kind: 'cast', player: 0, spell: 'heal', x: near!.x, y: near!.y })
    run(s, 1)
    // The same enemy blast on both buildings.
    for (const b of [near!, far!]) {
      s.players[2]!.spellCooldown.blast = 0
      sendCommand(s, { kind: 'cast', player: 2, spell: 'blast', x: b.x, y: b.y })
      run(s, 1)
    }
    const lostNear = near!.maxHp - near!.hp
    const lostFar = far!.maxHp - far!.hp
    expect(lostFar).toBeGreaterThan(0)
    expect(lostNear).toBeCloseTo(lostFar / 2)
  })

  it('Full Wind-Up on own buildings makes them send units faster for a while', () => {
    const plain = quietMatch()
    const wound = quietMatch()
    for (const s of [plain, wound]) {
      sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
      run(s, 1)
    }
    wound.players[0]!.spellCooldown.rush = 0
    sendCommand(wound, { kind: 'cast', player: 0, spell: 'rush', x: wound.buildings[0]!.x, y: wound.buildings[0]!.y })
    run(plain, 20 * 20)
    run(wound, 20 * 20)
    expect(wound.players[0]!.sent).toBeGreaterThan(plain.players[0]!.sent)
  })

  it('Send now finishes the unit in training at once, for gold, and starts the next from scratch', () => {
    const s = quietMatch()
    s.players[0]!.gold = 1000
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    run(s, 1)
    const b = s.buildings[0]!
    const gold = s.players[0]!.gold
    sendCommand(s, { kind: 'sendNow', player: 0, building: b.id })
    const events = run(s, 1)
    expect(events).toContainEqual({ kind: 'sentNow', player: 0 })
    expect(s.players[0]!.sent).toBe(1)
    expect(s.players[0]!.gold).toBe(gold - sendNowCost('melee', 1))
    expect(b.trainLeft).toBeGreaterThan(BUILDING_STATS.melee.trainTime! - 0.2)
  })

  it('Send now is refused at the unit cap', () => {
    const s = quietMatch()
    s.players[0]!.gold = 5000
    sendCommand(s, { kind: 'build', player: 0, cell: 0, building: 'melee' })
    run(s, 1)
    for (let i = 0; i < ECONOMY.unitCap; i++) addUnit(s, 'melee', 0, 150, 300 + (i % 5))
    sendCommand(s, { kind: 'sendNow', player: 0, building: s.buildings[0]!.id })
    expect(run(s, 1)).toContainEqual({ kind: 'rejected', player: 0, reason: 'cap' })
  })

  it('repairs heal the castle, cost more each time, and stop at sudden death', () => {
    const s = quietMatch()
    s.players[0]!.gold = 5000
    s.castles[0].hp = 1000
    sendCommand(s, { kind: 'repair', player: 0 })
    sendCommand(s, { kind: 'repair', player: 0 })
    run(s, 1)
    expect(s.castles[0].hp).toBe(1000 + 2 * REPAIR.hp)
    expect(s.players[0]!.gold).toBe(5000 - repairCost(0) - repairCost(1))
    s.tick = Math.ceil(SUDDEN_DEATH_AT * 20)
    sendCommand(s, { kind: 'repair', player: 0 })
    run(s, 1)
    expect(s.castles[0].hp).toBe(1000 + 2 * REPAIR.hp)
  })

  it('a spell can be bought back for gold, dearer each time', () => {
    const s = quietMatch()
    s.players[0]!.gold = 1000
    s.players[0]!.spellCooldown.blast = 20
    sendCommand(s, { kind: 'recharge', player: 0, spell: 'blast' })
    run(s, 1)
    expect(s.players[0]!.spellCooldown.blast).toBe(0)
    expect(s.players[0]!.gold).toBe(1000 - rechargeCost(0))
    expect(rechargeCost(1)).toBeGreaterThan(rechargeCost(0))
  })

  it('home ground: a unit hits harder near its own castle than in the middle', () => {
    const hitFrom = (x: number) => {
      const s = quietMatch()
      addUnit(s, 'melee', 0, x, 300)
      const foe = addUnit(s, 'heavy', 2, x + 26, 300)
      run(s, 20 * 3)
      return foe.maxHp - foe.hp
    }
    expect(hitFrom(150)).toBeGreaterThan(hitFrom(480))
  })

  it('a blast hurts enemies in the circle only, then waits for its cooldown', () => {
    const s = quietMatch()
    const near = addUnit(s, 'heavy', 2, 480, 270)
    const far = addUnit(s, 'heavy', 2, 480, 400)
    const friend = addUnit(s, 'heavy', 0, 490, 270)
    s.players[0]!.spellCooldown.blast = 0
    sendCommand(s, { kind: 'cast', player: 0, spell: 'blast', x: 480, y: 270 })
    sendCommand(s, { kind: 'cast', player: 0, spell: 'blast', x: 480, y: 400 })
    const events = run(s, 1)
    expect(near.hp).toBeLessThanOrEqual(near.maxHp - SPELL_STATS.blast.power)
    expect(far.hp).toBe(far.maxHp)
    expect(friend.hp).toBe(friend.maxHp)
    expect(events).toContainEqual({ kind: 'rejected', player: 0, reason: 'cooldown' })
  })

  it('a team that builds nothing loses before the lights come on', () => {
    const s = playOut(createMatch({ seed: 5, humans: [0, 1], difficulty: 'easy' }))
    expect(s.winner).toBe(1)
    expect(s.lightsOn).toBe(false)
  })

  // Balance guards. If one fails after a rules change, look at the numbers before loosening it.
  it('difficulty: a steady plain player wins most Easy matches and loses most Hard ones', () => {
    const wins = (d: Difficulty) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((seed) => steadyPlayer(seed, d).winner === 0).length
    expect(wins('easy')).toBeGreaterThanOrEqual(6)
    expect(wins('hard')).toBeLessThanOrEqual(2)
  }, 120000)

  // There should be something left to buy for nearly the whole match.
  it('a steady player on Normal is not maxed out for long', () => {
    const top = PLOT_COLS * PLOT_ROWS * MAX_LEVEL
    const shares = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => {
      let maxedAt: number | null = null
      const end = steadyPlayer(seed, 'normal', (s) => {
        const levels = s.buildings.reduce((n, b) => n + (b.owner === 0 ? b.level : 0), 0)
        if (levels === top) maxedAt ??= s.time
      }).time
      return maxedAt === null ? 0 : (end - maxedAt) / end
    })
    expect(shares.reduce((a, b) => a + b, 0) / shares.length).toBeLessThan(0.15)
  }, 120000)

  // Equal computer teams should break through, not stall until the lights come on.
  it('most computer-only matches end with a fallen castle, in four to nine minutes', () => {
    const times: number[] = []
    let byCastle = 0
    for (let seed = 1; seed <= 10; seed++) {
      const s = playOut(createMatch({ seed, humans: [] }))
      times.push(s.time)
      if (!s.lightsOn) byCastle++
    }
    expect(byCastle).toBeGreaterThanOrEqual(7)
    expect(Math.min(...times)).toBeGreaterThan(240)
    expect(Math.max(...times)).toBeLessThanOrEqual(LIGHTS_ON_AT)
  }, 60000)
})
