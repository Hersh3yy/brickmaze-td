/**
 * Hallway Siege renderer: draws a MatchState on a 2D canvas. Reads the state, never
 * changes it. The floor, rug and castles are baked once into an offscreen canvas; sprites
 * are baked once per character, facing and flash; each frame only blits.
 */
import { walkStep } from '~/game/worlds/turns';
import { INK, type Character } from '~/lore/house';
import {
  BOARD_H,
  BOARD_W,
  BUILDING_SIZE,
  BUILDING_STATS,
  HOME,
  LIGHTS_ON_AT,
  PLAYERS,
  PLOT_CELL,
  PLOT_COLS,
  PLOT_ROWS,
  SUDDEN_DEATH_AT,
  TEAM_OF,
  UNIT_STATS,
  castlePos,
  plotOrigin,
  type BuildingKind,
  type PlayerId,
  type SpellKind,
  type TeamId,
} from './rules';
import type { Building, Fx, HitPower, MatchState, Unit } from './simulation';
import { SIDES } from './theme';
import { dirOf, modelSprite, whiteOf, type ModelSprite } from './models';

/** Canvas pixels per board pixel. */
export const RES = 2;

export interface Overlay {
  human: PlayerId;
  /** Board point under the mouse, or null. */
  mouse: { x: number; y: number } | null;
  /** Building picked in the dock, shown as a ghost on the hovered cell. */
  build: BuildingKind | null;
  /** Hovered plot cell of the human player and whether a build there would work. */
  hoverCell: number;
  hoverOk: boolean;
  /** Spell being aimed: circle at the mouse. */
  aim: { spell: SpellKind; radius: number } | null;
  /** The square whose menu is open, or -1. */
  selectedCell: number;
}

const SPELL_COLOUR: Record<SpellKind, string> = { blast: '#F59E0B', heal: '#34D399', rush: '#FDE047' };
/** What each team's ranged units spit: cherry stones for the toys, paper wads for the mice. */
const SHOT_COLOUR: Record<TeamId, [string, string]> = { 0: ['#B3202A', '#F28080'], 1: ['#E9E4D8', '#FFFFFF'] };
const BOLT_COLOUR: Record<TeamId, string> = { 0: '#9FD8FF', 1: '#FFB38A' };
/** Artillery: the Tin Titan's red-tipped shell, the Paper Pilot's crumb bomb. */
const BIG_SHOT_COLOUR: Record<TeamId, [string, string]> = { 0: ['#D64545', '#F8B4B4'], 1: ['#B5773F', '#E8C48A'] };
/** Hit bursts: a counter lands big and warm, a poor match small and grey. */
const BURST: Record<HitPower, { rays: number; len: number; colour: string; core: string }> = {
  strong: { rays: 8, len: 11, colour: '#FDBA3B', core: '#FFF4C2' },
  normal: { rays: 4, len: 7, colour: '#F1F5F9', core: '#FFFFFF' },
  weak: { rays: 0, len: 4, colour: '#94A3B8', core: '#CBD5E1' },
};

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

const ease = (t: number) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);

