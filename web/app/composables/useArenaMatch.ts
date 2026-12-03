// Match controller: owns the state of one run, drives the simulation every frame
// and exposes the player actions. This is the Vue counterpart of the React
// ArenaMatchPage; the combat maths itself lives in game/domain/simulation.ts.
//
// Performance note: grid, towers and the sim arrays are deliberately NOT deeply
// reactive (shallowRef / plain objects). The simulation mutates creeps and towers
// 60 times a second, and deep reactivity there would cost a proxy hit per field.
// State changes the UI must see replace the whole array instead.

import {
  BASE_STARTING_GOLD,
  BRICKS_PER_TURN,
  BRICK_COLOR_LIST,
  CLEAR_GRAY_BRICK_COST,
  DIFFICULTY_DEFS,
  ELITE_LEVEL,
  MAX_TOWER_LEVEL,
  TOWER_DEFS,
  TOWER_LIST,
  getProfilePerks,
  getWaveDefinition,
} from '~/game/domain/constants';
import { soundEngine } from '~/game/domain/audio';
import {
  computeMazePath,
  createInitialGrid,
  isBrickCell,
  routeLength,
  walkRouteFor,
} from '~/game/domain/pathfinding';
import {
  beginWave,
  canBecomeElite,
  createSimState,
  eliteCount,
  defaultTargetingFor,
  nextUid,
  reserveUids,
  tileAppliesDebuff,
  resetSimState,
  stepSimulation,
} from '~/game/domain/simulation';
import type { SimEvents, SimWorld } from '~/game/domain/simulation';
import {
  computeBoardSynergyLinks,
  findFusionOptionsForBrick,
  getCellColors,
} from '~/game/domain/synergy';
import { waveTitle } from '~/game/worlds';
import { RUN_PHASES, runRecord, type BrickmazeRun, type RunPhase } from '~/game/services/saves';
import { createAutosaver } from '~/storage/autosave';
import type {
  BrickColor,
  Coord,
  DifficultyId,
  GamePhase,
  GridCell,
  MapLayoutId,
  MatchSummary,
  PlacedTurnEntry,
  PlayerProfile,
  TargetingMode,
  Tower,
  TowerLevel,
  TowerType,
  TurnFusionOption,
} from '~/game/domain/types';
import type { RenderFrameInput } from '~/game/engine/pixelRenderer';

export interface ArenaMatchOptions {
  profile: Ref<PlayerProfile>;
  mapLayout: MapLayoutId;
  difficulty: DifficultyId;
  recordMatchEnd: (result: {
    won: boolean;
    difficulty: DifficultyId;
    wavesCleared: number;
    longestPath: number;
    synergiesCount: number;
    creepsDefeated: number;
  }) => Promise<MatchSummary>;
  /** A saved run to pick up where the player left off (see game/services/saves.ts). */
  resume?: BrickmazeRun | null;
}

export type HoverTone = 'neutral' | 'good' | 'info' | 'bad';

/** A tile's on-screen box in px, relative to the board wrapper, plus the wrapper's size. */
export interface TileRect {
  x: number;
  y: number;
  size: number;
  boxW: number;
  boxH: number;
  /** Free px under the board inside the stage (large on portrait phones). */
  spaceBelow: number;
}

/**
 * The small menu drawn on the board next to the selected tile.
 * - draft: one of this turn's 4 bricks, during the pick step: keep it or fuse into it.
 * - build: an empty brick or gray wall outside the draft: mount a weapon, or remove the wall.
 * - tower: a mounted weapon: upgrade, move, sell, targeting.
 */
export type TileMenu =
  | {
      kind: 'draft';
      coord: Coord;
      keepColor: BrickColor;
      fusions: { option: TurnFusionOption; partner: Coord }[];
    }
  | { kind: 'build'; coord: Coord; isGray: boolean }
  | {
      kind: 'tower';
      coord: Coord;
      tower: Tower;
      /** Colours of the brick under the tower (empty for a gray wall). */
      ammoColors: BrickColor[];
      upgradeCost: number | null;
      nextIsElite: boolean;
      eliteBlocked: boolean;
      sellValue: number;
      canMove: boolean;
      showFresh: boolean;
    };

/** Shown for a few seconds after a wave ends. */
export interface WaveReport {
  wave: number;
  livesLost: number;
  bonusGold: number;
  /** Bumps on every report so the toast restarts even for equal content. */
  id: number;
}

/** Keys that pick a fusion in the keep/fuse menu, in menu order. */
export const FUSION_KEYS = ['q', 'w', 'e'] as const;

function rollFourBricks(): BrickColor[] {
  const hand: BrickColor[] = [];
  for (let i = 0; i < BRICKS_PER_TURN; i++) {
    hand.push(BRICK_COLOR_LIST[Math.floor(Math.random() * BRICK_COLOR_LIST.length)]!);
  }
  return hand;
}

