/**
 * Hallway Siege rules. Plain ids and numbers only: no names, art or flavour. Those live in
 * the theme layer (`theme.ts`), so the toys and mice can be swapped without touching balance.
 *
 * Distances are in board pixels (the board is BOARD_W x BOARD_H), time in seconds.
 */

export const TICK = 1 / 20;
export const BOARD_W = 960;
export const BOARD_H = 540;

export type TeamId = 0 | 1;
export type PlayerId = 0 | 1 | 2 | 3;
export type BuildingKind = 'melee' | 'ranged' | 'heavy' | 'champion' | 'artillery' | 'tower';
export type UnitKind = Exclude<BuildingKind, 'tower'>;
export type AttackType = 'blade' | 'shot' | 'crush' | 'spark' | 'blast';
export type ArmourType = 'light' | 'guarded' | 'plated' | 'fort';
export type SpellKind = 'blast' | 'heal' | 'rush';
export type Difficulty = 'easy' | 'normal' | 'hard';

export const BUILDING_LIST: BuildingKind[] = ['melee', 'ranged', 'heavy', 'champion', 'artillery', 'tower'];
export const UNIT_LIST: UnitKind[] = ['melee', 'ranged', 'heavy', 'champion', 'artillery'];
export const SPELL_LIST: SpellKind[] = ['blast', 'heal', 'rush'];

/** Damage multiplier: DAMAGE_TABLE[attack][armour]. Melee > ranged > heavy > melee. */
export const DAMAGE_TABLE: Record<AttackType, Record<ArmourType, number>> = {
  blade: { light: 1.5, guarded: 1, plated: 0.5, fort: 0.5 },
  shot: { light: 1, guarded: 0.75, plated: 1.75, fort: 0.5 },
  crush: { light: 0.5, guarded: 1.5, plated: 1, fort: 1.5 },
  spark: { light: 1, guarded: 1, plated: 1, fort: 0.25 },
  blast: { light: 1.25, guarded: 1.25, plated: 0.75, fort: 1.25 },
};

/** Which unit kind beats which, for the computer player and the in-game hint. */
export const COUNTER_OF: Record<UnitKind, UnitKind> = {
  ranged: 'melee',
  heavy: 'ranged',
  melee: 'heavy',
  champion: 'ranged',
  artillery: 'melee',
};

export interface UnitStats {
  hp: number;
  damage: number;
  /** Seconds between hits. */
  cooldown: number;
  /** Reach, measured from the edge of the target. */
  range: number;
  /** How far it notices enemies. */
  sight: number;
  speed: number;
  radius: number;
  attack: AttackType;
  armour: ArmourType;
  /** Champion: also hits every enemy unit this close to its target, for `splashShare` of the damage. */
  cleave?: number;
  /** Artillery: hits every enemy (units and buildings) this close to where the shot lands. */
  splash?: number;
  splashShare?: number;
}

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  melee: { hp: 230, damage: 19, cooldown: 1, range: 6, sight: 120, speed: 21, radius: 14, attack: 'blade', armour: 'guarded' },
  ranged: { hp: 130, damage: 17, cooldown: 1.2, range: 100, sight: 140, speed: 19, radius: 13, attack: 'shot', armour: 'light' },
  heavy: { hp: 540, damage: 34, cooldown: 1.6, range: 8, sight: 120, speed: 14, radius: 19, attack: 'crush', armour: 'plated' },
  // The big ones. Champion: huge, slow, bites everything around its target. Weak to ranged.
  champion: {
    hp: 1500, damage: 50, cooldown: 2, range: 10, sight: 130, speed: 12, radius: 26,
    attack: 'crush', armour: 'plated', cleave: 30, splashShare: 0.6,
  },
  // Artillery: lobs a big shot far, hurting everything where it lands. Fragile: melee catches it.
  artillery: {
    hp: 320, damage: 38, cooldown: 3, range: 180, sight: 190, speed: 13, radius: 17,
    attack: 'blast', armour: 'light', splash: 34, splashShare: 0.6,
  },
};

export interface BuildingStats {
  cost: number;
  hp: number;
  /** Seconds between units sent (production buildings only). */
  trainTime?: number;
  /** Towers shoot like a unit that never walks. */
  tower?: { damage: number; cooldown: number; range: number; attack: AttackType };
}

