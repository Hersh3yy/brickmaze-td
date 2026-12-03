/**
 * Hallway Siege simulation: pure, headless and deterministic. No DOM, no Vue, no Math.random.
 *
 * The match only changes through `step()`, and players only act through commands (build,
 * cast). With the same seed and the same commands at the same ticks, two runs play exactly
 * the same match. Later online play can lean on that: only the commands need to travel.
 */
import { aiThink } from './ai';
import {
  BOUNTY_SHARE,
  BUILDING_SIZE,
  BUILDING_STATS,
  CASTLE,
  DAMAGE_TABLE,
  DIFFICULTY,
  ECONOMY,
  LIGHTS_ON_AT,
  PLAYERS,
  PLOT_COLS,
  PLOT_ROWS,
  SPELL_LIST,
  SPELL_START_CHARGE,
  SPELL_STATS,
  SUDDEN_DEATH_AT,
  TEAM_OF,
  TICK,
  UNIT_STATS,
  castlePos,
  cellCenter,
  levelMult,
  rechargeCost,
  repairCost,
  sendNowCost,
  upgradeCost,
  HOME,
  REPAIR,
  type ArmourType,
  type AttackType,
  type BuildingKind,
  type Difficulty,
  type PlayerId,
  type SpellKind,
  type TeamId,
  type UnitKind,
} from './rules';

export interface Entity {
  id: number;
  team: TeamId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  armour: ArmourType;
}

export interface Unit extends Entity {
  type: 'unit';
  kind: UnitKind;
  owner: PlayerId;
  /** Level of the building that sent it. */
  level: number;
  /** Position at the previous tick, so the renderer can draw smoothly between ticks. */
  px: number;
  py: number;
  cooldownLeft: number;
  target: Entity | null;
  rushUntil: number;
  facing: 1 | -1;
  /** True while walking, for the walk animation. */
  moving: boolean;
  /** Time of the last hit taken, for the flash. */
  hurtAt: number;
  /** Time of its last attack, for the lunge or recoil. */
  attackAt: number;
  /** Angle it last faced (0 = right, π/2 = down the screen), for the 3D models. */
  angle: number;
}

export interface Building extends Entity {
  type: 'building';
  kind: BuildingKind;
  owner: PlayerId;
  cell: number;
  level: number;
  trainLeft: number;
  cooldownLeft: number;
  hurtAt: number;
  attackAt: number;
  /** Patch-Up: takes less damage until this time. */
  armourUntil: number;
  /** Full Wind-Up: trains faster until this time. */
  rushUntil: number;
}

export interface Castle extends Entity {
  type: 'castle';
  cooldownLeft: number;
  hurtAt: number;
}

export interface PlayerState {
  id: PlayerId;
  team: TeamId;
  isComputer: boolean;
  /** Only used by computer players: how it plays. Teammates of people always play Normal. */
  difficulty: Difficulty;
  /** Opponents of the people earn by their difficulty; people and their teammates earn in full. */
  earnsByDifficulty: boolean;
  gold: number;
  /** Paid every ECONOMY.incomeEvery seconds. */
  income: number;
  spellCooldown: Record<SpellKind, number>;
  thinkLeft: number;
  spellThinkLeft: number;
  /** Castle repairs this player bought; each one costs a bit more. */
  repairs: number;
  /** Spell recharges bought, per spell; each one costs a bit more. */
  recharges: Record<SpellKind, number>;
  /** Totals for the end screen. */
  built: number;
  sent: number;
  kills: number;
}

/** How hard a hit landed against the target's armour: a counter, plain, or a poor match. */
export type HitPower = 'strong' | 'normal' | 'weak';
/** What flies: a unit's shot, a tower's or castle's bolt. */
export type ShotStyle = 'unit' | 'tower' | 'castle';

