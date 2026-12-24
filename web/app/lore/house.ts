/**
 * The house: characters shared by the toy games. Plain data only (a name, one line about
 * them, a pixel grid and its palette), so any game can use them and the rules never do.
 *
 * Grids are side views facing right, one string per row, one character per art pixel,
 * '.' for transparent, 'o' for the shared night-ink outline. Some characters come straight
 * from BrickMaze TD's Lights Out world, so both games show the same toys and mice.
 *
 * Originality: folk toy archetypes and house mice only, no names or designs from any film,
 * game or toy line.
 */
import type { SpriteArt } from '~/game/worlds/art';
import { lightsOut } from '~/game/worlds/lightsOut';
import { ART } from './art';
import { lightsOutVoxels } from '~/game/worlds/lightsOutVoxels';
import type { PaletteMap, SpriteGrid } from '~/game/worlds/types';
import type { VoxelBuild, VoxelSculptor } from '~/game/worlds/voxel';

export interface Character {
  name: string;
  about: string;
  /** Flat pixel art: one or two frames; a single frame is bobbed up and down while walking. */
  frames: SpriteGrid[];
  palette: PaletteMap;
  /**
   * The 3D model, in BrickMaze TD's voxel format and materials (`HOUSE_MATERIALS`). Material
   * 'C' is the paint colour each game fills in (an element, a team).
   */
  model: VoxelBuild;
  /** Generated art (app/lore/art.ts); where set, Hallway Siege draws it instead of the model. */
  art?: SpriteArt;
}

/** The voxel materials every house model uses. */
export const HOUSE_MATERIALS = lightsOutVoxels.materials;

const vt = lightsOutVoxels.towers;
const vc = lightsOutVoxels.creeps;

/** A model with every part of one material left out (e.g. the rat boss's crown). */
function without(build: VoxelBuild, mat: string): VoxelBuild {
  return {
    ...build,
    sculpt(s, frame) {
      const keep: VoxelSculptor = {
        box: (x0, y0, z0, x1, y1, z1, m) => m !== mat && s.box(x0, y0, z0, x1, y1, z1, m),
        cyl: (cx, cy, z0, z1, r, m) => m !== mat && s.cyl(cx, cy, z0, z1, r, m),
        ell: (cx, cy, cz, rx, ry, rz, m) => m !== mat && s.ell(cx, cy, cz, rx, ry, rz, m),
        rod: (x0, y0, z0, x1, y1, z1, r, m) => m !== mat && s.rod(x0, y0, z0, x1, y1, z1, r, m),
      };
      build.sculpt(keep, frame);
    },
  };
}

/** A Scamp with a striped drinking straw in its mouth. */
const SPITBALLER_MODEL: VoxelBuild = {
  ...vc.normal,
  size: [27, 12, 10],
  sculpt(s, frame) {
    vc.normal.sculpt(s, frame);
    s.rod(19.5, 6, 4.2, 25.5, 6, 5.4, 0.55, 'X');
    s.rod(21.6, 6, 4.6, 22.4, 6, 4.8, 0.6, 'F');
    s.rod(23.6, 6, 5, 24.4, 6, 5.2, 0.6, 'F');
  },
};

/** A wooden mousetrap with its bar raised and a cube of cheese on the catch. */
const SPRUNG_TRAP_MODEL: VoxelBuild = {
  size: [16, 16, 21],
  scale: 1.3,
  sculpt(s) {
    s.box(2, 4, 0, 13, 11, 0.6, 'W');
    s.rod(8, 4.6, 1.4, 8, 4.6, 7.5, 0.4, 'N');
    s.rod(8, 11.4, 1.4, 8, 11.4, 7.5, 0.4, 'N');
    s.rod(8, 4.6, 7.5, 8, 11.4, 7.5, 0.4, 'N');
    s.cyl(8, 6, 1.2, 1.8, 1.1, 'N');
    s.cyl(8, 10, 1.2, 1.8, 1.1, 'N');
    s.rod(3.5, 8, 1.6, 9.5, 8, 1.8, 0.3, 'N');
    s.box(10.5, 7, 1.6, 12, 8.6, 2.8, 'O');
  },
};

export const INK = '#1A1420';

const lo = lightsOut.sprites;

/** Hide the bottle-cap crown: only the rat bosses wear one. */
const uncrowned = (grid: SpriteGrid): SpriteGrid => grid.map((row) => row.replace(/Y/g, '.'));