export const BUILDING_STATS: Record<BuildingKind, BuildingStats> = {
  melee: { cost: 90, hp: 300, trainTime: 18 },
  ranged: { cost: 115, hp: 280, trainTime: 23 },
  heavy: { cost: 195, hp: 380, trainTime: 36 },
  champion: { cost: 370, hp: 480, trainTime: 50 },
  artillery: { cost: 320, hp: 420, trainTime: 42 },
  tower: { cost: 345, hp: 600, tower: { damage: 22, cooldown: 0.9, range: 130, attack: 'spark' } },
};

export const BUILDING_SIZE = 30;

export const CASTLE = {
  hp: 5000,
  radius: 40,
  armour: 'fort' as ArmourType,
  /**
   * The castle defends itself: a volley at the nearest few attackers every second, so a
   * broken front line does not mean an instant loss.
   */
  damage: 30,
  shots: 3,
  cooldown: 1,
  range: 140,
  attack: 'spark' as AttackType,
};

export const ECONOMY = {
  /** Just enough for the opening pair: one melee and one ranged building. */
  startGold: 205,
  /** Income is paid every incomeEvery seconds. */
  incomeEvery: 5,
  baseIncome: 12,
  /**
   * Part of a building's price added to its owner's income for good. Income and bounties are
   * shares of the price, so when prices change, change these too: otherwise dearer buildings
   * also pay more, and most of the change cancels out.
   * Upgrades do not raise income: when they did, each one paid for the next faster and faster,
   * and everything was at the top level with a third of the match still to go.
   */
  buildingIncomeShare: 0.052,
  /** Living units per player, to keep the board readable and the frame rate up. */
  unitCap: 40,
};

export interface SpellStats {
  cooldown: number;
  radius: number;
  /** blast: damage; heal: hit points; rush: speed and attack-speed bonus. */
  power: number;
  /** rush only: seconds. */
  duration?: number;
  /**
   * What the spell does to your own buildings in the circle, for `buildingTime` seconds:
   * heal: they take this share less damage; rush: they train this much faster (1 = twice as fast).
   */
  buildingEffect?: number;
  buildingTime?: number;
}

export const SPELL_STATS: Record<SpellKind, SpellStats> = {
  blast: { cooldown: 28, radius: 46, power: 120 },
  heal: { cooldown: 45, radius: 55, power: 90, buildingEffect: 0.5, buildingTime: 10 },
  rush: { cooldown: 50, radius: 60, power: 0.3, duration: 5, buildingEffect: 1, buildingTime: 10 },
};

/** Spells start partly charged so they matter in the first clash. */
export const SPELL_START_CHARGE = 0.5;

/** From this time castles take double damage. */
export const SUDDEN_DEATH_AT = 480;
/**
 * When the lights come on the match ends: the team whose castle has more health left wins,
 * and if that is level, the team with more kills. Most matches end long before.
 */
export const LIGHTS_ON_AT = 600;

/** Buildings can be upgraded twice. Each level makes its units (or its shots) stronger. */
export const MAX_LEVEL = 3;
export const LEVEL_BONUS = 0.3;
/**
 * Upgrade price as a multiple of the building's price: to level 2, then to level 3. This is
 * what gold goes into for the second half of a match, so it sets when a player is maxed out.
 */
export const UPGRADE_COST_MULT = [1.5, 2];

export function upgradeCost(kind: BuildingKind, level: number): number | null {
  if (level >= MAX_LEVEL) return null;
  return Math.round((BUILDING_STATS[kind].cost * UPGRADE_COST_MULT[level - 1]!) / 5) * 5;
}

export function levelMult(level: number): number {
  return 1 + LEVEL_BONUS * (level - 1);
}

/** Gold for a kill, so the team that wins fights can build more and push. */
export const BOUNTY_SHARE = { unit: 0.061, building: 0.13 };

/**
 * Gold that stays useful all match.
 * - Send now: a building finishes the unit it is training at once and starts the next one
 *   from scratch, for a share of its price (more at higher levels, since the unit is
 *   stronger). At most one extra unit per training cycle; still limited by the unit cap.
 * - Repair: heal your team's castle; each repair by the same player costs a bit more.
 */
