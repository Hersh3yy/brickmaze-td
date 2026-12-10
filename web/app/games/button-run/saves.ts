// Button Run's saved records. A run in progress is saved as a snapshot of the whole run
// state (the Memento pattern): the simulation keeps its random-number state inside the run,
// so a restored run plays on exactly as the original would have. The run state holds no
// references, so the snapshot is the state itself minus its per-frame leftovers.

import { defineRecord, isNumber, isObject } from '~/storage/record';
import type { RunState } from './simulation';

export type RunSnapshot = Omit<RunState, 'fx' | 'events'>;

export function snapshotRun(state: RunState): RunSnapshot {
  const { fx: _fx, events: _events, ...rest } = state;
  return structuredClone(rest);
}

export function restoreRun(snap: RunSnapshot): RunState {
  return { ...structuredClone(snap), fx: [], events: [] };
}

// --- Best: the best run on this device ----------------------------------------------------

export interface ButtonRunBest {
  /** The best score, with the buttons taken in that run. */
  score: number;
  buttons: number;
  /** The latest hour ever reached (0 = the first), in any run. */
  hour: number;
  /** Runs finished. */
  runs: number;
}

export const bestRecord = defineRecord<ButtonRunBest>({
  key: 'button-run:best',
  version: 1,
  parse: (d) =>
    isObject(d) && isNumber(d.score) && isNumber(d.buttons) && isNumber(d.hour)
      ? { score: d.score, buttons: d.buttons, hour: d.hour, runs: isNumber(d.runs) ? d.runs : 1 }
      : null,
});

// --- Run: a run in progress ---------------------------------------------------------------

export interface ButtonRunSave {
  run: RunSnapshot;
}

export const runRecord = defineRecord<ButtonRunSave>({
  key: 'button-run:run',
  version: 1,
  parse: (d) => {
    if (!isObject(d) || !isObject(d.run)) return null;
    const r = d.run;
    const ok =
      isNumber(r.tick) &&
      isNumber(r.rng) &&
      isNumber(r.score) &&
      r.over === null &&
      isObject(r.car) &&
      isObject(r.button) &&
      Array.isArray(r.mice) &&
      Array.isArray(r.knots) &&
      Array.isArray(r.emerging);
    return ok ? (d as unknown as ButtonRunSave) : null;
  },
});
