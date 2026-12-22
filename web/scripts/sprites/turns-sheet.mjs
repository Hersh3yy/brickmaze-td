// One contact sheet of every Blender toy: today's generated art (lighter tile) beside its
// turns, first at full size, then as small as the game draws it. Run from web/, after
// turn.py and turn.mjs:
//
//   node scripts/sprites/turns-sheet.mjs [out.png] [siege]     (default raw/turns/all.png, Lights Out)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writePng } from './png.mjs';
import { TURNS, canvas, crop, shrink, toCells, todayArt } from './turnlib.mjs';

// id, label, and the height in pixels the game draws today's art at: the voxel model's
// size[2] x detail 1.6 x its scale x ART_FIT 0.9 (game/engine/spriteAtlas.ts).
const LIGHTS_OUT = [
  ['clockworkCorporal', 'CLOCKWORK CORPORAL - REPEATER TOWER', 30],
  ['marbleTipper', 'MARBLE TIPPER - CANNON TOWER', 41],
  ['hummingTop', 'HUMMING TOP - PULSE TOWER', 39],
  ['longneck', 'LONGNECK - SNIPER TOWER', 38],
  ['tinDartbot', 'TIN DARTBOT - HARPOON TOWER', 33],
  ['scamp', 'SCAMP - NORMAL CREEP', 13],
  ['nibbler', 'NIBBLER - SWARM CREEP', 10],
  ['capshield', 'CAPSHIELD - ARMORED CREEP', 15],
  ['scurrier', 'SCURRIER - SWIFT CREEP', 13],
  ['sugarlump', 'SUGARLUMP - REGEN CREEP', 16],
  ['cellarKing', 'CELLAR KING - BOSS CREEP', 19],
  ['paperPilot', 'PAPER PILOT - FLIER CREEP', 14],
  ['herald', 'HERALD - VANGUARD HERO', 22],
  ['mendwife', 'MENDWIFE - WARDEN HERO', 14],
];
// Hallway Siege's walkers, then its two towers. Heights in board pixels: the voxel model's
// size[2] x scale x detail 3.8 x ART_FIT 0.9, halved (games/siege/models.ts); towers are
// then drawn at 0.8 (games/siege/renderer.ts).
const SIEGE = [
  ['clockworkCorporal', 'CLOCKWORK CORPORAL - TOY MELEE', 36],
  ['longneck', 'LONGNECK - TOY RANGED', 45],
  ['marbleTipper', 'TIPPER TRUCK - TOY HEAVY', 48],
  ['bigRex', 'BIG REX - TOY CHAMPION', 32],
  ['tinTitan', 'TIN TITAN - TOY ARTILLERY', 51],
  ['scamp', 'SCAMP - MOUSE MELEE', 15],
  ['spitballer', 'SPITBALLER - MOUSE RANGED', 15],
  ['gnawer', 'GNAWER - MOUSE HEAVY', 29],
  ['cellarKing', 'CELLAR KING - MOUSE CHAMPION', 29],
  ['paperPilot', 'PAPER PILOT - MOUSE ARTILLERY', 17],
  ['hummingTop', 'HUMMING TOP - TOY TOWER', 38],
  ['sprungTrap', 'SPRUNG TRAP - MOUSE TOWER', 38],
];
const siege = process.argv[3] === 'siege';
const TOYS = siege ? SIEGE : LIGHTS_OUT;
/**
 * Render cells to game pixels. Lights Out: 2.91 cells a design unit, drawn at 1.44 pixels a
 * unit. Siege draws bigger: the same, scaled so the rendered Corporal is as tall as today's.
 */
const SHRINK = siege ? (2.02 * 32) / 36 : 2.02;

// A 3 x 5 pixel font, capitals and the hyphen: rows of 3 bits. M and W need 5.
const FONT = Object.fromEntries(
  'A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 N65555 O25552 P65644 Q25563 R65655 S34216 T72222 U55557 V55522 X55255 Y55222 Z71247 -00700'
    .split(' ')
    .map((s) => [s[0], [...s.slice(1)].map(Number)]),
);
FONT.M = [17, 27, 21, 17, 17];
FONT.W = [17, 17, 21, 21, 10];

const BIG = 3;
const SMALL = 3;
const PAD = 14;
const LABEL = 28;
const LIGHT = [0x4a, 0x44, 0x58];

const blocks = TOYS.map(([id, label, gamePx]) => {
  const { palette, turns } = JSON.parse(readFileSync(join(TURNS, id, 'grids.json'), 'utf8'));
  const art = crop(todayArt(id));
  const facings = siege ? turns.filter((_, n) => n % (turns.length / 8) === 0) : turns;
  const full = facings.map((g) => crop(toCells(g, palette)));
  const small = full.map((cells) => shrink(cells, SHRINK));
  const artSmall = shrink(art, art.length / gamePx);
  const width = (list) => Math.max(...list.map((t) => t[0].length));
  const height = (list) => Math.max(...list.map((t) => t.length));
  const tile = { w: width([art, ...full]) * BIG + PAD, h: height([art, ...full]) * BIG + PAD };
  const mini = { art: width([artSmall]) * SMALL + PAD, w: width(small) * SMALL + PAD, h: height([artSmall, ...small]) * SMALL + PAD };
  const rows = Math.ceil(full.length / 8);
  return { label, art, full, small, artSmall, tile, mini, rows };
});

const W = Math.max(...blocks.map((b) => Math.max(9 * b.tile.w, b.mini.art + b.small.length * b.mini.w))) + 2 * PAD;
const H = blocks.reduce((sum, b) => sum + LABEL + b.rows * b.tile.h + b.mini.h + PAD, PAD);
const sheet = canvas(W, H);

const write = (text, x, y, s, colour) => {
  let at = x;
  for (const ch of text) {
    const wide = ch === 'M' || ch === 'W' ? 5 : 3;
    FONT[ch]?.forEach((bits, row) => {
      for (let col = 0; col < wide; col++) if (bits & (1 << (wide - 1 - col))) sheet.fill(at + col * s, y + row * s, s, s, colour);
    });
    at += (wide + 1) * s;
  }
};

let y = PAD;
for (const b of blocks) {
  write(b.label, PAD, y, 3, [0xf8, 0xf1, 0xe4]);
  y += LABEL;
  const { tile, mini, rows } = b;
  sheet.fill(PAD, y, tile.w, rows * tile.h, LIGHT);
  sheet.draw(b.art, PAD, y, BIG, tile.w, tile.h - PAD / 2);
  b.full.forEach((cells, n) => sheet.draw(cells, PAD + (1 + (n % 8)) * tile.w, y + Math.floor(n / 8) * tile.h, BIG, tile.w, tile.h - PAD / 2));
  y += rows * tile.h;
  // Game size: today's art as the game shrinks it, then every turn at the shared scale.
  sheet.fill(PAD, y, mini.art, mini.h, LIGHT);
  sheet.draw(b.artSmall, PAD, y, SMALL, mini.art, mini.h - PAD / 2);
  b.small.forEach((cells, n) => sheet.draw(cells, PAD + mini.art + n * mini.w, y, SMALL, mini.w, mini.h - PAD / 2));
  y += mini.h + PAD;
}

const out = process.argv[2] ?? join(TURNS, 'all.png');
writePng(out, sheet.width, sheet.height, sheet.data);
console.log(`${blocks.length} toys, ${sheet.width}x${sheet.height}: ${out}`);
for (const [i, [id, , gamePx]] of TOYS.entries()) console.log(`${id}: game height ${gamePx} px today, ${blocks[i].small[0].length} px rendered (facing right)`);
