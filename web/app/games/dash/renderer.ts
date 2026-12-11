/**
 * Ball Dash renderer: draws a RunState on a 2D canvas, as a side view of the hallway at
 * night. Reads the state, never changes it.
 *
 * - The wall (doors, a moonlit window, a picture, a clock) is baked once into a long tile
 *   and scrolls slower than the floor, so the hallway has depth.
 * - The floorboards are baked once into a short tile that scrolls with the ball.
 * - The mice and the ball are the house's pixel grids, baked once per frame and facing,
 *   then drawn at whole canvas pixels with smoothing off, so they stay crisp.
 * - Furniture is drawn in code from a few flat colours with the house's INK outline.
 */
import { bakeArt } from '~/game/worlds/art';
import { INK, RIDER_ROWS, type Character } from '~/lore/house';
import { BOARD_H, BOARD_W, BOWL_ROLL, FLOOR_Y, HERO_X, type ObstacleKind } from './rules';
import { pilotY, type Obstacle, type RunEvent, type RunState } from './simulation';
import { HERO, HERO_ART, THINGS } from './theme';

/** Canvas pixels per board pixel. */
export const RES = 3;
/** Board pixels per art pixel: the house's sprites are drawn at twice their grid size. */
const ART = 2;

const WALL_TILE = 960;
const WALL_PARALLAX = 0.4;
const FLOOR_TILE = 240;
const FLOOR_TOP = FLOOR_Y - 20;
const DADO = 150;

/** Night colours: dimmed so the toys and mice stand out. */
const C = {
  wall: '#252A3B',
  wallLow: '#1E2232',
  panel: '#2A2F45',
  rail: '#3A2C25',
  railLight: '#5A4434',
  door: '#2A2233',
  doorFrame: '#3B2F3F',
  brass: '#C9A43A',
  doorLight: '#F2C26B',
  glass: '#22314F',
  moon: '#E8E2C0',
  skirting: '#2C211C',
  skirtingLight: '#4A3A30',
  joint: '#1F1612',
  wood: '#6B4A33',
  woodLight: '#8E6747',
  woodDark: '#4A3122',
  cloth: '#7A2E31',
  clothLight: '#BDB3A0',
  wool: '#9C7430',
  woolDark: '#7A5A22',
  iron: '#6E7380',
  ironLight: '#9AA0AD',
  ironDark: '#454A55',
  curtain: '#2F3F6B',
  curtainLight: '#41558A',
  curtainDark: '#222E50',
  sill: '#5A4B52',
};

const BOOKS = ['#7A2E31', '#2F5A6B', '#6B5A2F', '#3F6B3A', '#5A3F6B', '#8A6A3A'];

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** A pixel grid baked at one canvas pixel per art pixel, optionally mirrored. */
function bakeGrid(rows: string[], palette: Record<string, string>, flip: boolean): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const row = rows[y]!;
    for (let x = 0; x < row.length; x++) {
      const colour = palette[row[x]!];
      if (!colour) continue;
      ctx.fillStyle = colour;
      ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  }
  return c;
}

/** A baked sprite and how to draw it: board units per canvas pixel, and its foot row. */
interface Baked {
  img: HTMLCanvasElement;
  /** Board units per sprite canvas pixel. */
  scale: number;
  /** Ground line inside the canvas, in canvas pixels from the top. */
  ground: number;
}

const sprites = new Map<string, Baked>();
/**
 * A character facing right (or mirrored). With generated art it is baked at full screen
 * resolution, as tall as its pixel grid would be drawn, and bobs on odd frames.
 */
