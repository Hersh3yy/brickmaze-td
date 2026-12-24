import type { ArtSprite } from './art';
import type { PaletteMap, SpriteGrid } from './types';

export interface Facing {
  /** The ground point in grid cells. */
  x: number;
  y: number;
  grid: SpriteGrid;
}

/**
 * A character rendered from its Blender model (scripts/sprites/game-turns.mjs): a pixel grid
 * per facing, already at the size one game draws it. Unlike the flat art it really turns.
 */
export interface TurnArt {
  /** Canvas pixels drawn per grid cell. */
  block: number;
  /** Rows of the first facing, the character's height. */
  rows: number;
  palette: PaletteMap;
  /** Clockwise from facing right; standing, and the first step of the walk. */
  facings: Facing[];
  /** The other steps of the walk, each with every facing. */
  walk?: Facing[][];
}

/** A step of the walk: one leg forward, passing, the other leg forward, passing. */
export type WalkStep = 0 | 1 | 2 | 3;
export const WALK_STEPS: WalkStep[] = [0, 1, 2, 3];
/** The step a walk is at after `taken` steps. */
export const walkStep = (taken: number) => (Math.floor(taken) & 3) as WalkStep;

const PAD = 2;

/** One facing on its own canvas. Something without a walk (a truck) bobs one cell instead. */
export function bakeTurn(turns: TurnArt, facing: number, step: WalkStep = 0): ArtSprite {
  const { block, palette } = turns;
  const bob = !turns.walk && step % 2 === 1;
  const { x: groundX, y: groundY, grid } = ((step && turns.walk?.[step - 1]) || turns.facings)[facing]!;
  const canvas = document.createElement('canvas');
  canvas.width = grid[0]!.length * block + PAD * 2;
  canvas.height = (grid.length + 1) * block + PAD * 2;
  const ctx = canvas.getContext('2d');
  const top = PAD + (bob ? 0 : block);
  if (ctx) {
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const colour = palette[row[x]!];
        if (!colour) continue;
        ctx.fillStyle = colour;
        ctx.fillRect(PAD + x * block, top + y * block, block, block);
      }
    });
  }
  return { canvas, groundX: PAD + groundX * block, groundY: PAD + (groundY + 1) * block, height: turns.rows * block };
}
