/**
 * Bakes the house characters into sprites for Button Run, once per character, facing and
 * walk step. The pictures are renders of their Blender models (turns.ts); a character
 * without them falls back to BrickMaze TD's voxel baker. After baking, drawing a sprite is
 * one drawImage. The car has more facings than the mice, so steering looks smooth.
 */
import { HOUSE_MATERIALS, type Character } from '~/lore/house';
import { bakeVoxelSprite, sculptModel, tonesFrom, type MaterialMap, type VoxelModel } from '~/game/worlds/voxel';
import { bakeTurn, type TurnArt, type WalkStep } from '~/game/worlds/turns';
import { CAST } from './theme';
import { TURNS } from './turns';

/** Voxels per design unit. One canvas pixel per voxel; the board draws at 2 canvas pixels per board pixel. */
export const MODEL_DETAIL = 3.8;

export interface ModelSprite {
  canvas: HTMLCanvasElement;
  /** Ground point inside the canvas, in canvas pixels. */
  groundX: number;
  groundY: number;
  /** Model height above the ground point, in canvas pixels. */
  height: number;
}

const OUTLINE: [number, number, number] = [20, 18, 22];

/** The paint colour ('C') is toy blue here, as on the toys' side in Hallway Siege. */
const MATERIALS: MaterialMap = { ...HOUSE_MATERIALS, C: tonesFrom('#C4E3FA', '#5FB0E8', '#2F6FA0') };

/** The renders of each member of the cast. */
const turnsOf = new Map<Character, TurnArt | undefined>([
  [CAST.car, TURNS.pullbackRacer],
  [CAST.mouse, TURNS.scamp],
  [CAST.top, TURNS.hummingTop],
]);

const models = new Map<string, VoxelModel>();
const sprites = new Map<string, ModelSprite>();

/** Which of `dirs` baked facings is nearest to an angle. */
export function dirOf(angle: number, dirs: number): number {
  const step = (Math.PI * 2) / dirs;
  return ((Math.round(angle / step) % dirs) + dirs) % dirs;
}

export function modelSprite(ch: Character, dirs: number, dir: number, step: WalkStep = 0): ModelSprite {
  const key = `${ch.name}:${dirs}:${dir}:${step}`;
  const hit = sprites.get(key);
  if (hit) return hit;
  const turns = turnsOf.get(ch);
  if (turns) {
    const count = turns.facings.length;
    const turned = bakeTurn(turns, Math.round((dir * count) / dirs) % count, step);
    sprites.set(key, turned);
    return turned;
  }
  // The voxel models only have two walk frames.
  const frame = (step % 2) as 0 | 1;
  const build = ch.model;
  const detail = MODEL_DETAIL * (build.scale ?? 1);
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
  const canvas = bakeVoxelSprite(model, (dir * Math.PI * 2) / dirs, MATERIALS, { size, ground: groundY / size, outline: OUTLINE });
  const sprite = { canvas, groundX: size / 2, groundY, height: h * detail };
  sprites.set(key, sprite);
  return sprite;
}

/** A model as a small image for the UI, facing down and to the right. */
export function modelIconUrl(ch: Character): string {
  return modelSprite(ch, 8, 1).canvas.toDataURL();
}

/**
 * Bake a list of sprites a few at a time between frames, so the first seconds of a run do
 * not stutter. Resolves when all are baked.
 */
export function warmUp(jobs: { ch: Character; dirs: number; steps: WalkStep[] }[]): Promise<void> {
  const queue: (() => void)[] = [];
  for (const j of jobs) for (let d = 0; d < j.dirs; d++) for (const s of j.steps) queue.push(() => modelSprite(j.ch, j.dirs, d, s));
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
