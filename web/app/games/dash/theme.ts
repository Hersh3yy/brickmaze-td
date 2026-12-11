/**
 * Ball Dash theme layer: which house characters play which rule, and every name and line
 * of text the player reads. The rules (`rules.ts`) never see any of this.
 */
import { ART } from '~/lore/art';
import { CLAN, TOYS, type Character } from '~/lore/house';
import type { CrashCause, GateStyle, ObstacleKind } from './rules';

export const GAME_TITLE = 'Ball Dash';
export const TAGLINE = 'Lights out. One toy soldier, one basketball, one long hallway, and the mice are out.';

export const HERO: Character = TOYS.ballCorporal;
/** Generated art for the hero, drawn in two parts so the ball can turn under the rider. */
export const HERO_ART = { rider: ART.ballRider, ball: ART.basketball };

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

/** The end card's first line: what stopped the ball. */
export const CRASH_LINES: Record<CrashCause, string> = {
  gnawer: 'A Gnawer stood its ground. The Corporal bounced off a very big rat.',
  trap: 'Snap. The Sprung Trap caught the Corporal.',
  pilot: 'A Paper Pilot flew straight into the Corporal.',
  table: 'Tangled up in the tablecloth.',
  chair: 'Clonk. Straight into the hall chair.',
  radiator: 'Clang. The radiator does not move for anyone.',
};

export const HOW_TO_PLAY = [
  { title: 'Hop', text: 'Tap, click or press Space. Each press bounces the ball up, Corporal and all. Gravity does the rest.' },
  { title: 'Bowl', text: 'Roll along the floor to build speed, then bowl into Scamps to knock them over. Chain them for a combo.' },
  { title: 'Dodge', text: 'Hop over rats and traps, keep clear of Paper Pilots, and slip through the gaps in the furniture. Mind his helmet: he is taller than the ball.' },
];

/** Little lines between runs, picked by how far the last run got. */
export function cheer(metres: number): string {
  if (metres < 100) return 'The hallway is long. Have another go.';
  if (metres < 400) return 'Past the first door. Not bad.';
  if (metres < 800) return 'Halfway down the hall. The mice are talking about you.';
  if (metres < 1500) return 'All the way to the kitchen door.';
  return 'Nobody has rolled this far since the house was built.';
}