const SPITBALLER: SpriteGrid[] = [
  [
    '................',
    '......oo........',
    '.....oPPo.......',
    '....oPPPPo......',
    '...oooooooo.....',
    '..oBBBBBBBBo....',
    '.oBLLBBBBBEBo...',
    '.oBLLBBBBBBBBPWR',
    '.oBBBBBBBBBoo...',
    'PoDDDDDDDDo.....',
    'P.oDo..oDo......',
    '.P.oo..oo.......',
  ],
  [
    '................',
    '......oo........',
    '.....oPPo.......',
    '....oPPPPo......',
    '...oooooooo.....',
    '..oBBBBBBBBo....',
    '.oBLLBBBBBEBo...',
    '.oBLLBBBBBBBBPWR',
    '.oBBBBBBBBBoo...',
    'PoDDDDDDDDo.....',
    'P..oDooDo.......',
    '.P..oooo........',
  ],
];

const LONGNECK: SpriteGrid = [
  '..........ooo...',
  '.........oLBBo..',
  '.........oBEBBo.',
  '.........oBBBBBo',
  '.........oBBooo.',
  '........oBBo....',
  '.......oBBo.....',
  '......oBBBo.....',
  '.ooo.oBBBBBo....',
  'oBBBoBLLBBBBo...',
  '.ooBBBLLBBBBo...',
  '...oBBBBBBBBo...',
  '....oDDDDDDo....',
  '....oDo..oDo....',
  '....oDo..oDo....',
  '....ooo..ooo....',
];

const TIPPER_TRUCK: SpriteGrid = [
  '................',
  '................',
  '................',
  '.ooooooooo......',
  '.oYYYYYYYYo.....',
  '.oYLYLYLYYoooo..',
  '..oYYYYYYYoWWYo.',
  '...oooooooYWWYYo',
  '.oRRRRRRRRRRRRRo',
  '.oRDDDDDDDDDDDRo',
  '.ooooooooooooooo',
  '..oKKo....oKKo..',
  '.oKkkKo..oKkkKo.',
  '.oKkkKo..oKkkKo.',
  '..oKKo....oKKo..',
  '................',
];

const HUMMING_TOP: SpriteGrid = [
  '.......oo.......',
  '.......oKo......',
  '.......oKo......',
  '....oooooooo....',
  '..ooRRWWRRWWoo..',
  '.oRRWWRRWWRRWWo.',
  'oRRWWRRWWRRWWRRo',
  'oDDDDDDDDDDDDDDo',
  '.oDDLLDDLLDDLLo.',
  '..oDDDDDDDDDDo..',
  '...oDDDDDDDDo...',
  '....ooDDDDoo....',
  '......oDDo......',
  '.......oo.......',
  '................',
  '................',
];

const SPRUNG_TRAP: SpriteGrid = [
  '................',
  '................',
  '................',
  '..ooooooooooo...',
  '..oMMMMMMMMMo...',
  '..oMoooooooMo...',
  '..oMo.....oMo...',
  '..oMo.....oMo...',
  '..oMo.....oMo...',
  '..oMo..ooooMo...',
  '..oMo..oYYoMo...',
  'oooooooooooooooo',
  'oWWWWWWWWWWWWWWo',
  'owwwwwwwwwwwwwwo',
  'oooooooooooooooo',
  '................',
];

