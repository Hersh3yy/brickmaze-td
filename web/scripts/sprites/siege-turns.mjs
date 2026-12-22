// Renders Hallway Siege's cast from the Blender models at the sizes the game draws today's
// art, and writes them as app/games/siege/turns.ts. Run from web/ (macOS, Blender installed):
//
//   node scripts/sprites/siege-turns.mjs
//
// Each character is rendered, measured, and rendered again at the frame size that makes the
// right-facing sprite as many rows tall as its art is once the game has shrunk it.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createJiti } from 'jiti';
import { crop, snapToy } from './turnlib.mjs';

const WEB = join(import.meta.dirname, '..', '..');
const OUT = join(import.meta.dirname, 'raw', 'siege');
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const jiti = createJiti(import.meta.url, { alias: { '~': join(WEB, 'app') } });
const { SIDES } = await jiti.import('~/games/siege/theme');
const { ART } = await jiti.import('~/lore/art');

// The same numbers as games/siege/models.ts and game/worlds/art.ts.
const DETAIL = 3.8;
const FIT = 0.9;
const BASE = 384;
const DIRS = 8;

const idOf = new Map(Object.entries(ART).map(([id, art]) => [art, id]));
const cast = Object.values(SIDES).flatMap((side) =>
  Object.entries(side.buildings).map(([kind, { character: ch }]) => {
    const height = ch.model.size[2] * DETAIL * (ch.model.scale ?? 1) * FIT;
    const block = Math.max(1, Math.ceil(height / ch.art.grid.length));
    return { id: idOf.get(ch.art), tower: kind === 'tower', block, rows: Math.max(4, Math.round(height / block)), size: BASE };
  }),
);

const render = (list) => {
  const log = execFileSync(BLENDER, ['-b', '-P', join(import.meta.dirname, 'blender', 'turn.py'), '--', ...list.map((c) => `${c.id}@${c.size}`), '--out', OUT, String(DIRS)], { encoding: 'utf8' });
  if (log.includes('Traceback')) throw new Error(log.slice(log.indexOf('Traceback')));
};

/** The grid cut to its filled cells, and where the ground point falls inside the cut. */
function cut(grid, [gx, gy]) {
  const filled = grid.map((r) => /[^.]/.test(r));
  const top = filled.indexOf(true);
  const bottom = filled.lastIndexOf(true);
  const left = Math.min(...grid.map((r) => r.search(/[^.]/)).filter((i) => i >= 0));
  const rows = grid.slice(top, bottom + 1);
  const width = Math.max(...rows.map((r) => r.replace(/\.+$/, '').length));
  return { x: Math.round(gx - left), y: Math.round(gy - top), grid: rows.map((r) => r.slice(left, width)) };
}

const done = new Map();
let todo = cast;
for (let pass = 0; todo.length && pass < 5; pass++) {
  render(todo);
  todo = todo.filter((c) => {
    const snapped = snapToy(c.id, OUT);
    const got = crop(snapped.turns[0].map((r) => [...r].map((ch) => (ch === '.' ? null : ch)))).length;
    const off = Math.abs(got - c.rows);
    // Keep the closest try: the ink edge and rounding can make the exact count unreachable.
    if (!done.has(c.id) || off < done.get(c.id).off) done.set(c.id, { ...c, snapped, got, off });
    c.size = 4 * Math.round((c.size * c.rows) / got / 4);
    return off > 0;
  });
}

const entries = cast.map(({ id, tower }) => {
  const { snapped, block, rows, got } = done.get(id);
  const facings = snapped.turns.map((turn, dir) => {
    let f = cut(turn, snapped.ground);
    // The top looks the same from every side, so it shimmers as it spins the way the art
    // did: mirrored while it "faces" left.
    if (id === 'hummingTop' && dir > 2 && dir < 6) f = { ...f, x: f.grid[0].length - f.x, grid: f.grid.map((r) => [...r].reverse().join('')) };
    // A tower stands on its lowest pixel, like the art it replaces.
    return tower ? { ...f, y: f.grid.length } : f;
  });
  console.log(`${id}: ${got} rows (art is drawn ${rows}), block ${block}`);
  const body = facings.map((f) => `      { x: ${f.x}, y: ${f.y}, grid: [\n${f.grid.map((r) => `        '${r}',`).join('\n')}\n      ] },`).join('\n');
  return `  ${id}: {\n    block: ${block},\n    rows: ${got},\n    palette: ${JSON.stringify(snapped.palette)},\n    facings: [\n${body}\n    ],\n  },`;
});

const file = join(WEB, 'app', 'games', 'siege', 'turns.ts');
writeFileSync(
  file,
  `/**
 * Hallway Siege's characters seen from ${DIRS} directions, rendered from the Blender models by
 * scripts/sprites/siege-turns.mjs. Do not edit by hand: change the model and run the script.
 *
 * Facing 0 is right, then clockwise. \`x\` and \`y\` are the ground point in grid cells, \`rows\`
 * the height of facing 0, and \`block\` the canvas pixels drawn per cell.
 */
import type { PaletteMap, SpriteGrid } from '~/game/worlds/types';

export interface TurnArt {
  block: number;
  rows: number;
  palette: PaletteMap;
  facings: { x: number; y: number; grid: SpriteGrid }[];
}

export const TURNS: Record<string, TurnArt> = {
${entries.join('\n')}
};
`,
);
console.log(`wrote ${file}`);
