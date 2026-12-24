// Renders a game's cast from the Blender models at the sizes that game draws its art, and
// writes them as its turns.ts. Run from web/ (macOS, Blender installed):
//
//   node scripts/sprites/game-turns.mjs brickmaze      (or siege, dash, button-run)
//
// Each character is rendered facing right until the frame size makes it as many rows tall as
// its art is once the game has shrunk it, and then in every direction the game needs.
import { execFile } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createJiti } from 'jiti';
import { crop, snapToy } from './turnlib.mjs';

const WEB = join(import.meta.dirname, '..', '..');
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const BASE = 384;
/** Blenders running at once: more than this only fight over the graphics card. */
const JOBS = 4;
const jiti = createJiti(import.meta.url, { alias: { '~': join(WEB, 'app') } });
const { ART } = await jiti.import('~/lore/art');
const idOf = new Map(Object.entries(ART).map(([id, art]) => [art, id]));

/** Generated art is baked at this share of its voxel model's height (ART_FIT in the games). */
const FIT = 0.9;

/** Rows and block size for art drawn `height` canvas pixels tall, as bakeArt picks them. */
function sized(art, height) {
  const block = Math.max(1, Math.ceil(height / art.grid.length));
  return { id: idOf.get(art), block, rows: Math.max(4, Math.round(height / block)) };
}

// Each game: where its file goes, what it says, and its cast. A cast member has a `key` (its
// name in the file), an `id` (its model), `rows` and `block`, and optionally `dirs` (8), the
// facings to keep (`only`), a widest `cols`, `stands`: on its lowest pixel, like the art, and
// `walks`: the four steps of its walk, if its model has one.
const GAMES = {
  async siege() {
    const { SIDES } = await jiti.import('~/games/siege/theme');
    const DETAIL = 3.8; // MODEL_DETAIL in games/siege/models.ts
    return {
      file: 'app/games/siege/turns.ts',
      about: "Hallway Siege's characters seen from 8 directions",
      cast: Object.values(SIDES).flatMap((side) =>
        Object.entries(side.buildings).map(([kind, { character: ch }]) => {
          const c = sized(ch.art, ch.model.size[2] * DETAIL * (ch.model.scale ?? 1) * FIT);
          return { ...c, key: c.id, stands: kind === 'tower', walks: kind !== 'tower' };
        }),
      ),
    };
  },

  async brickmaze() {
    const { lightsOut } = await jiti.import('~/game/worlds/lightsOut');
    const { art, voxels } = lightsOut.sprites;
    const height = (build) => build.size[2] * voxels.detail * (build.scale ?? 1) * FIT;
    // Always one canvas pixel per cell: the board is small, and a render has no size to run out of.
    const fine = (a, h) => ({ id: idOf.get(a), block: 1, rows: Math.round(h) });
    const walkers = (arts, builds) => Object.entries(arts).map(([k, a]) => fine(a, height(builds[k]))).map((c) => ({ ...c, key: c.id, walks: true }));
    return {
      file: 'app/game/worlds/lightsOutTurns.ts',
      about: "BrickMaze TD's Lights Out cast: towers seen from 16 directions, plain and Elite (larger), mice from 8",
      cast: [
        ...Object.entries(art.towers).flatMap(([type, a]) =>
          [1, voxels.eliteScale].map((scale, elite) => {
            const c = fine(a, height(voxels.towers[type]) * scale);
            return { ...c, key: elite ? `${c.id}Elite` : c.id, dirs: 16, stands: true };
          }),
        ),
        ...walkers(art.creeps, voxels.creeps),
        ...walkers(art.heroes, voxels.heroes),
      ],
    };
  },

  async dash() {
    const { HERO, THINGS } = await jiti.import('~/games/dash/theme');
    const { RIDER_ROWS } = await jiti.import('~/lore/house');
    const PX = 6; // ART x RES in games/dash/renderer.ts: canvas pixels per pixel-grid cell
    return {
      file: 'app/games/dash/turns.ts',
      about: "Ball Dash's cast: the mice, rats, traps and pilots facing right and left, the rider, and the ball in 8 steps of half a turn",
      cast: [
        // As large as fits the box the old pixel grid filled, so they match the hit box.
        ...Object.values(THINGS).map((ch) => {
          const grid = ch.frames[0];
          const fit = Math.min(grid.length, (grid[0].length * ch.art.grid.length) / ch.art.grid[0].length);
          const c = sized(ch.art, fit * PX);
          return { ...c, key: c.id, cols: Math.round((grid[0].length * PX) / c.block), only: [0, 4], stands: true, walks: true };
        }),
        { key: 'ballRider', id: 'ballRider', block: 1, rows: RIDER_ROWS * PX, only: [0], stands: true, walks: true },
        { key: 'basketball', id: 'basketball', block: 1, rows: 12 * PX, stands: true },
        // Both in one, for the menus.
        { ...sized(HERO.art, 96), key: 'ballCorporal', only: [0], stands: true },
      ],
    };
  },

  async 'button-run'() {
    const { CAST } = await jiti.import('~/games/button-run/theme');
    const DETAIL = 3.8; // MODEL_DETAIL in games/button-run/models.ts
    const from = (ch, dirs) => {
      const c = sized(ch.art, ch.model.size[2] * DETAIL * (ch.model.scale ?? 1) * FIT);
      return { ...c, key: c.id, dirs };
    };
    return {
      file: 'app/games/button-run/turns.ts',
      about: "Button Run's cast: the car seen from 24 directions, the mouse from 16, the top from 8",
      cast: [
        // The car has no sprite, so its length comes from its voxel model.
        { key: 'pullbackRacer', id: 'pullbackRacer', block: 1, rows: Infinity, cols: Math.round(CAST.car.model.size[0] * DETAIL * FIT), dirs: 24 },
        { ...from(CAST.mouse, 16), walks: true },
        from(CAST.top, 8),
      ],
    };
  },
};