function cloneGrid(grid: GridCell[][]): GridCell[][] {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

export function useArenaMatch(opts: ArenaMatchOptions) {
  const { profile, mapLayout, difficulty } = opts;
  const diffDef = DIFFICULTY_DEFS[difficulty];
  const perks = computed(() => getProfilePerks(profile.value.level));

  const grid = shallowRef<GridCell[][]>(createInitialGrid(mapLayout));
  const phase = ref<GamePhase>('BUILD_PLACE');
  const wave = ref(1);
  const endlessMode = ref(false);
  const lives = ref(diffDef.startingLives);
  const gold = ref(BASE_STARTING_GOLD + perks.value.bonusStartGold);
  const rerollsRemaining = ref(2 + perks.value.bonusRerolls);
  const draftQueue = shallowRef<BrickColor[]>(rollFourBricks());
  const placedTurnCoords = shallowRef<PlacedTurnEntry[]>([]);
  /** In BUILD_PICK: the draft brick the player is looking at (index into placedTurnCoords). */
  const pickIndex = ref<number | null>(null);
  const towers = shallowRef<Tower[]>([]);
  const selectedCoord = shallowRef<Coord | null>(null);
  const mobileInspectorOpen = ref(false);
  const placingTowerType = ref<TowerType | null>(null);
  const relocatingTowerId = ref<string | null>(null);
  const speed = ref<1 | 2 | 3>(1);
  const muted = ref(soundEngine.isMuted());
  const hoverCoord = shallowRef<Coord | null>(null);
  const creepsRemainingUi = ref(0);
  const waveTotalCreepsUi = ref(0);
  const outcomeSummary = shallowRef<MatchSummary | null>(null);
  /** Tower whose Sell button was pressed once; a second press sells it. */
  const sellArmedId = ref<string | null>(null);
  const waveReport = shallowRef<WaveReport | null>(null);
  const shortcutsOpen = ref(false);
  /** Plain number, never reactive: lives when the current wave was sent. */
  let waveStartLives = 0;

  const pathResult = computed(() => computeMazePath(grid.value, mapLayout));
  /** How far creeps really walk, in tiles (they cut straight across open floor). */
  const walkedLength = computed(() => routeLength(walkRouteFor(grid.value, pathResult.value.path)));
  const synergyLinks = computed(() => computeBoardSynergyLinks(grid.value));
  /** Fusions that would keep the currently selected draft brick as the Master brick. */
  const fusionOptions = computed(() =>
    phase.value === 'BUILD_PICK' && pickIndex.value !== null
      ? findFusionOptionsForBrick(grid.value, placedTurnCoords.value, pickIndex.value)
      : []
  );

  const hoverPreview = computed<{
    valid: boolean;
    path: Coord[] | null;
    statusText: string | null;
    tone: HoverTone;
  }>(() => {
    const hover = hoverCoord.value;
    if (phase.value !== 'BUILD_PLACE' || !hover) {
      return { valid: true, path: null, statusText: null, tone: 'neutral' };
    }

    const cell = grid.value[hover.y]?.[hover.x];
    if (!cell) return { valid: false, path: null, statusText: null, tone: 'neutral' };

    const occupied = towers.value.some((t) => t.x === hover.x && t.y === hover.y);

    if (cell.kind === 'GRAY_WALL' && !occupied) {
      return { valid: true, path: null, statusText: 'Replant Gray Wall (Free)', tone: 'info' };
    }

    if (cell.kind !== 'OPEN') {
      return { valid: false, path: null, statusText: null, tone: 'neutral' };
    }

    const res = computeMazePath(grid.value, mapLayout, hover);
    if (!res.valid) {
      return {
        valid: false,
        path: null,
        statusText: `Blocked: ${res.blockedSegment ?? 'Path'}`,
        tone: 'bad',
      };
    }

    // Shown, and measured, as the route creeps would really walk: straight lines from
    // corner to corner.
    const route = walkRouteFor(grid.value, res.path, hover);
    const delta = Math.round((routeLength(route) - walkedLength.value) * 10) / 10;
    return {
      valid: true,
      path: route,
      statusText: delta > 0 ? `+${delta} path tiles` : 'Path unchanged',
      tone: delta > 0 ? 'good' : 'neutral',
    };
  });

  const selectedCell = computed(() => {
    const c = selectedCoord.value;
    return c ? grid.value[c.y]?.[c.x] ?? null : null;
  });
  const selectedTower = computed(() => {
    const c = selectedCoord.value;
    return c ? towers.value.find((t) => t.x === c.x && t.y === c.y) ?? null : null;
  });
  /** How many towers are Elite (capped at MAX_ELITE_TOWERS). */
  const eliteTowerCount = computed(() => eliteCount(towers.value));

  const tileMenu = computed<TileMenu | null>(() => {
    const coord = selectedCoord.value;
    if (!coord) return null;
    const cell = grid.value[coord.y]?.[coord.x];
    if (!cell) return null;

    if (phase.value === 'BUILD_PICK') {
      const index = pickIndex.value;
      const entry = index === null ? undefined : placedTurnCoords.value[index];
      if (!entry || !cell.color || entry.x !== coord.x || entry.y !== coord.y) return null;
      return {
        kind: 'draft',
        coord,
        keepColor: cell.color,
        fusions: fusionOptions.value.map((option) => {
          const p = placedTurnCoords.value[option.indices[1]]!;
          return { option, partner: { x: p.x, y: p.y } };
        }),
      };
    }

    if (phase.value !== 'BUILD_MANAGE' && phase.value !== 'COMBAT') return null;
    if (placingTowerType.value || relocatingTowerId.value) return null;
    const tower = selectedTower.value;
    if (tower) {
      const def = TOWER_DEFS[tower.type];
      const nextIsElite = tower.level === ELITE_LEVEL - 1;
      return {
        kind: 'tower',
        coord,
        tower,
        ammoColors: getCellColors(cell),
        upgradeCost:
          tower.level < MAX_TOWER_LEVEL ? def.upgradeCosts[tower.level - 1] ?? null : null,
        nextIsElite,
        eliteBlocked: nextIsElite && !canBecomeElite(tower, towers.value),
        sellValue: Math.round(tower.investedGold * 0.75),
        canMove: phase.value !== 'COMBAT',
        showFresh: tileAppliesDebuff(grid.value, tower.x, tower.y),
      };
    }
    if (!isBrickCell(cell)) return null;
    return { kind: 'build', coord, isGray: cell.kind === 'GRAY_WALL' };
  });

  const bossPreview = computed(() => {
    if (wave.value % 5 !== 0) return null;
    const def = getWaveDefinition(wave.value, difficulty);
    return { name: waveTitle(def), hp: def.hp, count: def.count };
  });

  // --- Simulation + render frame (plain objects, mutated in place every frame) ---

  const sim = createSimState(pathResult.value.length);

  // --- Saved run (Memento): a snapshot at build time, so closing the tab loses nothing.
  // A wave in progress is not saved; the last save is the moment before Send was pressed,
  // so a reload mid-wave replays that wave from the same board. See docs/saves.md.
  let runStartedAt = new Date().toISOString();

  /** A save only fits if it was made on a board of this map's size. */
  function fitsMap(run: BrickmazeRun): boolean {
    const fresh = grid.value;
    return run.map === mapLayout && run.grid.length === fresh.length && run.grid[0]?.length === fresh[0]?.length;
  }

  const resumed = opts.resume && fitsMap(opts.resume) ? opts.resume : null;
  if (resumed) {
    grid.value = resumed.grid;
    phase.value = resumed.phase;
    wave.value = resumed.wave;
    endlessMode.value = resumed.endless;
    lives.value = resumed.lives;
    gold.value = resumed.gold;
    rerollsRemaining.value = resumed.rerolls;
    draftQueue.value = resumed.draft;
    placedTurnCoords.value = resumed.placed;
    towers.value = resumed.towers;
    speed.value = resumed.speed;
    sim.longestPathSeen = Math.max(sim.longestPathSeen, resumed.longestPath);
    sim.totalKills = resumed.kills;
    runStartedAt = resumed.startedAt;
    reserveUids(resumed.towers.map((t) => t.id));
  }

  function snapshotRun(): BrickmazeRun | null {
    if (!(RUN_PHASES as readonly string[]).includes(phase.value) || sim.matchEnded) return null;
    return {
      map: mapLayout,
      difficulty,
      phase: phase.value as RunPhase,
      wave: wave.value,
      endless: endlessMode.value,
      lives: lives.value,
      gold: gold.value,
      rerolls: rerollsRemaining.value,
      grid: grid.value,
      draft: draftQueue.value,
      placed: placedTurnCoords.value,
      // Firing animation state is per-frame; a resumed tower starts calm.
      towers: towers.value.map((t) => ({ ...t, cooldown: 0, recoil: 0, muzzleFlash: 0 })),
      speed: speed.value,
      longestPath: sim.longestPathSeen,
      kills: sim.totalKills,
      startedAt: runStartedAt,
    };
  }

  function persistRun() {
    const run = snapshotRun();
    if (run) runRecord.save(run);
  }

  const autosaver = createAutosaver(persistRun);
  watch(
    [grid, phase, wave, endlessMode, lives, gold, rerollsRemaining, draftQueue, placedTurnCoords, towers, speed],
    () => autosaver.schedule()
  );

  watch(
    pathResult,
    (p) => {
      if (p.length > sim.longestPathSeen) sim.longestPathSeen = p.length;
    },
    { immediate: true }
  );

  const frame: RenderFrameInput = {
    grid: grid.value,
    themeId: profile.value.selectedTheme,
    phase: phase.value,
    path: walkRouteFor(grid.value, pathResult.value.path),
    previewPath: null,
    previewValid: true,
    hoverCoord: null,
    nextDraftColor: draftQueue.value[0] ?? null,
    placedTurnCoords: placedTurnCoords.value,
    synergyLinks: synergyLinks.value,
    towers: towers.value,
    selectedCoord: selectedCoord.value,
    relocatingTowerId: relocatingTowerId.value,
    placingTowerType: placingTowerType.value,
    creeps: sim.creeps,
    projectiles: sim.projectiles,
    beams: sim.beams,
    impactRings: sim.impactRings,
    particles: sim.particles,
    floatingTexts: sim.floatingTexts,
    camera: { zoom: 1, panX: 0, panY: 0 },
    nowSec: 0,
  };

  // Copies UI state into the frame the canvas renderer reads. It runs once per batch
  // of state changes (before the next repaint), not once per animation frame.
  watchEffect(() => {
    frame.grid = grid.value;
    frame.themeId = profile.value.selectedTheme;
    frame.phase = phase.value;
    frame.path = walkRouteFor(grid.value, pathResult.value.path);
    frame.previewPath = hoverPreview.value.path;
    frame.previewValid = hoverPreview.value.valid;
    frame.hoverCoord = hoverCoord.value;
    frame.nextDraftColor =
      phase.value === 'BUILD_PLACE'
        ? draftQueue.value[placedTurnCoords.value.length] ?? null
        : null;
    frame.placedTurnCoords = placedTurnCoords.value;
    frame.synergyLinks = synergyLinks.value;
    frame.towers = towers.value;
    frame.selectedCoord = selectedCoord.value;
    frame.relocatingTowerId = relocatingTowerId.value;
    frame.placingTowerType = placingTowerType.value;
  });

  // --- Analytics (Umami, see utils/track.ts). Plain variables, never reactive. ---
  // One match tells its story as match-start, a wave-end per wave, then match-end or
  // match-quit. Player actions are counted here and sent once, with match-end.
  let matchStartedAt = performance.now();
  let waveStartedAt = 0;
  /** Combat time of the current wave in game seconds (real time x speed multiplier). */
  let waveGameSeconds = 0;
  let quitSent = false;
  const counts = {
    towersBuilt: 0,
    upgrades: 0,
    elitesBuilt: 0,
    sells: 0,
    rerolls: 0,
    fusions: 0,
    relocates: 0,
  };

  function resetAnalytics() {
    matchStartedAt = performance.now();
    waveStartedAt = 0;
    quitSent = false;
    for (const key of Object.keys(counts) as (keyof typeof counts)[]) counts[key] = 0;
  }

  function minutesSince(start: number): number {
    return Math.round((performance.now() - start) / 6000) / 10;
  }

  /** Leaving /play (route change or closing the tab) before the match ended. Sent once. */
  function trackQuit() {
    if (quitSent || sim.matchEnded) return;
    quitSent = true;
    track('match-quit', {
      wave: wave.value,
      phase: phase.value,
      minutes: minutesSince(matchStartedAt),
      speed: speed.value,
    });
  }

  async function finishMatch(won: boolean, wavesCleared: number) {
    if (sim.matchEnded) return;
    sim.matchEnded = true;
    // The run is over: nothing to continue. Endless mode saves a new one from its next turn.
    runRecord.clear();
    track('match-end', {
      won,
      difficulty,
      map: mapLayout,
      wavesCleared,
      kills: sim.totalKills,
      synergies: synergyLinks.value.length,
      longestPath: sim.longestPathSeen,
      minutes: minutesSince(matchStartedAt),
      speed: speed.value,
      ...counts,
    });
    phase.value = won ? 'VICTORY' : 'GAME_OVER';
    if (won) soundEngine.playVictory();
    else soundEngine.playDefeat();

    outcomeSummary.value = await opts.recordMatchEnd({
      won,
      difficulty,
      wavesCleared,
      longestPath: sim.longestPathSeen,
      synergiesCount: synergyLinks.value.length,
      creepsDefeated: sim.totalKills,
    });
  }

  const simEvents: SimEvents = {
    shoot: (pitch) => soundEngine.playShoot(pitch),
    lifeLost: () => soundEngine.playLifeLost(),
    defeat: (wavesCleared) => {
      void finishMatch(false, wavesCleared);
    },
    waveCleared: (clearedWave, clearBonus, final) => {
      creepsRemainingUi.value = 0;
      showWaveReport(clearedWave, clearBonus);
      // The sim writes lives and gold (clear bonus included) to `world`; the refs catch up after the step.
      track('wave-end', {
        wave: clearedWave,
        difficulty,
        livesLeft: world.lives,
        livesLost: Math.max(0, waveStartLives - world.lives),
        gold: world.gold,
        pathLength: pathResult.value.length,
        towers: towers.value.length,
        elites: eliteTowerCount.value,
        synergies: synergyLinks.value.length,
        // seconds = wall clock; gameSeconds = what the wave took at 1x. Their ratio is the
        // average multiplier, `speed` is the multiplier at the end of the wave.
        seconds: Math.round((performance.now() - waveStartedAt) / 1000),
        gameSeconds: Math.round(waveGameSeconds),
        speed: speed.value,
        endless: endlessMode.value,
      });
      if (final) {
        void finishMatch(true, clearedWave);
        return;
      }
      wave.value += 1;
      draftQueue.value = rollFourBricks();
      placedTurnCoords.value = [];
      placingTowerType.value = null;
      relocatingTowerId.value = null;
      phase.value = 'BUILD_PLACE';
    },
  };

  // One world object reused across frames, refreshed from the refs before each step.
  const world: SimWorld = {
    grid: grid.value,
    phase: phase.value,
    wave: wave.value,
    difficulty,
    endlessMode: endlessMode.value,
    lives: lives.value,
    gold: gold.value,
    towers: towers.value,
    path: pathResult.value.path,
    speed: speed.value,
  };

  let rafId = 0;
  let lastTime = 0;
  let uiSyncAccum = 0;

  function tick(now: number) {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    world.grid = grid.value;
    world.phase = phase.value;
    world.wave = wave.value;
    world.endlessMode = endlessMode.value;
    world.lives = lives.value;
    world.gold = gold.value;
    world.towers = towers.value;
    world.path = pathResult.value.path;
    world.speed = speed.value;

    const inCombat = world.phase === 'COMBAT';
    if (inCombat) waveGameSeconds += rawDt * world.speed;
    stepSimulation(sim, world, rawDt, now, simEvents);

    if (world.gold !== gold.value) gold.value = world.gold;
    if (world.lives !== lives.value) lives.value = world.lives;

    if (inCombat && phase.value === 'COMBAT') {
      uiSyncAccum += rawDt;
      if (uiSyncAccum >= 0.12) {
        uiSyncAccum = 0;
        creepsRemainingUi.value = sim.spawnQueueLeft + sim.creeps.length;
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  // --- Player actions ---

  let waveReportTimer: ReturnType<typeof setTimeout> | undefined;
  function showWaveReport(clearedWave: number, bonusGold: number) {
    // The sim has written lives to `world`; the ref catches up after this step.
    waveReport.value = {
      wave: clearedWave,
      livesLost: Math.max(0, waveStartLives - world.lives),
      bonusGold,
      id: (waveReport.value?.id ?? 0) + 1,
    };
    clearTimeout(waveReportTimer);
    waveReportTimer = setTimeout(() => {
      waveReport.value = null;
    }, 3500);
  }

  // Selecting something else disarms a half-pressed Sell.
  watch(selectedCoord, () => {
    sellArmedId.value = null;
  });

  function rerollDraft() {
    if (
      phase.value !== 'BUILD_PLACE' ||
      placedTurnCoords.value.length > 0 ||
      rerollsRemaining.value <= 0
    ) {
      return;
    }
    rerollsRemaining.value -= 1;
    counts.rerolls += 1;
    draftQueue.value = rollFourBricks();
    soundEngine.playBrickSnap();
  }

  function undoLastBrick() {
    const placed = placedTurnCoords.value;
    if ((phase.value !== 'BUILD_PLACE' && phase.value !== 'BUILD_PICK') || placed.length === 0) {
      return;
    }
    const last = placed[placed.length - 1]!;
    const nextGrid = cloneGrid(grid.value);
    nextGrid[last.y]![last.x] = { x: last.x, y: last.y, kind: last.previousKind };
    grid.value = nextGrid;
    placedTurnCoords.value = placed.slice(0, -1);
    pickIndex.value = null;
    if (phase.value === 'BUILD_PICK') phase.value = 'BUILD_PLACE';
    soundEngine.playSell();
  }

  /** Ends the draft: `keepIndex` stays (optionally fused), the other bricks harden to gray. */
  function resolveDraft(keepIndex: number, fuse?: TurnFusionOption) {
    const placed = placedTurnCoords.value;
    const keepEntry = placed[keepIndex];
    if (!keepEntry) return false;

    const nextGrid = cloneGrid(grid.value);
    placed.forEach((entry, idx) => {
      const cell = nextGrid[entry.y]![entry.x]!;
      cell.turnDraftIndex = undefined;
      if (idx === keepIndex) {
        if (fuse) {
          cell.kind = 'MASTER_BRICK';
          cell.color = fuse.colors[0];
          cell.secondaryColor = fuse.colors[1];
        } else {
          cell.kind = 'ACTIVE_BRICK';
        }
      } else {
        cell.kind = 'GRAY_WALL';
        cell.color = undefined;
        cell.secondaryColor = undefined;
      }
    });

    grid.value = nextGrid;
    placedTurnCoords.value = [];
    pickIndex.value = null;
    selectedCoord.value = { x: keepEntry.x, y: keepEntry.y };
    phase.value = 'BUILD_MANAGE';
    return true;
  }

  /** BUILD_PICK step 1: look at one draft brick. Nothing is decided until keep or fuse. */
  function selectDraftBrick(index: number) {
    if (phase.value !== 'BUILD_PICK') return;
    const entry = placedTurnCoords.value[index];
    if (!entry) return;
    pickIndex.value = index;
    selectedCoord.value = { x: entry.x, y: entry.y };
    soundEngine.playBrickSnap();
  }

  /** BUILD_PICK step 2a: keep the selected brick as a single-colour brick. */
  function keepSelectedBrick() {
    if (phase.value !== 'BUILD_PICK' || pickIndex.value === null) return;
    if (resolveDraft(pickIndex.value)) soundEngine.playKeepBrick();
  }

  /** BUILD_PICK step 2b: fuse a partner into the selected brick, which stays where it is. */
  function fuseTurnPair(option: TurnFusionOption) {
    if (phase.value !== 'BUILD_PICK') return;
    if (resolveDraft(option.anchorIndex, option)) {
      counts.fusions += 1;
      soundEngine.playFuseMaster();
    }
  }

  function clearGrayBrick(coord: Coord) {
    if (
      phase.value === 'VICTORY' ||
      phase.value === 'GAME_OVER' ||
      gold.value < CLEAR_GRAY_BRICK_COST
    ) {
      return;
    }
    const cell = grid.value[coord.y]?.[coord.x];
    if (!cell || cell.kind !== 'GRAY_WALL') return;
    if (towers.value.some((t) => t.x === coord.x && t.y === coord.y)) return;

    const nextGrid = cloneGrid(grid.value);
    nextGrid[coord.y]![coord.x] = { x: coord.x, y: coord.y, kind: 'OPEN' };
    grid.value = nextGrid;
    gold.value -= CLEAR_GRAY_BRICK_COST;
    selectedCoord.value = null;
    mobileInspectorOpen.value = false;
    soundEngine.playSell();
  }

  function sendWave() {
    if (phase.value !== 'BUILD_MANAGE') return;
    // The checkpoint a reload mid-wave comes back to: the board as it is before Send.
    persistRun();
    const count = beginWave(sim, wave.value, difficulty);
    waveStartedAt = performance.now();
    waveGameSeconds = 0;
    waveTotalCreepsUi.value = count;
    creepsRemainingUi.value = count;
    relocatingTowerId.value = null;
    mobileInspectorOpen.value = false;
    waveStartLives = lives.value;
    waveReport.value = null;
    phase.value = 'COMBAT';
    soundEngine.playWaveStart();
  }

  function selectTowerType(type: TowerType) {
    relocatingTowerId.value = null;
    placingTowerType.value = placingTowerType.value === type ? null : type;
  }

  /** Mounts a new weapon on a brick or gray wall. Returns false when it cannot. */
  function placeTowerAt(coord: Coord, type: TowerType): boolean {
    if (phase.value !== 'BUILD_MANAGE' && phase.value !== 'COMBAT') return false;
    const cell = grid.value[coord.y]?.[coord.x];
    if (!cell || !isBrickCell(cell)) return false;
    if (towers.value.some((t) => t.x === coord.x && t.y === coord.y)) return false;

    const def = TOWER_DEFS[type];
    if (gold.value < def.cost) {
      soundEngine.playInvalid();
      return false;
    }

    const newTower: Tower = {
      id: nextUid('tw'),
      type,
      level: 1,
      x: coord.x,
      y: coord.y,
      targeting: defaultTargetingFor(grid.value, coord.x, coord.y),
      angle: 0,
      cooldown: 0,
      recoil: 0,
      muzzleFlash: 0,
      totalDamage: 0,
      kills: 0,
      investedGold: def.cost,
    };
    gold.value -= def.cost;
    towers.value = [...towers.value, newTower];
    counts.towersBuilt += 1;
    // Close the menu: the turn's next step is Send, not another popup.
    selectedCoord.value = null;
    placingTowerType.value = null;
    soundEngine.playPlaceTower();
    return true;
  }

  /** Used by the inspector's "mount a weapon" buttons for the selected brick. */
  function placeTowerOnSelected(type: TowerType) {
    const coord = selectedCoord.value;
    if (coord) placeTowerAt(coord, type);
  }

  function upgradeTower(towerId: string) {
    const target = towers.value.find((t) => t.id === towerId);
    if (!target || target.level >= MAX_TOWER_LEVEL) return;
    // Elite (the last tier) is capped: at most MAX_ELITE_TOWERS at once.
    if (target.level === ELITE_LEVEL - 1 && !canBecomeElite(target, towers.value)) {
      soundEngine.playInvalid();
      return;
    }
    const cost = TOWER_DEFS[target.type].upgradeCosts[target.level - 1]!;
    if (gold.value < cost) return;

    gold.value -= cost;
    towers.value = towers.value.map((t) =>
      t.id === towerId
        ? { ...t, level: (t.level + 1) as TowerLevel, investedGold: t.investedGold + cost }
        : t
    );
    counts.upgrades += 1;
    if (target.level + 1 === ELITE_LEVEL) counts.elitesBuilt += 1;
    soundEngine.playUpgrade();
  }

  /** First call arms the Sell button, the second (same tower) sells. */
  function sellTower(towerId: string) {
    const target = towers.value.find((t) => t.id === towerId);
    if (!target) return;
    if (sellArmedId.value !== towerId) {
      sellArmedId.value = towerId;
      return;
    }
    sellArmedId.value = null;
    selectedCoord.value = null;
    gold.value += Math.round(target.investedGold * 0.75);
    towers.value = towers.value.filter((t) => t.id !== towerId);
    if (relocatingTowerId.value === towerId) relocatingTowerId.value = null;
    counts.sells += 1;
    soundEngine.playSell();
  }

  function changeTargeting(towerId: string, mode: TargetingMode) {
    towers.value = towers.value.map((t) => (t.id === towerId ? { ...t, targeting: mode } : t));
  }

  function startRelocate(towerId: string) {
    if (phase.value === 'COMBAT') return;
    placingTowerType.value = null;
    relocatingTowerId.value = towerId;
    mobileInspectorOpen.value = false;
  }

  function cancelRelocate() {
    relocatingTowerId.value = null;
  }

  function clickTile(coord: Coord) {
    const cell = grid.value[coord.y]?.[coord.x];
    if (!cell) return;

    const existingTower = towers.value.find((t) => t.x === coord.x && t.y === coord.y);

    if (phase.value === 'BUILD_PLACE') {
      const isReplantGray = cell.kind === 'GRAY_WALL' && !existingTower;
      if (cell.kind === 'OPEN' || isReplantGray) {
        if (cell.kind === 'OPEN') {
          const check = computeMazePath(grid.value, mapLayout, coord);
          if (!check.valid) {
            soundEngine.playInvalid();
            return;
          }
        }
        const placed = placedTurnCoords.value;
        const color = draftQueue.value[placed.length];
        if (!color) return;

        const nextGrid = cloneGrid(grid.value);
        nextGrid[coord.y]![coord.x] = {
          x: coord.x,
          y: coord.y,
          kind: 'TURN_DRAFT',
          color,
          turnDraftIndex: placed.length,
        };
        const nextEntries: PlacedTurnEntry[] = [
          ...placed,
          { x: coord.x, y: coord.y, previousKind: isReplantGray ? 'GRAY_WALL' : 'OPEN' },
        ];
        grid.value = nextGrid;
        placedTurnCoords.value = nextEntries;
        soundEngine.playBrickSnap();

        if (nextEntries.length >= BRICKS_PER_TURN) {
          phase.value = 'BUILD_PICK';
          // Open keep/fuse on the brick just placed: one tap less per turn.
          selectDraftBrick(nextEntries.length - 1);
        }
        return;
      }
      selectedCoord.value = coord;
      return;
    }

    if (phase.value === 'BUILD_PICK') {
      if (cell.kind === 'TURN_DRAFT' && cell.turnDraftIndex !== undefined) {
        selectDraftBrick(cell.turnDraftIndex);
        return;
      }
      // Clicking anywhere else closes the keep/fuse menu.
      pickIndex.value = null;
      selectedCoord.value = coord;
      return;
    }

    if (relocatingTowerId.value && phase.value !== 'COMBAT') {
      const movingId = relocatingTowerId.value;
      if (isBrickCell(cell) && !existingTower) {
        // A tower still on its default targeting picks up the default of its new tile.
        towers.value = towers.value.map((t) => {
          if (t.id !== movingId) return t;
          const wasDefault = t.targeting === defaultTargetingFor(grid.value, t.x, t.y);
          return {
            ...t,
            x: coord.x,
            y: coord.y,
            targeting: wasDefault ? defaultTargetingFor(grid.value, coord.x, coord.y) : t.targeting,
          };
        });
        relocatingTowerId.value = null;
        selectedCoord.value = coord;
        counts.relocates += 1;
        soundEngine.playRelocate();
        return;
      }
      if (existingTower && existingTower.id === movingId) {
        relocatingTowerId.value = null;
        return;
      }
      soundEngine.playInvalid();
      return;
    }

    const placingType = placingTowerType.value;
    if (placingType && !existingTower && isBrickCell(cell)) {
      if (placeTowerAt(coord, placingType)) return;
    }

    selectedCoord.value = coord;
    // Every tile acts through the on-board menu; the sheet is opened from it for details.
    mobileInspectorOpen.value = false;
  }

  /** Mouse moves fire per pixel; only a change of tile should recompute the path preview. */
  function hoverTile(coord: Coord | null) {
    const prev = hoverCoord.value;
    if (prev === coord) return;
    if (prev && coord && prev.x === coord.x && prev.y === coord.y) return;
    hoverCoord.value = coord;
  }

  /** Closes the board menu by clearing the selection (and the draft pick). */
  function closeTileMenu() {
    selectedCoord.value = null;
    if (phase.value === 'BUILD_PICK') pickIndex.value = null;
  }

  /** Phones: the full tower read-out lives in the bottom sheet. */
  function openTowerDetails() {
    mobileInspectorOpen.value = true;
  }

  function cancelInteraction() {
    placingTowerType.value = null;
    relocatingTowerId.value = null;
  }

  function toggleMute() {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    muted.value = next;
  }

  function setSpeed(s: 1 | 2 | 3) {
    speed.value = s;
  }

  function continueEndless() {
    track('endless-continue', { wave: wave.value, difficulty });
    sim.matchEnded = false;
    outcomeSummary.value = null;
    endlessMode.value = true;
    wave.value += 1;
    draftQueue.value = rollFourBricks();
    placedTurnCoords.value = [];
    phase.value = 'BUILD_PLACE';
  }

  function playAgain() {
    track('play-again', { wave: wave.value, difficulty });
    resetAnalytics();
    runStartedAt = new Date().toISOString();
    const freshGrid = createInitialGrid(mapLayout);
    resetSimState(sim, computeMazePath(freshGrid, mapLayout).length);
    grid.value = freshGrid;
    phase.value = 'BUILD_PLACE';
    wave.value = 1;
    endlessMode.value = false;
    lives.value = diffDef.startingLives;
    gold.value = BASE_STARTING_GOLD + perks.value.bonusStartGold;
    rerollsRemaining.value = 2 + perks.value.bonusRerolls;
    draftQueue.value = rollFourBricks();
    placedTurnCoords.value = [];
    pickIndex.value = null;
    towers.value = [];
    selectedCoord.value = null;
    mobileInspectorOpen.value = false;
    placingTowerType.value = null;
    relocatingTowerId.value = null;
    creepsRemainingUi.value = 0;
    waveTotalCreepsUi.value = 0;
    outcomeSummary.value = null;
    waveReport.value = null;
    sellArmedId.value = null;
    shortcutsOpen.value = false;
  }

  function selectedTowerId(): string | null {
    return selectedTower.value?.id ?? null;
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.metaKey && e.key.toLowerCase() !== 'z') return;
    if (e.ctrlKey && e.key.toLowerCase() !== 'z') return;
    if (e.altKey) return;
    if (outcomeSummary.value) return;

    const key = e.key.toLowerCase();
    const selected = selectedCoord.value;
    const building = phase.value === 'BUILD_MANAGE' || phase.value === 'COMBAT';

    if (e.key === '?') {
      shortcutsOpen.value = !shortcutsOpen.value;
    } else if (e.key === 'Escape') {
      if (shortcutsOpen.value) {
        shortcutsOpen.value = false;
        return;
      }
      placingTowerType.value = null;
      relocatingTowerId.value = null;
      mobileInspectorOpen.value = false;
      closeTileMenu();
    } else if (key === 'z' && (phase.value === 'BUILD_PLACE' || phase.value === 'BUILD_PICK')) {
      e.preventDefault();
      undoLastBrick();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      clearGrayBrick(selected);
    } else if (e.code === 'Space' && phase.value === 'BUILD_MANAGE') {
      e.preventDefault();
      sendWave();
    } else if (key === 'r' && phase.value === 'BUILD_PLACE') {
      rerollDraft();
    } else if (key === 'm' && phase.value !== 'COMBAT' && selectedTowerId()) {
      startRelocate(selectedTowerId()!);
    } else if (key === 'u' && building && selectedTowerId()) {
      upgradeTower(selectedTowerId()!);
    } else if (key === 's' && building && selectedTowerId()) {
      sellTower(selectedTowerId()!);
    } else if (phase.value === 'BUILD_PICK') {
      const idx = Number(e.key) - 1;
      const fusionIdx = (FUSION_KEYS as readonly string[]).indexOf(key);
      const menu = tileMenu.value;
      if (idx >= 0 && idx < BRICKS_PER_TURN) selectDraftBrick(idx);
      else if (e.key === 'Enter') keepSelectedBrick();
      else if (fusionIdx >= 0 && menu?.kind === 'draft' && menu.fusions[fusionIdx]) {
        fuseTurnPair(menu.fusions[fusionIdx]!.option);
      }
    } else if (building) {
      const type = TOWER_LIST[Number(e.key) - 1];
      if (type && tileMenu.value?.kind === 'build') placeTowerOnSelected(type);
      else if (type) selectTowerType(type);
    }
  }

  onMounted(() => {
    if (resumed) track('match-resume', { wave: wave.value, difficulty, phase: phase.value });
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', trackQuit);
  });

  onBeforeUnmount(() => {
    trackQuit();
    autosaver.flush();
    autosaver.dispose();
    cancelAnimationFrame(rafId);
    clearTimeout(waveReportTimer);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('pagehide', trackQuit);
  });

  return {
    // state
    grid,
    phase,
    wave,
    endlessMode,
    lives,
    gold,
    rerollsRemaining,
    draftQueue,
    placedTurnCoords,
    pickIndex,
    towers,
    selectedCoord,
    mobileInspectorOpen,
    placingTowerType,
    relocatingTowerId,
    speed,
    muted,
    creepsRemainingUi,
    waveTotalCreepsUi,
    outcomeSummary,
    sellArmedId,
    waveReport,
    shortcutsOpen,
    // derived
    pathResult,
    walkedLength,
    fusionOptions,
    hoverPreview,
    selectedCell,
    selectedTower,
    eliteTowerCount,
    tileMenu,
    bossPreview,
    // renderer input (plain object, never make this reactive)
    frame,
    // actions
    rerollDraft,
    undoLastBrick,
    selectDraftBrick,
    keepSelectedBrick,
    fuseTurnPair,
    clearGrayBrick,
    sendWave,
    selectTowerType,
    placeTowerOnSelected,
    upgradeTower,
    sellTower,
    changeTargeting,
    startRelocate,
    cancelRelocate,
    clickTile,
    hoverTile,
    cancelInteraction,
    closeTileMenu,
    openTowerDetails,
    toggleMute,
    setSpeed,
    continueEndless,
    playAgain,
  };
}
