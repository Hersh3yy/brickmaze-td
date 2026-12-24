import type { VoxelSet } from './types';
import type { MaterialMap, VoxelBuild, VoxelSculptor } from './voxel';

/**
 * Lights Out in 3D: the toys of the Night Shift (a plastic army man, a dump truck, a
 * humming top, a dinosaur, a tin robot) and the mice and rats of the Wainscot Clan,
 * sculpted from simple solids. Every model faces +x; the baker turns it.
 * Material 'C' is the element colour, filled in per ammo type by the atlas.
 */

const MATERIALS: MaterialMap = {
  // plastic army men
  G: ['#C2DB7E', '#8FAE4C', '#5E7A30', '#41561F'],
  H: ['#8AA64C', '#647F34', '#43581F', '#2E3D14'],
  B: ['#A9C468', '#78963F', '#506A28', '#384B1B'],
  // brass, needle steel, drum skin, wood
  K: ['#FFF0A8', '#E2B93A', '#A57D18', '#6E520C'],
  N: ['#FFFFFF', '#D9DEE6', '#9AA3B0', '#6B7380'],
  P: ['#FFF8EA', '#EFE3CC', '#C9B898', '#9C8C6E'],
  W: ['#D49A62', '#A8703F', '#7A4A24', '#55331A'],
  // mice
  M: ['#C4A285', '#9A7152', '#6B4A33', '#4A3222'],
  m: ['#E6D2BE', '#C29C7A', '#8E6A4D', '#634A35'],
  S: ['#C8C4BF', '#9E9993', '#6E6A66', '#4C4946'],
  s: ['#E9E6E2', '#C6C1BB', '#99948E', '#6D6964'],
  A: ['#A99078', '#7D6450', '#56432F', '#3A2C1F'],
  Q: ['#DDBE93', '#B8915E', '#86653D', '#5E4528'],
  q: ['#F2E2CC', '#D9BE9C', '#A88D6C', '#7A6450'],
  D: ['#A6A2AA', '#7A767F', '#524F57', '#38363C'],
  d: ['#CFCBD3', '#A9A4AF', '#7C7882', '#57545C'],
  U: ['#CDBFB2', '#A89A8C', '#776A5E', '#544A41'],
  R: ['#FBC4CA', '#E8909C', '#B8646F', '#86434C'],
  E: ['#24161C', '#24161C', '#24161C', '#24161C'],
  // props
  T: ['#F4F6F9', '#C9CFD8', '#939BA7', '#666D78'],
  Y: ['#FFE793', '#E5B83A', '#A98418', '#73580E'],
  X: ['#FFFFFF', '#F3F0EA', '#D6D0C4', '#ADA698'],
  Z: ['#F2DDBC', '#E0C49A', '#B8966A', '#8A6E4A'],
  V: ['#B79BE0', '#8C6BC0', '#634494', '#45306A'],
  F: ['#F28080', '#D64545', '#9C2C2C', '#6B1D1D'],
  // paper plane: folded sheet, its crease, and the blue ruled lines of school paper
  J: ['#FFFFFF', '#F1EEE6', '#CFC9BC', '#A39D91'],
  j: ['#E8E3D8', '#D2CCBF', '#ABA597', '#827C70'],
  L: ['#A9CBF2', '#7BA7DE', '#5A82B8', '#3F5E8A'],
  // the other toys: truck yellow, rubber tyre, dark iron, dinosaur blue and its belly
  O: ['#FFE48F', '#F4BC36', '#C48A1C', '#8C6010'],
  t: ['#5C5C66', '#3C3C45', '#27272E', '#18181C'],
  i: ['#8D97A6', '#626C7A', '#454C58', '#2F343D'],
  I: ['#A6CFF7', '#5F9BDD', '#3C6FAE', '#284C7C'],
  u: ['#DCEBFB', '#A9C8EC', '#7A9CC6', '#566F92'],
  // rats: dark fur and a paler belly
  r: ['#8C817C', '#615853', '#423B38', '#2C2725'],
  e: ['#BBAFA7', '#91867F', '#69605B', '#49423E'],
  // toy basketball
  b: ['#FFB27A', '#EE7A2F', '#B5531A', '#7A3610'],
  C: ['#FFFFFF', '#CCCCCC', '#999999', '#666666'],
};

