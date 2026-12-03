/**
 * The computer player. It plays through the same commands as a person, and only uses the
 * match's own seeded random, so a match with computer players stays reproducible.
 *
 * Plan: open with melee then ranged, then build a mix. After a while it looks at what the
 * other team fields most and builds the counter. It adds a tower when its castle is under
 * pressure, and casts a spell when a clash is big enough to be worth it.
 */
import {
  BUILDING_STATS,
  COUNTER_OF,
  DIFFICULTY,
  ECONOMY,
  PLOT_COLS,
  PLOT_ROWS,
  SPELL_STATS,
  TICK,
  UNIT_LIST,
  upgradeCost,
  rechargeCost,
  repairCost,
  sendNowCost,
  type BuildingKind,
  type SpellKind,
  type UnitKind,
} from './rules';
import { isCellFree, random, type Command, type Entity, type MatchState, type PlayerState, type Unit } from './simulation';

/**
 * Switches for balance experiments (tests and probes); the game uses the defaults.
 * `sendNow` is off: measured on 3 Dec, a computer that uses Send now (even only when behind)
 * keeps both teams at the unit cap and 8 of 8 equal matches stalled until the lights came on.
 * Without it, 8 of 8 ended with a fallen castle in 5:20 to 8:10. Send now is a tool for people.
 */
export const AI_SETTINGS = { sendNow: false, repair: true };

function pick<T>(state: MatchState, list: T[]): T {
  return list[Math.floor(random(state) * list.length)]!;
}

/** Free cells, front column (towards the middle) first for towers, back first for the rest. */
function freeCells(state: MatchState, p: PlayerState, front: boolean): number[] {
  const cells: number[] = [];
  for (let i = 0; i < PLOT_COLS * PLOT_ROWS; i++) if (isCellFree(state, p.id, i)) cells.push(i);
  const towardsMiddle = (cell: number) => {
    const col = cell % PLOT_COLS;
    return p.team === 0 ? col : PLOT_COLS - 1 - col;
  };
  cells.sort((a, b) => (front ? towardsMiddle(b) - towardsMiddle(a) : towardsMiddle(a) - towardsMiddle(b)) || a - b);
  return cells;
}

function enemyMix(state: MatchState, p: PlayerState): Record<UnitKind, number> {
  const mix: Record<UnitKind, number> = { melee: 0, ranged: 0, heavy: 0, champion: 0, artillery: 0 };
  for (const u of state.units) if (u.team !== p.team) mix[u.kind] += 1;
  for (const b of state.buildings) if (b.team !== p.team && b.kind !== 'tower') mix[b.kind as UnitKind] += 3;
  return mix;
}

function chooseBuilding(state: MatchState, p: PlayerState): BuildingKind {
  const mine = state.buildings.filter((b) => b.owner === p.id);
  if (mine.length === 0) return 'melee';
  if (mine.length === 1) return 'ranged';

  const castle = state.castles[p.team];
  const towers = mine.filter((b) => b.kind === 'tower').length;
  if (towers === 0 && castle.hp < castle.maxHp * 0.75) return 'tower';
  if (towers < 2 && state.time > 90 && random(state) < 0.08) return 'tower';

  const diff = DIFFICULTY[p.difficulty];
  if (state.time >= diff.counterAfter && random(state) < 0.65) {
    const mix = enemyMix(state, p);
    let top: UnitKind = 'melee';
    for (const k of UNIT_LIST) if (mix[k] > mix[top]) top = k;
    if (mix[top] > 0) return COUNTER_OF[top];
  }
  // Pricey kinds come up less often in the plain mix; the big ones only after two minutes.
  const mix: BuildingKind[] = ['melee', 'melee', 'ranged', 'ranged', 'heavy'];
  if (state.time > 120) mix.push('champion', 'artillery');
  return pick<BuildingKind>(state, mix);
}

function thinkBuild(state: MatchState, p: PlayerState, out: Command[]) {
  p.thinkLeft -= TICK;
  if (p.thinkLeft > 0) return;
  p.thinkLeft = DIFFICULTY[p.difficulty].thinkEvery * (0.75 + random(state) * 0.5);

  const want = chooseBuilding(state, p);
  const cells = freeCells(state, p, want === 'tower');

  // A castle in trouble comes first: repair it.
  const castle = state.castles[p.team];
  if (AI_SETTINGS.repair && castle.hp < castle.maxHp * 0.6 && p.gold >= repairCost(p.repairs)) {
    out.push({ kind: 'repair', player: p.id });
    return;
  }

  // Once the plot fills up (or now and then after the first minute), upgrade instead.
  if (!cells.length || (state.time > 60 && random(state) < 0.3)) {
    const mine = state.buildings.filter((b) => b.owner === p.id && upgradeCost(b.kind, b.level) !== null);
    if (!mine.length) {
      sendSpare(state, p, want, out);
      return;
    }
    // Prefer the kind it wants right now, then the lowest level.
    mine.sort((a, b) => Number(b.kind === want) - Number(a.kind === want) || a.level - b.level || a.id - b.id);
    const target = mine[0]!;
    if (p.gold >= upgradeCost(target.kind, target.level)!) {
      out.push({ kind: 'upgrade', player: p.id, building: target.id });
    }
    return;
  }
  if (p.gold >= BUILDING_STATS[want].cost) {
    out.push({ kind: 'build', player: p.id, cell: cells[0]!, building: want });
  }
  // Otherwise save up for it.
}