/** Big Rex: a large green plastic T-Rex, jaws open, tiny arms, painted spots on its back. */
const BIG_REX_MODEL: VoxelBuild = {
  size: [27, 14, 19],
  sculpt(s, frame) {
    const step = frame === 0 ? 0.5 : -0.5;
    for (const [y, dx] of [
      [4.4, step],
      [9.6, -step],
    ] as const) {
      s.rod(11 + dx, y, 0.8, 11.5, y, 7, 1.7, 'G');
      s.ell(12.6 + dx, y, 0.7, 2.2, 1.3, 0.7, 'H');
    }
    s.ell(11.5, 7, 9.2, 5.8, 3.7, 3.9, 'G');
    s.ell(12, 7, 7.6, 4.2, 2.6, 2, 'B');
    s.rod(7, 7, 9.6, 2, 7, 6.2, 2.3, 'G');
    s.rod(2.2, 7, 6.3, 0.8, 7, 4.6, 1.2, 'G');
    s.rod(15.5, 7, 11, 18.5, 7, 14, 2.3, 'G');
    s.ell(21, 7, 15.2, 3.4, 2.5, 2.3, 'G');
    s.ell(24, 7, 14.6, 2.3, 2, 1.5, 'G');
    s.ell(23, 7, 12.6, 2.6, 1.8, 0.8, 'H');
    for (const x of [22.3, 23.6, 24.9]) {
      s.ell(x, 5.6, 13.3, 0.3, 0.3, 0.45, 'X');
      s.ell(x, 8.4, 13.3, 0.3, 0.3, 0.45, 'X');
    }
    s.ell(21.6, 5.2, 16.2, 0.5, 0.4, 0.5, 'E');
    s.ell(21.6, 8.8, 16.2, 0.5, 0.4, 0.5, 'E');
    s.rod(16, 5, 9.8, 17.6, 4.6, 8.3, 0.6, 'G');
    s.rod(16, 9, 9.8, 17.6, 9.4, 8.3, 0.6, 'G');
    for (const x of [8.5, 11, 13.5]) s.ell(x, 7, 12.8, 1.1, 1.4, 0.6, 'C');
  },
};

/**
 * Tin Titan: a wind-up toy mech (our own design): boxy tin legs, a painted chest, a
 * missile pod on one shoulder and a long cannon on the other, a visor, and a big brass
 * winding key on its back.
 */
const TIN_TITAN_MODEL: VoxelBuild = {
  size: [16, 16, 24],
  scale: 1.25,
  sculpt(s, frame) {
    const step = frame === 0 ? 0.6 : -0.6;
    s.box(5 + step, 3.8, 0, 9.4 + step, 6.4, 1.4, 'i');
    s.box(5 - step, 9.6, 0, 9.4 - step, 12.2, 1.4, 'i');
    s.rod(7 + step / 2, 5.1, 1.4, 7, 5.6, 7.4, 1.3, 'N');
    s.rod(7 - step / 2, 10.9, 1.4, 7, 10.4, 7.4, 1.3, 'N');
    s.box(5.4, 4.6, 7.2, 8.8, 11.4, 8.6, 'i');
    s.box(4.8, 4, 8.6, 10, 12, 14.2, 'C');
    s.box(9.6, 6, 10, 10.4, 10, 13, 'N');
    for (const z of [10.6, 11.8]) s.box(9.9, 6.6, z, 10.5, 9.4, z + 0.3, 'i');
    s.ell(7.4, 3, 13.8, 1.9, 1.7, 1.7, 'i');
    s.ell(7.4, 13, 13.8, 1.9, 1.7, 1.7, 'i');
    s.rod(7.6, 2.6, 13, 9, 2.2, 9.4, 0.9, 'N');
    s.rod(7.6, 13.4, 13, 9, 13.8, 9.4, 0.9, 'N');
    s.ell(9.3, 2.1, 8.8, 0.9, 0.9, 0.9, 'i');
    s.ell(9.3, 13.9, 8.8, 0.9, 0.9, 0.9, 'i');
    s.box(5.2, 1.4, 14.8, 9.4, 4.2, 17.2, 'F');
    for (const y of [2.1, 3.4]) for (const z of [15.4, 16.5]) s.ell(9.5, y, z, 0.3, 0.4, 0.4, 'Y');
    s.rod(5.2, 13.4, 15.6, 13.6, 13.4, 16.2, 0.9, 't');
    s.box(6.2, 6.4, 14.2, 9.2, 9.6, 17, 'T');
    s.box(8.9, 6.8, 15.2, 9.4, 9.2, 16, 'Y');
    s.rod(7, 8, 17, 7, 8, 19.4, 0.25, 'N');
    s.ell(7, 8, 19.6, 0.5, 0.5, 0.5, 'F');
    s.rod(4.8, 8, 11.4, 3.2, 8, 11.4, 0.5, 'K');
    s.ell(2.6, 8, 11.4, 0.5, 1.9, 1.3, 'K');
  },
};

/**
 * Pullback Racer: a low red pull-back racing car, the first of the toy cars. Fat rubber
 * tyres, a white racing stripe, a blue bubble canopy and a little wing at the back.
 */
