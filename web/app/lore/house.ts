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

/** Toys of the house: the Night Shift. */
export const TOYS = {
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
  sprungTrap: {
    name: 'Sprung Trap',
    about: 'A mousetrap the mice stole and turned around. It snaps at toys now.',
    frames: [SPRUNG_TRAP],
    model: SPRUNG_TRAP_MODEL,
    palette: { o: INK, M: '#A9B1BC', W: '#C9955A', w: '#8A5A2E', Y: '#F2C230' },
  },
} satisfies Record<string, Character>;