/** A box by its true corners (s.box grows the far corner by one unit). */
const slab = (s: VoxelSculptor, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string) =>
  s.box(x0, y0, z0, x1 - 1, y1 - 1, z1 - 1, mat);

/** A disc between two heights (s.cyl grows the top by one unit). */
const disc = (s: VoxelSculptor, cx: number, cy: number, z0: number, z1: number, r: number, mat: string) =>
  s.cyl(cx, cy, z0, z1 - 1, r, mat);

// ---------------------------------------------------------------------------
// Army men (16 x 16 x 21 design units, ground at z = 0)
// ---------------------------------------------------------------------------

function base(s: VoxelSculptor) {
  s.cyl(8, 8, 0, 0.8, 5.6, 'B');
  s.cyl(8, 8, 0, 1.2, 5, 'B');
}

/** Helmeted head centred at (x, 8), chin at height z. */
function head(s: VoxelSculptor, x: number, z: number) {
  s.ell(x + 0.2, 8, z + 1.7, 1.6, 1.5, 1.7, 'G');
  s.ell(x, 8, z + 3.3, 2.5, 2.6, 1.6, 'G');
  s.cyl(x, 8, z + 2.5, z + 2.6, 3.1, 'H');
}

/** Standing legs, torso and belt; returns the shoulder height. */
function standingBody(s: VoxelSculptor, x: number): number {
  s.rod(x, 6.2, 2, x, 6.4, 7.5, 1.25, 'G');
  s.rod(x, 9.8, 2, x + 0.3, 9.6, 7.5, 1.25, 'G');
  s.ell(x + 0.8, 6.2, 2.2, 1.8, 1.1, 0.8, 'H');
  s.ell(x + 1.1, 9.8, 2.2, 1.8, 1.1, 0.8, 'H');
  s.ell(x + 0.1, 8, 10.6, 2.2, 3.4, 3.3, 'G');
  s.box(x - 1.9, 4.8, 8, x + 1.9, 11, 8.4, 'H');
  return 12.4;
}

// Elite toys stand on a gold-painted plinth. The veteran army man also gets a gold
// helmet band, an element-coloured crest, a medal and a better weapon.

function plinth(s: VoxelSculptor) {
  s.cyl(8, 8, 0, 0.1, 6.4, 'Y');
}

/** Gold helmet band and element crest for the head made by head(s, x, z). */
function veteranHelmet(s: VoxelSculptor, x: number, z: number) {
  s.cyl(x, 8, z + 2.5, z + 2.6, 3.2, 'Y');
  s.ell(x - 0.2, 8, z + 5, 2.4, 0.7, 1, 'C');
}

/** A gold medal and a red ribbon on the chest of standingBody(s, x). */
function medals(s: VoxelSculptor, x: number) {
  s.ell(x + 2, 6.6, 11.6, 0.5, 0.55, 0.55, 'Y');
  s.ell(x + 2, 6.6, 12.5, 0.45, 0.5, 0.35, 'F');
}

