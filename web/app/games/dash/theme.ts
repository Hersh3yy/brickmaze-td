/**
 * Marble Dash theme layer: which house characters play which rule, and every name and line
 * of text the player reads. The rules (`rules.ts`) never see any of this.
 */
import { CLAN, TOYS, type Character } from '~/lore/house';
import type { CrashCause, GateStyle, ObstacleKind } from './rules';

export const GAME_TITLE = 'Marble Dash';
export const TAGLINE = 'Lights out. One marble, one long hallway, and the mice are out.';

export const HERO: Character = TOYS.glassie;

export const THINGS: Record<Exclude<ObstacleKind, 'gate'>, Character> = {
  scamp: CLAN.scamp,
  gnawer: CLAN.gnawer,
  trap: CLAN.sprungTrap,
  pilot: CLAN.paperPilot,
};

export const GATE_NAMES: Record<GateStyle, string> = {
  table: 'the kitchen table',
  chair: 'the hall chair',
  radiator: 'the radiator',
};

/** The end card's first line: what stopped the marble. */
export const CRASH_LINES: Record<CrashCause, string> = {
  gnawer: 'A Gnawer stood its ground. Glassie bounced off a very big rat.',
  trap: 'Snap. The Sprung Trap caught Glassie.',
  pilot: 'A Paper Pilot flew straight into Glassie.',
  table: 'Tangled up in the tablecloth.',
  chair: 'Clonk. Straight into the hall chair.',
  radiator: 'Clang. The radiator does not move for anyone.',
};

export const HOW_TO_PLAY = [
  { title: 'Hop', text: 'Tap, click or press Space. Each press kicks Glassie up. Gravity does the rest.' },
  { title: 'Bowl', text: 'Roll along the floor to build speed, then roll into Scamps to knock them over. Chain them for a combo.' },
  { title: 'Dodge', text: 'Hop over rats and traps, keep clear of Paper Pilots, and slip through the gaps in the furniture.' },
];

/** Little lines between runs, picked by how far the last run got. */
export function cheer(metres: number): string {
  if (metres < 100) return 'The hallway is long. Have another go.';
  if (metres < 400) return 'Past the first door. Not bad.';
  if (metres < 800) return 'Halfway down the hall. The mice are talking about you.';
  if (metres < 1500) return 'All the way to the kitchen door.';
  return 'Nobody has rolled this far since the house was built.';
}
