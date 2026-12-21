// Snaps a toy's Blender renders (scripts/sprites/blender/turn.py) to the house pixel grid:
// one fixed cell size for every direction, so the toy keeps its size as it turns, and only
// the house tones of its materials plus the night ink. Run from web/:
//
//   node scripts/sprites/turn.mjs clockworkCorporal
//
// Writes raw/turns/<id>/grids.json and raw/turns/<id>/sheet.png: today's generated art first
// (lighter tile), then every direction, at 4x and at the size the game draws a tower.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng, writePng } from './png.mjs';

const HERE = import.meta.dirname;
const id = process.argv[2] ?? 'clockworkCorporal';
const DIR = join(HERE, 'raw', 'turns', id);
const CELL = 4;
const INK = '#1A1420';
const TONES = {
  G: ['#C2DB7E', '#8FAE4C', '#5E7A30', '#41561F'],
  H: ['#8AA64C', '#647F34', '#43581F', '#2E3D14'],
  B: ['#A9C468', '#78963F', '#506A28', '#384B1B'],
  K: ['#FFF0A8', '#E2B93A', '#A57D18', '#6E520C'],
};

const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

const palette = [INK, ...new Set(Object.values(TONES).flat())];
const paletteRgb = palette.map(rgbOf);
const LETTERS = 'ABCDEFGHIJKLMNPQRSTUVWXYZabcdefghijklmnpqrstuvwxyz';

function nearest(c) {
  if (luma(c) < 52) return 0;
  let best = 1;
  let bd = Infinity;
  for (let i = 1; i < paletteRgb.length; i++) {
    const d = dist2(c, paletteRgb[i]);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function snap(file) {
  const { width: w, height: h, data } = readPng(file);
  const gw = Math.floor(w / CELL);
  const gh = Math.floor(h / CELL);
  const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1));
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const votes = new Map();
      let empty = 0;
      for (let y = gy * CELL; y < (gy + 1) * CELL; y++)
        for (let x = gx * CELL; x < (gx + 1) * CELL; x++) {
          const p = (y * w + x) * 4;
          if (data[p + 3] < 128) {
            empty++;
            continue;
          }
          const k = nearest([data[p], data[p + 1], data[p + 2]]);
          votes.set(k, (votes.get(k) ?? 0) + 1);
        }
      if (empty * 2 > CELL * CELL) continue;
      grid[gy][gx] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
  const solid = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && grid[y][x] >= 0;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      if (solid(x, y) && !solid(x + 1, y) && !solid(x - 1, y) && !solid(x, y + 1) && !solid(x, y - 1)) grid[y][x] = -1;
  const edged = grid.map((r) => r.slice());
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      if (solid(x, y) && (!solid(x + 1, y) || !solid(x - 1, y) || !solid(x, y + 1) || !solid(x, y - 1))) edged[y][x] = 0;
  return edged;
}

/** Today's generated art for the toy, read from app/lore/art.ts. */
function todayArt() {
  const src = readFileSync(join(HERE, '../../app/lore/art.ts'), 'utf8');
  const start = src.indexOf(`  ${id}: {`);
  const block = src.slice(start, src.indexOf('\n  },', start));
  const pal = Object.fromEntries([...block.match(/palette: \{([^}]*)\}/)[1].matchAll(/(\w): "(#[0-9A-F]{6})"/g)].map((m) => [m[1], m[2]]));
  const rows = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return rows.map((r) => [...r].map((ch) => (ch === '.' ? null : rgbOf(pal[ch]))));
}

/** Most-common-colour shrink to `rows` rows, as game/worlds/art.ts does, without re-inking. */
function shrink(cells, rows) {
  const h = cells.length;
  const w = cells[0].length;
  const f = h / rows;
  const cols = Math.max(1, Math.round(w / f));
  return Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => {
      const votes = new Map();
      let empty = 0;
      let total = 0;
      for (let sy = Math.floor(y * f); sy < Math.floor((y + 1) * f); sy++)
        for (let sx = Math.floor(x * f); sx < Math.min(w, Math.floor((x + 1) * f)); sx++) {
          total++;
          const c = cells[sy]?.[sx];
          if (!c) empty++;
          else votes.set(c.join(), (votes.get(c.join()) ?? 0) + 1);
        }
      if (!total || empty * 2 > total) return null;
      return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
    }),
  );
}