const rifleman: VoxelBuild = {
  size: [16, 16, 21],
  muzzle: [7.6, 11.2],
  sculpt(s) {
    base(s);
    const sh = standingBody(s, 7.5);
    head(s, 7.7, 13);
    s.rod(7.8, 4.6, sh, 10.2, 5.6, 10.4, 0.95, 'G');
    s.rod(7.8, 11.4, sh, 10.4, 9.4, 10.8, 0.95, 'G');
    s.rod(5.8, 8, 10.4, 15.5, 8, 11.2, 0.7, 'H');
    s.rod(5.2, 8, 9.8, 7.2, 8, 10.4, 1, 'H');
    s.rod(12.6, 8, 11.2, 12.8, 8, 12.4, 0.45, 'H');
    // Brass winding key on the back, tinted ammo band on the barrel
    s.rod(3.4, 8, 10.8, 4.8, 8, 11, 0.6, 'K');
    s.ell(2.4, 8, 11.6, 0.6, 1.7, 1.1, 'K');
    s.rod(13.6, 8, 11.1, 14.4, 8, 11.2, 0.8, 'C');
  },
  elite(s) {
    plinth(s);
    veteranHelmet(s, 7.7, 13);
    medals(s, 7.5);
    // Scope on top, bayonet under the barrel, a wider ammo band
    s.rod(9, 8, 12.1, 11.6, 8, 12.3, 0.5, 'N');
    s.rod(12.5, 8, 10, 15.9, 8, 10.3, 0.3, 'N');
    s.rod(13.2, 8, 11.1, 14.8, 8, 11.2, 0.9, 'C');
  },
};

// ---------------------------------------------------------------------------
// The other toys (same 16 x 16 x 21 space, no base: they stand on the brick itself)
// ---------------------------------------------------------------------------

/** Height of the tipper's raised bed floor at x: high by the cab, low at the tailgate. */
const bedZ = (x: number) => 6.4 - (x - 6.6) * 0.44;

/** Marble Tipper: a toy dump truck that backs up to the mice and tips its marbles at them. */
const marbleTipper: VoxelBuild = {
  size: [16, 16, 21],
  scale: 1.35,
  sculpt(s) {
    // Chassis, four rubber wheels with steel hubs, front bumper (the cab is at the back)
    slab(s, 2.4, 5.4, 1.4, 13.4, 10.6, 2.6, 'i');
    for (const x of [4.4, 11.4]) {
      for (const side of [-1, 1]) {
        s.ell(x, 8 + side * 3.1, 1.6, 1.6, 0.8, 1.6, 't');
        s.ell(x, 8 + side * 3.7, 1.6, 0.7, 0.35, 0.7, 'N');
      }
    }
    slab(s, 2, 5.2, 1.6, 2.6, 10.8, 2.5, 'N');
    // Red cab with blue windows and headlights
    slab(s, 2.6, 5.4, 2.6, 6, 10.6, 6.8, 'F');
    slab(s, 2.3, 6, 4.6, 2.8, 10, 6.2, 'L');
    slab(s, 3.4, 5.1, 4.6, 5.2, 5.6, 6.2, 'L');
    slab(s, 3.4, 10.4, 4.6, 5.2, 10.9, 6.2, 'L');
    s.ell(2.5, 6.1, 3.5, 0.3, 0.5, 0.5, 'Y');
    s.ell(2.5, 9.9, 3.5, 0.3, 0.5, 0.5, 'Y');
    // Yellow bed, raised on its piston: floor, two side walls, a tall headboard
    s.rod(8.2, 8, 2.6, 9, 8, 5.2, 0.45, 'N');
    for (let y = 5.2; y <= 10.81; y += 0.5) s.rod(6.6, y, bedZ(6.6), 13.8, y, bedZ(13.8), 0.4, 'O');
    for (const y of [4.9, 11.1]) {
      for (const up of [0.7, 1.4]) s.rod(6.6, y, bedZ(6.6) + up, 13.8, y, bedZ(13.8) + up, 0.42, 'O');
    }
    for (const up of [0.7, 1.4, 2.1]) s.rod(6.6, 4.9, bedZ(6.6) + up, 6.6, 11.1, bedZ(6.6) + up, 0.42, 'O');
    // The load: element-coloured marbles, one already rolling off the tailgate
    s.ell(8.4, 7, bedZ(8.4) + 1.3, 1.15, 1.15, 1.15, 'C');
    s.ell(10.4, 9, bedZ(10.4) + 1.25, 1.1, 1.1, 1.1, 'C');
    s.ell(12.4, 7.6, bedZ(12.4) + 1.2, 1.05, 1.05, 1.05, 'C');
    s.ell(14.6, 8.4, 3.2, 0.95, 0.95, 0.95, 'C');
  },
  elite(s) {
    plinth(s);
    // Gold bumper and bed rails, chrome exhaust stacks, a beacon, a heaped load
    slab(s, 2, 5.2, 1.6, 2.6, 10.8, 2.5, 'Y');
    for (const y of [4.9, 11.1]) {
      s.rod(6.6, y, bedZ(6.6) + 2.1, 13.8, y, bedZ(13.8) + 2.1, 0.45, 'Y');
      s.rod(6.3, y + (y < 8 ? 0.2 : -0.2), 3, 6.3, y + (y < 8 ? 0.2 : -0.2), 9.6, 0.4, 'N');
    }
    disc(s, 4.2, 8, 6.8, 7.9, 0.95, 'C');
    s.ell(9.4, 8.2, bedZ(9.4) + 2.7, 1.2, 1.2, 1.2, 'C');
    s.ell(11.4, 7.2, bedZ(11.4) + 2.4, 1.1, 1.1, 1.1, 'C');
  },
};