export type Fx =
  | { kind: 'shot'; style: ShotStyle; big: boolean; power: HitPower; x: number; y: number; x2: number; y2: number; team: TeamId; ttl: number; life: number }
  | { kind: 'hit'; power: HitPower; heavy: boolean; x: number; y: number; team: TeamId; ttl: number; life: number }
  | { kind: 'death'; unit: UnitKind; angle: number; x: number; y: number; team: TeamId; ttl: number; life: number }
  | { kind: 'rubble'; x: number; y: number; team: TeamId; ttl: number; life: number }
  | { kind: 'spell'; spell: SpellKind; x: number; y: number; radius: number; team: TeamId; ttl: number; life: number };

export type Command =
  | { kind: 'build'; player: PlayerId; cell: number; building: BuildingKind }
  | { kind: 'cast'; player: PlayerId; spell: SpellKind; x: number; y: number }
  | { kind: 'upgrade'; player: PlayerId; building: number }
  | { kind: 'sendNow'; player: PlayerId; building: number }
  | { kind: 'repair'; player: PlayerId }
  | { kind: 'recharge'; player: PlayerId; spell: SpellKind };

export type SimEvent =
  | { kind: 'built'; player: PlayerId; building: BuildingKind }
  | { kind: 'upgraded'; player: PlayerId; level: number }
  | { kind: 'rejected'; player: PlayerId; reason: 'gold' | 'cell' | 'cooldown' | 'level' | 'cap' | 'full' }
  | { kind: 'sentNow'; player: PlayerId }
  | { kind: 'repaired'; player: PlayerId }
  | { kind: 'recharged'; player: PlayerId; spell: SpellKind }
  | { kind: 'spell'; player: PlayerId; spell: SpellKind }
  | { kind: 'buildingLost'; player: PlayerId }
  | { kind: 'castleHit'; team: TeamId }
  | { kind: 'end'; winner: TeamId; lightsOn: boolean };

export interface MatchState {
  seed: number;
  rng: number;
  tick: number;
  time: number;
  nextId: number;
  players: PlayerState[];
  units: Unit[];
  buildings: Building[];
  castles: [Castle, Castle];
  fx: Fx[];
  /** Commands waiting for the next tick. */
  queue: Command[];
  /** Filled during a step; the caller reads and clears it. */
  events: SimEvent[];
  incomeLeft: number;
  winner: TeamId | null;
  /** True when the match ended on time rather than by a fallen castle. */
  lightsOn: boolean;
}

export interface MatchOptions {
  seed: number;
  /** Which players a person controls. The rest are computer players. */
  humans?: PlayerId[];
  /** Difficulty of the computer players on the other team (teammates always play normal). */
  difficulty?: Difficulty;
}