const PULLBACK_RACER_MODEL: VoxelBuild = {
  size: [20, 12, 8],
  sculpt(s) {
    for (const x of [5, 15]) {
      for (const side of [-1, 1]) {
        s.ell(x, 6 + side * 3.6, 1.7, 1.7, 1, 1.7, 't');
        s.ell(x, 6 + side * 4.5, 1.7, 0.7, 0.3, 0.7, 'N');
      }
    }
    // Body, with a lower and narrower bonnet and a rounded nose
    s.box(2.4, 3.4, 1.2, 13, 8.6, 3.3, 'F');
    s.box(13, 4, 1.2, 17.4, 8, 2.7, 'F');
    s.ell(17.2, 6, 2, 1.8, 2, 0.8, 'F');
    // White racing stripe, bubble canopy
    s.box(2.4, 5.4, 3.3, 13, 6.6, 3.55, 'X');
    s.box(13, 5.4, 2.7, 18.4, 6.6, 2.95, 'X');
    s.ell(9, 6, 3.5, 3.2, 2.3, 1.9, 'I');
    // A small dark wing on two posts, and headlights
    s.rod(3, 4.2, 3.3, 3, 4.2, 4.8, 0.3, 'N');
    s.rod(3, 7.8, 3.3, 3, 7.8, 4.8, 0.3, 'N');
    s.box(2, 3.2, 4.8, 3.8, 8.8, 5.2, 'i');
    s.ell(17.7, 4.6, 2.2, 0.4, 0.6, 0.5, 'Y');
    s.ell(17.7, 7.4, 2.2, 0.4, 0.6, 0.5, 'Y');
  },
};

const PULLBACK_RACER: SpriteGrid = [
  '................',
  '................',
  '................',
  '................',
  '.oo.............',
  'oTTo..ooooo.....',
  '.oo..oWWWWRo....',
  '.oooooWWWWRRooo.',
  'oRRRRRRRRRRRRRRo',
  'oDDSSSSSSSSSSDYo',
  'oooKKoooooKKooo.',
  '.oKkkKo..oKkkKo.',
  '.oKkkKo..oKkkKo.',
  '..oKKo....oKKo..',
  '................',
  '................',
];

/**
 * Ball Corporal: a Clockwork Corporal balancing on a toy basketball (our own design). The
 * ball rolls; the rider stays upright and steps in place to keep his balance. A quarter
 * turn of a square grid maps whole pixels onto whole pixels, so the ball's seams turn
 * crisply in four frames. The rider's feet stand on the ball's top outline.
 */
