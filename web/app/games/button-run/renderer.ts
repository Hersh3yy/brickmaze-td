/**
 * Button Run renderer: draws a RunState on a 2D canvas. Reads the state, never changes it.
 * The kitchen floor is baked once into an offscreen canvas, the buttons once per kind, and
 * the toys and mice once per facing; each frame only blits those and draws a few shapes.
 */
import { WALK_STEPS, walkStep, type WalkStep } from '~/game/worlds/turns';
import { INK, type Character } from '~/lore/house';
import { BOARD_H, BOARD_W, BUTTON, CAR, HOLES, MOUSE, TICK, TOP, WALL, multiplierFor, type ButtonKind } from './rules';
import { angleDiff, type Fx, type Knot, type Mouse, type RunState } from './simulation';
import { CAST, clockFace } from './theme';
import { dirOf, modelSprite, type ModelSprite } from './models';

/** Canvas pixels per board pixel. */
export const RES = 2;
/** Facings baked per model. The car has the most, so steering looks smooth. */
export const CAR_DIRS = 24;
export const MOUSE_DIRS = 16;
export const TOP_DIRS = 8;

export interface Overlay {
  /** The board point the finger or mouse is driving the car to, or null. */
  point: { x: number; y: number } | null;
}

const FLOOR_A = '#2B3640';
const FLOOR_B = '#253039';
const GROUT = '#1B232B';
const WOOD = '#4A382B';
const WOOD_LIGHT = '#6B5140';
const WOOD_DARK = '#33261D';
const TAIL = '#E8909C';
const TOY_BLUE = '95, 176, 232';

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** How each button looks: rim, face, shine, and whether it has thread holes. */
const BUTTON_LOOK: Record<ButtonKind, { rim: string; face: string; shine: string; holes: number; glow?: string }> = {
  shirt: { rim: '#B9B3A4', face: '#F4F1EA', shine: '#FFFFFF', holes: 4 },
  coat: { rim: '#5A3A22', face: '#96643A', shine: '#C28B58', holes: 4 },
  brass: { rim: '#8E6A12', face: '#E2B93A', shine: '#FFF0A8', holes: 2 },
  pearl: { rim: '#A99BC0', face: '#F1E9F8', shine: '#FFFFFF', holes: 2, glow: '214, 196, 255' },
  cufflink: { rim: '#A57D18', face: '#F2C230', shine: '#FFF6C9', holes: 0, glow: '255, 214, 110' },
  brooch: { rim: '#B8860B', face: '#F7D872', shine: '#FFFFFF', holes: 0, glow: '255, 140, 140' },
};

/** A button sprite is this many board pixels across (the glow needs the room). */
const BUTTON_SPRITE = 48;

