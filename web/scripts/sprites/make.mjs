// Toy House sprite pipeline. Run by hand from web/, never at build time.
//
//   node scripts/sprites/make.mjs gen [ids...]    ask the image model for raw art (skips ids that have one; --force redoes)
//   node scripts/sprites/make.mjs lock            turn every raw image into a pixel grid in app/lore/art.ts
//
// gen needs GEMINI_API_KEY in the environment (never printed). Raw images go to
// scripts/sprites/raw/, which is gitignored; only the locked grids are committed.
// Cost: about 0.07 USD per image on gemini-3.1-flash-image.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CAST, STYLE } from './cast.mjs';
import { readPng, writePng } from './png.mjs';

const HERE = import.meta.dirname;
const RAW = join(HERE, 'raw');
const OUT_TS = join(HERE, '../../app/lore/art.ts');
const MODEL = process.env.MODEL ?? 'gemini-3.1-flash-image';

/** Longest side of a locked grid, in art pixels. Games shrink it to their own size. */
const GRID = 64;
/** Most colours kept per character, ink not counted. */
const MAX_COLOURS = 14;
const INK = [0x1a, 0x14, 0x20];

// ---------------------------------------------------------------- gen

async function gen(ids, force) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  mkdirSync(RAW, { recursive: true });
  const todo = CAST.filter((c) => !ids.length || ids.includes(c.id));
  for (const c of todo) {
    const file = join(RAW, `${c.id}.png`);
    if (existsSync(file) && !force) {
      console.log(`skip ${c.id}`);
      continue;
    }
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${c.prompt}\n${STYLE}` }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } },
      }),
    });
    const json = await res.json();
    const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!res.ok || !part) {
      console.log(`fail ${c.id}: ${res.status} ${json.error?.message ?? 'no image in response'}`);
      continue;
    }
    writeFileSync(file, Buffer.from(part.inlineData.data, 'base64'));
    console.log(`ok   ${c.id} (${part.inlineData.mimeType})`);
  }
}

// ---------------------------------------------------------------- lock

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Pixels that belong to the flat background: flood-filled in from the image border. */
function backgroundMask({ width: w, height: h, data }) {
  const at = (p) => [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  // The background colour is the most common border colour (rounded to 16 levels).
  const counts = new Map();
  for (const p of border) {
    const k = at(p).map((v) => v >> 4).join(',');
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => (+v << 4) + 8);
  const bgPixels = border.map(at).filter((c) => dist2(c, top) < 60 ** 2);
  const bg = [0, 1, 2].map((i) => bgPixels.reduce((s, c) => s + c[i], 0) / bgPixels.length);

  const mask = new Uint8Array(w * h);
  const stack = border.filter((p) => dist2(at(p), bg) < 70 ** 2);
  for (const p of stack) mask[p] = 1;
  while (stack.length) {
    const p = stack.pop();
    const x = p % w;
    const y = (p / w) | 0;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
      if (q < 0 || mask[q]) continue;
      if (dist2(at(q), bg) < 70 ** 2) {
        mask[q] = 1;
        stack.push(q);
      }
    }
  }
  // Pockets the fill cannot reach (between legs, inside a winding key) that are clearly
  // the background colour too.
  for (let p = 0; p < w * h; p++) if (!mask[p] && dist2(at(p), bg) < 55 ** 2) mask[p] = 1;
  return mask;
}

/** Median cut: split the colour box with the widest channel until there are n boxes. */
function medianCut(colours, n) {
  let boxes = [colours];
  while (boxes.length < n) {
    let best = -1;
    let bestRange = 0;
    let bestCh = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255;
        let hi = 0;
        for (const c of b) {
          lo = Math.min(lo, c[ch]);
          hi = Math.max(hi, c[ch]);
        }
        // Weigh by size so big areas get more shades than tiny highlights.
        const r = (hi - lo) * Math.sqrt(b.length);
        if (r > bestRange) {
          bestRange = r;
          best = i;
          bestCh = ch;
        }
      }
    });
    if (best < 0) break;
    const b = boxes[best].sort((a, c) => a[bestCh] - c[bestCh]);
    const mid = b.length >> 1;
    boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
  }
  return boxes.map((b) => [0, 1, 2].map((i) => b.reduce((s, c) => s + c[i], 0) / b.length));
}

const LETTERS = 'ABCDEFGHIJKLMNPQRSTUVWXYZabcdefghijklmnpqrstuvwxyz';

function lockOne(file) {
  const img = readPng(file);
  const { width: w, height: h, data } = img;
  const bg = backgroundMask(img);

  // Bounding box of the character.
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (!bg[y * w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const cell = (Math.max(x1 - x0, y1 - y0) + 1) / GRID;
  const gw = Math.max(1, Math.round((x1 - x0 + 1) / cell));
  const gh = Math.max(1, Math.round((y1 - y0 + 1) / cell));

  // Palette from the character's own pixels; anything near black becomes the house ink.
  const sample = [];
  for (let p = 0; p < w * h; p += 3) if (!bg[p]) sample.push([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]]);
  const ink = [];
  const rest = [];
  for (const c of sample) (luma(c) < 52 ? ink : rest).push(c);
  const palette = [INK, ...medianCut(rest, MAX_COLOURS)];
  const nearest = (c) => {
    if (luma(c) < 52) return 0;
    let best = 1;
    let bd = Infinity;
    for (let i = 1; i < palette.length; i++) {
      const d = dist2(c, palette[i]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  // Each grid cell takes the most common palette colour of the source pixels under it.
  const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1));
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const votes = new Map();
      let empty = 0;
      let total = 0;
      const sx0 = Math.floor(x0 + gx * cell);
      const sy0 = Math.floor(y0 + gy * cell);
      for (let sy = sy0; sy < Math.min(h, Math.floor(y0 + (gy + 1) * cell)); sy++) {
        for (let sx = sx0; sx < Math.min(w, Math.floor(x0 + (gx + 1) * cell)); sx++) {
          const p = sy * w + sx;
          total++;
          if (bg[p]) {
            empty++;
            continue;
          }
          const k = nearest([data[p * 4], data[p * 4 + 1], data[p * 4 + 2]]);
          votes.set(k, (votes.get(k) ?? 0) + 1);
        }
      }
      if (!total || empty * 2 > total) continue;
      grid[gy][gx] = [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
  }

  const solid = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && grid[y][x] >= 0;
  // Drop lone specks, then give the silhouette a clean one-pixel ink edge.
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      if (solid(x, y) && !solid(x + 1, y) && !solid(x - 1, y) && !solid(x, y + 1) && !solid(x, y - 1)) grid[y][x] = -1;
  const edged = grid.map((r) => r.slice());
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      if (solid(x, y) && (!solid(x + 1, y) || !solid(x - 1, y) || !solid(x, y + 1) || !solid(x, y - 1))) edged[y][x] = 0;

  // Name the colours that are left: 'o' is ink, the rest get letters.
  const used = [...new Set(edged.flat().filter((i) => i > 0))].sort((a, b) => luma(palette[b]) - luma(palette[a]));
  const letter = new Map([[0, 'o'], ...used.map((i, n) => [i, LETTERS[n]])]);
  const rows = edged.map((r) => r.map((i) => (i < 0 ? '.' : letter.get(i))).join(''));
  const pal = { o: hex(INK), ...Object.fromEntries(used.map((i, n) => [LETTERS[n], hex(palette[i])])) };
  return { grid: rows, palette: pal };
}

/** A contact sheet of every locked grid at 4x, for checking by eye. */
function preview(arts) {
  const S = 4;
  const pad = 8;
  const cols = 5;
  const cw = GRID * S + pad * 2;
  const rowsN = Math.ceil(arts.length / cols);
  const W = cols * cw;
  const H = rowsN * cw;
  const data = new Uint8Array(W * H * 4);
  for (let p = 0; p < W * H; p++) data.set([0x2a, 0x26, 0x33, 255], p * 4);
  arts.forEach(({ art }, n) => {
    const ox = (n % cols) * cw + pad;
    const oy = Math.floor(n / cols) * cw + pad + (GRID - art.grid.length) * S;
    art.grid.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        const v = parseInt(art.palette[ch].slice(1), 16);
        for (let dy = 0; dy < S; dy++)
          for (let dx = 0; dx < S; dx++) data.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((oy + y * S + dy) * W + ox + x * S + dx) * 4);
      }),
    );
  });
  const file = join(RAW, 'preview.png');
  writePng(file, W, H, data);
  return file;
}

function lock() {
  const arts = [];
  for (const c of CAST) {
    const file = join(RAW, `${c.id}.png`);
    if (!existsSync(file)) {
      console.log(`missing ${c.id}: run gen first`);
      continue;
    }
    const art = lockOne(file);
    arts.push({ id: c.id, art });
    console.log(`lock ${c.id}: ${art.grid[0].length}x${art.grid.length}, ${Object.keys(art.palette).length} colours`);
  }
  const body = arts
    .map(
      ({ id, art }) =>
        `  ${id}: {\n    palette: ${JSON.stringify(art.palette).replace(/"([A-Za-z])":/g, '$1: ')},\n    grid: [\n${art.grid.map((r) => `      '${r}',`).join('\n')}\n    ],\n  },`,
    )
    .join('\n');
  writeFileSync(
    OUT_TS,
    `/**
 * Generated art for the house characters, made by scripts/sprites/make.mjs from images an
 * image model drew in the house style, then snapped to a pixel grid with the house ink on
 * every edge. Do not edit by hand: change scripts/sprites/cast.mjs and run the script.
 *
 * Grids are side views facing right, '.' transparent, 'o' the night-ink outline. Each game
 * shrinks them to its own size when it bakes them (see game/worlds/art.ts).
 */
import type { SpriteArt } from '~/game/worlds/art';

export const ART = {
${body}
} satisfies Record<string, SpriteArt>;
`,
  );
  console.log(`wrote ${OUT_TS}\npreview ${preview(arts)}`);
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'gen') await gen(args.filter((a) => !a.startsWith('--')), args.includes('--force'));
else if (cmd === 'lock') lock();
else console.log('usage: node scripts/sprites/make.mjs gen [ids...] [--force] | lock');
