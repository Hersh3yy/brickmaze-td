// Hallway Siege's saved records. A match in progress is saved as a snapshot of the whole
// match state (the Memento pattern): the simulation keeps its random-number state inside the
// match, so a restored match plays on exactly as the original would have.
//
// The one thing JSON cannot hold is a reference: a unit's `target` points at another entity.
// The snapshot stores the target's id instead, and restore points it back at the entity.

import { defineRecord, isNumber, isObject, oneOf } from '~/storage/record';
import type { Difficulty } from './rules';
import type { Building, Castle, MatchState, Unit } from './simulation';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];

type SavedUnit = Omit<Unit, 'target'> & { targetId: number | null };

/** A match state that survives JSON: no references, no per-frame leftovers. */
export interface MatchSnapshot extends Omit<MatchState, 'units' | 'fx' | 'queue' | 'events'> {
  units: SavedUnit[];
}

export function snapshotMatch(state: MatchState): MatchSnapshot {
  // Effects, queued commands and unread events are per-frame leftovers. Queued commands are
  // applied on the very next tick, so at most one tick's click is lost.
  const { fx: _fx, queue: _queue, events: _events, units, ...rest } = state;
  return {
    ...structuredClone(rest),
    units: units.map(({ target, ...u }) => ({ ...structuredClone(u), targetId: target ? target.id : null })),
  };
}

export function restoreMatch(snap: MatchSnapshot): MatchState {
  const copy = structuredClone(snap);
  const units: Unit[] = copy.units.map(({ targetId: _t, ...u }) => ({ ...u, target: null }));
  const state: MatchState = { ...copy, units, fx: [], queue: [], events: [] };
  // Fields added after a save may have been written (3 Dec: repairs, spell buy-backs):
  // fill them in, so an older save plays on instead of breaking.
  for (const p of state.players) {
    p.repairs ??= 0;
    p.recharges ??= { blast: 0, heal: 0, rush: 0 };
  }
  for (const b of state.buildings) {
    b.armourUntil ??= -1;
    b.rushUntil ??= -1;
  }
  const byId = new Map<number, Unit | Building | Castle>();
  for (const e of [...state.units, ...state.buildings, ...state.castles]) byId.set(e.id, e);
  copy.units.forEach((saved, i) => {
    const target = saved.targetId === null ? undefined : byId.get(saved.targetId);
    // A target that is gone is simply forgotten; the unit looks again on its next think.
    if (target && target.hp > 0) units[i]!.target = target;
  });
  return state;
}

// --- Setup: the last difficulty picked ----------------------------------------------------

export interface SiegeSetup {
  difficulty: Difficulty;
}

export const setupRecord = defineRecord<SiegeSetup>({
  key: 'siege:setup',
  version: 1,
  parse: (d) => (isObject(d) && oneOf(d.difficulty, DIFFICULTIES) ? { difficulty: d.difficulty } : null),
});

// --- Run: a match in progress -------------------------------------------------------------

export interface SiegeRun {
  difficulty: Difficulty;
  match: MatchSnapshot;
}

export const runRecord = defineRecord<SiegeRun>({
  key: 'siege:run',
  version: 1,
  parse: (d) => {
    if (!isObject(d) || !oneOf(d.difficulty, DIFFICULTIES) || !isObject(d.match)) return null;
    const m = d.match;
    const ok =
      isNumber(m.tick) &&
      isNumber(m.rng) &&
      m.winner === null &&
      Array.isArray(m.players) &&
      Array.isArray(m.units) &&
      Array.isArray(m.buildings) &&
      Array.isArray(m.castles) &&
      m.castles.length === 2;
    return ok ? (d as unknown as SiegeRun) : null;
  },
});
