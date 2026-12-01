/**
 * Hallway Siege renderer: draws a MatchState on a 2D canvas. Reads the state, never
 * changes it. The floor, rug and castles are baked once into an offscreen canvas; sprites
 * are baked once per character, facing and flash; each frame only blits.
 */
import { INK, type Character } from '~/lore/house';
import { refineGrid } from '~/game/worlds/refine';
import {
  BOARD_H,
  BOARD_W,
  BUILDING_SIZE,
  BUILDING_STATS,
  LIGHTS_ON_AT,
  PLAYERS,
  PLOT_CELL,
  PLOT_COLS,
  PLOT_ROWS,
  SUDDEN_DEATH_AT,
  TEAM_OF,
  castlePos,
  plotOrigin,
  type BuildingKind,
  type PlayerId,
  type SpellKind,
  type TeamId,
  type UnitKind,
} from './rules';
import type { Building, Fx, MatchState, Unit } from './simulation';
import { SIDES } from './theme';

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
}

const UNIT_SCALE: Record<UnitKind, number> = { melee: 1.5, ranged: 1.5, heavy: 1.9 };
const SPELL_COLOUR: Record<SpellKind, string> = { blast: '#F59E0B', heal: '#34D399', rush: '#FDE047' };
const SHOT_COLOUR: Record<TeamId, string> = { 0: '#B3202A', 1: '#F4F1EA' };