const BALL_BODY: SpriteGrid = [
  '....oooo....',
  '..ooBBBBoo..',
  '.oBBBBBBBBo.',
  '.oBBBBBBBBo.',
  'oBBBBBBBBBDo',
  'oBBBBBBBBBDo',
  'oBBBBBBBBBDo',
  'oBBBBBBBBBDo',
  '.oBBBBBBBDo.',
  '.oDBBBBBDDo.',
  '..ooDDDDoo..',
  '....oooo....',
];
/** The seams: a curve on one side and a line a little off the middle, so every quarter turn looks different. */
const BALL_SEAMS: [number, number][] = [
  [4, 2], [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [3, 8], [4, 9],
  [1, 6], [2, 6], [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6],
];
const BALL_GLINT: [number, number, string][] = [
  [7, 2, 'L'], [8, 2, 'L'], [8, 3, 'L'],
];
/** The rider, facing right: arms out for balance, legs apart (0) or together (1). */
const RIDER: [SpriteGrid, SpriteGrid] = [
  [
    '...oooo...',
    '..ogggGo..',
    '.ooHHHHoo.',
    '...oGgGo..',
    'oooGGGGooo',
    'oggGGGGGHo',
    'oooGGGGooo',
    '..KoHHHo..',
    '...oGoGo..',
    '..oGo.oGo.',
    '..ooo.ooo.',
  ],
  [
    '...oooo...',
    '..ogggGo..',
    '.ooHHHHoo.',
    '...oGgGo..',
    'oooGGGGooo',
    'oggGGGGGHo',
    'oooGGGGooo',
    '..KoHHHo..',
    '...oGGGo..',
    '...oGGGo..',
    '...ooooo..',
  ],
];
/** Rows of the rider above the ball; his last row (the feet) sits on the ball's top row. */
export const RIDER_ROWS = RIDER[0].length - 1;

function ballFrame(quarterTurns: number): SpriteGrid {
  const rows = BALL_BODY.map((r) => r.split(''));
  for (const [x0, y0] of BALL_SEAMS) {
    let x = x0;
    let y = y0;
    for (let i = 0; i < quarterTurns; i++) [x, y] = [11 - y, x];
    if (rows[y]![x] === 'B' || rows[y]![x] === 'D') rows[y]![x] = 'S';
  }
  for (const [x, y, c] of BALL_GLINT) if (rows[y]![x] === 'B') rows[y]![x] = c;
  const rider = RIDER[quarterTurns % 2]!;
  const pad = (row: string) => `.${row}.`;
  const top = rider.slice(0, RIDER_ROWS).map(pad);
  const feet = pad(rider[RIDER_ROWS]!);
  rows[0] = rows[0]!.map((c, i) => (feet[i] !== '.' ? feet[i]! : c));
  return [...top, ...rows.map((r) => r.join(''))];
}

/** In 3D: an orange ball with dark seams and a green army man standing on top. */
const BALL_CORPORAL_MODEL: VoxelBuild = {
  size: [12, 12, 24],
  sculpt(s, frame) {
    // The baker's camera looks down at the floor, which stretches height on screen; a ball a
    // little flatter than round comes out round.
    const SQ = 0.8;
    const R = 5.4;
    const cz = R * SQ;
    s.ell(6, 6, cz, R, R, R * SQ, 'b');
    // Seams: one ring round the middle and one over the top, just proud of the skin.
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      s.ell(6 + Math.cos(a) * R, 6 + Math.sin(a) * R, cz, 0.45, 0.45, 0.45, 'E');
      s.ell(6 + Math.cos(a) * R, 6, cz + Math.sin(a) * R * SQ, 0.45, 0.45, 0.45, 'E');
    }
    // The rider: legs, body, arms out, helmet. Built from the same parts as the army men.
    const z = cz * 2 - 0.4;
    const step = frame === 1 ? 0.6 : 0;
    s.rod(6, 5 + step, z, 6, 5.4, z + 5, 1.1, 'G');
    s.rod(6, 7 - step, z, 6, 6.6, z + 5, 1.1, 'G');
    s.ell(6.1, 6, z + 7.4, 1.9, 2.8, 2.8, 'G');
    s.box(4.4, 4.2, z + 5, 7.8, 7.8, z + 5.4, 'H');
    s.rod(6, 3.6, z + 8.6, 6, 0.6, z + 8, 0.8, 'G');
    s.rod(6, 8.4, z + 8.6, 6, 11.4, z + 8, 0.8, 'G');
    s.ell(6.2, 6, z + 11.4, 1.5, 1.4, 1.6, 'G');
    s.ell(6, 6, z + 12.9, 2.3, 2.4, 1.5, 'G');
    s.cyl(6, 6, z + 12.2, z + 12.3, 2.9, 'H');
    s.rod(3.8, 6, z + 8, 2.6, 6, z + 8.2, 0.5, 'K');
  },
};

