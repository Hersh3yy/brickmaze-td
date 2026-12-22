import { describe, expect, it } from 'vitest'
import { SIDES } from '~/games/siege/theme'
import { TURNS } from '~/games/siege/turns'
import { BUILDING_LIST } from '~/games/siege/rules'
import { ART } from '~/lore/art'

describe('rendered facings', () => {
  it('every Siege character has eight facings, rectangular and in its own palette', () => {
    const idOf = new Map(Object.entries(ART).map(([id, art]) => [art, id]))
    for (const side of Object.values(SIDES)) {
      for (const kind of BUILDING_LIST) {
        const { name, art } = side.buildings[kind].character
        const turns = TURNS[idOf.get(art!)!]!
        expect(turns, name).toBeDefined()
        expect(turns.facings, name).toHaveLength(8)
        for (const { grid, x, y } of turns.facings) {
          const width = grid[0]!.length
          expect(x, name).toBeGreaterThan(0)
          expect(x, name).toBeLessThan(width)
          expect(y, name).toBeGreaterThan(0)
          expect(y, name).toBeLessThanOrEqual(grid.length)
          for (const row of grid) {
            expect(row.length, name).toBe(width)
            for (const ch of row) if (ch !== '.') expect(turns.palette[ch], `${name} uses ${ch}`).toBeDefined()
          }
        }
      }
    }
  })
})