/**
 * Nothing left to build or upgrade: when its side is thin on the board (fewer than half its
 * units out), spend spare gold on sending units now, wanted kind first. Used freely, Send now
 * keeps both sides at the unit cap and nobody ever breaks through, so it is a way back, not
 * a way to win more.
 */
function sendSpare(state: MatchState, p: PlayerState, want: BuildingKind, out: Command[]) {
  if (!AI_SETTINGS.sendNow) return;
  if (state.units.filter((u) => u.owner === p.id).length >= ECONOMY.unitCap * 0.5) return;
  const mine = state.buildings
    .filter((b) => b.owner === p.id && b.kind !== 'tower')
    .sort((a, b) => Number(b.kind === want) - Number(a.kind === want) || a.id - b.id);
  let gold = p.gold;
  for (const b of mine.slice(0, 2)) {
    const cost = sendNowCost(b.kind, b.level);
    if (gold < cost) break;
    gold -= cost;
    out.push({ kind: 'sendNow', player: p.id, building: b.id });
  }
}

/** The unit with the most others of the given team near it, and that count. */
function densest(units: Unit[], radius: number): { at: Entity | null; count: number } {
  const r2 = radius * radius;
  let at: Entity | null = null;
  let count = 0;
  for (const a of units) {
    let n = 0;
    for (const b of units) if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r2) n++;
    if (n > count) {
      count = n;
      at = a;
    }
  }
  return { at, count };
}

/** Cast at a point, missed by up to `aimMiss` of the radius in a random direction. */
function castAt(state: MatchState, p: PlayerState, spell: SpellKind, at: Entity, out: Command[]) {
  const miss = DIFFICULTY[p.difficulty].aimMiss * SPELL_STATS[spell].radius * random(state);
  const angle = random(state) * Math.PI * 2;
  out.push({ kind: 'cast', player: p.id, spell, x: at.x + Math.cos(angle) * miss, y: at.y + Math.sin(angle) * miss });
}

function thinkSpells(state: MatchState, p: PlayerState, out: Command[]) {
  p.spellThinkLeft -= TICK;
  if (p.spellThinkLeft > 0) return;
  const diff = DIFFICULTY[p.difficulty];
  p.spellThinkLeft = diff.spellEvery;

  const enemies = state.units.filter((u) => u.team !== p.team);
  const friends = state.units.filter((u) => u.team === p.team);

  // With gold to spare, buy the blast back when a big crowd is there.
  if (p.spellCooldown.blast > 0 && p.gold >= rechargeCost(p.recharges.blast) + 300 && diff.spellCrowd < Infinity) {
    const d = densest(enemies, SPELL_STATS.blast.radius);
    if (d.at && d.count >= diff.spellCrowd + 2) out.push({ kind: 'recharge', player: p.id, spell: 'blast' });
  }
  if (p.spellCooldown.blast <= 0) {
    const d = densest(enemies, SPELL_STATS.blast.radius);
    if (d.at && d.count >= diff.spellCrowd) {
      castAt(state, p, 'blast', d.at, out);
      return;
    }
  }
  if (p.spellCooldown.heal <= 0) {
    const hurt = friends.filter((u) => u.hp < u.maxHp * 0.6);
    const d = densest(hurt, SPELL_STATS.heal.radius);
    if (d.at && d.count >= diff.spellCrowd - 1) {
      castAt(state, p, 'heal', d.at, out);
      return;
    }
  }
  if (p.spellCooldown.rush <= 0) {
    const fighting = friends.filter((u) => u.target && u.target.team !== p.team && (u.target as Unit).type === 'unit');
    const d = densest(fighting, SPELL_STATS.rush.radius);
    if (d.at && d.count >= diff.spellCrowd + 1) {
      castAt(state, p, 'rush', d.at, out);
    }
  }
}

export function aiThink(state: MatchState, p: PlayerState): Command[] {
  const out: Command[] = [];
  thinkBuild(state, p, out);
  thinkSpells(state, p, out);
  return out;
}