/** Humming Top: a striped spinning top balanced on its steel tip. */
const hummingTop: VoxelBuild = {
  size: [16, 16, 21],
  scale: 1.3,
  sculpt(s) {
    s.rod(8, 8, 0.3, 8, 8, 2.2, 0.55, 'N');
    disc(s, 8, 8, 2, 3, 2.6, 'F');
    disc(s, 8, 8, 3, 4.2, 4.4, 'C');
    disc(s, 8, 8, 4.2, 5.6, 5.4, 'P');
    disc(s, 8, 8, 5.6, 6.8, 4.4, 'L');
    disc(s, 8, 8, 6.8, 7.6, 2.8, 'F');
    // Red dots round the cream band, wooden handle, brass knob
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      s.ell(8 + Math.cos(a) * 5.35, 8 + Math.sin(a) * 5.35, 4.9, 0.45, 0.45, 0.45, 'F');
    }
    s.rod(8, 8, 7.6, 8, 8, 12.6, 0.6, 'W');
    s.ell(8, 8, 13.2, 1.3, 1.3, 1.1, 'K');
  },
  elite(s) {
    plinth(s);
    // Gold rims on the widest band, a bigger gold knob, an element ring on the handle
    disc(s, 8, 8, 4.1, 4.5, 5.65, 'Y');
    disc(s, 8, 8, 5.3, 5.7, 5.65, 'Y');
    s.ell(8, 8, 13.4, 1.6, 1.6, 1.3, 'Y');
    disc(s, 8, 8, 9.6, 10.4, 1.3, 'C');
  },
};