function sprite(ch: Character, frame: number, flip: boolean): Baked {
  const f = frame % (ch.art ? 2 : ch.frames.length);
  const key = `${ch.name}:${f}:${flip ? 1 : 0}`;
  let b = sprites.get(key);
  if (!b) {
    if (ch.art) {
      // Fit inside the box the old pixel grid filled, so the art matches the hit box.
      const grid = ch.frames[0]!;
      const fit = Math.min(grid.length, (grid[0]!.length * ch.art.grid.length) / ch.art.grid[0]!.length);
      const a = bakeArt(ch.art, fit * ART * RES, { mirror: flip, bob: f === 1 });
      b = { img: a.canvas, scale: 1 / RES, ground: a.groundY };
    } else {
      const img = bakeGrid(ch.frames[f]!, ch.palette, flip);
      b = { img, scale: ART, ground: img.height };
    }
    sprites.set(key, b);
  }
  return b;
}

/** The ball art in its four quarter turns. */
const heroParts = new Map<string, HTMLCanvasElement>();
function heroBall(quarter: number): HTMLCanvasElement {
  const key = `ball:${quarter}`;
  let c = heroParts.get(key);
  if (!c) {
    const flat = bakeArt(HERO_ART.ball, 12 * ART * RES).canvas;
    c = makeCanvas(flat.width, flat.width);
    const ctx = c.getContext('2d')!;
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((quarter * Math.PI) / 2);
    ctx.drawImage(flat, -flat.width / 2, -flat.height / 2);
    heroParts.set(key, c);
  }
  return c;
}
const riders = new Map<boolean, { img: HTMLCanvasElement; ground: number }>();
function heroRider(bob: boolean): { img: HTMLCanvasElement; ground: number } {
  let r = riders.get(bob);
  if (!r) {
    const a = bakeArt(HERO_ART.rider, RIDER_ROWS * ART * RES, { bob });
    r = { img: a.canvas, ground: a.groundY };
    riders.set(bob, r);
  }
  return r;
}

/** A small stable number per thing, for colours that must not flicker. */
const hash = (n: number) => {
  let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  t ^= t >>> 13;
  return (Math.imul(t, 0xc2b2ae35) >>> 0) / 4294967296;
};

interface Pop {
  text: string;
  x: number;
  y: number;
  colour: string;
  born: number;
}
interface Puff {
  x: number;
  y: number;
  born: number;
  big: boolean;
}

export class DashRenderer {
  private ctx: CanvasRenderingContext2D;
  private wall: HTMLCanvasElement | null = null;
  private floor: HTMLCanvasElement | null = null;
  private shade: HTMLCanvasElement | null = null;
  private pops: Pop[] = [];
  private puffs: Puff[] = [];
  private shakeUntil = 0;
  private spin = 0;
  private lastX = 0;

  constructor(private canvas: HTMLCanvasElement) {
    canvas.width = BOARD_W * RES;
    canvas.height = BOARD_H * RES;
    this.ctx = canvas.getContext('2d')!;
  }

  /** Start a new run: forget the last one's effects. */
  reset() {
    this.pops = [];
    this.puffs = [];
    this.shakeUntil = 0;
    this.spin = 0;
    this.lastX = 0;
  }

  /** Cosmetic effects for what just happened. */
  event(e: RunEvent, state: RunState) {
    const now = performance.now();
    if (e.kind === 'bowl') {
      const text = e.combo > 1 ? `x${e.combo} +${e.points}` : `+${e.points}`;
      this.pops.push({ text, x: state.x + 14, y: state.y - 22, colour: e.combo > 1 ? '#FDBA3B' : '#FFF4C2', born: now });
      this.puffs.push({ x: state.x + 12, y: FLOOR_Y, born: now, big: true });
    } else if (e.kind === 'bounce') {
      this.pops.push({ text: 'boing', x: state.x + 6, y: state.y - 20, colour: '#CBD5E1', born: now });
    } else if (e.kind === 'land') {
      this.puffs.push({ x: state.x, y: FLOOR_Y, born: now, big: false });
    } else if (e.kind === 'crash') {
      this.shakeUntil = now + 320;
    } else if (e.kind === 'metres') {
      this.pops.push({ text: `${e.metres} m`, x: state.x + 60, y: 60, colour: '#9FD8FF', born: now });
    }
  }