/** Toys of the house: the Night Shift. */
export const TOYS = {
  ballCorporal: {
    name: 'Ball Corporal',
    art: ART.ballCorporal,
    about: 'A Clockwork Corporal who found a toy basketball under the sofa and taught himself to ride it.',
    frames: [0, 1, 2, 3].map(ballFrame),
    palette: {
      o: INK, B: '#E8772E', L: '#F6A764', D: '#B5531A', S: '#3A1E12',
      G: '#6E8B3D', g: '#A3BC62', H: '#465C25', K: '#E2B93A',
    },
    model: BALL_CORPORAL_MODEL,
  },
  clockworkCorporal: {
    name: 'Clockwork Corporal',
    art: ART.clockworkCorporal,
    about: 'A wind-up green plastic rifleman on a round base. First in, last to stop.',
    frames: [lo.turrets.repeater],
    palette: { ...lo.turretPalette, C: '#6E8B3D', L: '#A3BC62', D: '#465C25' },
    model: vt.repeater,
  },
  longneck: {
    name: 'Longneck',
    art: ART.longneck,
    about: 'A blue plastic dinosaur that spits cherry stones further than any toy can reach.',
    frames: [LONGNECK],
    palette: { o: INK, B: '#3E7CC0', L: '#8EC0F0', D: '#24507F', E: INK },
    model: vt.sniper,
  },
  tipperTruck: {
    name: 'Tipper Truck',
    art: ART.marbleTipper,
    about: 'A toy dump truck. Slow, heavy, and it backs into anything in its way.',
    frames: [TIPPER_TRUCK],
    model: vt.cannon,
    palette: { o: INK, Y: '#F2C230', L: '#FDE68A', R: '#D64545', D: '#8E2B2B', W: '#9ED8F0', K: '#2A2A30', k: '#8B8B95' },
  },
  hummingTop: {
    name: 'Humming Top',
    art: ART.hummingTop,
    about: 'A striped spinning top. Its hum hits every mouse that comes too close.',
    frames: [HUMMING_TOP],
    model: vt.pulse,
    palette: { o: INK, R: '#E8553E', W: '#F8F1E4', D: '#2B6CB0', L: '#63B3ED', K: '#B8860B' },
  },
  bigRex: {
    name: 'Big Rex',
    art: ART.bigRex,
    about: 'A big plastic T-Rex. Slow, loud, and it bites everything near what it bites.',
    frames: [LONGNECK],
    palette: { o: INK, B: '#4F8A3A', L: '#9BC97A', D: '#2F5A22', E: INK },
    model: BIG_REX_MODEL,
  },
  tinTitan: {
    name: 'Tin Titan',
    art: ART.tinTitan,
    about: 'A wind-up toy mech. It lobs big shots from far away and wobbles when it walks.',
    frames: [TIPPER_TRUCK],
    palette: { o: INK, Y: '#C9CFD8', L: '#F4F6F9', R: '#5FB0E8', D: '#2F6FA0', W: '#F2C230', K: '#2A2A30', k: '#8B8B95' },
    model: TIN_TITAN_MODEL,
  },
  pullbackRacer: {
    name: 'Pullback Racer',
    about: 'A red pull-back racing car. Fastest thing on the kitchen floor, and it has never once found its brakes.',
    frames: [PULLBACK_RACER],
    palette: { o: INK, R: '#D64545', D: '#9C2C2C', S: '#F4F1EA', W: '#8EC0F0', T: '#C9CFD8', Y: '#F2C230', K: '#2A2A30', k: '#8B8B95' },
    model: PULLBACK_RACER_MODEL,
  },
} satisfies Record<string, Character>;

const mouse = (body: string, light: string, dark: string, extra: PaletteMap = {}): PaletteMap => ({
  o: INK,
  B: body,
  L: light,
  D: dark,
  E: INK,
  P: '#E8A0A8',
  ...extra,
});

/** Mice and rats in the walls: the Wainscot Clan. */
export const CLAN = {
  scamp: {
    name: 'Scamp',
    art: ART.scamp,
    about: 'A brown house mouse. There is always one more.',
    frames: [...lo.creeps.normal],
    palette: lo.creepPalettes.normal,
    model: vc.normal,
  },
  spitballer: {
    name: 'Spitballer',
    art: ART.spitballer,
    about: 'A mouse with a drinking straw and a cheek full of chewed paper.',
    frames: SPITBALLER,
    model: SPITBALLER_MODEL,
    palette: mouse('#9A7356', '#C29C7C', '#644733', { W: '#F4F1EA', R: '#D64545' }),
  },
  gnawer: {
    name: 'Gnawer',
    art: ART.gnawer,
    about: 'A big grey cellar rat. Chews through wood, plastic and patience.',
    frames: lo.creeps.boss.map(uncrowned),
    palette: lo.creepPalettes.boss,
    model: without(vc.boss, 'Y'),
  },
  cellarKing: {
    name: 'Cellar King',
    art: ART.cellarKing,
    about: 'The biggest rat in the walls, in a bottle-cap crown. Old Gnawbone was one.',
    frames: lo.creeps.boss,
    palette: lo.creepPalettes.boss,
    model: { ...vc.boss, scale: 1.3 },
  },
  paperPilot: {
    name: 'Paper Pilot',
    art: ART.paperPilot,
    about: 'A mouse in brass goggles on a folded paper plane, dropping crumb bombs.',
    frames: lo.creeps.flier,
    palette: lo.creepPalettes.flier,
    model: vc.flier,
  },
  sprungTrap: {
    name: 'Sprung Trap',
    art: ART.sprungTrap,
    about: 'A mousetrap the mice stole and turned around. It snaps at toys now.',
    frames: [SPRUNG_TRAP],
    model: SPRUNG_TRAP_MODEL,
    palette: { o: INK, M: '#A9B1BC', W: '#C9955A', w: '#8A5A2E', Y: '#F2C230' },
  },
} satisfies Record<string, Character>;