/** Longneck: a blue plastic dinosaur that spits cherry stones a long way. */
const longneck: VoxelBuild = {
  size: [16, 16, 21],
  scale: 1.25,
  muzzle: [7.6, 13.9],
  sculpt(s) {
    for (const [x, y] of [
      [4.4, 6.2],
      [4.4, 9.8],
      [8.4, 6.2],
      [8.4, 9.8],
    ] as const) {
      s.rod(x, y, 0.9, x, y, 4, 1.15, 'I');
    }
    s.ell(6.4, 8, 5.2, 3.8, 2.7, 2.5, 'I');
    s.ell(6.6, 8, 4, 3, 2.1, 1.4, 'u');
    // Tail down to the floor behind, neck up and forward, head with a blunt snout
    s.rod(3.4, 8, 4.8, 1.6, 8, 2.6, 1.1, 'I');
    s.rod(1.6, 8, 2.6, 0.5, 8, 1.2, 0.7, 'I');
    s.rod(9, 8, 6.2, 12.4, 8, 13.2, 1.25, 'I');
    s.rod(9.6, 8, 5.6, 12.6, 8, 12, 0.8, 'u');
    s.ell(13.4, 8, 14.2, 1.9, 1.3, 1.2, 'I');
    s.ell(14.8, 8, 13.9, 0.9, 1, 0.8, 'I');
    s.ell(13.9, 6.8, 14.7, 0.4, 0.4, 0.45, 'E');
    s.ell(13.9, 9.2, 14.7, 0.4, 0.4, 0.45, 'E');
    // Element-painted collar and three spots along the back
    s.rod(10.5, 8, 9.4, 11, 8, 10.4, 1.6, 'C');
    for (const x of [4.4, 6.2, 8]) s.ell(x, 8, 7.5, 0.8, 0.9, 0.45, 'C');
  },
  elite(s) {
    plinth(s);
    // Gold collar, tall element plates down the spine, a crest on the head
    s.rod(10.2, 8, 8.8, 10.5, 8, 9.4, 1.7, 'Y');
    s.rod(11, 8, 10.4, 11.3, 8, 11, 1.7, 'Y');
    for (const x of [3.6, 5.2, 6.8, 8.4]) s.ell(x, 8, 8.3, 0.75, 0.4, 1.2, 'C');
    s.ell(13.1, 8, 15.6, 1.1, 0.4, 0.7, 'C');
  },
};

/** Height of the Dartbot's chest launcher at x (it rises towards the muzzle). */
const launcherZ = (x: number) => 7.4 + (x - 9.6) * 0.3;

/** Tin Dartbot: a wind-up tin robot with a suction-dart launcher in its chest. */
const tinDartbot: VoxelBuild = {
  size: [16, 16, 21],
  scale: 1.08,
  muzzle: [7.3, 9.1],
  sculpt(s) {
    // Feet, legs, torso with a dark belt, neck, square head
    for (const y of [5.4, 8.8]) {
      slab(s, 6.2, y, 0, 9.8, y + 1.8, 1.2, 'i');
      slab(s, 6.8, y + 0.1, 1.2, 8.8, y + 1.7, 4.4, 'T');
    }
    slab(s, 5.6, 4.8, 4.4, 9.8, 11.2, 10.4, 'T');
    slab(s, 5.5, 4.7, 4.4, 9.9, 11.3, 5.2, 'i');
    slab(s, 7, 7, 10.4, 8.6, 9, 10.9, 'i');
    slab(s, 6, 5.6, 10.9, 9.6, 10.4, 14.1, 'T');
    // Lamp eyes, mouth grille, antenna with an element-coloured bulb
    slab(s, 9.5, 6.3, 12.4, 9.95, 7.3, 13.2, 'Y');
    slab(s, 9.5, 8.7, 12.4, 9.95, 9.7, 13.2, 'Y');
    slab(s, 9.5, 6.6, 11.4, 9.95, 9.4, 11.8, 'i');
    s.rod(7.8, 8, 14.1, 7.8, 8, 16, 0.3, 'N');
    s.ell(7.8, 8, 16.5, 0.7, 0.7, 0.7, 'C');
    // Brass winding key in the back, red shoulders, arms steadying the launcher
    s.rod(4.2, 8, 7.4, 5.6, 8, 7.4, 0.5, 'K');
    s.ell(3.5, 8, 7.4, 0.5, 1.7, 1.1, 'K');
    for (const side of [-1, 1]) {
      s.ell(7.6, 8 + side * 3.8, 9.4, 1.1, 0.9, 1.1, 'F');
      s.rod(7.6, 8 + side * 3.8, 9, 10.8, 8 + side * 1.5, launcherZ(10.8) - 0.4, 0.7, 'i');
    }
    // Chest launcher: element-painted tube, dark muzzle ring, dart with a red suction cup
    s.rod(9.6, 8, launcherZ(9.6), 13.6, 8, launcherZ(13.6), 1.25, 'C');
    s.rod(12.8, 8, launcherZ(12.8), 13.8, 8, launcherZ(13.8), 1.5, 'i');
    s.rod(13.8, 8, launcherZ(13.8), 15, 8, launcherZ(15), 0.35, 'P');
    s.ell(15.3, 8, launcherZ(15.3), 0.5, 1, 1, 'F');
  },
  elite(s) {
    plinth(s);
    // Gold shoulders and head band, an element fin on the head, a quiver of spare darts
    for (const side of [-1, 1]) s.ell(7.6, 8 + side * 3.9, 9.6, 1.3, 1.05, 1.3, 'Y');
    slab(s, 5.9, 5.5, 13.4, 9.7, 10.5, 14.2, 'Y');
    slab(s, 6.4, 7.7, 14.2, 9, 8.3, 15.4, 'C');
    s.rod(11, 8, launcherZ(11), 11.6, 8, launcherZ(11.6), 1.5, 'Y');
    disc(s, 4.6, 10.4, 7.4, 11.2, 0.85, 'W');
    s.ell(4.6, 10, 11.7, 0.55, 0.55, 0.55, 'F');
    s.ell(4.6, 10.9, 11.9, 0.55, 0.55, 0.55, 'F');
  },
};