/** mulberry32, kept in the state so a match can be saved and replayed. */
export function random(state: MatchState): number {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeCastle(id: number, team: TeamId): Castle {
  const p = castlePos(team);
  return {
    type: 'castle',
    id,
    team,
    x: p.x,
    y: p.y,
    hp: CASTLE.hp,
    maxHp: CASTLE.hp,
    radius: CASTLE.radius,
    armour: CASTLE.armour,
    cooldownLeft: 0,
    hurtAt: -9,
  };
}

export function createMatch(opts: MatchOptions): MatchState {
  const humans = opts.humans ?? [0];
  const enemyDifficulty = opts.difficulty ?? 'normal';
  const humanTeam = humans.length ? TEAM_OF[humans[0]!] : 0;
  const players: PlayerState[] = PLAYERS.map((id) => {
    const team = TEAM_OF[id];
    const spellCooldown = {} as Record<SpellKind, number>;
    for (const s of SPELL_LIST) spellCooldown[s] = SPELL_STATS[s].cooldown * (1 - SPELL_START_CHARGE);
    return {
      id,
      team,
      isComputer: !humans.includes(id),
      difficulty: team === humanTeam ? 'normal' : enemyDifficulty,
      earnsByDifficulty: humans.length > 0 && team !== humanTeam,
      gold: ECONOMY.startGold,
      income: ECONOMY.baseIncome,
      spellCooldown,
      // Opponents wait a little before their first building (see DIFFICULTY.startAfter);
      // teammates start at once. Spread out so they do not all act on the same tick.
      thinkLeft: (team === humanTeam ? 0.6 : DIFFICULTY[enemyDifficulty].startAfter) + id * 0.35,
      spellThinkLeft: 1 + id * 0.25,
      repairs: 0,
      recharges: { blast: 0, heal: 0, rush: 0 },
      built: 0,
      sent: 0,
      kills: 0,
    };
  });
  return {
    seed: opts.seed,
    rng: opts.seed >>> 0,
    tick: 0,
    time: 0,
    nextId: 3,
    players,
    units: [],
    buildings: [],
    castles: [makeCastle(1, 0), makeCastle(2, 1)],
    fx: [],
    queue: [],
    events: [],
    incomeLeft: ECONOMY.incomeEvery,
    winner: null,
    lightsOn: false,
  };
}

/** Queue a command; it is checked and applied at the start of the next tick. */
export function sendCommand(state: MatchState, cmd: Command) {
  state.queue.push(cmd);
}

export function isCellFree(state: MatchState, player: PlayerId, cell: number): boolean {
  if (cell < 0 || cell >= PLOT_COLS * PLOT_ROWS) return false;
  return !state.buildings.some((b) => b.owner === player && b.cell === cell);
}

function applyCommand(state: MatchState, cmd: Command) {
  const p = state.players[cmd.player];
  if (!p) return;
  if (cmd.kind === 'build') {
    const stats = BUILDING_STATS[cmd.building];
    if (!isCellFree(state, cmd.player, cmd.cell)) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'cell' });
      return;
    }
    if (p.gold < stats.cost) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'gold' });
      return;
    }
    p.gold -= stats.cost;
    p.income += stats.cost * ECONOMY.buildingIncomeShare;
    p.built++;
    const c = cellCenter(cmd.player, cmd.cell);
    state.buildings.push({
      type: 'building',
      id: state.nextId++,
      kind: cmd.building,
      owner: cmd.player,
      team: p.team,
      cell: cmd.cell,
      level: 1,
      x: c.x,
      y: c.y,
      hp: stats.hp,
      maxHp: stats.hp,
      radius: BUILDING_SIZE / 2,
      armour: 'fort',
      // The first unit comes out a little sooner than the rest.
      trainLeft: (stats.trainTime ?? 0) * 0.5,
      cooldownLeft: 0,
      hurtAt: -9,
      attackAt: -9,
      armourUntil: -1,
      rushUntil: -1,
    });
    state.events.push({ kind: 'built', player: cmd.player, building: cmd.building });
    return;
  }
  if (cmd.kind === 'sendNow') {
    const b = state.buildings.find((x) => x.id === cmd.building && x.owner === cmd.player);
    if (!b || b.kind === 'tower') return;
    const cost = sendNowCost(b.kind, b.level);
    if (state.units.filter((u) => u.owner === cmd.player).length >= ECONOMY.unitCap) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'cap' });
      return;
    }
    if (p.gold < cost) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'gold' });
      return;
    }
    p.gold -= cost;
    spawnUnit(state, b, b.kind as UnitKind);
    // It finishes the unit in training now; the next one starts from scratch.
    b.trainLeft = BUILDING_STATS[b.kind].trainTime ?? 0;
    state.events.push({ kind: 'sentNow', player: cmd.player });
    return;
  }
  if (cmd.kind === 'repair') {
    const castle = state.castles[p.team];
    const cost = repairCost(p.repairs);
    // No more repairs once the lights start coming on.
    if (state.time >= SUDDEN_DEATH_AT) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'cooldown' });
      return;
    }
    if (castle.hp >= castle.maxHp) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'full' });
      return;
    }
    if (p.gold < cost) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'gold' });
      return;
    }
    p.gold -= cost;
    p.repairs++;
    castle.hp = Math.min(castle.maxHp, castle.hp + REPAIR.hp);
    state.fx.push({ kind: 'spell', spell: 'heal', x: castle.x, y: castle.y, radius: 60, team: p.team, ttl: 0.9, life: 0.9 });
    state.events.push({ kind: 'repaired', player: cmd.player });
    return;
  }
  if (cmd.kind === 'recharge') {
    const cost = rechargeCost(p.recharges[cmd.spell]);
    if (p.spellCooldown[cmd.spell] <= 0) return;
    if (p.gold < cost) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'gold' });
      return;
    }
    p.gold -= cost;
    p.recharges[cmd.spell]++;
    p.spellCooldown[cmd.spell] = 0;
    state.events.push({ kind: 'recharged', player: cmd.player, spell: cmd.spell });
    return;
  }
  if (cmd.kind === 'upgrade') {
    const b = state.buildings.find((x) => x.id === cmd.building && x.owner === cmd.player);
    if (!b) return;
    const cost = upgradeCost(b.kind, b.level);
    if (cost === null) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'level' });
      return;
    }
    if (p.gold < cost) {
      state.events.push({ kind: 'rejected', player: cmd.player, reason: 'gold' });
      return;
    }
    p.gold -= cost;
    p.income += cost * ECONOMY.buildingIncomeShare;
    b.level++;
    const grow = levelMult(b.level) / levelMult(b.level - 1);
    b.maxHp = Math.round(b.maxHp * grow);
    b.hp = Math.round(b.hp * grow);
    state.events.push({ kind: 'upgraded', player: cmd.player, level: b.level });
    return;
  }
  if (p.spellCooldown[cmd.spell] > 0) {
    state.events.push({ kind: 'rejected', player: cmd.player, reason: 'cooldown' });
    return;
  }
  const s = SPELL_STATS[cmd.spell];
  p.spellCooldown[cmd.spell] = s.cooldown;
  const r2 = s.radius * s.radius;
  const inside = (e: Entity) => (e.x - cmd.x) ** 2 + (e.y - cmd.y) ** 2 <= r2;
  if (cmd.spell === 'blast') {
    for (const u of state.units) if (u.team !== p.team && inside(u)) hurt(state, u, s.power, p.id);
    for (const b of state.buildings) if (b.team !== p.team && inside(b)) hurt(state, b, s.power * 0.5, p.id);
  } else if (cmd.spell === 'heal') {
    for (const u of state.units) if (u.team === p.team && inside(u)) u.hp = Math.min(u.maxHp, u.hp + s.power);
    for (const b of state.buildings) if (b.team === p.team && inside(b)) b.armourUntil = state.time + (s.buildingTime ?? 0);
  } else {
    for (const u of state.units) if (u.team === p.team && inside(u)) u.rushUntil = state.time + (s.duration ?? 0);
    for (const b of state.buildings) if (b.team === p.team && inside(b)) b.rushUntil = state.time + (s.buildingTime ?? 0);
  }
  state.fx.push({ kind: 'spell', spell: cmd.spell, x: cmd.x, y: cmd.y, radius: s.radius, team: p.team, ttl: 0.9, life: 0.9 });
  state.events.push({ kind: 'spell', player: p.id, spell: cmd.spell });
}

