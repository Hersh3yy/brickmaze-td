// Marble Dash's saved record: the best run per player name, in this browser. A run lasts a
// minute or two, so a run in progress is not saved; closing the tab ends it.

import { defineRecord, isNumber, isObject } from '~/storage/record';

export interface BestRun {
  score: number;
  metres: number;
  bowled: number;
  bestCombo: number;
  /** ISO time of the run. */
  at: string;
}

export interface DashBest {
  /** By player key (see `playerKey`). */
  players: Record<string, BestRun>;
}

function parseBest(d: unknown): BestRun | null {
  if (!isObject(d)) return null;
  const { score, metres, bowled, bestCombo, at } = d;
  if (!isNumber(score) || !isNumber(metres) || !isNumber(bowled) || !isNumber(bestCombo) || typeof at !== 'string') return null;
  return { score, metres, bowled, bestCombo, at };
}

export const bestRecord = defineRecord<DashBest>({
  key: 'dash:best',
  version: 1,
  parse: (d) => {
    if (!isObject(d) || !isObject(d.players)) return null;
    const players: Record<string, BestRun> = {};
    // One broken entry is dropped; the other players keep theirs.
    for (const [k, v] of Object.entries(d.players)) {
      const best = parseBest(v);
      if (best) players[k] = best;
    }
    return { players };
  },
});

/** Names are matched without caring about case or spaces round them. */
export function playerKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase() || 'guest';
}

export function loadBest(name: string): BestRun | null {
  return bestRecord.load()?.players[playerKey(name)] ?? null;
}

/**
 * Note a finished run. It is kept when it beats the player's best score.
 * Returns the best after this run, and whether this run is it.
 */
export function recordRun(name: string, run: Omit<BestRun, 'at'>, now = new Date()): { best: BestRun; isNew: boolean } {
  const all = bestRecord.load() ?? { players: {} };
  const key = playerKey(name);
  const old = all.players[key];
  if (old && old.score >= run.score) return { best: old, isNew: false };
  const best: BestRun = { ...run, at: now.toISOString() };
  all.players[key] = best;
  bestRecord.save(all);
  return { best, isNew: true };
}