export class SiegeRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private shake = 0;
  private lastDraw = 0;

  constructor(private canvas: HTMLCanvasElement) {
    canvas.width = BOARD_W * RES;
    canvas.height = BOARD_H * RES;
    this.ctx = canvas.getContext('2d')!;
  }

  /** Draw a baked model with its ground point at (x, y) board pixels. */
  private model(s: ModelSprite, x: number, y: number, opts: { scale?: number; alpha?: number; white?: boolean; tilt?: number } = {}) {
    const ctx = this.ctx;
    const scale = (opts.scale ?? 1) / RES;
    const img = opts.white ? whiteOf(s) : s.canvas;
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (opts.tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(opts.tilt);
      ctx.drawImage(img, -s.groundX * scale, -s.groundY * scale, img.width * scale, img.height * scale);
      ctx.restore();
    } else {
      const snap = (v: number) => Math.round(v * RES) / RES;
      ctx.drawImage(img, snap(x - s.groundX * scale), snap(y - s.groundY * scale), img.width * scale, img.height * scale);
    }
    if (opts.alpha !== undefined) ctx.globalAlpha = 1;
  }

  private character(team: TeamId, kind: BuildingKind): Character {
    return SIDES[team].buildings[kind].character;
  }

  /** Big moments shake the board a little: a building falls, a blast lands, a heavy counter hits. */
  private updateShake(state: MatchState, now: number) {
    const dt = this.lastDraw ? Math.min(0.1, (now - this.lastDraw) / 1000) : 0;
    this.lastDraw = now;
    this.shake = Math.max(0, this.shake - dt * 18);
    for (const f of state.fx) {
      const age = f.life - f.ttl;
      if (f.kind === 'rubble' && age < 0.06) this.shake = Math.max(this.shake, 4);
      if (f.kind === 'spell' && f.spell === 'blast' && age >= 0.25 && age < 0.31) this.shake = Math.max(this.shake, 5);
      if (f.kind === 'hit' && f.heavy && f.power === 'strong' && age < 0.06) this.shake = Math.max(this.shake, 1.5);
    }
  }

  draw(state: MatchState, alpha: number, overlay: Overlay) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (!this.bg) this.bg = this.bakeBackground();
    this.updateShake(state, performance.now());
    const sx = this.shake ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake ? (Math.random() - 0.5) * this.shake * 2 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1F1612';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bg, Math.round(sx * RES), Math.round(sy * RES));
    ctx.setTransform(RES, 0, 0, RES, sx * RES, sy * RES);

    this.drawPlots(state, overlay);
    this.drawCastleBars(state);

    // Buildings and units sorted by their feet, so lower things are drawn in front.
    const things: (Unit | Building)[] = [...state.buildings, ...state.units];
    things.sort((a, b) => a.y - b.y);
    for (const t of things) {
      if (t.type === 'building') this.drawBuilding(state, t);
      else this.drawUnit(state, t, alpha);
    }

    for (const f of state.fx) this.drawFx(state, f);
    this.drawOverlay(state, overlay);
    this.drawLightsOn(state);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // --- Background -------------------------------------------------------------------

  private bakeBackground(): HTMLCanvasElement {
    const c = makeCanvas(BOARD_W * RES, BOARD_H * RES);
    const ctx = c.getContext('2d')!;
    ctx.scale(RES, RES);

    // Floorboards at night.
    const plank = 30;
    for (let y = 0, i = 0; y < BOARD_H; y += plank, i++) {
      ctx.fillStyle = i % 2 ? '#2E211B' : '#33251E';
      ctx.fillRect(0, y, BOARD_W, plank);
      ctx.fillStyle = '#1F1612';
      ctx.fillRect(0, y + plank - 1, BOARD_W, 1);
      for (let x = (i * 137) % 220; x < BOARD_W; x += 220) ctx.fillRect(x, y, 1, plank);
      ctx.fillStyle = 'rgba(255, 230, 200, 0.03)';
      ctx.fillRect(0, y, BOARD_W, 2);
    }

    // The rug in the middle, where the fighting happens.
    const rx = 300;
    const ry = 70;
    const rw = BOARD_W - 600;
    const rh = BOARD_H - 140;
    ctx.fillStyle = '#4A1F28';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#A7835E';
    ctx.lineWidth = 4;
    ctx.strokeRect(rx + 8, ry + 8, rw - 16, rh - 16);
    ctx.strokeStyle = '#6B3340';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 18, ry + 18, rw - 36, rh - 36);
    ctx.fillStyle = '#A7835E';
    for (let x = rx + 4; x < rx + rw; x += 8) {
      ctx.fillRect(x, ry - 5, 2, 5);
      ctx.fillRect(x, ry + rh, 2, 5);
    }
    // A diamond in the middle of the rug.
    ctx.beginPath();
    ctx.moveTo(BOARD_W / 2, BOARD_H / 2 - 60);
    ctx.lineTo(BOARD_W / 2 + 50, BOARD_H / 2);
    ctx.lineTo(BOARD_W / 2, BOARD_H / 2 + 60);
    ctx.lineTo(BOARD_W / 2 - 50, BOARD_H / 2);
    ctx.closePath();
    ctx.strokeStyle = '#8A5A3C';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Home ground: a faint dashed ring round each castle; units inside it fight better.
    for (const team of [0, 1] as const) {
      const c = castlePos(team);
      ctx.save();
      ctx.beginPath();
      ctx.rect(team === 0 ? 0 : BOARD_W / 2, 0, BOARD_W / 2, BOARD_H);
      ctx.clip();
      ctx.strokeStyle = team === 0 ? 'rgba(95, 176, 232, 0.18)' : 'rgba(232, 135, 95, 0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, HOME.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.drawToyBox(ctx);
    this.drawNest(ctx);

    // Night: dark corners.
    const g = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, 200, BOARD_W / 2, BOARD_H / 2, 620);
    g.addColorStop(0, 'rgba(10, 8, 20, 0)');
    g.addColorStop(1, 'rgba(10, 8, 20, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    return c;
  }

  private drawToyBox(ctx: CanvasRenderingContext2D) {
    const { x, y } = castlePos(0);
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 38, 52, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Chest body with planks
    ctx.fillStyle = '#9A5F34';
    ctx.fillRect(x - 46, y - 24, 92, 60);
    ctx.fillStyle = '#86512B';
    for (let i = 0; i < 3; i++) ctx.fillRect(x - 46, y - 6 + i * 16, 92, 2);
    ctx.strokeRect(x - 46, y - 24, 92, 60);
    // Lid, propped open like a gate
    ctx.fillStyle = '#B5773F';
    ctx.fillRect(x - 50, y - 44, 100, 20);
    ctx.strokeRect(x - 50, y - 44, 100, 20);
    // Brass corners and lock
    ctx.fillStyle = '#C9A43A';
    for (const [cx, cy] of [[x - 46, y - 24], [x + 40, y - 24], [x - 46, y + 30], [x + 40, y + 30]] as const) ctx.fillRect(cx, cy, 6, 6);
    ctx.fillRect(x - 5, y - 28, 10, 10);
    // Alphabet blocks stacked on top as battlements
    const colours = ['#E8553E', '#2BB5A0', '#F5B82E', '#5FB0E8'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colours[i]!;
      ctx.fillRect(x - 46 + i * 25, y - 58, 16, 14);
      ctx.strokeRect(x - 46 + i * 25, y - 58, 16, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(x - 42 + i * 25, y - 54, 8, 2);
      ctx.fillRect(x - 39 + i * 25, y - 54, 2, 7);
    }
    // A pennant
    ctx.fillStyle = '#5FB0E8';
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 80);
    ctx.lineTo(x + 20, y - 74);
    ctx.lineTo(x + 2, y - 68);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(x, y - 82, 2, 24);
  }

  private drawNest(ctx: CanvasRenderingContext2D) {
    const { x, y } = castlePos(1);
    const wallX = x + 10;
    // The wall and its skirting board along the right edge.
    ctx.fillStyle = '#3B3430';
    ctx.fillRect(wallX, 0, BOARD_W - wallX, BOARD_H);
    ctx.fillStyle = '#7D766C';
    ctx.fillRect(wallX, 0, 12, BOARD_H);
    ctx.fillStyle = '#9A9286';
    ctx.fillRect(wallX, 0, 3, BOARD_H);
    ctx.fillStyle = INK;
    ctx.fillRect(wallX + 12, 0, 1, BOARD_H);
    // The mouse hole: a dark arch cut through the skirting.
    ctx.fillStyle = '#0E0A0C';
    ctx.beginPath();
    ctx.moveTo(wallX - 6, y + 36);
    ctx.lineTo(wallX - 6, y - 8);
    ctx.arc(wallX + 20, y - 8, 26, Math.PI, 0);
    ctx.lineTo(wallX + 46, y + 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5C4433';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Two eyes in the dark
    ctx.fillStyle = '#F2D06B';
    ctx.fillRect(wallX + 12, y - 4, 3, 2);
    ctx.fillRect(wallX + 22, y - 4, 3, 2);
    // A pile of crumbs and a stolen sugar cube in front
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x - 14, y + 36, 40, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const crumbs = [
      [-40, 26, 6], [-30, 30, 5], [-20, 24, 7], [-10, 31, 5], [-34, 18, 4], [-24, 14, 5], [-46, 32, 4], [0, 26, 6],
    ] as const;
    for (const [dx, dy, r] of crumbs) {
      ctx.fillStyle = '#C9955A';
      ctx.fillRect(x + dx, y + dy, r, r);
      ctx.fillStyle = '#E8C48A';
      ctx.fillRect(x + dx, y + dy, r - 2, 2);
    }
    ctx.fillStyle = '#F4F1EA';
    ctx.fillRect(x - 30, y + 2, 14, 14);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 30, y + 2, 14, 14);
  }

  // --- Plots, buildings, units ---------------------------------------------------------

  private drawPlots(state: MatchState, overlay: Overlay) {
    const ctx = this.ctx;
    for (const p of PLAYERS) {
      const o = plotOrigin(p);
      const team = TEAM_OF[p];
      const mine = p === overlay.human;
      ctx.fillStyle = mine ? SIDES[team].colourSoft : 'rgba(255,255,255,0.025)';
      ctx.fillRect(o.x, o.y, PLOT_COLS * PLOT_CELL, PLOT_ROWS * PLOT_CELL);
      ctx.strokeStyle = mine ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let c = 0; c <= PLOT_COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(o.x + c * PLOT_CELL + 0.5, o.y);
        ctx.lineTo(o.x + c * PLOT_CELL + 0.5, o.y + PLOT_ROWS * PLOT_CELL);
        ctx.stroke();
      }
      for (let r = 0; r <= PLOT_ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(o.x, o.y + r * PLOT_CELL + 0.5);
        ctx.lineTo(o.x + PLOT_COLS * PLOT_CELL, o.y + r * PLOT_CELL + 0.5);
        ctx.stroke();
      }
      if (mine) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.font = '600 9px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('YOU', o.x, o.y - 4);
      }
    }
    if (overlay.selectedCell >= 0) {
      const o = plotOrigin(overlay.human);
      const col = overlay.selectedCell % PLOT_COLS;
      const row = Math.floor(overlay.selectedCell / PLOT_COLS);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.strokeRect(o.x + col * PLOT_CELL + 1, o.y + row * PLOT_CELL + 1, PLOT_CELL - 2, PLOT_CELL - 2);
    }
    if (overlay.hoverCell >= 0 && overlay.hoverCell !== overlay.selectedCell && (overlay.build || state.buildings.some((b) => b.owner === overlay.human && b.cell === overlay.hoverCell))) {
      const o = plotOrigin(overlay.human);
      const col = overlay.hoverCell % PLOT_COLS;
      const row = Math.floor(overlay.hoverCell / PLOT_COLS);
      ctx.strokeStyle = overlay.hoverOk ? '#34D399' : '#F87171';
      ctx.lineWidth = 2;
      ctx.strokeRect(o.x + col * PLOT_CELL + 1, o.y + row * PLOT_CELL + 1, PLOT_CELL - 2, PLOT_CELL - 2);
    }
  }

  private drawBuilding(state: MatchState, b: Building) {
    const ctx = this.ctx;
    const team = b.team;
    const side = SIDES[team];
    const ch = this.character(team, b.kind);
    const half = BUILDING_SIZE / 2;
    const flash = state.time - b.hurtAt < 0.08;
    const toward = team === 0 ? 0 : Math.PI;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + half - 1, half, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (b.kind === 'tower') {
      // The Humming Top spins; the trap snaps up when it fires.
      const spin = team === 0 ? Math.floor(state.time * 10) % 8 : dirOf(toward);
      const snap = team === 1 ? ease((state.time - b.attackAt) / 0.2) * 3 : 0;
      this.model(modelSprite(ch, team, spin), b.x, b.y + half - 2 - snap, { white: flash, scale: 0.8 });
      if (team === 0 && state.time - b.attackAt < 0.3) {
        const t = (state.time - b.attackAt) / 0.3;
        ctx.strokeStyle = `rgba(159, 216, 255, ${0.7 * (1 - t)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + half - 4, 10 + t * 26, (10 + t * 26) * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // A toy crate or a mouse mound, with the unit it sends standing in front.
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      if (team === 0) {
        ctx.fillStyle = flash ? '#FFFFFF' : '#8C6A4A';
        ctx.fillRect(b.x - half + 2, b.y - half + 6, BUILDING_SIZE - 4, BUILDING_SIZE - 6);
        ctx.strokeRect(b.x - half + 2, b.y - half + 6, BUILDING_SIZE - 4, BUILDING_SIZE - 6);
        ctx.fillStyle = side.colour;
        ctx.fillRect(b.x - half + 2, b.y - half + 2, BUILDING_SIZE - 4, 5);
        ctx.strokeRect(b.x - half + 2, b.y - half + 2, BUILDING_SIZE - 4, 5);
      } else {
        ctx.fillStyle = flash ? '#FFFFFF' : '#5C4433';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + half - 4, half, half - 2, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#120D10';
        ctx.beginPath();
        ctx.ellipse(b.x + 6, b.y + half - 4, 5, 6, 0, Math.PI, 0);
        ctx.fill();
      }
      this.model(modelSprite(ch, team, dirOf(toward)), b.x + (team === 0 ? -2 : -4), b.y + half - 1, { scale: 0.45 });
      // Next unit: a thin bar under the building.
      const train = BUILDING_STATS[b.kind].trainTime ?? 1;
      const pct = 1 - Math.max(0, b.trainLeft) / train;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(b.x - half + 3, b.y + half + 2, BUILDING_SIZE - 6, 2);
      ctx.fillStyle = b.rushUntil > state.time ? '#FDE047' : side.colour;
      ctx.fillRect(b.x - half + 3, b.y + half + 2, (BUILDING_SIZE - 6) * pct, 2);
    }
    // Patch-Up: a green plaster frame while the building takes half damage.
    if (b.armourUntil > state.time) {
      const fade = Math.min(1, (b.armourUntil - state.time) / 1.5);
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.85 * fade})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(b.x - half - 2, b.y - half - 2, BUILDING_SIZE + 4, BUILDING_SIZE + 4);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(240, 253, 244, ${fade})`;
      ctx.fillRect(b.x - half - 4, b.y - half - 1, 8, 3);
      ctx.fillRect(b.x - half - 1.5, b.y - half - 3.5, 3, 8);
    }
    // Full Wind-Up: a spinning brass key while it trains twice as fast.
    if (b.rushUntil > state.time) {
      const a = state.time * 8;
      const kx = b.x + half + 1;
      const ky = b.y - half + 4;
      ctx.strokeStyle = '#F2D06B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(kx - Math.cos(a) * 5, ky - Math.sin(a) * 2);
      ctx.lineTo(kx + Math.cos(a) * 5, ky + Math.sin(a) * 2);
      ctx.stroke();
      ctx.fillStyle = '#B8860B';
      ctx.fillRect(kx - 1, ky - 1, 2, 6);
    }
    for (let i = 1; i < b.level; i++) {
      ctx.fillStyle = '#F2D06B';
      ctx.fillRect(b.x + half - 6 - (i - 1) * 5, b.y - half + 1, 4, 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + half - 6 - (i - 1) * 5, b.y - half + 1, 4, 4);
    }
    if (b.hp < b.maxHp) this.hpBar(b.x, b.y - half - 4, BUILDING_SIZE - 4, b.hp / b.maxHp, side.colour);
  }

  private drawUnit(state: MatchState, u: Unit, alpha: number) {
    const ctx = this.ctx;
    let x = u.px + (u.x - u.px) * alpha;
    let y = u.py + (u.y - u.py) * alpha;
    const side = SIDES[u.team];
    const ch = this.character(u.team, u.kind);
    // Melee and heavy units lunge into their hit; ranged units rock back as they spit.
    const since = state.time - u.attackAt;
    if (since < 0.25) {
      const push = u.kind === 'ranged' ? -2 * ease(since / 0.15) : (u.kind === 'heavy' ? 7 : 5) * ease(since / 0.22);
      x += Math.cos(u.angle) * push;
      y += Math.sin(u.angle) * push * 0.6;
    }
    // Small quick units patter, big slow ones stride.
    const pace = (5.5 * UNIT_STATS[u.kind].speed) / u.radius;
    const step = u.moving ? walkStep(state.time * pace + u.id) : 0;
    const flash = state.time - u.hurtAt < 0.08;
    const feet = y + u.radius * 0.45;
    // The Paper Pilot glides a little above the floor; its shadow stays on the floor.
    const lift = u.team === 1 && u.kind === 'artillery' ? 12 + Math.sin(state.time * 3 + u.id) * 2 : 0;

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(x, feet, u.radius * 0.95, u.radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    const s = modelSprite(ch, u.team, dirOf(u.angle), step);
    this.model(s, x, feet - lift, { white: flash });

    if (u.rushUntil > state.time) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.8)';
      ctx.lineWidth = 1;
      const bx = -Math.cos(u.angle);
      for (let i = 0; i < 3; i++) {
        const ox = x + bx * (u.radius + 2 + ((state.time * 40 + i * 5) % 8));
        ctx.beginPath();
        ctx.moveTo(ox, feet - 4 - i * 4);
        ctx.lineTo(ox + bx * 5, feet - 4 - i * 4);
        ctx.stroke();
      }
    }
    const top = feet - lift - s.height / RES - 4;
    if (u.hp < u.maxHp) this.hpBar(x, top, 18, u.hp / u.maxHp, side.colour);
    for (let i = 1; i < u.level; i++) {
      ctx.fillStyle = '#F2D06B';
      ctx.fillRect(x - 4 + (i - 1) * 5, top - 4, 3, 2);
    }
  }

  private hpBar(cx: number, y: number, w: number, pct: number, colour: string) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(cx - w / 2 - 1, y - 1, w + 2, 4);
    ctx.fillStyle = colour;
    ctx.fillRect(cx - w / 2, y, w * Math.max(0, pct), 2);
  }

  private drawCastleBars(state: MatchState) {
    for (const c of state.castles) {
      const side = SIDES[c.team];
      const y = c.team === 0 ? c.y - 96 : c.y - 64;
      this.hpBar(c.x, y, 80, c.hp / c.maxHp, side.colour);
      if (state.time - c.hurtAt < 0.08) {
        this.ctx.fillStyle = 'rgba(255,255,255,0.18)';
        this.ctx.beginPath();
        this.ctx.arc(c.x, c.y, c.radius + 6, 0, Math.PI * 2);
        this.ctx.fill();
      }
    }
  }

  // --- Effects and overlays ------------------------------------------------------------

  private burst(x: number, y: number, power: HitPower, t: number, scale = 1) {
    const ctx = this.ctx;
    const b = BURST[power];
    const k = 1 - t;
    if (b.rays) {
      ctx.strokeStyle = b.colour;
      ctx.globalAlpha = k;
      ctx.lineWidth = power === 'strong' ? 2 : 1.5;
      for (let i = 0; i < b.rays; i++) {
        const a = (i / b.rays) * Math.PI * 2 + 0.3;
        const r0 = 2 + t * 4 * scale;
        const r1 = r0 + b.len * scale * (0.6 + 0.4 * k);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
    ctx.fillStyle = b.core;
    ctx.globalAlpha = k;
    ctx.beginPath();
    ctx.arc(x, y, (power === 'strong' ? 4 : power === 'normal' ? 3 : 2.5) * scale * (0.6 + 0.6 * k), 0, Math.PI * 2);
    ctx.fill();
    if (power === 'weak') {
      ctx.fillStyle = b.colour;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + (i - 1) * 4, y - t * 6 - i, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawFx(state: MatchState, f: Fx) {
    const ctx = this.ctx;
    const t = 1 - f.ttl / f.life;
    switch (f.kind) {
      case 'shot': {
        if (f.style === 'tower') {
          // A crackling bolt from the tower to its target.
          if (t > 0.7) break;
          ctx.strokeStyle = BOLT_COLOUR[f.team];
          ctx.globalAlpha = 1 - t;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          for (let i = 1; i < 5; i++) {
            const k = i / 5;
            ctx.lineTo(f.x + (f.x2 - f.x) * k + (Math.random() - 0.5) * 8, f.y + (f.y2 - f.y) * k + (Math.random() - 0.5) * 8);
          }
          ctx.lineTo(f.x2, f.y2 - 6);
          ctx.stroke();
          ctx.globalAlpha = 1;
          this.burst(f.x2, f.y2 - 6, f.power, t);
          break;
        }
        // A thrown or spat projectile on an arc, with a short trail; it bursts on arrival.
        const fly = Math.min(1, t / 0.8);
        const arc = f.big ? 70 : f.style === 'castle' ? 26 : 12;
        const [c, l] = f.big ? BIG_SHOT_COLOUR[f.team] : f.style === 'castle' ? ['#5FB0E8', '#C4E3FA'] : SHOT_COLOUR[f.team];
        const r = f.big ? 5 : f.style === 'castle' ? 4 : 2.6;
        const pos = (k: number) => ({
          x: f.x + (f.x2 - f.x) * k,
          y: f.y + (f.y2 - 6 - f.y) * k - Math.sin(k * Math.PI) * arc,
        });
        if (fly < 1) {
          for (let i = 3; i >= 1; i--) {
            const p = pos(Math.max(0, fly - i * 0.06));
            ctx.fillStyle = c;
            ctx.globalAlpha = 0.18 * (4 - i);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * (1 - i * 0.18), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          const p = pos(fly);
          ctx.fillStyle = INK;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = l;
          ctx.fillRect(p.x - r * 0.5, p.y - r * 0.6, Math.max(1, r * 0.6), Math.max(1, r * 0.6));
        } else {
          const k = (t - 0.8) / 0.2;
          if (f.big) {
            ctx.fillStyle = `rgba(214, 200, 180, ${0.5 * (1 - k)})`;
            ctx.beginPath();
            ctx.ellipse(f.x2, f.y2 + 4, 14 + k * 22, (14 + k * 22) * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          this.burst(f.x2, f.y2 - 6, f.power, k, f.big ? 2.4 : f.style === 'castle' ? 1.3 : 1);
        }
        break;
      }
      case 'hit': {
        if (f.heavy) {
          ctx.strokeStyle = `rgba(200, 170, 130, ${0.5 * (1 - t)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y + 10, 6 + t * 18, (6 + t * 18) * 0.4, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        this.burst(f.x, f.y, f.power, t, f.heavy ? 1.35 : 1);
        break;
      }
      case 'death': {
        // The unit topples over and fades; a puff of dust where it lands.
        const ch = this.character(f.team, f.unit);
        const s = modelSprite(ch, f.team, dirOf(f.angle));
        const fall = Math.min(1, t * 2.2);
        const away = Math.cos(f.angle) >= 0 ? -1 : 1;
        this.model(s, f.x, f.y + 5, { tilt: away * fall * fall * (Math.PI / 2) * 0.9, alpha: Math.max(0, 1 - Math.max(0, t - 0.35) / 0.65) });
        if (t > 0.3) {
          const k = (t - 0.3) / 0.7;
          ctx.fillStyle = `rgba(214, 200, 180, ${0.45 * (1 - k)})`;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.arc(f.x + away * 8 + (i - 1.5) * 5, f.y + 4 - k * 6 - (i % 2) * 2, 3 + k * 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }
      case 'rubble': {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + i;
          const d = t * (18 + (i % 3) * 8);
          const h = Math.sin(Math.min(1, t * 1.4) * Math.PI) * (10 + (i % 4) * 4);
          ctx.fillStyle = i % 2 ? `rgba(160,120,80,${1 - t})` : `rgba(110,80,55,${1 - t})`;
          ctx.fillRect(f.x + Math.cos(a) * d - 2, f.y + Math.sin(a) * d * 0.5 - h - 2, 4, 4);
        }
        ctx.fillStyle = `rgba(214, 200, 180, ${0.4 * (1 - t)})`;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y + 8, 12 + t * 20, (12 + t * 20) * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'spell': {
        const colour = SPELL_COLOUR[f.spell];
        if (f.spell === 'blast') {
          if (t < 0.28) {
            // A big marble drops from above, its shadow growing under it.
            const k = t / 0.28;
            ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.25 * k})`;
            ctx.beginPath();
            ctx.ellipse(f.x, f.y, 4 + 6 * k, (4 + 6 * k) * 0.45, 0, 0, Math.PI * 2);
            ctx.fill();
            const y = f.y - (1 - k) * (1 - k) * 160 - 8;
            ctx.fillStyle = INK;
            ctx.beginPath();
            ctx.arc(f.x, y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = f.team === 0 ? '#5FB0E8' : '#E8C48A';
            ctx.beginPath();
            ctx.arc(f.x, y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.beginPath();
            ctx.arc(f.x - 3, y - 3, 2.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const k = (t - 0.28) / 0.72;
            ctx.fillStyle = colour;
            ctx.globalAlpha = 0.35 * (1 - k);
            ctx.beginPath();
            ctx.ellipse(f.x, f.y, f.radius * (0.3 + 0.7 * k), f.radius * (0.3 + 0.7 * k) * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1 - k;
            ctx.strokeStyle = '#FFF4C2';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.globalAlpha = 1;
            this.burst(f.x, f.y - 4, 'strong', k, 2.2);
          }
        } else if (f.spell === 'heal') {
          ctx.fillStyle = colour;
          ctx.globalAlpha = 0.22 * (1 - t);
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, f.radius, f.radius * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1 - t;
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            const px = f.x + Math.cos(a) * f.radius * 0.6;
            const py = f.y + Math.sin(a) * f.radius * 0.33 - t * 24 - (i % 3) * 4;
            ctx.fillRect(px - 1, py - 4, 2, 8);
            ctx.fillRect(px - 4, py - 1, 8, 2);
          }
          ctx.globalAlpha = 1;
        } else {
          ctx.strokeStyle = colour;
          ctx.globalAlpha = 1 - t;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -t * 40;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y, f.radius * (0.6 + 0.4 * t), f.radius * (0.6 + 0.4 * t) * 0.55, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + t * 2;
            const r = f.radius * (0.2 + 0.6 * t);
            const px = f.x + Math.cos(a) * r;
            const py = f.y + Math.sin(a) * r * 0.55;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px + Math.cos(a) * 8, py + Math.sin(a) * 4.4);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        break;
      }
    }
    void state;
  }

  private drawOverlay(state: MatchState, overlay: Overlay) {
    const ctx = this.ctx;
    const m = overlay.mouse;
    if (!m) return;
    if (overlay.aim) {
      ctx.strokeStyle = SPELL_COLOUR[overlay.aim.spell];
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, overlay.aim.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    if (overlay.build && overlay.hoverCell >= 0) {
      const team = TEAM_OF[overlay.human];
      const ch = this.character(team, overlay.build);
      const o = plotOrigin(overlay.human);
      const cx = o.x + (overlay.hoverCell % PLOT_COLS) * PLOT_CELL + PLOT_CELL / 2;
      const cy = o.y + Math.floor(overlay.hoverCell / PLOT_COLS) * PLOT_CELL + PLOT_CELL / 2;
      this.model(modelSprite(ch, team, dirOf(team === 0 ? 0 : Math.PI)), cx, cy + BUILDING_SIZE / 2 - 2, { alpha: 0.55, scale: overlay.build === 'tower' ? 0.8 : 0.45 });
    }
    void state;
  }

  /** From sudden death on, the hallway slowly lights up: the people of the house are waking. */
  private drawLightsOn(state: MatchState) {
    if (state.time < SUDDEN_DEATH_AT) return;
    const k = Math.min(1, (state.time - SUDDEN_DEATH_AT) / (LIGHTS_ON_AT - SUDDEN_DEATH_AT));
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, BOARD_H);
    g.addColorStop(0, `rgba(255, 214, 140, ${0.22 * k})`);
    g.addColorStop(1, 'rgba(255, 214, 140, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  }
}
