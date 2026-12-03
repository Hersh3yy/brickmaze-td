import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryStore, setStore, type KeyValueStore } from '~/storage/store'
import { NAMESPACE, defineRecord, isObject } from '~/storage/record'
import { playerRecord } from '~/storage/shared'
import { profileRecord, setupRecord, updateSetup, loadSetup } from '~/game/services/saves'
import { createMatch, step } from '~/games/siege/simulation'
import { restoreMatch, runRecord as siegeRun, snapshotMatch } from '~/games/siege/saves'

let store: MemoryStore

beforeEach(() => {
  store = new MemoryStore()
  setStore(store)
})
afterEach(() => setStore(null))

describe('records', () => {
  const counter = defineRecord<{ count: number }>({
    key: 'test:counter',
    version: 1,
    parse: (d) => (isObject(d) && typeof d.count === 'number' ? { count: d.count } : null),
  })

  it('saves inside an envelope under the namespace and loads it back', () => {
    expect(counter.load()).toBeNull()
    counter.save({ count: 3 })
    const raw = JSON.parse(store.get(`${NAMESPACE}test:counter`)!)
    expect(raw.v).toBe(1)
    expect(typeof raw.savedAt).toBe('string')
    expect(counter.load()).toEqual({ count: 3 })
    counter.clear()
    expect(counter.load()).toBeNull()
  })

  it('treats broken JSON or a failed check as no save', () => {
    store.set(`${NAMESPACE}test:counter`, '{not json')
    expect(counter.load()).toBeNull()
    store.set(`${NAMESPACE}test:counter`, JSON.stringify({ v: 1, savedAt: '', data: { count: 'x' } }))
    expect(counter.load()).toBeNull()
  })

  it('runs migrations step by step and writes the upgraded save back', () => {
    // Version 1 stored "n"; version 2 renamed it to "count"; version 3 doubled it.
    const v3 = defineRecord<{ count: number }>({
      key: 'test:counter',
      version: 3,
      migrations: {
        1: (d) => ({ count: (d as { n: number }).n }),
        2: (d) => ({ count: (d as { count: number }).count * 2 }),
      },
      parse: (d) => (isObject(d) && typeof d.count === 'number' ? { count: d.count } : null),
    })
    store.set(`${NAMESPACE}test:counter`, JSON.stringify({ v: 1, savedAt: '', data: { n: 5 } }))
    expect(v3.load()).toEqual({ count: 10 })
    expect(JSON.parse(store.get(`${NAMESPACE}test:counter`)!).v).toBe(3)
  })

  it('leaves a save from a newer build alone', () => {
    store.set(`${NAMESPACE}test:counter`, JSON.stringify({ v: 9, savedAt: '', data: { count: 1 } }))
    expect(counter.load()).toBeNull()
    expect(JSON.parse(store.get(`${NAMESPACE}test:counter`)!).v).toBe(9)
  })

  it('reports a refused write instead of throwing', () => {
    const full: KeyValueStore = { get: () => null, set: () => false, remove: () => {}, keys: () => [] }
    setStore(full)
    expect(counter.save({ count: 1 })).toBe(false)
  })
})

describe('legacy keys', () => {
  it('picks up the old username and profile once, and keeps the old keys', () => {
    store.set('toyhouse.username', 'Hiren')
    store.set('brickmaze_td_profile_v1', JSON.stringify({ profileId: 'BRICK-AAAA-BBBB', stats: {}, level: 4 }))
    expect(playerRecord.load()).toEqual({ name: 'Hiren' })
    expect(profileRecord.load()?.profileId).toBe('BRICK-AAAA-BBBB')
    expect(store.get(`${NAMESPACE}player`)).not.toBeNull()
    expect(store.get('toyhouse.username')).toBe('Hiren')
  })

  it('moves the old World choice into the BrickMaze setup', () => {
    store.set('brickmaze.world', 'brick_lab')
    expect(loadSetup()).toEqual({ map: 'crossroad', difficulty: 'standard', world: 'brick_lab' })
  })

  it('updates one setup field without undoing the others', () => {
    updateSetup({ difficulty: 'hard' })
    updateSetup({ world: 'lights_out' })
    expect(setupRecord.load()).toEqual({ map: 'crossroad', difficulty: 'hard', world: 'lights_out' })
  })
})

describe('Hallway Siege snapshot', () => {
  const ticks = (state: ReturnType<typeof createMatch>, n: number) => {
    for (let i = 0; i < n; i++) {
      step(state)
      state.events = []
    }
  }

  it('plays on exactly like the original after a save and a restore', () => {
    // All four sides computer-run, so the match plays itself.
    const original = createMatch({ seed: 4242, humans: [], difficulty: 'normal' })
    ticks(original, 1200) // one minute in: buildings up, units fighting
    expect(original.units.length).toBeGreaterThan(0)
    expect(original.units.some((u) => u.target)).toBe(true)

    siegeRun.save({ difficulty: 'normal', match: snapshotMatch(original) })
    const restored = restoreMatch(siegeRun.load()!.match)
    expect(restored.units.filter((u) => u.target).length).toBe(original.units.filter((u) => u.target).length)

    ticks(original, 1200)
    ticks(restored, 1200)
    expect(JSON.stringify(snapshotMatch(restored))).toBe(JSON.stringify(snapshotMatch(original)))
  })

  it('plays on from a save written before repairs and spell buy-backs existed', () => {
    const state = createMatch({ seed: 9, humans: [0] })
    for (let i = 0; i < 20 * 30; i++) step(state)
    const snap = JSON.parse(JSON.stringify(snapshotMatch(state)))
    for (const p of snap.players) {
      delete p.repairs
      delete p.recharges
    }
    const restored = restoreMatch(snap)
    expect(restored.players[0]!.repairs).toBe(0)
    expect(restored.players[0]!.recharges).toEqual({ blast: 0, heal: 0, rush: 0 })
    for (let i = 0; i < 20 * 30; i++) step(restored)
    expect(restored.players.every((p) => Number.isFinite(p.gold))).toBe(true)
  })

  it('does not load a match that has already ended', () => {
    const state = createMatch({ seed: 1, humans: [], difficulty: 'normal' })
    state.winner = 0
    siegeRun.save({ difficulty: 'normal', match: snapshotMatch(state) })
    expect(siegeRun.load()).toBeNull()
  })
})