function hurt(state: MatchState, target: Entity, amount: number, by: PlayerId | -1) {
  if (target.hp <= 0) return;
  const b = target as Building;
  if (b.type === 'building' && b.armourUntil > state.time) amount *= 1 - (SPELL_STATS.heal.buildingEffect ?? 0);
  target.hp -= amount;
  (target as Unit).hurtAt = state.time;
  if (target.hp <= 0 && by >= 0) {
    const killer = state.players[by as PlayerId]!;
    const t = target as Unit | Building;
    if (t.type === 'unit') {
      killer.kills++;
      killer.gold += Math.round(BUILDING_STATS[t.kind].cost * BOUNTY_SHARE.unit);
    } else if (t.type === 'building') {
      killer.gold += Math.round(BUILDING_STATS[t.kind].cost * BOUNTY_SHARE.building);
    }
  }
  if ((target as Castle).type === 'castle') state.events.push({ kind: 'castleHit', team: target.team });
}

/** Whether a point is on its team's home ground (near its own castle). */
function atHome(state: MatchState, e: Entity): boolean {
  // From sudden death on there is no home ground any more, so an even match gets decided.
  if (state.time >= SUDDEN_DEATH_AT) return false;
  const c = state.castles[e.team];
  return (e.x - c.x) ** 2 + (e.y - c.y) ** 2 <= HOME.radius * HOME.radius;
}