const files = readdirSync(DIR).filter((f) => /^\d+\.png$/.test(f)).sort();
const grids = files.map((f) => snap(join(DIR, f)));
const used = [...new Set(grids.flat(2).filter((i) => i > 0))].sort((a, b) => luma(paletteRgb[b]) - luma(paletteRgb[a]));
const letter = new Map([[0, 'o'], ...used.map((i, n) => [i, LETTERS[n]])]);
const out = {
  palette: { o: INK, ...Object.fromEntries(used.map((i, n) => [LETTERS[n], palette[i]])) },
  turns: grids.map((g) => g.map((r) => r.map((i) => (i < 0 ? '.' : letter.get(i))).join(''))),
};
writeFileSync(join(DIR, 'grids.json'), JSON.stringify(out, null, 1));

// The sheet: big at 4x on top, then the same at the height BrickMaze bakes a tower at:
// 21 design units x detail 1.6 x ART_FIT 0.9 = about 30 pixels, shown at 3x.
const toCells = (g) => g.map((r) => r.map((i) => (i < 0 ? null : paletteRgb[i])));
const cropped = (cells) => {
  const rows = cells.map((r, y) => [r, y]).filter(([r]) => r.some(Boolean));
  const y0 = rows[0][1];
  const y1 = rows.at(-1)[1];
  let x0 = Infinity;
  let x1 = 0;
  for (const r of cells) r.forEach((c, x) => c && ((x0 = Math.min(x0, x)), (x1 = Math.max(x1, x))));
  return { cells, x0, x1, y0, y1 };
};
const tiles = [todayArt(), ...grids.map(toCells)];
const S = 4;
const TILE = 64 * S + 16;
const SMALL_ROWS = 30;
const SMALL_S = 3;
const cols = Math.min(tiles.length, 9);
const bigRows = Math.ceil(tiles.length / cols);
const W = cols * TILE;
const smallTile = SMALL_ROWS * SMALL_S + 16;
const H = bigRows * TILE + smallTile + 16;
const data = new Uint8Array(W * H * 4);
for (let p = 0; p < W * H; p++) data.set([0x2a, 0x26, 0x33, 255], p * 4);
// Today's art gets a lighter tile, so it reads as the reference.
const fill = (x0, y0, w, h, c) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) data.set([...c, 255], (y * W + x) * 4);
};
fill(0, 0, TILE, TILE, [0x3d, 0x37, 0x4a]);
const draw = (cells, ox, oy, s, boxW, boxH) => {
  const { x0, x1, y0, y1 } = cropped(cells);
  const left = ox + Math.floor((boxW - (x1 - x0 + 1) * s) / 2);
  const top = oy + boxH - (y1 - y0 + 1) * s;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const c = cells[y][x];
      if (c) fill(left + (x - x0) * s, top + (y - y0) * s, s, s, c);
    }
};
tiles.forEach((cells, n) => draw(cells, (n % cols) * TILE + 8, Math.floor(n / cols) * TILE + 8, S, TILE - 16, TILE - 16));
const smallY = bigRows * TILE + 8;
tiles.forEach((cells, n) => {
  const c = cropped(cells);
  const small = shrink(cells.slice(c.y0, c.y1 + 1), SMALL_ROWS);
  const x = n * (W / tiles.length);
  if (n === 0) fill(Math.floor(x), smallY - 4, Math.floor(W / tiles.length), smallTile, [0x3d, 0x37, 0x4a]);
  draw(small, Math.floor(x), smallY, SMALL_S, Math.floor(W / tiles.length), SMALL_ROWS * SMALL_S);
});
writePng(join(DIR, 'sheet.png'), W, H, data);
console.log(`${id}: ${grids.length} directions, ${grids[0][0].length}x${grids[0].length} cells, ${used.length} colours + ink`);
console.log(`sheet ${join(DIR, 'sheet.png')}`);
