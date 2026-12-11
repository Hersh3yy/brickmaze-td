import type { PaletteMap, SpriteGrid } from './types';

/**
 * Generated character art (see app/lore/art.ts and scripts/sprites/make.mjs): one large
 * pixel grid per character, a side view facing right, 'o' the night-ink outline. A game
 * bakes it at the height its 3D model would have, so art and models can be mixed freely.
 */
export interface SpriteArt {
  grid: SpriteGrid;
  palette: PaletteMap;
}

/** A baked art sprite, shaped like a baked voxel sprite so the renderers draw both alike. */
export interface ArtSprite {
  canvas: HTMLCanvasElement;
  /** Ground point (middle of the feet) inside the canvas, in canvas pixels. */
  groundX: number;
  groundY: number;
  /** Height of the figure above its ground point, in canvas pixels. */
  height: number;
}

/**
 * Shrinks a grid to `rows` rows: each new cell takes the most common colour under it, is
 * empty when most of it is empty, and the silhouette gets a fresh one-pixel ink edge.
 */
export function shrinkGrid(grid: SpriteGrid, rows: number, outline = 'o'): SpriteGrid {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  if (rows >= h) return grid;
  const s = h / rows;
  const cols = Math.max(1, Math.round(w / s));
  const out: string[][] = [];
  for (let y = 0; y < rows; y++) {
    const line: string[] = [];
    for (let x = 0; x < cols; x++) {
      const votes = new Map<string, number>();
      let empty = 0;
      let total = 0;
      for (let sy = Math.floor(y * s); sy < Math.min(h, Math.floor((y + 1) * s)); sy++) {
        const row = grid[sy]!;
        for (let sx = Math.floor(x * s); sx < Math.min(w, Math.floor((x + 1) * s)); sx++) {
          total++;
          const ch = row[sx]!;
          if (ch === '.') empty++;
          else votes.set(ch, (votes.get(ch) ?? 0) + 1);
        }
      }
      let best = '.';
      let bestN = 0;
      if (total && empty * 2 <= total) {
        for (const [ch, n] of votes) {
          if (n > bestN) {
            best = ch;
            bestN = n;
          }
        }
      }
      line.push(best);
    }
    out.push(line);
  }
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && out[y]![x] !== '.';
  return out.map((line, y) =>
    line
      .map((ch, x) =>
        ch !== '.' && (!solid(x + 1, y) || !solid(x - 1, y) || !solid(x, y + 1) || !solid(x, y - 1)) ? outline : ch,
      )
      .join(''),
  );
}

const PAD = 2;

/**
 * Bakes art about `height` canvas pixels tall. Large sizes are drawn with whole-pixel
 * blocks (2x2, 3x3 …) so the art stays crisp. `mirror` faces it left; `bob` lifts it one
 * art pixel, a cheap second walk frame.
 */
export function bakeArt(art: SpriteArt, height: number, opts: { mirror?: boolean; bob?: boolean } = {}): ArtSprite {
  const scale = Math.max(1, Math.ceil(height / art.grid.length));
  let grid = shrinkGrid(art.grid, Math.max(4, Math.round(height / scale)));
  if (opts.mirror) grid = grid.map((row) => [...row].reverse().join(''));
  const gw = grid[0]?.length ?? 0;
  const gh = grid.length;
  const canvas = document.createElement('canvas');
  canvas.width = gw * scale + PAD * 2;
  canvas.height = (gh + 1) * scale + PAD * 2;
  const ctx = canvas.getContext('2d');
  const top = PAD + (opts.bob ? 0 : scale);
  if (ctx) {
    for (let y = 0; y < gh; y++) {
      const row = grid[y]!;
      for (let x = 0; x < gw; x++) {
        const ch = row[x]!;
        if (ch === '.') continue;
        const colour = art.palette[ch];
        if (!colour) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(PAD + x * scale, top + y * scale, scale, scale);
      }
    }
  }
  return { canvas, groundX: canvas.width / 2, groundY: PAD + (gh + 1) * scale, height: gh * scale };
}