// ---------------------------------------------------------------------------
// Mice (facing +x, ground at z = 0)
// ---------------------------------------------------------------------------

interface MouseLook {
  fur: string;
  light: string;
  /** Body width and height multiplier. */
  fat?: number;
  /** Body length multiplier. */
  long?: number;
  earR?: number;
  earsBack?: boolean;
  ears?: boolean;
  /** Ear radius on the right side (y > 6), for a nicked ear. */
  rightEarR?: number;
  /** Snout length multiplier (rats have a long one). */
  snout?: number;
  /** Tail length and thickness multipliers. */
  tail?: number;
  tailR?: number;
}

function mouseBody(s: VoxelSculptor, frame: 0 | 1, o: MouseLook) {
  const fat = o.fat ?? 1;
  const long = o.long ?? 1;
  const zc = 3.6 * fat;
  s.ell(8.5, 6, zc, 5.6 * long, 3.4 * fat, 3.1 * fat, o.fur);
  s.ell(9, 6, zc - 1.4 * fat, 4.4 * long, 2.6 * fat, 1.6 * fat, o.light);
  const hx = 8.5 + 5.9 * long;
  s.ell(hx, 6, zc + 0.2, 3, 2.3, 2.4, o.fur);
  const snout = 1.5 * (o.snout ?? 1);
  s.ell(hx + 1 + snout, 6, zc - 0.2, snout, 1.2, 1.2, o.fur);
  s.ell(hx + 0.9 + snout * 2, 6, zc - 0.3, 0.6, 0.6, 0.6, 'R');
  s.ell(hx + 1.2, 4.5, zc + 1, 0.5, 0.5, 0.6, 'E');
  s.ell(hx + 1.2, 7.5, zc + 1, 0.5, 0.5, 0.6, 'E');
  if (o.ears !== false) {
    const ex = o.earsBack ? hx - 2.4 : hx - 1.6;
    const ez = o.earsBack ? zc + 2 : zc + 2.8;
    const left = o.earR ?? 1.7;
    const right = o.rightEarR ?? left;
    s.cyl(ex, 3.6, ez, ez + 0.8, left, 'R');
    s.cyl(ex, 8.4, ez, ez + 0.8, right, 'R');
    s.cyl(ex - 0.2, 3.6, ez, ez + 0.8, left * 0.5, o.fur);
    s.cyl(ex - 0.2, 8.4, ez, ez + 0.8, right * 0.5, o.fur);
  }
  // Tail curls behind and sways between walk frames
  const tailStart = 8.5 - 5.4 * long;
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const tr = 0.5 * (o.tailR ?? 1) * (1 - t * 0.3);
    s.ell(tailStart - t * 3 * (o.tail ?? 1), 6 + Math.sin(t * 3.4 + frame * 0.9) * 2.2, 1.6 + t * 0.6, tr + 0.25 * ((o.tail ?? 1) - 1), tr, tr, 'R');
  }
  // Feet: front and back pairs swap between frames
  const step = frame === 0 ? 0.9 : -0.9;
  const front = 8.5 + 2.6 * long;
  const back = 8.5 - 3 * long;
  for (const [x, y] of [
    [front + step, 4.2],
    [front - step, 7.8],
    [back - step, 4],
    [back + step, 8],
  ] as const) {
    s.ell(x, y, 0.6, 0.9, 0.6, 0.6, o.light);
  }
}

