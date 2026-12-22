// Snaps toys' Blender renders (scripts/sprites/blender/turn.py) to the house pixel grid:
// one fixed cell size for every toy and direction, so sizes stay true as they turn, and only
// the house tones of the toy's materials plus the night ink. Run from web/:
//
//   node scripts/sprites/turn.mjs clockworkCorporal [more ids...]
//   node scripts/sprites/turn.mjs all
//
// Writes raw/turns/<id>/grids.json and raw/turns/<id>/sheet.png: today's generated art first
// (lighter tile), then every direction, at 4x.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { writePng } from './png.mjs';
import { TURNS, canvas, crop, snapToy, toCells, todayArt } from './turnlib.mjs';

const args = process.argv.slice(2);
const ids = !args.length || args[0] === 'all' ? readdirSync(TURNS).filter((id) => existsSync(join(TURNS, id, 'meta.json'))) : args;

const S = 4;
for (const id of ids) {
  const { palette, turns } = snapToy(id);
  const tiles = [todayArt(id), ...turns.map((g) => toCells(g, palette))].map(crop);
  const tileW = Math.max(...tiles.map((t) => t[0].length)) * S + 16;
  const tileH = Math.max(...tiles.map((t) => t.length)) * S + 16;
  // Today's art in the first column; the directions in rows of eight beside it.
  const rows = Math.ceil(turns.length / 8);
  const sheet = canvas(9 * tileW, rows * tileH);
  sheet.fill(0, 0, tileW, rows * tileH, [0x4a, 0x44, 0x58]);
  tiles.forEach((cells, n) => {
    const col = n === 0 ? 0 : 1 + ((n - 1) % 8);
    const row = n === 0 ? 0 : Math.floor((n - 1) / 8);
    sheet.draw(cells, col * tileW + 8, row * tileH + 8, S, tileW - 16, tileH - 16);
  });
  writePng(join(TURNS, id, 'sheet.png'), sheet.width, sheet.height, sheet.data);
  console.log(`${id}: ${turns.length} directions, ${Object.keys(palette).length - 1} colours + ink`);
}
