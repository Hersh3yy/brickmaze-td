/**
 * Hallway Siege theme layer: which house characters play which rule, and every name and
 * line of text the player reads. The rules (`rules.ts`) never see any of this, so the
 * sides, names and art can be swapped without touching balance.
 */
import { CLAN, TOYS, type Character } from '~/lore/house';
import type { ArmourType, AttackType, BuildingKind, SpellKind, TeamId } from './rules';

export interface SideTheme {
  /** The side as a group, for banners. */
  name: string;
  castle: string;
  /** What their gold is called. */
  money: string;
  buildings: Record<BuildingKind, { name: string; sends: string; character: Character }>;
  spells: Record<SpellKind, string>;
  /** Board colours: plot tint, health bar, team marker. */
  colour: string;
  colourSoft: string;
}

export const SIDES: Record<TeamId, SideTheme> = {
  0: {
    name: 'The Night Shift',
    castle: 'The Toy Box',
    money: 'buttons',
    buildings: {
      melee: { name: 'Soldier Tin', sends: 'Clockwork Corporals', character: TOYS.clockworkCorporal },
      ranged: { name: 'Dino Den', sends: 'Longnecks', character: TOYS.longneck },
      heavy: { name: 'Toy Garage', sends: 'Tipper Trucks', character: TOYS.tipperTruck },
      champion: { name: 'Rex Pen', sends: 'Big Rexes', character: TOYS.bigRex },
      artillery: { name: 'Mech Hangar', sends: 'Tin Titans', character: TOYS.tinTitan },
      tower: { name: 'Humming Top', sends: '', character: TOYS.hummingTop },
    },
    spells: { blast: 'Marble Drop', heal: 'Patch-Up', rush: 'Full Wind-Up' },
    colour: '#5FB0E8',
    colourSoft: 'rgba(95, 176, 232, 0.10)',
  },
  1: {
    name: 'The Wainscot Clan',
    castle: 'The Nest',
    money: 'crumbs',
    buildings: {
      melee: { name: 'Crumb Burrow', sends: 'Scamps', character: CLAN.scamp },
      ranged: { name: 'Straw Loft', sends: 'Spitballers', character: CLAN.spitballer },
      heavy: { name: 'Cellar Hollow', sends: 'Gnawers', character: CLAN.gnawer },
      champion: { name: 'Rat Throne', sends: 'Cellar Kings', character: CLAN.cellarKing },
      artillery: { name: 'Paper Mill', sends: 'Paper Pilots', character: CLAN.paperPilot },
      tower: { name: 'Sprung Trap', sends: '', character: CLAN.sprungTrap },
    },
    spells: { blast: 'Crumb Bomb', heal: 'Lick Wounds', rush: 'Squeak Rally' },
    colour: '#E8875F',
    colourSoft: 'rgba(232, 135, 95, 0.10)',
  },
};

/** Plain role lines, shown on the building cards. Same for both sides. */
export const ROLES: Record<BuildingKind, string> = {
  melee: 'Cheap and quick. Beats ranged up close.',
  ranged: 'Fragile, long reach. Beats heavy.',
  heavy: 'Slow and tough. Beats melee, smashes buildings.',
  champion: 'Huge and slow. Bites everything around it. Ranged beats it.',
  artillery: 'Lobs big shots far, hurting groups and buildings. Melee beats it.',
  tower: 'Never moves. Shoots anything near it.',
};

export const SPELL_TEXT: Record<SpellKind, string> = {
  blast: 'Hits every enemy in a small circle.',
  heal: 'Heals your units in a circle. Your buildings there take half damage for 10 s.',
  rush: 'Your units in a circle move and hit faster. Your buildings there send units twice as fast for 10 s.',
};

export const ATTACK_NAMES: Record<AttackType, string> = {
  blade: 'Jab',
  shot: 'Shot',
  crush: 'Crush',
  spark: 'Spark',
  blast: 'Blast',
};

export const ARMOUR_NAMES: Record<ArmourType, string> = {
  light: 'Light',
  guarded: 'Guarded',
  plated: 'Plated',
  fort: 'Fort',
};

export const GAME_TITLE = 'Hallway Siege';
export const TAGLINE = 'The toy box against the nest in the wall. Build, then watch.';
