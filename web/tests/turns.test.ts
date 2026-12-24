import { describe, expect, it } from 'vitest'
import { lightsOut } from '~/game/worlds/lightsOut'
import { TURNS as LIGHTS_OUT_TURNS } from '~/game/worlds/lightsOutTurns'
import type { CreepTrait } from '~/game/domain/types'
import type { TurnArt } from '~/game/worlds/turns'
import { TURNS as BUTTON_RUN_TURNS } from '~/games/button-run/turns'
import { THINGS } from '~/games/dash/theme'
import { TURNS as DASH_TURNS } from '~/games/dash/turns'
import { SIDES } from '~/games/siege/theme'
import { TURNS as SIEGE_TURNS } from '~/games/siege/turns'
import { BUILDING_LIST } from '~/games/siege/rules'
import { ART } from '~/lore/art'

const idOf = new Map(Object.entries(ART).map(([id, art]) => [art, id]))

/** `walks` are drawn in four steps, each with every facing; a pilot's first and third are alike. */
function check(name: string, turns: TurnArt | undefined, facings: number, walks = false) {
  expect(turns, name).toBeDefined()
  const steps = [turns!.facings, ...(turns!.walk ?? [])]
  expect(steps, name).toHaveLength(walks ? 4 : 1)
  for (const step of steps) expect(step, name).toHaveLength(facings)
  expect(new Set(steps.map((step) => step[0]!.grid.join())).size, name).toBeGreaterThanOrEqual(walks ? 3 : 1)
  for (const { grid, x, y } of steps.flat()) {
    const width = grid[0]!.length
    expect(x, name).toBeGreaterThan(0)
    expect(x, name).toBeLessThan(width)
    expect(y, name).toBeGreaterThan(0)
    // A foot in the air leaves a gap of a cell or two above the ground point.
    expect(y, name).toBeLessThanOrEqual(grid.length + 2)
    for (const row of grid) {
      expect(row.length, name).toBe(width)
      for (const ch of row) if (ch !== '.') expect(turns!.palette[ch], `${name} uses ${ch}`).toBeDefined()
    }
  }
}

describe('rendered facings', () => {
  it('every Siege character has eight', () => {
    for (const side of Object.values(SIDES))
      for (const kind of BUILDING_LIST) {
        const { name, art } = side.buildings[kind].character
        // Towers stand still, and the truck rolls.
        const walks = kind !== 'tower' && art !== ART.marbleTipper
        check(name, SIEGE_TURNS[idOf.get(art!)!], 8, walks)
      }
  })

  it('every BrickMaze tower has sixteen, plain and Elite, and every mouse and hero eight', () => {
    const { art, turns } = lightsOut.sprites
    expect(Object.keys(turns!.towers!)).toEqual(Object.keys(art!.towers!))
    expect(Object.keys(turns!.creeps!)).toEqual(Object.keys(art!.creeps!))
    expect(Object.keys(turns!.heroes!)).toEqual(Object.keys(art!.heroes!))
    for (const [type, { plain, elite }] of Object.entries(turns!.towers!)) {
      check(type, plain, 16)
      check(`${type} Elite`, elite, 16)
      expect(elite.rows, type).toBeGreaterThan(plain.rows)
    }
    for (const [trait, t] of Object.entries({ ...turns!.creeps, ...turns!.heroes })) check(trait, t, 8, true)
    // Each is wired to the model of the same character as its flat art.
    for (const [trait, t] of Object.entries(turns!.creeps!)) expect(t, trait).toBe(LIGHTS_OUT_TURNS[idOf.get(art!.creeps![trait as CreepTrait]!)!])
  })

  it('Ball Dash has its things facing right and left, inside their old box, and a rolling hero', () => {
    for (const { name, art, frames } of Object.values(THINGS)) {
      const turns = DASH_TURNS[idOf.get(art!)!]!
      check(name, turns, 2, art !== ART.sprungTrap)
      // The renderer draws 6 canvas pixels per cell of the old pixel grid.
      expect(turns.rows * turns.block, name).toBeLessThanOrEqual((frames[0]!.length + 1) * 6)
      expect(turns.facings[0]!.grid[0]!.length * turns.block, name).toBeLessThanOrEqual((frames[0]![0]!.length + 1) * 6)
    }
    check('rider', DASH_TURNS.ballRider, 1, true)
    check('ball', DASH_TURNS.basketball, 8)
    check('Ball Corporal', DASH_TURNS.ballCorporal, 1)
  })

  it('Button Run has its car in twenty-four, the mouse in sixteen and the top in eight', () => {
    check('car', BUTTON_RUN_TURNS.pullbackRacer, 24)
    check('mouse', BUTTON_RUN_TURNS.scamp, 16, true)
    check('top', BUTTON_RUN_TURNS.hummingTop, 8)
  })
})
