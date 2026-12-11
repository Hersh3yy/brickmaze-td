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
import { lightsOut } from '~/game/worlds/lightsOut';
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
 * Glassie: a glass marble with a red and yellow swirl inside (our own design). The round
 * body, its shading and the glint never move; only the swirl turns. A quarter turn of a
 * square grid maps whole pixels onto whole pixels, so the four roll frames stay crisp.
 */
const MARBLE_BODY: SpriteGrid = [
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
/** The swirl, as [x, y, colour] cells inside the marble. */
const MARBLE_SWIRL: [number, number, string][] = [
  [3, 3, 'R'], [4, 3, 'R'], [3, 4, 'R'], [3, 5, 'R'], [4, 6, 'R'], [5, 6, 'R'], [6, 5, 'R'],
  [7, 5, 'Y'], [8, 6, 'Y'], [8, 7, 'Y'], [7, 8, 'Y'], [6, 8, 'Y'], [5, 7, 'Y'],
];
const MARBLE_GLINT: [number, number, string][] = [
  [3, 2, 'W'], [2, 3, 'W'], [3, 3, 'L'], [4, 2, 'L'],
];

function marbleFrame(quarterTurns: number): SpriteGrid {
  const rows = MARBLE_BODY.map((r) => r.split(''));
  for (const [x0, y0, c] of MARBLE_SWIRL) {
    let x = x0;
    let y = y0;
    for (let i = 0; i < quarterTurns; i++) [x, y] = [11 - y, x];
    if (rows[y]![x] === 'B' || rows[y]![x] === 'D') rows[y]![x] = c;
  }
  for (const [x, y, c] of MARBLE_GLINT) rows[y]![x] = c;
  return rows.map((r) => r.join(''));
}

/** Glassie in 3D: a glass ball with the swirl showing through and a white glint. */
const GLASSIE_MODEL: VoxelBuild = {
  size: [10, 10, 8],
  sculpt(s) {
    // The baker's camera looks down at the floor, which stretches height on screen; a ball a
    // little flatter than round comes out round.
    const SQ = 0.8;
    s.ell(5, 5, 4.6 * SQ, 4.6, 4.6, 4.6 * SQ, 'I');
    // Two swirl bands just under the glass, tilted different ways, so one shows from any side.
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const c = Math.cos(a) * 4.3;
      const n = Math.sin(a) * 4.3;
      s.ell(5 + c, 5 + n * 0.5, (4.6 + n * 0.87) * SQ, 0.8, 0.8, 0.8, 'F');
      s.ell(5 + n * 0.6, 5 + c, (4.6 - n * 0.8) * SQ, 0.7, 0.7, 0.7, 'Y');
    }
    s.ell(4, 4, 7.6 * SQ, 1, 1, 0.8, 'X');
  },
};

/** Toys of the house: the Night Shift. */
export const TOYS = {
  glassie: {
    name: 'Glassie',
    about: 'A glass marble with a red and yellow swirl inside. It rolled out from under the sofa one night and never stopped.',
    frames: [0, 1, 2, 3].map(marbleFrame),
    palette: { o: INK, B: '#7FC6DC', L: '#D4F1F8', D: '#3F86A2', W: '#FFFFFF', R: '#D64545', Y: '#F2C230' },
    model: GLASSIE_MODEL,
  },
  clockworkCorporal: {
    name: 'Clockwork Corporal',
    about: 'A wind-up green plastic rifleman on a round base. First in, last to stop.',
    frames: [lo.turrets.repeater],
    palette: { ...lo.turretPalette, C: '#6E8B3D', L: '#A3BC62', D: '#465C25' },
    model: vt.repeater,
  },
  longneck: {
    name: 'Longneck',
    about: 'A blue plastic dinosaur that spits cherry stones further than any toy can reach.',
    frames: [LONGNECK],
    palette: { o: INK, B: '#3E7CC0', L: '#8EC0F0', D: '#24507F', E: INK },
    model: vt.sniper,
  },
  tipperTruck: {
    name: 'Tipper Truck',
    about: 'A toy dump truck. Slow, heavy, and it backs into anything in its way.',
    frames: [TIPPER_TRUCK],
    model: vt.cannon,
    palette: { o: INK, Y: '#F2C230', L: '#FDE68A', R: '#D64545', D: '#8E2B2B', W: '#9ED8F0', K: '#2A2A30', k: '#8B8B95' },
  },
  hummingTop: {
    name: 'Humming Top',
    about: 'A striped spinning top. Its hum hits every mouse that comes too close.',
    frames: [HUMMING_TOP],
    model: vt.pulse,
    palette: { o: INK, R: '#E8553E', W: '#F8F1E4', D: '#2B6CB0', L: '#63B3ED', K: '#B8860B' },
  },
  bigRex: {
    name: 'Big Rex',
    about: 'A big plastic T-Rex. Slow, loud, and it bites everything near what it bites.',
    frames: [LONGNECK],
    palette: { o: INK, B: '#4F8A3A', L: '#9BC97A', D: '#2F5A22', E: INK },
    model: BIG_REX_MODEL,
  },
  tinTitan: {
    name: 'Tin Titan',
    about: 'A wind-up toy mech. It lobs big shots from far away and wobbles when it walks.',
    frames: [TIPPER_TRUCK],
    palette: { o: INK, Y: '#C9CFD8', L: '#F4F6F9', R: '#5FB0E8', D: '#2F6FA0', W: '#F2C230', K: '#2A2A30', k: '#8B8B95' },
    model: TIN_TITAN_MODEL,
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
    about: 'A brown house mouse. There is always one more.',
    frames: [...lo.creeps.normal],
    palette: lo.creepPalettes.normal,
    model: vc.normal,
  },
  spitballer: {
    name: 'Spitballer',
    about: 'A mouse with a drinking straw and a cheek full of chewed paper.',
    frames: SPITBALLER,
    model: SPITBALLER_MODEL,
    palette: mouse('#9A7356', '#C29C7C', '#644733', { W: '#F4F1EA', R: '#D64545' }),
  },
  gnawer: {
    name: 'Gnawer',
    about: 'A big grey cellar rat. Chews through wood, plastic and patience.',
    frames: lo.creeps.boss.map(uncrowned),
    palette: lo.creepPalettes.boss,
    model: without(vc.boss, 'Y'),
  },
  cellarKing: {
    name: 'Cellar King',
    about: 'The biggest rat in the walls, in a bottle-cap crown. Old Gnawbone was one.',
    frames: lo.creeps.boss,
    palette: lo.creepPalettes.boss,
    model: { ...vc.boss, scale: 1.3 },
  },
  paperPilot: {
    name: 'Paper Pilot',
    about: 'A mouse in brass goggles on a folded paper plane, dropping crumb bombs.',
    frames: lo.creeps.flier,
    palette: lo.creepPalettes.flier,
    model: vc.flier,
  },
  sprungTrap: {
    name: 'Sprung Trap',
    about: 'A mousetrap the mice stole and turned around. It snaps at toys now.',
    frames: [SPRUNG_TRAP],
    model: SPRUNG_TRAP_MODEL,
    palette: { o: INK, M: '#A9B1BC', W: '#C9955A', w: '#8A5A2E', Y: '#F2C230' },
  },
} satisfies Record<string, Character>;
