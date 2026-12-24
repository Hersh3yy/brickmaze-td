/**
 * Bakes the house characters into sprites, once per character, team, facing and walk step.
 * The pictures are the eight facings rendered in Blender (turns.ts); a character without
 * them falls back to its flat art, then to BrickMaze TD's voxel baker. After baking, drawing
 * a unit is one drawImage, so this stays smooth on old computers.
 */
import { HOUSE_MATERIALS, type Character } from '~/lore/house';
import { bakeArt, type SpriteArt } from '~/game/worlds/art';
import { bakeTurn, type TurnArt, type WalkStep } from '~/game/worlds/turns';
import { TURNS as DASH_TURNS } from '~/games/dash/turns';
import { ART } from '~/lore/art';
import { bakeVoxelSprite, sculptModel, tonesFrom, type MaterialMap, type VoxelModel } from '~/game/worlds/voxel';
import type { TeamId } from './rules';
import { TURNS } from './turns';

/** Voxels per design unit. One canvas pixel per voxel; the board draws at 2 canvas pixels per board pixel. */
export const MODEL_DETAIL = 3.8;
/** Facings baked per model: every 45 degrees. */
export const MODEL_DIRS = 8;

export interface ModelSprite {
  canvas: HTMLCanvasElement;
  /** Ground point inside the canvas, in canvas pixels. */
  groundX: number;
  groundY: number;
  /** Model height above the ground point, in canvas pixels. */
  height: number;
}

const OUTLINE: [number, number, number] = [20, 18, 22];
/** Generated art is baked this share of its voxel model's height (models leave headroom). */
const ART_FIT = 0.9;

/** Paint colour ('C') per team: toy blue and mouse rust. */
const TEAM_PAINT: Record<TeamId, MaterialMap> = {
  0: { ...HOUSE_MATERIALS, C: tonesFrom('#C4E3FA', '#5FB0E8', '#2F6FA0') },
  1: { ...HOUSE_MATERIALS, C: tonesFrom('#F7CDB6', '#E8875F', '#9E4E2C') },
};

const models = new Map<string, VoxelModel>();
const sprites = new Map<string, ModelSprite>();

/** The rendered facings of each art, by the art itself. */
const turnsOf = new Map<SpriteArt, TurnArt>(Object.entries(ART).flatMap(([id, art]) => (TURNS[id] ? [[art, TURNS[id]]] : [])));

export function dirOf(angle: number): number {
  const step = (Math.PI * 2) / MODEL_DIRS;
  return ((Math.round(angle / step) % MODEL_DIRS) + MODEL_DIRS) % MODEL_DIRS;
}

export function modelSprite(ch: Character, team: TeamId, dir: number, step: WalkStep = 0): ModelSprite {
  const key = `${ch.name}:${team}:${dir}:${step}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const turns = ch.art && turnsOf.get(ch.art);
  if (turns) {
    const turned = bakeTurn(turns, dir, step);
    sprites.set(key, turned);
    return turned;
  }
  // The flat art and the voxel models only have two walk frames.
  const frame = (step % 2) as 0 | 1;
  const build = ch.model;
  const detail = MODEL_DETAIL * (build.scale ?? 1);
  if (ch.art) {
    // Generated art faces left or right only, and bobs for its second walk frame.
    const mirror = Math.cos((dir * Math.PI * 2) / MODEL_DIRS) < -0.01;
    const artKey = `${ch.name}:art:${mirror}:${frame}`;
    let art = sprites.get(artKey);
    if (!art) {
      art = bakeArt(ch.art, build.size[2] * detail * ART_FIT, { mirror, bob: frame === 1 });
      sprites.set(artKey, art);
    }
    sprites.set(key, art);
    return art;
  }
  const modelKey = `${ch.name}:${frame}`;
  let model = models.get(modelKey);
  if (!model) {
    model = sculptModel(build, detail, frame);
    models.set(modelKey, model);
  }
  const [w, d, h] = build.size;
  const reach = Math.max(w, d) * detail;
  const size = Math.ceil(Math.max(reach + 4, h * detail + reach * 0.5 + 6));
  const groundY = Math.floor(size - reach * 0.25 - 3);
  const canvas = bakeVoxelSprite(model, (dir * Math.PI * 2) / MODEL_DIRS, TEAM_PAINT[team], {
    size,
    ground: groundY / size,
    outline: OUTLINE,
  });
  const sprite = { canvas, groundX: size / 2, groundY, height: h * detail };
  sprites.set(key, sprite);
  return sprite;
}

/** The same sprite as a flat white silhouette, for the hit flash. */
export function whiteOf(sprite: ModelSprite): HTMLCanvasElement {
  let white = whiteCache.get(sprite.canvas);
  if (!white) {
    white = document.createElement('canvas');
    white.width = sprite.canvas.width;
    white.height = sprite.canvas.height;
    const ctx = white.getContext('2d')!;
    ctx.drawImage(sprite.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, white.width, white.height);
    whiteCache.set(sprite.canvas, white);
  }
  return white;
}
const whiteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** A character as a small image for the UI, facing down and right where it has that facing. */
export function modelIconUrl(ch: Character, team: TeamId): string {
  const turns = ch.art && turnsOf.get(ch.art);
  if (turns || !ch.art) return modelSprite(ch, team, 1).canvas.toDataURL();
  // The Ball Corporal only rides in Ball Dash, which has him in one piece for the menus.
  if (ch.art === ART.ballCorporal) return bakeTurn(DASH_TURNS.ballCorporal!, 0).canvas.toDataURL();
  const { size, scale = 1 } = ch.model;
  return bakeArt(ch.art, size[2] * MODEL_DETAIL * scale * ART_FIT).canvas.toDataURL();
}

/**
 * Bake a list of sprites a few at a time between frames, so the first fight does not
 * stutter. Resolves when all are baked.
 */
export function warmUp(jobs: { ch: Character; team: TeamId; steps: WalkStep[] }[]): Promise<void> {
  const queue: (() => void)[] = [];
  for (const j of jobs) for (let d = 0; d < MODEL_DIRS; d++) for (const s of j.steps) queue.push(() => modelSprite(j.ch, j.team, d, s));
  return new Promise((resolve) => {
    const work = () => {
      const until = performance.now() + 8;
      while (queue.length && performance.now() < until) queue.shift()!();
      if (queue.length) setTimeout(work, 0);
      else resolve();
    };
    setTimeout(work, 0);
  });
}