export const SEND_NOW_SHARE = 0.5;
export const REPAIR = { hp: 500, cost: 175, costStep: 60 };

export function sendNowCost(kind: BuildingKind, level: number): number {
  return Math.round(BUILDING_STATS[kind].cost * SEND_NOW_SHARE * levelMult(level));
}

/** Recharge: pay to make a spell ready at once; each recharge of that spell costs more. */
export const RECHARGE = { cost: 140, costStep: 70 };

export function rechargeCost(done: number): number {
  return RECHARGE.cost + RECHARGE.costStep * done;
}

export function repairCost(repairsDone: number): number {
  return REPAIR.cost + REPAIR.costStep * repairsDone;
}

/**
 * Home ground: units fighting near their own castle hit harder and take less damage, so a
 * small lead does not roll straight through to the castle. It covers the plots.
 */
export const HOME = { radius: 230, damage: 1.15, taken: 0.9 };

/**
 * How the computer plays. `spellEvery`: seconds between looks for a good spell target;
 * `spellCrowd`: how many units a spell must catch before it is worth casting;
 * `aimMiss`: how far off it aims, as a share of the spell's radius; `startAfter`: seconds before
 * the opponents place their first building, so a person has time to look around;
 * `rampPerMinute`: income share added every minute, so Hard starts gentler and grows.
 */
export const DIFFICULTY: Record<
  Difficulty,
  {
    incomeMult: number;
    rampPerMinute: number;
    startAfter: number;
    thinkEvery: number;
    counterAfter: number;
    spellEvery: number;
    spellCrowd: number;
    aimMiss: number;
  }
> = {
  // Easy mice never cast.
  easy: { incomeMult: 0.62, rampPerMinute: 0, startAfter: 15, thinkEvery: 3.5, counterAfter: 150, spellEvery: 8, spellCrowd: Infinity, aimMiss: 1 },
  normal: { incomeMult: 0.79, rampPerMinute: 0.02, startAfter: 12, thinkEvery: 3.2, counterAfter: 130, spellEvery: 5, spellCrowd: 8, aimMiss: 0.9 },
  hard: { incomeMult: 0.8, rampPerMinute: 0.08, startAfter: 15, thinkEvery: 2, counterAfter: 90, spellEvery: 1.5, spellCrowd: 5, aimMiss: 0.3 },
};

/** Each player builds on a small grid of cells next to their team's castle. */
export const PLOT_COLS = 3;
export const PLOT_ROWS = 4;
export const PLOT_CELL = 36;

export const TEAM_OF: Record<PlayerId, TeamId> = { 0: 0, 1: 0, 2: 1, 3: 1 };
export const PLAYERS: PlayerId[] = [0, 1, 2, 3];

export function castlePos(team: TeamId) {
  return { x: team === 0 ? 70 : BOARD_W - 70, y: BOARD_H / 2 };
}

/** Top-left corner of a player's plot. Players 0 and 2 build at the top, 1 and 3 at the bottom. */
export function plotOrigin(player: PlayerId) {
  const team = TEAM_OF[player];
  const top = player === 0 || player === 2;
  const w = PLOT_COLS * PLOT_CELL;
  const h = PLOT_ROWS * PLOT_CELL;
  const x = team === 0 ? 130 : BOARD_W - 130 - w;
  const y = top ? 40 : BOARD_H - 40 - h;
  return { x, y };
}

export function cellCenter(player: PlayerId, cell: number) {
  const o = plotOrigin(player);
  const col = cell % PLOT_COLS;
  const row = Math.floor(cell / PLOT_COLS);
  return { x: o.x + col * PLOT_CELL + PLOT_CELL / 2, y: o.y + row * PLOT_CELL + PLOT_CELL / 2 };
}

/** The plot cell under a board point, or -1. */
export function cellAt(player: PlayerId, x: number, y: number): number {
  const o = plotOrigin(player);
  const col = Math.floor((x - o.x) / PLOT_CELL);
  const row = Math.floor((y - o.y) / PLOT_CELL);
  if (col < 0 || row < 0 || col >= PLOT_COLS || row >= PLOT_ROWS) return -1;
  return row * PLOT_COLS + col;
}
