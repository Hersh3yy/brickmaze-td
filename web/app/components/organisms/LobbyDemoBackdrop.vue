<script setup lang="ts">
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '~/game/domain/constants';
import { computeMazePath, createInitialGrid, walkRouteFor } from '~/game/domain/pathfinding';
import { beginWave, createSimState, stepSimulation } from '~/game/domain/simulation';
import type { SimWorld } from '~/game/domain/simulation';
import type { BoardThemeId, BrickColor, GridCell, Tower, TowerLevel, TowerType } from '~/game/domain/types';
import { renderArenaFrame, resetRenderFx } from '~/game/engine/pixelRenderer';
import type { RenderFrameInput } from '~/game/engine/pixelRenderer';

/**
 * A match that plays itself behind the start screen: a small fixed maze, a few towers,
 * and waves on a loop, drawn by the real renderer and blurred with CSS so it reads as
 * atmosphere, not as something to study. Nothing here is saved or counted.
 */
const props = defineProps<{ themeId: BoardThemeId }>();

const canvasRef = ref<HTMLCanvasElement | null>(null);

/** A wall along the middle row with two gaps, so every leg of the route has to bend. */
const WALL_ROW = 8;
const WALL_GAPS = new Set([2, 13, 14, 25]);
const DEMO_TOWERS: { x: number; y: number; color: BrickColor; type: TowerType; level: TowerLevel }[] = [
  { x: 3, y: WALL_ROW, color: 'green', type: 'pulse', level: 2 },
  { x: 8, y: WALL_ROW, color: 'yellow', type: 'repeater', level: 3 },
  { x: 12, y: WALL_ROW, color: 'red', type: 'cannon', level: 3 },
  { x: 15, y: WALL_ROW, color: 'purple', type: 'sniper', level: 4 },
  { x: 19, y: WALL_ROW, color: 'yellow', type: 'harpoon', level: 3 },
  { x: 24, y: WALL_ROW, color: 'red', type: 'repeater', level: 3 },
  { x: 13, y: 12, color: 'green', type: 'repeater', level: 2 },
  { x: 14, y: 5, color: 'yellow', type: 'cannon', level: 2 },
];
/** Waves shown in turn: mice, a swarm, paper planes, then a rat. */
const DEMO_WAVES = [1, 2, 7, 5];

function buildDemoGrid(): GridCell[][] {
  const grid = createInitialGrid('crossroad');
  for (let x = 1; x < grid[0]!.length - 1; x++) {
    if (WALL_GAPS.has(x) || grid[WALL_ROW]![x]!.kind !== 'OPEN') continue;
    grid[WALL_ROW]![x] = { x, y: WALL_ROW, kind: 'GRAY_WALL' };
  }
  for (const t of DEMO_TOWERS) grid[t.y]![t.x] = { x: t.x, y: t.y, kind: 'ACTIVE_BRICK', color: t.color };
  return grid;
}

let rafId = 0;

onMounted(() => {
  const canvas = canvasRef.value;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;

  let grid = buildDemoGrid();
  let path = computeMazePath(grid, 'crossroad');
  if (!path.valid) {
    // Should the map ever change under this maze, fall back to the bare board.
    grid = createInitialGrid('crossroad');
    path = computeMazePath(grid, 'crossroad');
  }
  const towers: Tower[] = path.valid
    ? DEMO_TOWERS.filter((t) => grid[t.y]![t.x]!.kind === 'ACTIVE_BRICK').map((t, i) => ({
        id: `demo-${i}`,
        type: t.type,
        level: t.level,
        x: t.x,
        y: t.y,
        targeting: 'first',
        angle: 0,
        cooldown: 0,
        recoil: 0,
        muzzleFlash: 0,
        totalDamage: 0,
        kills: 0,
        investedGold: 0,
      }))
    : [];

  const sim = createSimState(path.length);
  let waveSlot = 0;
  const world: SimWorld = {
    grid,
    phase: 'COMBAT',
    wave: DEMO_WAVES[0]!,
    difficulty: 'standard',
    endlessMode: true,
    lives: 9999,
    gold: 0,
    towers,
    path: path.path,
    speed: 1,
  };
  beginWave(sim, world.wave, world.difficulty);
  let pauseLeft = 0;
  const events = {
    waveCleared: () => {
      world.phase = 'BUILD_MANAGE';
      pauseLeft = 1.5;
    },
  };

  const frame: RenderFrameInput = {
    grid,
    themeId: props.themeId,
    phase: 'COMBAT',
    path: walkRouteFor(grid, path.path),
    previewPath: null,
    previewValid: true,
    hoverCoord: null,
    nextDraftColor: null,
    placedTurnCoords: [],
    synergyLinks: [],
    towers,
    selectedCoord: null,
    relocatingTowerId: null,
    placingTowerType: null,
    creeps: sim.creeps,
    projectiles: sim.projectiles,
    beams: sim.beams,
    impactRings: sim.impactRings,
    particles: sim.particles,
    floatingTexts: sim.floatingTexts,
    camera: { zoom: 1, panX: 0, panY: 0 },
    nowSec: 0,
  };

  function advance(dt: number, nowMs: number) {
    if (world.phase !== 'COMBAT') {
      pauseLeft -= dt;
      if (pauseLeft <= 0) {
        waveSlot = (waveSlot + 1) % DEMO_WAVES.length;
        world.wave = DEMO_WAVES[waveSlot]!;
        world.lives = 9999;
        world.phase = 'COMBAT';
        beginWave(sim, world.wave, world.difficulty);
      }
    }
    stepSimulation(sim, world, dt, nowMs, events);
  }

  function draw(nowSec: number) {
    frame.themeId = props.themeId;
    frame.nowSec = nowSec;
    renderArenaFrame(ctx!, frame);
  }

  // Reduced motion: one still picture of the fight, no loop.
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < 300; i++) advance(1 / 30, i * 33);
    draw(10);
    return;
  }

  // Simulate and draw at about 30 frames a second: it sits blurred behind the menu, so
  // more would only cost battery.
  let last = 0;
  const tick = (ts: number) => {
    rafId = requestAnimationFrame(tick);
    if (ts - last < 30) return;
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 30;
    last = ts;
    advance(dt, ts);
    draw(ts / 1000);
  };
  rafId = requestAnimationFrame(tick);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  // The renderer remembers creeps between frames; the match must not inherit this demo's.
  resetRenderFx();
});
</script>

<template>
  <div aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-hidden">
    <canvas
      ref="canvasRef"
      :width="CANVAS_WIDTH"
      :height="CANVAS_HEIGHT"
      class="pixel-canvas absolute inset-0 w-full h-full object-cover scale-110 blur-[4px] brightness-[0.95]"
    />
    <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(14,18,24,0.62)_0%,rgba(14,18,24,0.5)_55%,rgba(14,18,24,0.82)_100%)]" />
  </div>
</template>
