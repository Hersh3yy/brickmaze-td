// Shared by turn.mjs (one toy) and turns-sheet.mjs (all of them): snap Blender renders to the
// house pixel grid, read today's sprite art, and draw both onto a contact sheet.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from './png.mjs';

const HERE = import.meta.dirname;
export const TURNS = join(HERE, 'raw', 'turns');
const INK = '#1A1420';
/** A cell is inked when this share of its covered pixels is a Freestyle line or darker. */
const INK_SHARE = 0.4;

const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const LETTERS = 'ABCDEFGHIJKLMNPQRSTUVWXYZabcdefghijklmnpqrstuvwxyz0123456789';

/**
 * Snaps one toy's renders to the house grid: only the tones of its own materials plus the
 * night ink, with a one-pixel ink edge added round the outside (so thin tails, barrels and
 * antennae keep their colour). Returns the palette, the grids as strings, and meta.json.
 */
export function snapToy(id, root = TURNS) {
  const dir = join(root, id);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  // Near-black materials (eyes, speed lines) are ink, so no second ink edge grows round them.
  const tones = Object.values(meta.tones).flat().map((h) => h.toUpperCase());
  const palette = [INK, ...new Set(tones.filter((h) => luma(rgbOf(h)) > 40))];
  const paletteRgb = palette.map(rgbOf);
  const cell = meta.cell;

  const nearest = (c) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < paletteRgb.length; i++) {
      const d = dist2(c, paletteRgb[i]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  const snap = (file) => {
    const { width: w, height: h, data } = readPng(file);
    const gw = Math.floor(w / cell);
    const gh = Math.floor(h / cell);
    const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1));
    for (let gy = 0; gy < gh; gy++)
      for (let gx = 0; gx < gw; gx++) {
        const votes = new Map();
        let solid = 0;
        for (let y = gy * cell; y < (gy + 1) * cell; y++)
          for (let x = gx * cell; x < (gx + 1) * cell; x++) {
            const p = (y * w + x) * 4;
            if (data[p + 3] < 128) continue;
            solid++;
            const k = nearest([data[p], data[p + 1], data[p + 2]]);
            votes.set(k, (votes.get(k) ?? 0) + 1);
          }
        if (solid * 2 < cell * cell) continue;
        const inked = (votes.get(0) ?? 0) >= solid * INK_SHARE;
        grid[gy][gx] = inked ? 0 : [...votes.entries()].filter(([k]) => k !== 0).sort((a, b) => b[1] - a[1])[0][0];
      }
    const filled = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && grid[y][x] >= 0;
    const near = (x, y) => filled(x + 1, y) || filled(x - 1, y) || filled(x, y + 1) || filled(x, y - 1);
    // Drop lone specks, then ink the empty cells that touch the toy.
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) if (filled(x, y) && !near(x, y)) grid[y][x] = -1;
    const edged = grid.map((r) => r.slice());
    // Where a Freestyle line already inks the rim, no second line goes outside it.
    const bare = (x, y) => filled(x, y) && grid[y][x] !== 0;
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) if (!filled(x, y) && (bare(x + 1, y) || bare(x - 1, y) || bare(x, y + 1) || bare(x, y - 1))) edged[y][x] = 0;
    return edged;
  };

  const files = readdirSync(dir)
    .filter((f) => /^\d+\.png$/.test(f))
    .sort();
  const grids = files.map((f) => snap(join(dir, f)));
  const used = [...new Set(grids.flat(2).filter((i) => i > 0))].sort((a, b) => luma(paletteRgb[b]) - luma(paletteRgb[a]));
  const letter = new Map([[0, 'o'], ...used.map((i, n) => [i, LETTERS[n]])]);
  const out = {
    ground: meta.ground,
    palette: { o: INK, ...Object.fromEntries(used.map((i, n) => [LETTERS[n], palette[i]])) },
    turns: grids.map((g) => g.map((r) => r.map((i) => (i < 0 ? '.' : letter.get(i))).join(''))),
  };
  writeFileSync(join(dir, 'grids.json'), JSON.stringify(out, null, 1));
  return out;
}

/** Grid strings and a palette as rows of RGB cells, null where empty. */
export const toCells = (grid, palette) => grid.map((r) => [...r].map((ch) => (ch === '.' ? null : rgbOf(palette[ch]))));

/** Today's generated art for a toy, read from app/lore/art.ts. */
export function todayArt(id) {
  const src = readFileSync(join(HERE, '../../app/lore/art.ts'), 'utf8');
  const start = src.indexOf(`  ${id}: {`);
  const block = src.slice(start, src.indexOf('\n  },', start));
  const pal = Object.fromEntries([...block.match(/palette: \{([^}]*)\}/)[1].matchAll(/(\w): "(#[0-9A-F]{6})"/g)].map((m) => [m[1], m[2]]));
  return toCells(
    [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]),
    pal,
  );
}

/** The cells inside their own bounding box. */
export function crop(cells) {
  let x0 = Infinity;
  let x1 = 0;
  let y0 = Infinity;
  let y1 = 0;
  cells.forEach((r, y) =>
    r.forEach((c, x) => {
      if (!c) return;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }),
  );
  return cells.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1));
}

/** Most-common-colour shrink by `f` with a fresh ink edge, as game/worlds/art.ts does. */
export function shrink(cells, f) {
  const h = cells.length;
  const w = cells[0].length;
  const rows = Math.max(1, Math.round(h / f));
  const cols = Math.max(1, Math.round(w / f));
  const sy = h / rows;
  const out = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => {
      const votes = new Map();
      let empty = 0;
      let total = 0;
      // At least one source cell each way, so a factor under 1 enlarges instead of leaving gaps.
      for (let j = Math.floor(y * sy); j < Math.min(h, Math.max(Math.floor(y * sy) + 1, Math.floor((y + 1) * sy))); j++)
        for (let i = Math.floor(x * sy); i < Math.min(w, Math.max(Math.floor(x * sy) + 1, Math.floor((x + 1) * sy))); i++) {
          total++;
          const c = cells[j][i];
          if (!c) empty++;
          else votes.set(c.join(), (votes.get(c.join()) ?? 0) + 1);
        }
      if (!total || empty * 2 > total) return null;
      return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
    }),
  );
  const solid = (x, y) => Boolean(out[y]?.[x]);
  return out.map((r, y) => r.map((c, x) => (c && !(solid(x + 1, y) && solid(x - 1, y) && solid(x, y + 1) && solid(x, y - 1)) ? rgbOf(INK) : c)));
}

/** A blank RGBA picture with fill and sprite drawing. */
export function canvas(width, height, bg = [0x2a, 0x26, 0x33]) {
  const data = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p++) data.set([...bg, 255], p * 4);
  const fill = (x0, y0, w, h, c) => {
    for (let y = Math.max(0, y0); y < Math.min(height, y0 + h); y++)
      for (let x = Math.max(0, x0); x < Math.min(width, x0 + w); x++) data.set([...c, 255], (y * width + x) * 4);
  };
  /** Cells at `s` pixels each, centred in the box and standing on its floor. */
  const draw = (cells, ox, oy, s, boxW, boxH) => {
    const left = ox + Math.floor((boxW - cells[0].length * s) / 2);
    const top = oy + boxH - cells.length * s;
    cells.forEach((r, y) => r.forEach((c, x) => c && fill(left + x * s, top + y * s, s, s, c)));
  };
  return { width, height, data, fill, draw };
}