  /**
   * Draw the run. `view` is the ball's position between the last two ticks, so the
   * hallway scrolls smoothly on screens faster than the 60 Hz simulation.
   */
  draw(state: RunState, view: { x: number; y: number }) {
    const ctx = this.ctx;
    const now = performance.now();
    ctx.imageSmoothingEnabled = false;
    this.wall ??= this.bakeWall();
    this.floor ??= this.bakeFloor();
    this.shade ??= this.bakeShade();

    // The seams turn with the distance rolled: a quarter turn per quarter of the rim.
    this.spin += Math.max(0, view.x - this.lastX) / 12;
    this.lastX = view.x;

    const shaking = now < this.shakeUntil;
    const sx = shaking ? Math.round((Math.random() - 0.5) * 6) : 0;
    const sy = shaking ? Math.round((Math.random() - 0.5) * 4) : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.wall;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Wall, slower than the floor.
    const wallOff = -Math.round(((view.x * WALL_PARALLAX) % WALL_TILE) * RES);
    ctx.drawImage(this.wall, wallOff + sx * RES, sy * RES);
    ctx.drawImage(this.wall, wallOff + WALL_TILE * RES + sx * RES, sy * RES);

    // Floor, with the ball.
    const floorOff = -Math.round((view.x % FLOOR_TILE) * RES);
    for (let i = 0; i < 4; i++) ctx.drawImage(this.floor, floorOff + i * FLOOR_TILE * RES + sx * RES, FLOOR_TOP * RES + sy * RES);

    ctx.setTransform(RES, 0, 0, RES, sx * RES, sy * RES);
    const toScreen = (x: number) => x - view.x + HERO_X;

    for (const o of state.obstacles) if (o.gate) this.drawGate(o, toScreen(o.x));
    for (const o of state.obstacles) if (!o.gate && o.kind !== 'pilot') this.drawThing(state, o, toScreen(o.x));
    this.drawPuffs(now, toScreen);
    this.drawHero(state, view.y);
    for (const o of state.obstacles) if (o.kind === 'pilot') this.drawThing(state, o, toScreen(o.x));
    this.drawPops(now, toScreen);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.shade, 0, 0);
    if (state.crash) {
      const t = (now - this.shakeUntil + 320) / 320;
      if (t < 1) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * (1 - t)})`;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }
  }

  // --- The ball and its rider --------------------------------------------------------

  private drawHero(state: RunState, y: number) {
    const ctx = this.ctx;
    const size = 12 * ART;
    // A shadow on the floor, smaller the higher the ball is.
    const lift = Math.max(0, FLOOR_Y - (y + 10));
    const sw = Math.max(6, 18 - lift / 8);
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.12, 0.4 - lift / 400)})`;
    ctx.fillRect(Math.round(HERO_X - sw / 2), FLOOR_Y - 2, Math.round(sw), 3);

    // Rolling fast: speed streaks behind and a warm rim, the cue that a Scamp will go over.
    const fast = state.roll >= BOWL_ROLL && !state.crash;
    if (fast) {
      ctx.fillStyle = state.grounded ? 'rgba(253, 186, 59, 0.75)' : 'rgba(253, 186, 59, 0.35)';
      const wob = Math.floor(performance.now() / 60) % 3;
      ctx.fillRect(HERO_X - 26 - wob * 2, Math.round(y) - 6, 10, 2);
      ctx.fillRect(HERO_X - 32 + wob, Math.round(y), 14, 2);
      ctx.fillRect(HERO_X - 24 - wob, Math.round(y) + 6, 8, 2);
    }
    const frame = state.crash ? 0 : Math.floor(this.spin) % 4;
    const snap = (v: number) => Math.round(v * RES) / RES;
    if (fast) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#FDBA3B';
      ctx.beginPath();
      ctx.arc(HERO_X, y, size / 2 + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // The ball turns a quarter at a time under the rider; y is the ball's middle.
    const ball = heroBall(frame);
    const bw = ball.width / RES;
    ctx.drawImage(ball, snap(HERO_X - bw / 2), snap(y - bw / 2), bw, bw);
    const rider = heroRider(frame % 2 === 1);
    const rw = rider.img.width / RES;
    // His feet sink one art pixel into the top of the ball, so he stands on it.
    ctx.drawImage(rider.img, snap(HERO_X - rw / 2), snap(y - size / 2 + ART / 2 - rider.ground / RES), rw, rider.img.height / RES);
    if (state.crash) {
      // Seeing stars.
      const t = performance.now() / 200;
      ctx.fillStyle = '#FDE68A';
      for (let i = 0; i < 3; i++) {
        const a = t + (i * Math.PI * 2) / 3;
        ctx.fillRect(Math.round(HERO_X + Math.cos(a) * 12) - 1, Math.round(y - 40 + Math.sin(a) * 4) - 1, 3, 3);
      }
    }
  }

  // --- Mice, rats, traps and pilots ----------------------------------------------------

  private drawThing(state: RunState, o: Obstacle, x: number) {
    const ch = THINGS[o.kind as Exclude<ObstacleKind, 'gate'>];
    const ctx = this.ctx;
    const walking = o.awake && !o.hit && o.speed > 0;
    const frame = walking ? Math.floor(state.time * (o.kind === 'pilot' ? 6 : 9) + o.id) : 0;
    let flip = true;
    const b0 = sprite(ch, frame, flip);
    const w = b0.img.width * b0.scale;
    const h = b0.ground * b0.scale;
    let cx = x + o.w / 2;
    let foot = o.kind === 'pilot' ? pilotY(o, state.time) + h / 2 : FLOOR_Y + 2;
    let angle = 0;
    let alpha = 1;

    if (o.hit) {
      const t = state.time - o.hit.at;
      if (o.hit.how === 'bowled') {
        // Knocked over: tumbles up and away, spinning, and fades.
        cx += 90 * t;
        foot += -150 * t + 380 * t * t;
        angle = t * 12;
        alpha = Math.max(0, 1 - t * 1.4);
      } else {
        // Spooked: turns round and scurries off.
        flip = false;
        cx += 160 * t;
        alpha = Math.max(0, 1 - t * 1.2);
      }
      if (alpha <= 0) return;
    }

    const { img, scale } = sprite(ch, frame, flip);
    const ih = img.height * scale;
    ctx.globalAlpha = alpha;
    if (angle) {
      ctx.save();
      ctx.translate(cx, foot - h / 2);
      ctx.rotate(angle);
      ctx.drawImage(img, -w / 2, -h / 2, w, ih);
      ctx.restore();
    } else {
      // Feet on the floor; a small shadow under floor things.
      if (o.kind !== 'pilot') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(Math.round(cx - w / 3), FLOOR_Y - 1, Math.round((w * 2) / 3), 2);
      }
      const snap = (v: number) => Math.round(v * RES) / RES;
      ctx.drawImage(img, snap(cx - w / 2), snap(foot - h), w, ih);
    }
    ctx.globalAlpha = 1;
  }

  // --- Furniture -------------------------------------------------------------------------

  /** A filled box with the INK outline. */
  private box(x: number, y: number, w: number, h: number, fill: string) {
    const ctx = this.ctx;
    ctx.fillStyle = INK;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }

  private drawGate(o: Obstacle, sx: number) {
    const g = o.gate!;
    const x = Math.round(sx);
    const w = o.w;
    const ctx = this.ctx;
    if (x > BOARD_W + 20 || x + w < -40) return;

    if (g.style === 'table') {
      // The table top up high, with a checked cloth hanging down to the gap.
      this.box(x - 10, -2, w + 20, 12, C.wood);
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x - 10, 7, w + 20, 1);
      this.box(x, 10, w, g.top - 10, C.clothLight);
      ctx.fillStyle = C.cloth;
      for (let yy = 10; yy < g.top; yy += 6) {
        for (let xx = 0; xx < w; xx += 6) {
          if ((xx / 6 + (yy - 10) / 6) % 2 === 0) ctx.fillRect(x + xx, yy, Math.min(6, w - xx), Math.min(6, g.top - yy));
        }
      }
      // Lace hem.
      ctx.fillStyle = INK;
      ctx.fillRect(x - 1, g.top, w + 2, 3);
      ctx.fillStyle = '#E9E2D0';
      for (let xx = 0; xx < w; xx += 6) ctx.fillRect(x + xx + 1, g.top, 4, 2);
      return;
    }

    if (g.style === 'chair') {
      // Under the chair: its seat at the top, two legs and a cardigan hanging between them.
      this.box(x - 8, -2, w + 16, 14, C.wood);
      ctx.fillStyle = C.woodLight;
      ctx.fillRect(x - 8, 9, w + 16, 1);
      this.box(x, 12, w, g.top - 12, C.wool);
      ctx.fillStyle = C.woolDark;
      for (let xx = 3; xx < w; xx += 5) ctx.fillRect(x + xx, 12, 1, g.top - 12);
      for (let yy = 30; yy < g.top - 8; yy += 18) {
        ctx.fillStyle = '#D9C9A0';
        ctx.fillRect(x + Math.floor(w / 2) - 1, yy, 3, 3);
      }
      // Ribbed cuff, then the legs either side, then the rail across the bottom.
      ctx.fillStyle = C.woolDark;
      ctx.fillRect(x, g.top - 8, w, 6);
      this.box(x, 12, 5, g.top - 12, C.woodDark);
      this.box(x + w - 5, 12, 5, g.top - 12, C.woodDark);
      this.box(x, g.top - 5, w, 5, C.wood);
      // A stack of books on the floor below the gap.
      this.drawBooks(o, x, g.bottom, w);
      return;
    }

    // Radiator below, curtain and windowsill above.
    this.box(x, -2, w, g.top - 6, C.curtain);
    ctx.fillStyle = C.curtainDark;
    for (let xx = 4; xx < w; xx += 8) ctx.fillRect(x + xx, 0, 2, g.top - 8);
    ctx.fillStyle = C.curtainLight;
    for (let xx = 8; xx < w; xx += 8) ctx.fillRect(x + xx, 0, 1, g.top - 8);
    this.box(x - 6, g.top - 6, w + 12, 6, C.sill);
    ctx.fillStyle = '#7A6A70';
    ctx.fillRect(x - 6, g.top - 6, w + 12, 1);

    const ry = g.bottom;
    const rh = FLOOR_Y - ry;
    this.box(x, ry, w, rh - 2, C.iron);
    ctx.fillStyle = C.ironDark;
    for (let xx = 5; xx < w - 2; xx += 6) ctx.fillRect(x + xx, ry + 4, 2, rh - 10);
    ctx.fillStyle = C.ironLight;
    ctx.fillRect(x, ry, w, 2);
    for (let xx = 2; xx < w - 2; xx += 6) ctx.fillRect(x + xx, ry + 4, 1, rh - 10);
    // Valve and feet.
    this.box(x + w, ry + 6, 4, 4, C.brass);
    ctx.fillStyle = INK;
    ctx.fillRect(x + 3, FLOOR_Y - 2, 4, 3);
    ctx.fillRect(x + w - 7, FLOOR_Y - 2, 4, 3);
  }

  private drawBooks(o: Obstacle, x: number, top: number, w: number) {
    let y = FLOOR_Y;
    let i = 0;
    while (y > top) {
      const r = hash(o.id * 7 + i);
      const thick = Math.min(y - top, 7 + Math.floor(r * 6));
      const inset = Math.floor(hash(o.id * 13 + i) * 5) - 2;
      const bx = x + Math.max(-2, inset);
      const bw = w - Math.abs(inset);
      this.box(bx, y - thick, bw, thick, BOOKS[Math.floor(r * BOOKS.length)]!);
      this.ctx.fillStyle = 'rgba(255, 244, 220, 0.25)';
      this.ctx.fillRect(bx + 3, y - thick + Math.floor(thick / 2), bw - 6, 1);
      y -= thick + 1;
      i++;
    }
  }

  // --- Effects -------------------------------------------------------------------------

  private drawPuffs(now: number, toScreen: (x: number) => number) {
    const ctx = this.ctx;
    this.puffs = this.puffs.filter((p) => now - p.born < 400);
    for (const p of this.puffs) {
      const t = (now - p.born) / 400;
      const spread = (p.big ? 18 : 10) * t;
      ctx.fillStyle = `rgba(190, 170, 150, ${0.5 * (1 - t)})`;
      const x = toScreen(p.x);
      for (const dir of [-1, 1]) ctx.fillRect(Math.round(x + dir * spread) - 2, p.y - 3 - Math.round(t * 4), 4, 3);
    }
  }

  private drawPops(now: number, toScreen: (x: number) => number) {
    const ctx = this.ctx;
    this.pops = this.pops.filter((p) => now - p.born < 900);
    ctx.font = 'bold 10px "JetBrains Mono Variable", monospace';
    ctx.textAlign = 'center';
    for (const p of this.pops) {
      const t = (now - p.born) / 900;
      const x = Math.round(toScreen(p.x));
      const y = Math.round(p.y - t * 18);
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = INK;
      ctx.fillText(p.text, x + 1, y + 1);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  // --- Baked layers ----------------------------------------------------------------------

  private bakeWall(): HTMLCanvasElement {
    const c = makeCanvas(WALL_TILE * RES, FLOOR_TOP * RES);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.scale(RES, RES);
    const H = FLOOR_TOP;

    // Wallpaper above the rail, plain panels below it.
    ctx.fillStyle = C.wall;
    ctx.fillRect(0, 0, WALL_TILE, H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let x = 0; x < WALL_TILE; x += 16) ctx.fillRect(x, 0, 6, DADO);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let x = 11; x < WALL_TILE; x += 16) for (let y = 8; y < DADO; y += 16) ctx.fillRect(x, y, 1, 1);
    ctx.fillStyle = C.wallLow;
    ctx.fillRect(0, DADO + 5, WALL_TILE, H - DADO - 5);
    ctx.strokeStyle = C.panel;
    ctx.lineWidth = 2;
    for (let x = 8; x < WALL_TILE; x += 80) ctx.strokeRect(x, DADO + 14, 64, H - DADO - 28);
    ctx.fillStyle = C.rail;
    ctx.fillRect(0, DADO, WALL_TILE, 5);
    ctx.fillStyle = C.railLight;
    ctx.fillRect(0, DADO, WALL_TILE, 1);

    // A door with light under it: someone is still up.
    const door = (dx: number) => {
      ctx.fillStyle = C.doorFrame;
      ctx.fillRect(dx - 5, 26, 90, H - 26);
      ctx.fillStyle = C.door;
      ctx.fillRect(dx, 31, 80, H - 31);
      ctx.strokeStyle = '#231C2B';
      ctx.lineWidth = 2;
      ctx.strokeRect(dx + 10, 42, 60, 70);
      ctx.strokeRect(dx + 10, 124, 60, H - 136);
      ctx.fillStyle = C.brass;
      ctx.fillRect(dx + 68, 116, 4, 4);
      ctx.fillStyle = 'rgba(242, 194, 107, 0.55)';
      ctx.fillRect(dx, H - 2, 80, 2);
    };
    door(60);
    door(640);

    // A window with the moon in it, and its light falling across the wall.
    const wx = 300;
    ctx.fillStyle = 'rgba(170, 190, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(wx, 112);
    ctx.lineTo(wx + 110, 112);
    ctx.lineTo(wx + 200, H);
    ctx.lineTo(wx + 60, H);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3B3346';
    ctx.fillRect(wx - 4, 22, 118, 94);
    ctx.fillStyle = C.glass;
    ctx.fillRect(wx, 26, 110, 86);
    ctx.fillStyle = 'rgba(232, 226, 192, 0.15)';
    ctx.beginPath();
    ctx.arc(wx + 78, 50, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.moon;
    ctx.beginPath();
    ctx.arc(wx + 78, 50, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.glass;
    ctx.beginPath();
    ctx.arc(wx + 82, 47, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D9DEF2';
    for (const [sx, sy] of [
      [wx + 14, 36],
      [wx + 40, 58],
      [wx + 24, 88],
      [wx + 96, 94],
      [wx + 60, 32],
    ] as const)
      ctx.fillRect(sx, sy, 1, 1);
    ctx.fillStyle = '#3B3346';
    ctx.fillRect(wx + 53, 26, 4, 86);
    ctx.fillRect(wx, 67, 110, 4);
    ctx.fillStyle = C.sill;
    ctx.fillRect(wx - 8, 114, 126, 5);

    // A picture of a hill, and a wall clock that says it is very late.
    ctx.fillStyle = '#7A6230';
    ctx.fillRect(500, 54, 64, 46);
    ctx.fillStyle = '#26302A';
    ctx.fillRect(505, 59, 54, 36);
    ctx.fillStyle = '#34463A';
    ctx.beginPath();
    ctx.moveTo(505, 95);
    ctx.quadraticCurveTo(530, 66, 559, 88);
    ctx.lineTo(559, 95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3A3140';
    ctx.beginPath();
    ctx.arc(830, 70, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9C9480';
    ctx.beginPath();
    ctx.arc(830, 70, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(829, 58, 2, 13);
    ctx.fillRect(829, 69, 9, 2);
    return c;
  }

  private bakeFloor(): HTMLCanvasElement {
    const h = BOARD_H - FLOOR_TOP;
    const c = makeCanvas(FLOOR_TILE * RES, h * RES);
    const ctx = c.getContext('2d')!;
    ctx.scale(RES, RES);
    // Skirting board along the bottom of the wall.
    ctx.fillStyle = C.skirting;
    ctx.fillRect(0, 0, FLOOR_TILE, 14);
    ctx.fillStyle = C.skirtingLight;
    ctx.fillRect(0, 0, FLOOR_TILE, 1);
    ctx.fillRect(0, 4, FLOOR_TILE, 1);
    // Floorboards, seen a little from above, darker towards the front.
    const bands = ['#3A2A21', '#34261E', '#2F221B', '#2A1E18', '#251A15', '#21170F'];
    let y = 14;
    for (let i = 0; y < h; i++) {
      const bh = 6 + i;
      ctx.fillStyle = bands[Math.min(i, bands.length - 1)]!;
      ctx.fillRect(0, y, FLOOR_TILE, bh);
      ctx.fillStyle = 'rgba(255, 230, 200, 0.04)';
      ctx.fillRect(0, y, FLOOR_TILE, 1);
      ctx.fillStyle = C.joint;
      for (let x = (i * 53) % 120; x < FLOOR_TILE; x += 120) ctx.fillRect(x, y, 1, bh);
      y += bh;
    }
    return c;
  }

  /** The dark of a house with the lights out: a soft vignette. */
  private bakeShade(): HTMLCanvasElement {
    const c = makeCanvas(BOARD_W * RES, BOARD_H * RES);
    const ctx = c.getContext('2d')!;
    // Centred ahead of the ball, so what is coming stays in the light.
    const cx = BOARD_W * 0.55 * RES;
    const cy = (FLOOR_Y - 70) * RES;
    const g = ctx.createRadialGradient(cx, cy, 90 * RES, cx, cy, BOARD_W * 0.8 * RES);
    g.addColorStop(0, 'rgba(6, 7, 14, 0)');
    g.addColorStop(1, 'rgba(6, 7, 14, 0.4)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }
}
