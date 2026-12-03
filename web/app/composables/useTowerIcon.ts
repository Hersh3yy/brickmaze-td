import type { TowerType } from '~/game/domain/types';
import { spriteAtlas } from '~/game/engine/spriteAtlas';

// Tower icons are the World's own turret sprites (plain kinetic paint), one data URL per
// World and tower, shared by the shop cards and the on-board menu.
const iconUrls = new Map<string, string>();

/** A sprite cut down to what is drawn in it and centred in a square, so icons fill their box. */
function trimmed(sprite: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const { width: w, height: h } = sprite;
  const alpha = ctx.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!alpha[(y * w + x) * 4 + 3]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return sprite;
  const side = Math.max(x1 - x0 + 1, y1 - y0 + 1) + 2;
  const out = document.createElement('canvas');
  out.width = side;
  out.height = side;
  out
    .getContext('2d')
    ?.drawImage(sprite, x0, y0, x1 - x0 + 1, y1 - y0 + 1, Math.floor((side - (x1 - x0 + 1)) / 2), Math.floor((side - (y1 - y0 + 1)) / 2), x1 - x0 + 1, y1 - y0 + 1);
  return out;
}

/** A data URL of the active World's sprite for a tower type. */
export function towerIconUrl(worldId: string, type: TowerType): string {
  const key = `${worldId}:${type}`;
  let url = iconUrls.get(key);
  if (!url) {
    url = trimmed(spriteAtlas.getTurret(type, 'kinetic')).toDataURL();
    iconUrls.set(key, url);
  }
  return url;
}

/** Five-step rating of a value against the best of its kind, at least 1. */
export function fivePips(value: number, best: number): number {
  return Math.max(1, Math.min(5, Math.round((value / best) * 5)));
}