export class ButtonRunRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private beam: HTMLCanvasElement | null = null;
  private buttons = new Map<ButtonKind, HTMLCanvasElement>();

  constructor(private canvas: HTMLCanvasElement) {
    canvas.width = BOARD_W * RES;
    canvas.height = BOARD_H * RES;
    this.ctx = canvas.getContext('2d')!;
  }

  draw(state: RunState, alpha: number, overlay: Overlay) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (!this.bg) this.bg = this.bakeBackground();
    // Animation time runs smoothly between ticks.
    const t = state.time + (state.over ? 0 : alpha * TICK);

    let shake = 0;
    for (const f of state.fx) {
      if (f.kind === 'over') shake = Math.max(shake, 7 * (f.ttl / f.life) ** 3);
      else if (f.kind === 'bump') shake = Math.max(shake, 2.5 * (f.ttl / f.life));
    }
    const sx = shake ? (Math.random() - 0.5) * shake * 2 : 0;
    const sy = shake ? (Math.random() - 0.5) * shake * 2 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11161B';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, Math.round(sx * RES), Math.round(sy * RES));
    ctx.setTransform(RES, 0, 0, RES, sx * RES, sy * RES);

    this.drawClock(state);
    this.drawHoles(state, t);
    this.drawTopFloor(state, t);
    this.drawButton(state, t);

    // Everything standing on the floor, sorted by its feet, so lower things are drawn in front.
    const things: { y: number; draw: () => void }[] = [];
    for (const k of state.knots) things.push({ y: k.y, draw: () => this.drawKnot(state, k, t) });
    for (const m of state.mice) things.push({ y: lerp(m.py, m.y, alpha), draw: () => this.drawMouse(state, m, alpha, t) });
    things.push({ y: lerp(state.car.py, state.car.y, alpha), draw: () => this.drawCar(state, alpha) });
    if (state.top) things.push({ y: state.top.y, draw: () => this.drawTop(state, t) });
    things.sort((a, b) => a.y - b.y);
    for (const thing of things) thing.draw();

    for (const f of state.fx) this.drawFx(f);
    if (overlay.point && !state.over) this.drawFinger(overlay.point);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Draw a baked model with its ground point at (x, y) board pixels. */
  private model(s: ModelSprite, x: number, y: number, opts: { scale?: number; alpha?: number; tilt?: number } = {}) {
    const ctx = this.ctx;
    const scale = (opts.scale ?? 1) / RES;
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (opts.tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(opts.tilt);
      ctx.drawImage(s.canvas, -s.groundX * scale, -s.groundY * scale, s.canvas.width * scale, s.canvas.height * scale);
      ctx.restore();
    } else {
      const snap = (v: number) => Math.round(v * RES) / RES;
      ctx.drawImage(s.canvas, snap(x - s.groundX * scale), snap(y - s.groundY * scale), s.canvas.width * scale, s.canvas.height * scale);
    }
    if (opts.alpha !== undefined) ctx.globalAlpha = 1;
  }

  private shadow(x: number, y: number, rx: number, ry: number, alpha = 0.3) {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  // --- Background -------------------------------------------------------------------

  private bakeBackground(): HTMLCanvasElement {
    const c = makeCanvas(BOARD_W * RES, BOARD_H * RES);
    const ctx = c.getContext('2d')!;
    ctx.scale(RES, RES);

    // Lino tiles at night.
    const tile = 44;
    for (let y = 0, row = 0; y < BOARD_H; y += tile, row++) {
      for (let x = 0, col = 0; x < BOARD_W; x += tile, col++) {
        ctx.fillStyle = (row + col) % 2 ? FLOOR_A : FLOOR_B;
        ctx.fillRect(x, y, tile, tile);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
        ctx.fillRect(x, y, tile, 2);
      }
    }
    ctx.fillStyle = GROUT;
    for (let x = 0; x <= BOARD_W; x += tile) ctx.fillRect(x, 0, 1, BOARD_H);
    for (let y = 0; y <= BOARD_H; y += tile) ctx.fillRect(0, y, BOARD_W, 1);

    // Moonlight through the kitchen window: four slanted panes on the floor.
    ctx.fillStyle = 'rgba(160, 200, 255, 0.05)';
    const slant = 46;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const x = 170 + col * 132 + row * slant;
        const y = 150 + row * 112;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 122, y);
        ctx.lineTo(x + 122 + slant * 0.9, y + 102);
        ctx.lineTo(x + slant * 0.9, y + 102);
        ctx.closePath();
        ctx.fill();
      }
    }

    // A few crumbs the mice left by their holes.
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    ctx.fillStyle = 'rgba(201, 166, 107, 0.55)';
    for (const h of HOLES) {
      for (let i = 0; i < 5; i++) {
        const d = 16 + rnd() * 30;
        const a = h.angle + (rnd() - 0.5) * 1.6;
        ctx.fillRect(Math.round(h.x + Math.cos(a) * d), Math.round(h.y + Math.sin(a) * d), 2, rnd() > 0.5 ? 2 : 1);
      }
    }

    // Skirting boards on all four sides, with their shadow on the floor.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(WALL, WALL, BOARD_W - 2 * WALL, 7);
    ctx.fillRect(WALL, WALL, 5, BOARD_H - 2 * WALL);
    ctx.fillStyle = WOOD;
    ctx.fillRect(0, 0, BOARD_W, WALL);
    ctx.fillRect(0, BOARD_H - WALL, BOARD_W, WALL);
    ctx.fillRect(0, 0, WALL, BOARD_H);
    ctx.fillRect(BOARD_W - WALL, 0, WALL, BOARD_H);
    ctx.fillStyle = WOOD_DARK;
    ctx.fillRect(0, 0, BOARD_W, 4);
    ctx.fillRect(0, BOARD_H - 4, BOARD_W, 4);
    ctx.fillRect(0, 0, 4, BOARD_H);
    ctx.fillRect(BOARD_W - 4, 0, 4, BOARD_H);
    ctx.fillStyle = WOOD_LIGHT;
    ctx.fillRect(WALL - 2, WALL - 2, BOARD_W - 2 * WALL + 4, 2);
    ctx.fillRect(WALL - 2, BOARD_H - WALL, BOARD_W - 2 * WALL + 4, 2);
    ctx.fillRect(WALL - 2, WALL - 2, 2, BOARD_H - 2 * WALL + 4);
    ctx.fillRect(BOARD_W - WALL, WALL - 2, 2, BOARD_H - 2 * WALL + 4);

    // Mouse holes: a dark arch gnawed into the board, opening onto the floor.
    for (const h of HOLES) {
      ctx.fillStyle = '#0A090D';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 14, h.angle + Math.PI / 2, h.angle + (Math.PI * 3) / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = WOOD_DARK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 14, h.angle + Math.PI / 2, h.angle + (Math.PI * 3) / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(h.x + Math.cos(h.angle) * 3, h.y + Math.sin(h.angle) * 3, 13, 6, h.angle + Math.PI / 2, 0, TAU);
      ctx.fill();
    }

    // The oven front in the top right corner; its clock is drawn live.
    const ox = BOARD_W - 190;
    ctx.fillStyle = '#2B3038';
    ctx.fillRect(ox, 0, 120, WALL);
    ctx.fillStyle = '#3B424D';
    ctx.fillRect(ox, WALL - 3, 120, 3);
    ctx.fillStyle = '#0B0F12';
    ctx.fillRect(ox + 36, 3, 48, 14);

    // Night: dark corners.
    const g = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, 220, BOARD_W / 2, BOARD_H / 2, 620);
    g.addColorStop(0, 'rgba(6, 8, 18, 0)');
    g.addColorStop(1, 'rgba(6, 8, 18, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    return c;
  }

  private drawClock(state: RunState) {
    const ctx = this.ctx;
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7CFFB2';
    ctx.fillText(clockFace(state.hour), BOARD_W - 130, 10.5);
  }

  // --- The floor ---------------------------------------------------------------------

  /** A hole glows, and two eyes show, just before a mouse steps out. */
  private drawHoles(state: RunState, t: number) {
    const ctx = this.ctx;
    for (const e of state.emerging) {
      const h = HOLES[e.hole]!;
      const p = clamp01(1 - (e.at - t) / MOUSE.warn);
      ctx.fillStyle = `rgba(255, 186, 90, ${0.12 + 0.3 * p})`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 16 + 10 * p, h.angle - Math.PI / 2, h.angle + Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      const bx = h.x - Math.cos(h.angle) * 6;
      const by = h.y - Math.sin(h.angle) * 6;
      const px = -Math.sin(h.angle) * 3.5;
      const py = Math.cos(h.angle) * 3.5;
      ctx.fillStyle = '#FFE38A';
      ctx.fillRect(bx + px - 1, by + py - 1, 2, 2);
      ctx.fillRect(bx - px - 1, by - py - 1, 2, 2);
    }
  }

  /** What the top shows on the floor: its shadow while it falls, its ring while it spins. */
  private drawTopFloor(state: RunState, t: number) {
    const top = state.top;
    if (!top) return;
    const ctx = this.ctx;
    if (!top.landed) {
      const p = this.fallProgress(state, t);
      this.shadow(top.x, top.y, 6 + 14 * p, 3 + 6 * p, 0.15 + 0.25 * p);
      ctx.strokeStyle = `rgba(${TOY_BLUE}, ${0.1 + 0.25 * p})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(top.x, top.y, TOP.ring, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    const fade = clamp01((top.endsAt - t) / 0.6);
    ctx.fillStyle = `rgba(${TOY_BLUE}, ${0.06 * fade})`;
    ctx.beginPath();
    ctx.arc(top.x, top.y, TOP.ring, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(${TOY_BLUE}, ${0.45 * fade})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -t * 90;
    ctx.beginPath();
    ctx.arc(top.x, top.y, TOP.ring, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    // Three arcs swirling inwards.
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const r = TOP.ring * (0.78 - i * 0.24);
      const a = t * (3 + i * 1.6) + i * 2.1;
      ctx.strokeStyle = `rgba(${TOY_BLUE}, ${(0.3 + i * 0.08) * fade})`;
      ctx.beginPath();
      ctx.arc(top.x, top.y, r, a, a + 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(top.x, top.y, r, a + Math.PI, a + Math.PI + 1.5);
      ctx.stroke();
    }
    this.shadow(top.x, top.y + 1, 15, 8, 0.35 * fade);
  }

  /** 0 when the top is first announced, 1 as it lands. */
  private fallProgress(state: RunState, t: number): number {
    const top = state.top!;
    const warn = top.called ? TOP.callWarn : TOP.warn;
    return clamp01(1 - (top.startsAt - t) / warn);
  }

  private drawTop(state: RunState, t: number) {
    const top = state.top!;
    const sprite = modelSprite(CAST.top, TOP_DIRS, Math.floor(t * 22) % TOP_DIRS);
    if (!top.landed) {
      const p = this.fallProgress(state, t);
      this.model(sprite, top.x, top.y - (1 - p) ** 2 * 300, { scale: 0.8, alpha: 0.4 + 0.6 * p });
      return;
    }
    const fade = clamp01((top.endsAt - t) / 0.6);
    // It wobbles more as it runs down.
    const wobble = Math.sin(t * 30) * (1.2 - fade) * 0.12;
    this.model(sprite, top.x, top.y, { scale: 0.8, alpha: 0.35 + 0.65 * fade, tilt: wobble || undefined });
  }

  // --- Buttons -----------------------------------------------------------------------

  private buttonSprite(kind: ButtonKind): HTMLCanvasElement {
    const hit = this.buttons.get(kind);
    if (hit) return hit;
    const look = BUTTON_LOOK[kind];
    const c = makeCanvas(BUTTON_SPRITE * RES, BUTTON_SPRITE * RES);
    const ctx = c.getContext('2d')!;
    ctx.scale(RES, RES);
    const m = BUTTON_SPRITE / 2;
    const r = BUTTON.radius;
    if (look.glow) {
      const g = ctx.createRadialGradient(m, m, r * 0.6, m, m, m);
      g.addColorStop(0, `rgba(${look.glow}, 0.4)`);
      g.addColorStop(1, `rgba(${look.glow}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, BUTTON_SPRITE, BUTTON_SPRITE);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(m + 1, m + 2.5, r, r * 0.9, 0, 0, TAU);
    ctx.fill();

    const disc = (radius: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(m, m, radius, 0, TAU);
      ctx.fill();
    };
    if (kind === 'brooch') {
      // A scalloped gold brooch with a red glass stone.
      ctx.fillStyle = INK;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.arc(m + Math.cos((i * TAU) / 8) * (r - 2.5), m + Math.sin((i * TAU) / 8) * (r - 2.5), 4.5, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = look.rim;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.arc(m + Math.cos((i * TAU) / 8) * (r - 2.5), m + Math.sin((i * TAU) / 8) * (r - 2.5), 3.5, 0, TAU);
        ctx.fill();
      }
      disc(r - 2.5, look.face);
      disc(r - 5.5, '#9C2C2C');
      disc(r - 6.5, '#E0484E');
      ctx.fillStyle = look.shine;
      ctx.fillRect(m - 3, m - 3.5, 2.5, 2);
    } else if (kind === 'cufflink') {
      // A gold cufflink: a rounded bar with a blue stone.
      disc(r + 1, INK);
      disc(r, look.rim);
      disc(r - 2, look.face);
      disc(r - 5.5, '#2F6FA0');
      disc(r - 6.5, '#63B3ED');
      ctx.fillStyle = look.shine;
      ctx.fillRect(m - 2.5, m - 3, 2, 2);
      ctx.fillRect(m - 7, m - 7, 3, 1.5);
    } else {
      disc(r + 1, INK);
      disc(r, look.rim);
      disc(r - 2.2, look.face);
      // A sewn button has a dished middle and its thread holes.
      ctx.strokeStyle = look.rim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(m, m, r - 4.5, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = INK;
      const spots = look.holes === 4 ? [[-2, -2], [2, -2], [-2, 2], [2, 2]] : [[-2.2, 0], [2.2, 0]];
      for (const [dx, dy] of spots) {
        ctx.beginPath();
        ctx.arc(m + dx!, m + dy!, 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = look.shine;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(m, m, r - 2, Math.PI * 1.1, Math.PI * 1.5);
      ctx.stroke();
    }
    this.buttons.set(kind, c);
    return c;
  }

  private drawButton(state: RunState, t: number) {
    const ctx = this.ctx;
    const b = state.button;
    const age = t - b.bornAt;
    const pop = age < 0.2 ? 0.4 + 3 * age : 1;
    const size = BUTTON_SPRITE * pop * (1 + 0.05 * Math.sin(t * 4));
    ctx.drawImage(this.buttonSprite(b.kind), b.x - size / 2, b.y - size / 2, size, size);

    // A glint that comes and goes, so the button catches the eye.
    const glint = Math.max(0, Math.sin(t * 2.4 + b.x));
    if (glint > 0.6) {
      const len = (glint - 0.6) * 14;
      ctx.strokeStyle = `rgba(255, 255, 255, ${glint})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x - 5 - len, b.y - 6);
      ctx.lineTo(b.x - 5 + len, b.y - 6);
      ctx.moveTo(b.x - 5, b.y - 6 - len);
      ctx.lineTo(b.x - 5, b.y - 6 + len);
      ctx.stroke();
    }

    // What the knots so far make this button worth.
    const mult = multiplierFor(state.pending);
    if (mult > 1) this.label(`×${mult}`, b.x, b.y - BUTTON.radius - 10 - Math.sin(t * 6) * 1.5, 13, '#FDBA3B');
  }

  private label(text: string, x: number, y: number, px: number, colour: string, alpha = 1) {
    const ctx = this.ctx;
    ctx.font = `800 ${px}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  // --- Toys and mice -----------------------------------------------------------------

  private beamSprite(): HTMLCanvasElement {
    if (this.beam) return this.beam;
    const w = 130;
    const h = 110;
    const c = makeCanvas(w * RES, h * RES);
    const ctx = c.getContext('2d')!;
    ctx.scale(RES, RES);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255, 240, 190, 0.2)');
    g.addColorStop(1, 'rgba(255, 240, 190, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, h / 2 - 6);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h / 2 + 6);
    ctx.closePath();
    ctx.fill();
    this.beam = c;
    return c;
  }

  private drawCar(state: RunState, alpha: number) {
    const ctx = this.ctx;
    const car = state.car;
    const x = lerp(car.px, car.x, alpha);
    const y = lerp(car.py, car.y, alpha);
    let angle = car.pangle + angleDiff(car.angle, car.pangle) * alpha;
    let scale = 1;
    const over = state.fx.find((f) => f.kind === 'over');
    if (state.over === 'spun') {
      // Spun out: it whirls round and is flung away small.
      const p = over ? 1 - over.ttl / over.life : 1;
      angle += p * 26;
      scale = 1 - p * 0.55;
    }

    if (!state.over) {
      const beam = this.beamSprite();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.drawImage(beam, CAR.radius - 2, -55, 130, 110);
      ctx.restore();
    }
    this.shadow(x, y + 2, 17 * scale, 10 * scale, 0.32);
    this.model(modelSprite(CAST.car, CAR_DIRS, dirOf(angle, CAR_DIRS)), x, y, { scale });
  }

  private mouseSprite(angle: number, t: number, id: number): ModelSprite {
    return modelSprite(CAST.mouse, MOUSE_DIRS, dirOf(angle, MOUSE_DIRS), walkStep(t * 13 + id * 0.37));
  }

  private drawMouse(state: RunState, m: Mouse, alpha: number, t: number) {
    const x = lerp(m.px, m.x, alpha);
    const y = lerp(m.py, m.y, alpha);
    const age = t - m.bornAt;
    const scale = 0.85 * (age < 0.2 ? 0.55 + 2.25 * age : 1);
    this.shadow(x, y + 1, 11, 6, 0.28);
    this.model(this.mouseSprite(m.angle, t, m.id), x, y, { scale });
  }

  /** Mice in a knot strain away from each other, tails tied in the middle. */
  private drawKnot(state: RunState, k: Knot, t: number) {
    const ctx = this.ctx;
    const n = k.angles.length;
    const left = k.until - t;
    // They blink out as they drag each other home.
    const alpha = left < 0.5 ? (Math.floor(left * 16) % 2 ? 0.35 : 0.8) : 1;
    const born = clamp01((t - k.bornAt) / 0.15);
    const reach = (12 + n * 1.3) * (0.6 + 0.4 * born);
    this.shadow(k.x, k.y + 1, reach + 6, (reach + 6) * 0.55, 0.22);
    const order = k.angles.map((a, i) => ({ a, i })).sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
    for (const { a, i } of order) {
      const strain = Math.sin(t * 20 + i * 2.1);
      const angle = a + strain * 0.1;
      const r = reach + strain * 1.4;
      this.model(this.mouseSprite(angle, t * 2, k.id + i), k.x + Math.cos(angle) * r, k.y + Math.sin(angle) * r, { scale: 0.85, alpha });
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(k.x, k.y - 2, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = TAIL;
    ctx.beginPath();
    ctx.arc(k.x, k.y - 2, 3, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // --- Effects -----------------------------------------------------------------------

  private drawFx(f: Fx) {
    const ctx = this.ctx;
    const p = clamp01(f.ttl / f.life);
    const done = 1 - p;
    switch (f.kind) {
      case 'points': {
        const text = f.mult > 1 ? `+${f.points}  ×${f.mult}` : `+${f.points}`;
        const big = Math.min(22, 13 + Math.sqrt(f.points));
        this.label(text, f.x, f.y - 16 - done * 26, big, f.mult > 1 ? '#FDBA3B' : '#FDE68A', Math.min(1, p * 2.5));
        ctx.strokeStyle = `rgba(253, 230, 138, ${p * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, BUTTON.radius + done * 22, 0, TAU);
        ctx.stroke();
        break;
      }
      case 'knot': {
        ctx.strokeStyle = `rgba(232, 144, 156, ${p})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + done * 20, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6 + 0.4;
          ctx.beginPath();
          ctx.moveTo(f.x + Math.cos(a) * (12 + done * 16), f.y + Math.sin(a) * (12 + done * 16));
          ctx.lineTo(f.x + Math.cos(a) * (17 + done * 22), f.y + Math.sin(a) * (17 + done * 22));
          ctx.stroke();
        }
        break;
      }
      case 'home': {
        ctx.fillStyle = `rgba(210, 200, 185, ${p * 0.5})`;
        for (let i = 0; i < 2 + f.mice; i++) {
          const a = i * 2.4;
          ctx.beginPath();
          ctx.arc(f.x + Math.cos(a) * (6 + done * 16), f.y + Math.sin(a) * (4 + done * 10) - done * 6, 3 + done * 4, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case 'flung': {
        const d = done * 150;
        const x = f.x + Math.cos(f.angle) * d;
        const y = f.y + Math.sin(f.angle) * d - Math.sin(done * Math.PI) * 40;
        this.model(modelSprite(CAST.mouse, MOUSE_DIRS, 0), x, y, { scale: 0.85 * (0.6 + 0.4 * p), alpha: p, tilt: done * 14 });
        break;
      }
      case 'bump': {
        ctx.strokeStyle = `rgba(241, 245, 249, ${p})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + 0.3;
          ctx.beginPath();
          ctx.moveTo(f.x + Math.cos(a) * (3 + done * 6), f.y + Math.sin(a) * (3 + done * 6));
          ctx.lineTo(f.x + Math.cos(a) * (7 + done * 10), f.y + Math.sin(a) * (7 + done * 10));
          ctx.stroke();
        }
        break;
      }
      case 'over': {
        const colour = f.cause === 'spun' ? TOY_BLUE : '253, 186, 59';
        ctx.strokeStyle = `rgba(${colour}, ${p})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 14 + done * 70, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = `rgba(${colour}, ${p * 0.25})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 10 + done * 40, 0, TAU);
        ctx.fill();
        break;
      }
    }
  }

  private drawFinger(point: { x: number; y: number }) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(point.x - 1, point.y - 1, 2, 2);
  }
}

/** Every sprite the game draws, for warming up on the start screen. */
export const WARM_UP_JOBS: { ch: Character; dirs: number; steps: WalkStep[] }[] = [
  { ch: CAST.car, dirs: CAR_DIRS, steps: [0] },
  { ch: CAST.mouse, dirs: MOUSE_DIRS, steps: WALK_STEPS },
  { ch: CAST.top, dirs: TOP_DIRS, steps: [0] },
];