/** The same sculptor moved along x, for a model longer than the standard mouse space. */
const shifted = (s: VoxelSculptor, dx: number): VoxelSculptor => ({
  box: (x0, y0, z0, x1, y1, z1, mat) => s.box(x0 + dx, y0, z0, x1 + dx, y1, z1, mat),
  cyl: (cx, cy, z0, z1, r, mat) => s.cyl(cx + dx, cy, z0, z1, r, mat),
  ell: (cx, cy, cz, rx, ry, rz, mat) => s.ell(cx + dx, cy, cz, rx, ry, rz, mat),
  rod: (x0, y0, z0, x1, y1, z1, r, mat) => s.rod(x0 + dx, y0, z0, x1 + dx, y1, z1, r, mat),
});

const mouseBuild = (
  o: MouseLook,
  scale: number,
  size: [number, number, number] = [22, 12, 10],
  extra?: (s: VoxelSculptor) => void,
  shift = 0
): VoxelBuild => ({
  size,
  scale,
  sculpt(raw, frame) {
    const s = shift ? shifted(raw, shift) : raw;
    mouseBody(s, frame, o);
    extra?.(s);
  },
});

const scamp = mouseBuild({ fur: 'M', light: 'm' }, 0.9);
const nibbler = mouseBuild({ fur: 'S', light: 's', earR: 2.2, long: 0.85 }, 0.72);
const capshield = mouseBuild({ fur: 'A', light: 'm', ears: false }, 0.92, [22, 12, 11], (s) => {
  // Thimble helmet and a bottle-cap shield held in front of the face
  s.cyl(14.4, 6, 5.6, 7.8, 2.3, 'T');
  s.cyl(14.4, 6, 7.8, 8.3, 1.9, 'T');
  s.ell(19.4, 6, 3.6, 0.7, 3, 3, 'Y');
  s.ell(19.9, 6, 3.6, 0.3, 2.2, 2.2, 'K');
});
const scurrier = mouseBuild({ fur: 'Q', light: 'q', fat: 0.85, long: 1.15, earsBack: true }, 0.9);
const sugarlump = mouseBuild({ fur: 'M', light: 'm', fat: 1.2 }, 0.92, [22, 12, 12], (s) => {
  s.box(5.4, 4, 7, 9.4, 8, 10.6, 'X');
});
// The bosses are rats: half as long again as a mouse, dark, long in the snout, with a
// thick bare tail and small ears (one of them nicked). A bottle-cap crown marks the boss.
const ratKing = mouseBuild(
  { fur: 'r', light: 'e', fat: 1.3, long: 1.2, earR: 1.3, rightEarR: 0.8, snout: 1.5, tail: 2.2, tailR: 1.5 },
  1,
  [30, 12, 13],
  (s) => {
    s.cyl(15.3, 6, 7.2, 8.2, 2.1, 'Y');
    for (const [x, y] of [
      [15.3, 4],
      [17.1, 6],
      [15.3, 8],
      [13.5, 6],
    ] as const) {
      s.ell(x, y, 9, 0.5, 0.5, 0.8, 'Y');
    }
  },
  6
);
const herald = mouseBuild({ fur: 'M', light: 'm' }, 1, [22, 12, 15], (s) => {
  // Toothpick pole with a red pennant
  s.rod(8.6, 6, 5, 8.6, 6, 14.4, 0.35, 'Z');
  s.box(8.9, 5.7, 11.4, 12.6, 6.3, 14.2, 'F');
});
const mendwife = mouseBuild({ fur: 'U', light: 'm' }, 1, [22, 12, 10], (s) => {
  // Violet shawl over the back and a roll of sticking plaster dragged behind
  s.ell(8.6, 6, 5.2, 4.4, 3.7, 2, 'V');
  s.rod(1.6, 3.6, 1.6, 1.6, 8.4, 1.6, 1.4, 'Z');
});

