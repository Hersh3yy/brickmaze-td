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
import type { PaletteMap, SpriteGrid } from '~/game/worlds/types';

export interface Character {
  name: string;
  about: string;
  /** One or two frames; a single frame is bobbed up and down while walking. */
  frames: SpriteGrid[];
  palette: PaletteMap;
}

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
  },
  longneck: {
    name: 'Longneck',
    about: 'A blue plastic dinosaur that spits cherry stones further than any toy can reach.',
    frames: [LONGNECK],
    palette: { o: INK, B: '#3E7CC0', L: '#8EC0F0', D: '#24507F', E: INK },
  },
  tipperTruck: {
    name: 'Tipper Truck',
    about: 'A toy dump truck. Slow, heavy, and it does not stop for skirting boards.',
    frames: [TIPPER_TRUCK],
    palette: { o: INK, Y: '#F2C230', L: '#FDE68A', R: '#D64545', D: '#8E2B2B', W: '#9ED8F0', K: '#2A2A30', k: '#8B8B95' },
  },
  hummingTop: {
    name: 'Humming Top',
    about: 'A striped spinning top. Its hum hits every mouse that comes too close.',
    frames: [HUMMING_TOP],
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
  },
  spitballer: {
    name: 'Spitballer',
    about: 'A mouse with a drinking straw and a cheek full of chewed paper.',
    frames: SPITBALLER,
    palette: mouse('#9A7356', '#C29C7C', '#644733', { W: '#F4F1EA', R: '#D64545' }),
  },
  gnawer: {
    name: 'Gnawer',
    about: 'A big grey cellar rat. Chews through wood, plastic and patience.',
    frames: lo.creeps.boss.map(uncrowned),
    palette: lo.creepPalettes.boss,
  },
  sprungTrap: {
    name: 'Sprung Trap',
    about: 'A mousetrap the mice stole and turned around. It snaps at toys now.',
    frames: [SPRUNG_TRAP],
    palette: { o: INK, M: '#A9B1BC', W: '#C9955A', w: '#8A5A2E', Y: '#F2C230' },
  },
} satisfies Record<string, Character>;