const name = process.argv[2];
if (!GAMES[name]) {
  console.error(`usage: game-turns.mjs ${Object.keys(GAMES).join('|')}`);
  process.exit(1);
}
const { file, about, cast } = await GAMES[name]();
const OUT = join(import.meta.dirname, 'raw', 'games', name);
rmSync(OUT, { recursive: true, force: true });
for (const c of cast) Object.assign(c, { dirs: c.dirs ?? 8, size: BASE });

/** Render one cast member into its own folder and snap it to the grid. */
async function render(c, only, walk) {
  const out = join(OUT, c.key);
  const args = ['-b', '-P', join(import.meta.dirname, 'blender', 'turn.py'), '--', `${c.id}@${c.size}`, '--out', out];
  if (only) args.push('--only', only.join());
  if (walk) args.push('--walk');
  args.push(String(c.dirs));
  const { stdout, stderr } = await promisify(execFile)(BLENDER, args, { maxBuffer: 1 << 26 });
  const log = stdout + stderr;
  if (log.includes('Traceback')) throw new Error(log.slice(log.indexOf('Traceback')));
  return snapToy(c.id, out);
}

const cells = (grid) => crop(grid.map((r) => [...r].map((ch) => (ch === '.' ? null : ch))));

/** Find the frame size, then render every facing at it. */
async function make(c) {
  let best = { off: Infinity };
  const tried = new Set();
  for (let pass = 0; pass < 4 && best.off > 0 && !tried.has(c.size); pass++) {
    tried.add(c.size);
    const got = cells((await render(c, [0])).turns[0]);
    // Too wide counts like too tall: the tighter limit sets the size.
    const fit = Math.min(c.rows / got.length, c.cols ? c.cols / got[0].length : Infinity);
    const off = Math.abs(1 - fit) < 0.5 / Math.min(c.rows, c.cols ?? Infinity) ? 0 : Math.abs(1 - fit);
    if (off < best.off) best = { off, size: c.size };
    c.size = 4 * Math.round((c.size * fit) / 4);
  }
  c.size = best.size;
  c.snapped = await render(c, c.only, c.walks);
  console.log(`${c.key}: ${cells(c.snapped.turns[0]).length} rows (${c.cols ? `at most ${c.cols} wide` : `art is drawn ${c.rows}`}), block ${c.block}`);
}

const queue = [...cast];
await Promise.all(
  Array.from({ length: JOBS }, async () => {
    while (queue.length) await make(queue.shift());
  }),
);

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

const entries = cast.map(({ key, id, stands, block, dirs, only, snapped }) => {
  const count = only?.length ?? dirs;
  const all = snapped.turns.map((turn, i) => {
    const dir = i % count;
    let f = cut(turn, snapped.ground);
    // The top looks the same from every side, so it shimmers as it spins the way the art
    // did: mirrored while it "faces" left.
    const left = dir > dirs / 4 && dir < (dirs * 3) / 4;
    if (id === 'hummingTop' && left) f = { ...f, x: f.grid[0].length - f.x, grid: f.grid.map((r) => [...r].reverse().join('')) };
    return stands ? { ...f, y: f.grid.length } : f;
  });
  // Every facing of the first step, then of the second, and so on.
  const steps = Array.from({ length: all.length / count }, (_, s) => all.slice(s * count, (s + 1) * count));
  const list = (facings) => `[\n${facings.map((f) => `      { x: ${f.x}, y: ${f.y}, grid: [\n${f.grid.map((r) => `        '${r}',`).join('\n')}\n      ] },`).join('\n')}\n    ]`;
  const walk = steps.length > 1 ? `\n    walk: [${steps.slice(1).map(list).join(', ')}],` : '';
  return `  ${key}: {\n    block: ${block},\n    rows: ${all[0].grid.length},\n    palette: ${JSON.stringify(snapped.palette)},\n    facings: ${list(steps[0])},${walk}\n  },`;
});

writeFileSync(
  join(WEB, file),
  `/**
 * ${about}, rendered from the
 * Blender models by scripts/sprites/game-turns.mjs. Do not edit by hand: change the model and
 * run the script.
 */
import type { TurnArt } from '~/game/worlds/turns';

export const TURNS: Record<string, TurnArt> = {
${entries.join('\n')}
};
`,
);
console.log(`wrote ${file}`);