function strike(state: MatchState, target: Entity, base: number, attack: AttackType, by: PlayerId | -1, from?: Unit): HitPower {
  const mult = DAMAGE_TABLE[attack][target.armour];
  let amount = base * mult;
  // Home ground works for units only: an attacker at home hits harder, a defender at home takes less.
  if (from && atHome(state, from)) amount *= HOME.damage;
  if ((target as Unit).type === 'unit' && atHome(state, target)) amount *= HOME.taken;
  if ((target as Castle).type === 'castle' && state.time >= SUDDEN_DEATH_AT) amount *= 2;
  hurt(state, target, amount, by);
  return mult > 1 ? 'strong' : mult < 1 ? 'weak' : 'normal';
}

function gap(a: Entity, b: Entity): number {
  return Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
}

/** Nearest enemy unit in sight, else nearest enemy building in sight, else the enemy castle. */
function findTarget(state: MatchState, from: Entity, sight: number, unitsOnly = false): Entity | null {
  let best: Entity | null = null;
  let bestD = sight;
  for (const u of state.units) {
    if (u.team === from.team || u.hp <= 0) continue;
    const d = gap(from, u);
    if (d < bestD) {
      bestD = d;
      best = u;
    }
  }
  if (best || unitsOnly) return best;
  bestD = sight;
  for (const b of state.buildings) {
    if (b.team === from.team || b.hp <= 0) continue;
    const d = gap(from, b);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best ?? state.castles[from.team === 0 ? 1 : 0];
}

/** Put a unit on the board. Buildings call this; tests use it to stage a fight. */
export function addUnit(state: MatchState, kind: UnitKind, owner: PlayerId, x: number, y: number, level = 1): Unit {
  const s = UNIT_STATS[kind];
  const team = TEAM_OF[owner];
  const hp = Math.round(s.hp * levelMult(level));
  const unit: Unit = {
    type: 'unit',
    id: state.nextId++,
    kind,
    owner,
    team,
    level,
    x,
    y,
    px: x,
    py: y,
    hp,
    maxHp: hp,
    radius: s.radius,
    armour: s.armour,
    cooldownLeft: random(state) * 0.3,
    target: null,
    rushUntil: -1,
    facing: team === 0 ? 1 : -1,
    moving: true,
    hurtAt: -9,
    attackAt: -9,
    angle: team === 0 ? 0 : Math.PI,
  };
  state.units.push(unit);
  return unit;
}

function spawnUnit(state: MatchState, b: Building, kind: UnitKind) {
  const s = UNIT_STATS[kind];
  const dir = b.team === 0 ? 1 : -1;
  const jitter = (random(state) - 0.5) * 10;
  addUnit(state, kind, b.owner, b.x + dir * (BUILDING_SIZE / 2 + s.radius + 2), b.y + jitter, b.level);
  state.players[b.owner]!.sent++;
}

function stepBuildings(state: MatchState) {
  const living = new Map<PlayerId, number>();
  for (const u of state.units) living.set(u.owner, (living.get(u.owner) ?? 0) + 1);
  for (const b of state.buildings) {
    const stats = BUILDING_STATS[b.kind];
    if (stats.trainTime) {
      b.trainLeft -= TICK * (b.rushUntil > state.time ? 1 + (SPELL_STATS.rush.buildingEffect ?? 0) : 1);
      if (b.trainLeft <= 0) {
        b.trainLeft += stats.trainTime;
        if ((living.get(b.owner) ?? 0) < ECONOMY.unitCap) {
          spawnUnit(state, b, b.kind as UnitKind);
          living.set(b.owner, (living.get(b.owner) ?? 0) + 1);
        }
      }
    }
    if (stats.tower) {
      b.cooldownLeft -= TICK;
      if (b.cooldownLeft <= 0) {
        const t = findTarget(state, b, stats.tower.range, true);
        if (t) {
          b.cooldownLeft = stats.tower.cooldown;
          b.attackAt = state.time;
          const power = strike(state, t, stats.tower.damage * levelMult(b.level), stats.tower.attack, b.owner);
          state.fx.push({ kind: 'shot', style: 'tower', big: false, power, x: b.x, y: b.y - 14, x2: t.x, y2: t.y, team: b.team, ttl: 0.16, life: 0.16 });
        }
      }
    }
  }
}

function stepCastles(state: MatchState) {
  for (const c of state.castles) {
    c.cooldownLeft -= TICK;
    if (c.cooldownLeft > 0) continue;
    const near = state.units
      .filter((u) => u.team !== c.team && gap(c, u) <= CASTLE.range)
      .sort((a, b) => gap(c, a) - gap(c, b) || a.id - b.id)
      .slice(0, CASTLE.shots);
    if (!near.length) continue;
    c.cooldownLeft = CASTLE.cooldown;
    for (const t of near) {
      const power = strike(state, t, CASTLE.damage, CASTLE.attack, -1);
      state.fx.push({ kind: 'shot', style: 'castle', big: false, power, x: c.x, y: c.y - 30, x2: t.x, y2: t.y, team: c.team, ttl: 0.3, life: 0.3 });
    }
  }
}

function stepUnits(state: MatchState) {
  for (const u of state.units) {
    u.px = u.x;
    u.py = u.y;
    const s = UNIT_STATS[u.kind];
    const rushed = u.rushUntil > state.time;
    const speedMult = rushed ? 1 + SPELL_STATS.rush.power : 1;
    // Look again every half second (staggered by id), or when the target is gone.
    if (!u.target || u.target.hp <= 0 || (state.tick + u.id) % 10 === 0) {
      u.target = findTarget(state, u, s.sight);
    }
    const t = u.target;
    u.cooldownLeft -= TICK * speedMult;
    if (!t) {
      u.moving = false;
      continue;
    }
    const d = gap(u, t);
    if (d <= s.range) {
      u.moving = false;
      u.facing = t.x >= u.x ? 1 : -1;
      u.angle = Math.atan2(t.y - u.y, t.x - u.x);
      if (u.cooldownLeft <= 0) {
        u.cooldownLeft = s.cooldown;
        u.attackAt = state.time;
        const dmg = s.damage * levelMult(u.level);
        const power = strike(state, t, dmg, s.attack, u.owner, u);
        // Splash (artillery) and cleave (champion) hurt the enemies around the target too.
        const around = s.splash ?? s.cleave;
        if (around) {
          const r2 = around * around;
          for (const o of [...state.units, ...(s.splash ? state.buildings : [])]) {
            if (o === t || o.team === u.team || o.hp <= 0) continue;
            if ((o.x - t.x) ** 2 + (o.y - t.y) ** 2 <= r2) strike(state, o, dmg * (s.splashShare ?? 0.5), s.attack, u.owner, u);
          }
        }
        if (s.range > 20) {
          const big = !!s.splash;
          state.fx.push({ kind: 'shot', style: 'unit', big, power, x: u.x, y: u.y - (big ? 18 : 10), x2: t.x, y2: t.y, team: u.team, ttl: big ? 0.7 : 0.3, life: big ? 0.7 : 0.3 });
        } else {
          // The hit lands on the near edge of the target.
          const d = Math.hypot(t.x - u.x, t.y - u.y) || 1;
          const hx = t.x - ((t.x - u.x) / d) * t.radius * 0.6;
          const hy = t.y - ((t.y - u.y) / d) * t.radius * 0.6;
          state.fx.push({ kind: 'hit', power, heavy: u.kind === 'heavy' || u.kind === 'champion', x: hx, y: hy - 6, team: u.team, ttl: 0.3, life: 0.3 });
        }
      }
    } else {
      const dist = Math.hypot(t.x - u.x, t.y - u.y) || 1;
      const stepLen = Math.min(d - s.range + 0.5, s.speed * speedMult * TICK);
      u.x += ((t.x - u.x) / dist) * stepLen;
      u.y += ((t.y - u.y) / dist) * stepLen;
      u.moving = true;
      if (Math.abs(t.x - u.x) > 2) u.facing = t.x >= u.x ? 1 : -1;
      u.angle = Math.atan2(t.y - u.y, t.x - u.x);
    }
  }
  // Push overlapping units apart so they spread into a line instead of one stack.
  const list = state.units;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (min - d) / 2;
      const nx = d2 === 0 ? 0 : dx / d;
      const ny = d2 === 0 ? 1 : dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

function removeDead(state: MatchState) {
  if (state.units.some((u) => u.hp <= 0)) {
    for (const u of state.units) {
      if (u.hp <= 0) state.fx.push({ kind: 'death', unit: u.kind, angle: u.angle, x: u.x, y: u.y, team: u.team, ttl: 0.7, life: 0.7 });
    }
    state.units = state.units.filter((u) => u.hp > 0);
  }
  if (state.buildings.some((b) => b.hp <= 0)) {
    for (const b of state.buildings) {
      if (b.hp > 0) continue;
      state.fx.push({ kind: 'rubble', x: b.x, y: b.y, team: b.team, ttl: 0.8, life: 0.8 });
      state.events.push({ kind: 'buildingLost', player: b.owner });
    }
    state.buildings = state.buildings.filter((b) => b.hp > 0);
  }
}

/** Advance the match by one fixed tick (TICK seconds). */
export function step(state: MatchState) {
  if (state.winner !== null) return;
  state.tick++;
  state.time = state.tick * TICK;

  const queued = state.queue;
  state.queue = [];
  for (const cmd of queued) applyCommand(state, cmd);

  for (const p of state.players) {
    for (const s of SPELL_LIST) p.spellCooldown[s] = Math.max(0, p.spellCooldown[s] - TICK);
    if (!p.isComputer) continue;
    for (const cmd of aiThink(state, p)) applyCommand(state, cmd);
  }

  state.incomeLeft -= TICK;
  if (state.incomeLeft <= 0) {
    state.incomeLeft += ECONOMY.incomeEvery;
    for (const p of state.players) {
      const d = DIFFICULTY[p.difficulty];
      const mult = p.earnsByDifficulty ? d.incomeMult + d.rampPerMinute * (state.time / 60) : 1;
      p.gold += Math.round(p.income * mult);
    }
  }

  stepBuildings(state);
  stepCastles(state);
  stepUnits(state);
  removeDead(state);

  for (const f of state.fx) f.ttl -= TICK;
  if (state.fx.some((f) => f.ttl <= 0)) state.fx = state.fx.filter((f) => f.ttl > 0);

  for (const c of state.castles) {
    if (c.hp <= 0) {
      state.winner = c.team === 0 ? 1 : 0;
      state.events.push({ kind: 'end', winner: state.winner, lightsOn: false });
      return;
    }
  }
  if (state.time >= LIGHTS_ON_AT) {
    const [a, b] = state.castles;
    const killsOf = (team: TeamId) => state.players.filter((p) => p.team === team).reduce((n, p) => n + p.kills, 0);
    const winner: TeamId =
      a.hp / a.maxHp !== b.hp / b.maxHp ? (a.hp / a.maxHp > b.hp / b.maxHp ? 0 : 1) : killsOf(0) >= killsOf(1) ? 0 : 1;
    state.winner = winner;
    state.lightsOn = true;
    state.events.push({ kind: 'end', winner, lightsOn: true });
  }
}