/**
 * Paper Pilot: a mouse in brass goggles on a folded paper plane. The wings are fanned
 * from the nose to the trailing edge; their tips flex between frames.
 */
const paperPilot: VoxelBuild = {
  size: [22, 14, 10],
  scale: 1,
  sculpt(s, frame) {
    const flex = frame === 0 ? 0.7 : -0.1;
    const nose: [number, number, number] = [20.6, 7, 2.6];
    for (let w = -6.2; w <= 6.21; w += 0.45) {
      s.rod(...nose, 3, 7 + w, 2.6 + (flex * Math.abs(w)) / 6.2, 0.45, 'J');
    }
    // Ruled lines across the wings and the crease of the keel underneath
    for (const side of [-1, 1]) {
      s.rod(15, 7 + side * 1.6, 2.95, 5, 7 + side * 5.1, 2.95 + flex * 0.8, 0.3, 'L');
    }
    s.rod(5, 7, 1.4, 19.6, 7, 2.3, 0.7, 'j');
    // The pilot: body, head, snout, goggles, ears, a red scarf streaming back, tail
    s.ell(10.4, 7, 4.8, 3.2, 2.4, 2.2, 'Q');
    s.ell(10.8, 7, 3.9, 2.4, 1.8, 1.2, 'q');
    s.ell(13.6, 7, 6.2, 2.1, 2, 1.9, 'Q');
    s.ell(15.6, 7, 5.9, 1.1, 1, 0.9, 'Q');
    s.ell(16.7, 7, 5.9, 0.45, 0.45, 0.45, 'R');
    s.rod(14, 5.1, 7.1, 14, 8.9, 7.1, 0.45, 'K');
    s.ell(14.9, 6.1, 7, 0.6, 0.65, 0.65, 'N');
    s.ell(14.9, 7.9, 7, 0.6, 0.65, 0.65, 'N');
    s.cyl(12.6, 4.8, 7.6, 8.1, 1.3, 'R');
    s.cyl(12.6, 9.2, 7.6, 8.1, 1.3, 'R');
    s.rod(12.2, 7, 5.4, 7.8, 7 + (frame === 0 ? 0.9 : -0.9), 6.2, 0.55, 'F');
    s.rod(8.4, 7, 3.6, 5.6, 7 + (frame === 0 ? -1 : 1), 3.2, 0.35, 'R');
  },
};

export const lightsOutVoxels: VoxelSet = {
  detail: 1.6,
  materials: MATERIALS,
  eliteScale: 1.1,
  towers: {
    repeater: rifleman,
    cannon: marbleTipper,
    pulse: hummingTop,
    sniper: longneck,
    harpoon: tinDartbot,
  },
  creeps: {
    normal: scamp,
    swarm: nibbler,
    armored: capshield,
    swift: scurrier,
    regen: sugarlump,
    boss: ratKing,
    flier: paperPilot,
  },
  heroes: {
    vanguard: herald,
    warden: mendwife,
  },
};