interface Baked {
  canvas: HTMLCanvasElement;
  /** Size in board pixels at scale 1. */
  w: number;
  h: number;
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Refined (Scale2x) grid painted 1 canvas pixel per refined pixel, optionally mirrored or flat white. */
function bakeGrid(grid: string[], palette: Record<string, string>, flip: boolean, white: boolean): Baked {
  const fine = refineGrid(grid);
  const h = fine.length;
  const w = fine[0]?.length ?? 0;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const row = fine[y]!;
    for (let x = 0; x < w; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      const colour = white ? '#FFFFFF' : palette[ch];
      if (!colour) continue;
      ctx.fillStyle = colour;
      ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  }
  // A refined grid has two pixels per art pixel; one art pixel is one board pixel.
  return { canvas: c, w: w / 2, h: h / 2 };
}

/** A character as a small image for the UI (cards, buttons). Cached per character and facing. */
const iconCache = new Map<string, string>();
export function characterIconUrl(ch: Character, flip = false): string {
  const key = `${ch.name}:${flip ? 1 : 0}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const url = bakeGrid(ch.frames[0]!, ch.palette, flip, false).canvas.toDataURL();
  iconCache.set(key, url);
  return url;
}

export class SiegeRenderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private sprites = new Map<string, Baked>();

  constructor(private canvas: HTMLCanvasElement) {
    canvas.width = BOARD_W * RES;
    canvas.height = BOARD_H * RES;
    this.ctx = canvas.getContext('2d')!;
  }

  private sprite(ch: Character, frame: number, flip: boolean, white = false): Baked {
    const key = `${ch.name}:${frame}:${flip ? 1 : 0}:${white ? 1 : 0}`;
    let s = this.sprites.get(key);
    if (!s) {
      s = bakeGrid(ch.frames[frame % ch.frames.length]!, ch.palette, flip, white);
      this.sprites.set(key, s);
    }
    return s;
  }

  /** Draw a sprite with its feet at (x, y) in board pixels. */
  private blit(s: Baked, x: number, y: number, scale: number, alpha = 1) {
    const ctx = this.ctx;
    const w = s.w * scale;
    const h = s.h * scale;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    // The context is already scaled by RES; snap to whole canvas pixels so pixel art stays crisp.
    const snap = (v: number) => Math.round(v * RES) / RES;
    ctx.drawImage(s.canvas, snap(x - w / 2), snap(y - h), snap(w), snap(h));
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  draw(state: MatchState, alpha: number, overlay: Overlay) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (!this.bg) this.bg = this.bakeBackground();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(RES, 0, 0, RES, 0, 0);

    this.drawPlots(state, overlay);
    this.drawCastleBars(state);

    // Buildings and units sorted by their feet, so lower things are drawn in front.
    const things: (Unit | Building)[] = [...state.buildings, ...state.units];
    things.sort((a, b) => a.y - b.y);
    for (const t of things) {
      if (t.type === 'building') this.drawBuilding(state, t);
      else this.drawUnit(state, t, alpha);
    }

    for (const f of state.fx) this.drawFx(f);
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
    if (overlay.hoverCell >= 0 && (overlay.build || state.buildings.some((b) => b.owner === overlay.human && b.cell === overlay.hoverCell))) {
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
    const ch = side.buildings[b.kind].character;
    const half = BUILDING_SIZE / 2;
    const flash = state.time - b.hurtAt < 0.08;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + half - 1, half, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (b.kind === 'tower') {
      const flip = team === 1;
      this.blit(this.sprite(ch, 0, flip, flash), b.x, b.y + half, 1.5);
    } else {
      // A toy crate or a mouse mound, with the unit it sends painted on the front.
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
        ctx.ellipse(b.x - 7, b.y + half - 4, 5, 6, 0, Math.PI, 0);
        ctx.fill();
      }
      const flip = team === 1;
      this.blit(this.sprite(ch, 0, flip), b.x + (team === 0 ? 0 : 4), b.y + half - 2, 0.8);
      // Next unit: a thin bar under the building.
      const train = BUILDING_STATS[b.kind].trainTime ?? 1;
      const pct = 1 - Math.max(0, b.trainLeft) / train;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(b.x - half + 3, b.y + half + 2, BUILDING_SIZE - 6, 2);
      ctx.fillStyle = side.colour;
      ctx.fillRect(b.x - half + 3, b.y + half + 2, (BUILDING_SIZE - 6) * pct, 2);
    }
    // Level pips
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
    const x = u.px + (u.x - u.px) * alpha;
    const y = u.py + (u.y - u.py) * alpha;
    const side = SIDES[u.team];
    const ch = side.buildings[u.kind].character;
    const scale = UNIT_SCALE[u.kind];
    const step = u.moving ? Math.floor(state.time * 6 + u.id) % 2 : 0;
    const frame = ch.frames.length > 1 ? step : 0;
    const bob = ch.frames.length === 1 && step ? 1 : 0;
    const flash = state.time - u.hurtAt < 0.08;
    const feet = y + u.radius * 0.6;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, feet, u.radius, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const s = this.sprite(ch, frame, u.facing < 0, flash);
    this.blit(s, x, feet - bob, scale);

    if (u.rushUntil > state.time) {
      ctx.fillStyle = '#FDE047';
      const back = -u.facing * (u.radius + 3);
      for (let i = 0; i < 3; i++) ctx.fillRect(x + back - (u.facing > 0 ? 4 : 0), feet - 4 - i * 4, 4, 1);
    }
    const top = feet - s.h * scale - 3;
    if (u.hp < u.maxHp) this.hpBar(x, top, 14, u.hp / u.maxHp, side.colour);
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

  private drawFx(f: Fx) {
    const ctx = this.ctx;
    const t = 1 - f.ttl / f.life;
    switch (f.kind) {
      case 'shot': {
        const x = f.x + (f.x2 - f.x) * t;
        const y = f.y + (f.y2 - f.y) * t - Math.sin(t * Math.PI) * 6;
        ctx.fillStyle = INK;
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.fillStyle = SHOT_COLOUR[f.team];
        ctx.fillRect(x - 1, y - 1, 2, 2);
        break;
      }
      case 'swing': {
        ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - t)})`;
        ctx.fillRect(f.x - 3, f.y - 1, 6, 2);
        ctx.fillRect(f.x - 1, f.y - 3, 2, 6);
        break;
      }
      case 'death': {
        ctx.strokeStyle = `rgba(230,220,210,${0.6 * (1 - t)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4 + t * 10, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'rubble': {
        ctx.fillStyle = `rgba(160,120,80,${1 - t})`;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.fillRect(f.x + Math.cos(a) * t * 22, f.y + Math.sin(a) * t * 14, 4, 4);
        }
        break;
      }
      case 'spell': {
        ctx.strokeStyle = SPELL_COLOUR[f.spell];
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius * (0.4 + 0.6 * t), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = SPELL_COLOUR[f.spell];
        ctx.globalAlpha = 0.18 * (1 - t);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
    }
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
      const ch = SIDES[team].buildings[overlay.build].character;
      const o = plotOrigin(overlay.human);
      const cx = o.x + (overlay.hoverCell % PLOT_COLS) * PLOT_CELL + PLOT_CELL / 2;
      const cy = o.y + Math.floor(overlay.hoverCell / PLOT_COLS) * PLOT_CELL + PLOT_CELL / 2;
      this.blit(this.sprite(ch, 0, team === 1), cx, cy + BUILDING_SIZE / 2, overlay.build === 'tower' ? 1.5 : 1, 0.55);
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
