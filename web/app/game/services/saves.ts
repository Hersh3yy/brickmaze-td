// BrickMaze TD's saved records. The storage rules (envelope, versions, migrations) live in
// ~/storage; this file only says what BrickMaze keeps and how to check it.

import { DIFFICULTY_LIST, MAP_LAYOUTS } from '../domain/constants';
import type {
  BrickColor,
  DifficultyId,
  GridCell,
  MapLayoutId,
  PlacedTurnEntry,
  PlayerProfile,
  Tower,
} from '../domain/types';
import { defineRecord, isNumber, isObject, oneOf } from '~/storage/record';

const MAP_IDS = Object.keys(MAP_LAYOUTS) as MapLayoutId[];

// --- Profile: rank, XP, themes and lifetime stats --------------------------------------

export const profileRecord = defineRecord<PlayerProfile>({
  key: 'brickmaze:profile',
  version: 1,
  parse: (d) =>
    isObject(d) && typeof d.profileId === 'string' && isObject(d.stats) ? (d as unknown as PlayerProfile) : null,
  legacy: [{ key: 'brickmaze_td_profile_v1', read: (raw) => JSON.parse(raw) }],
});

// --- Setup: what the lobby last picked ---------------------------------------------------

export interface BrickmazeSetup {
  map: MapLayoutId;
  difficulty: DifficultyId;
  /** A World id (see game/worlds). Checked there, to keep this file free of World imports. */
  world: string | null;
}

export const DEFAULT_SETUP: BrickmazeSetup = { map: 'crossroad', difficulty: 'standard', world: null };

export const setupRecord = defineRecord<BrickmazeSetup>({
  key: 'brickmaze:setup',
  version: 1,
  // Lenient: a field that no longer exists (a removed map) falls back to its default.
  parse: (d) =>
    isObject(d)
      ? {
          map: oneOf(d.map, MAP_IDS) ? d.map : DEFAULT_SETUP.map,
          difficulty: oneOf(d.difficulty, DIFFICULTY_LIST) ? d.difficulty : DEFAULT_SETUP.difficulty,
          world: typeof d.world === 'string' ? d.world : null,
        }
      : null,
  legacy: [{ key: 'brickmaze.world', read: (raw) => ({ ...DEFAULT_SETUP, world: raw }) }],
});

export function loadSetup(): BrickmazeSetup {
  return setupRecord.load() ?? { ...DEFAULT_SETUP };
}

/** Read, change and write back, so the lobby and the World picker never undo each other. */
export function updateSetup(patch: Partial<BrickmazeSetup>): void {
  setupRecord.save({ ...loadSetup(), ...patch });
}

// --- Run: a match in progress, so closing the tab does not lose it ------------------------

/** Phases a run is saved in. A wave in progress is never saved: see docs/saves.md. */
export type RunPhase = 'BUILD_PLACE' | 'BUILD_PICK' | 'BUILD_MANAGE';
export const RUN_PHASES: readonly RunPhase[] = ['BUILD_PLACE', 'BUILD_PICK', 'BUILD_MANAGE'];

export interface BrickmazeRun {
  map: MapLayoutId;
  difficulty: DifficultyId;
  phase: RunPhase;
  wave: number;
  endless: boolean;
  lives: number;
  gold: number;
  rerolls: number;
  grid: GridCell[][];
  draft: BrickColor[];
  placed: PlacedTurnEntry[];
  towers: Tower[];
  speed: 1 | 2 | 3;
  longestPath: number;
  kills: number;
  /** ISO time the match started, for "Continue" labels and play-time stats. */
  startedAt: string;
}

function parseRun(d: unknown): BrickmazeRun | null {
  if (!isObject(d)) return null;
  const ok =
    oneOf(d.map, MAP_IDS) &&
    oneOf(d.difficulty, DIFFICULTY_LIST) &&
    oneOf(d.phase, RUN_PHASES) &&
    isNumber(d.wave) && d.wave >= 1 &&
    typeof d.endless === 'boolean' &&
    isNumber(d.lives) && d.lives > 0 &&
    isNumber(d.gold) &&
    isNumber(d.rerolls) &&
    Array.isArray(d.grid) && d.grid.every(Array.isArray) &&
    Array.isArray(d.draft) &&
    Array.isArray(d.placed) &&
    Array.isArray(d.towers) && d.towers.every((t) => isObject(t) && typeof t.id === 'string') &&
    (d.speed === 1 || d.speed === 2 || d.speed === 3) &&
    isNumber(d.longestPath) &&
    isNumber(d.kills) &&
    typeof d.startedAt === 'string';
  return ok ? (d as unknown as BrickmazeRun) : null;
}

export const runRecord = defineRecord<BrickmazeRun>({
  key: 'brickmaze:run',
  version: 1,
  parse: parseRun,
});
