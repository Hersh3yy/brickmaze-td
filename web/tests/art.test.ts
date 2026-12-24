import { describe, expect, it } from 'vitest'
import { shrinkGrid } from '~/game/worlds/art'
import { ART } from '~/lore/art'

describe('generated art', () => {
  it('every grid is rectangular, uses only its palette and has an ink edge', () => {
    for (const [id, art] of Object.entries(ART)) {
      const w = art.grid[0]!.length
      for (const row of art.grid) {
        expect(row.length, id).toBe(w)
        for (const ch of row) if (ch !== '.') expect(art.palette[ch], `${id} uses ${ch}`).toBeDefined()
      }
      // The leftmost solid pixel of every row is ink.
      for (const row of art.grid) {
        const first = [...row].find((ch) => ch !== '.')
        if (first) expect(first, id).toBe('o')
      }
    }
  })

  it('shrinkGrid keeps the shape, the size asked for and an ink edge', () => {
    const grid = ['........', '..BBBB..', '.BBBBBB.', '.BBBBBB.', '.BBBBBB.', '.BBBBBB.', '..BBBB..', '........']
    const small = shrinkGrid(grid, 4)
    expect(small).toHaveLength(4)
    expect(small[0]).toHaveLength(4)
    expect(small.join('')).not.toContain('B'.repeat(5))
    for (const row of small) {
      const first = [...row].find((ch) => ch !== '.')
      if (first) expect(first).toBe('o')
    }
  })

  it('shrinkGrid leaves a grid alone when asked for more rows than it has', () => {
    const grid = ['oo', 'oo']
    expect(shrinkGrid(grid, 10)).toBe(grid)
  })
})
