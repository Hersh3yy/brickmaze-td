// Headless combat simulation: creeps, towers, projectiles and elemental effects.
//
// This is the tick that used to live inside the React ArenaMatchPage. It is pure
// TypeScript with no DOM, audio or framework access, so the same code drives the
// live game (see composables/useArenaMatch.ts) and can be run in tests to check
// balance without a browser.

import {
  BRICK_COLORS,
  ELITE_AMPLIFY,
  ELITE_LEVEL,
  MAX_ELITE_TOWERS,
  TOWER_LEVEL_SCALES,
  HARPOON_AIR_MULT,
  HARPOON_BOSS_PIN_SHARE,
  HARPOON_GROUND_MULT,
  HARPOON_PIN_SECONDS,
  HERO_BOUNTY_MULT,
  HERO_HP_MULT,
  HERO_LIVES_COST,
  MAX_WAVES,
  RALLY_MAX_BONUS,
  RALLY_TOUGHNESS_PER_KILL,
  TILE_SIZE,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TOWER_DEFS,
  VANGUARD_SPEED_BONUS,
  WARDEN_REGEN_PER_SEC,
  CHECKPOINT_KINDS,
  getWaveDefinition,
} from './constants';
import { walkRouteFor } from './pathfinding';
import { computeTileModifiers } from './synergy';
import type {
  BeamEffect,
  BrickColor,
  Coord,
  Creep,
  DifficultyId,
  FloatingText,
  GamePhase,
  GridCell,
  ImpactRing,
  Particle,
  Projectile,
  TargetingMode,
  TileCombatModifiers,
  Tower,
} from './types';

export interface SimState {
  creeps: Creep[];
  projectiles: Projectile[];
  beams: BeamEffect[];
  impactRings: ImpactRing[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  /** Rotates through FLOAT_TEXT_FAN so numbers spawned together spread out. */
  floatTextSlot: number;
  spawnQueueLeft: number;
  spawnTimer: number;
  longestPathSeen: number;
  totalKills: number;
  matchEnded: boolean;
  lastShotAudioAt: number;
  /** Creeps spawned so far this wave, and how many the wave has in total (heroes included). */
  waveSpawned: number;
  waveTotal: number;
  /** Rally waves: toughness multiplier built up by kills, applied to creeps still to spawn. */
  rallyMult: number;
}

/** Match values the simulation reads each tick. It writes back `gold` and `lives`. */
export interface SimWorld {
  grid: GridCell[][];
  phase: GamePhase;
  wave: number;
  difficulty: DifficultyId;
  endlessMode: boolean;
  lives: number;
  gold: number;
  towers: Tower[];
  path: Coord[];
  speed: number;
}

export interface SimEvents {
  /** A weapon fired (already rate-limited for audio). */
  shoot?(pitch: number): void;
  lifeLost?(): void;
  /** Lives reached zero. `wavesCleared` counts fully cleared waves. */
  defeat?(wavesCleared: number): void;
  /** Every creep of the wave is gone. `final` = last scripted wave outside endless mode. */
  waveCleared?(wave: number, clearBonus: number, final: boolean): void;
}

export function createSimState(longestPathSeen = 0): SimState {
  return {
    creeps: [],
    projectiles: [],
    beams: [],
    impactRings: [],
    particles: [],
    floatingTexts: [],
    floatTextSlot: 0,
    spawnQueueLeft: 0,
    spawnTimer: 0,
    longestPathSeen,
    totalKills: 0,
    matchEnded: false,
    lastShotAudioAt: 0,
    waveSpawned: 0,
    waveTotal: 0,
    rallyMult: 1,
  };
}

/** Clears a sim in place, so anything holding its arrays (the renderer) keeps working. */
export function resetSimState(sim: SimState, longestPathSeen = 0): void {
  sim.creeps.length = 0;
  sim.projectiles.length = 0;
  sim.beams.length = 0;
  sim.impactRings.length = 0;
  sim.particles.length = 0;
  sim.floatingTexts.length = 0;
  sim.spawnQueueLeft = 0;
  sim.spawnTimer = 0;
  sim.longestPathSeen = longestPathSeen;
  sim.totalKills = 0;
  sim.matchEnded = false;
  sim.lastShotAudioAt = 0;
  sim.waveSpawned = 0;
  sim.waveTotal = 0;
  sim.rallyMult = 1;
}

/** Queues the creeps of `world.wave`. Returns how many will spawn. */
export function beginWave(sim: SimState, wave: number, difficulty: DifficultyId): number {
  const waveDef = getWaveDefinition(wave, difficulty);
  const total = waveDef.count + (waveDef.modifier === 'escort' ? 2 : 0);
  sim.spawnQueueLeft = total;
  sim.spawnTimer = 0.2;
  sim.waveSpawned = 0;
  sim.waveTotal = total;
  sim.rallyMult = 1;
  return total;
}

export function elementAccent(el: BrickColor | 'kinetic'): string {
  if (el === 'kinetic') return '#CBD5E1';
  return BRICK_COLORS[el].hex;
}

let uidCounter = 1;
export function nextUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

/**
 * After restoring saved ids (a resumed run's towers), make sure new ids start above them,
 * so a fresh tower never gets the id of a saved one.
 */
export function reserveUids(ids: readonly string[]): void {
  for (const id of ids) {
    const n = Number(id.slice(id.lastIndexOf('_') + 1));
    if (Number.isFinite(n) && n > uidCounter) uidCounter = n;
  }
}

type Point = { x: number; y: number };

// Particles per burst. Kept small: the board is busy and old phones pay for every one.
/** Sideways px offsets that floating numbers cycle through. */
const FLOAT_TEXT_FAN = [0, -7, 7, -3, 3] as const;

/** Where a creep is drawn: its spot on the path plus its crowd nudge. */
function drawnPos(c: Creep): Point {
  return { x: c.x + (c.ox ?? 0), y: c.y + (c.oy ?? 0) };
}

// --- Crowd spreading ----------------------------------------------------------
/** Furthest a creep is nudged off the centre of its lane, in px. */
const CROWD_MAX_OFFSET = TILE_SIZE * 0.3;
/** Creeps closer than (radius a + radius b) × this get pushed apart. */
const CROWD_SPACING = 1.1;
/** How fast offsets ease back to the lane centre once the crowd thins (per second). */
const CROWD_RELAX = 2.5;

/**
 * Soft collision: creeps that would draw on top of each other are nudged sideways,
 * across their direction of travel, so a crowd walks side by side instead of stacked.
 * It only moves the drawn offset (ox/oy), never the path position, so it cannot change
 * who leads, how long the route is, or what is in range. Fliers only bump fliers.
 */
function separateCreeps(creeps: Creep[], dt: number): void {
  const relax = Math.exp(-CROWD_RELAX * dt);
  const ease = Math.min(1, 10 * dt);
  for (const c of creeps) {
    c.ox = (c.ox ?? 0) * relax;
    c.oy = (c.oy ?? 0) * relax;
  }
  for (let i = 0; i < creeps.length; i++) {
    const a = creeps[i]!;
    if (a.hp <= 0) continue;
    const aAir = a.trait === 'flier';
    // Sideways for a: the normal of the way it is moving (or of the way to its next stop).
    const next = a.path[a.pathIndex];
    let hx = a.heading !== undefined ? Math.cos(a.heading) : next ? next.x * TILE_SIZE + TILE_SIZE / 2 - a.x : 1;
    let hy = a.heading !== undefined ? Math.sin(a.heading) : next ? next.y * TILE_SIZE + TILE_SIZE / 2 - a.y : 0;
    const hl = Math.hypot(hx, hy) || 1;
    hx /= hl;
    hy /= hl;
    const sx = -hy;
    const sy = hx;
    for (let j = i + 1; j < creeps.length; j++) {
      const b = creeps[j]!;
      if (b.hp <= 0 || (b.trait === 'flier') !== aAir) continue;
      const dx = b.x + b.ox! - (a.x + a.ox!);
      const dy = b.y + b.oy! - (a.y + a.oy!);
      const minDist = (a.radius + b.radius) * CROWD_SPACING;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist) continue;
      const overlap = minDist - Math.sqrt(d2);
      // Which side b is on; dead level (same spot) alternates by spawn order.
      const side = dx * sx + dy * sy;
      const sign = Math.abs(side) > 0.01 ? Math.sign(side) : j % 2 === 0 ? 1 : -1;
      // Bigger creeps (bosses, heroes) shove harder and get shoved less.
      const share = b.radius / (a.radius + b.radius);
      const push = overlap * ease;
      a.ox! -= sx * sign * push * share;
      a.oy! -= sy * sign * push * share;
      b.ox! += sx * sign * push * (1 - share);
      b.oy! += sy * sign * push * (1 - share);
    }
  }
  for (const c of creeps) {
    const m = Math.hypot(c.ox!, c.oy!);
    if (m > CROWD_MAX_OFFSET) {
      c.ox! *= CROWD_MAX_OFFSET / m;
      c.oy! *= CROWD_MAX_OFFSET / m;
    }
  }
}

const HIT_BURST = 3;
const KILL_BURST = 5;
const BOSS_KILL_BURST = 12;

/** Effects that run out within this many seconds count as gone for 'fresh' targeting. */
const DEBUFF_REFRESH_WINDOW = 0.4;

function carriesDebuff(c: Creep, venom: boolean, burn: boolean): boolean {
  if (venom && (c.poisonTimer > DEBUFF_REFRESH_WINDOW || c.slowTimer > DEBUFF_REFRESH_WINDOW)) {
    return true;
  }
  return burn && c.burnTimer > DEBUFF_REFRESH_WINDOW;
}

/**
 * Brick bonuses only change when the board changes, and every board change in the game
 * swaps in a new grid object, so results are cached per grid. Without this, every tower
 * recomputed its bonuses on every frame, even with nothing in range.
 */
const tileModsCache = new WeakMap<GridCell[][], Map<number, TileCombatModifiers>>();

export function cachedTileModifiers(grid: GridCell[][], x: number, y: number): TileCombatModifiers {
  let byTile = tileModsCache.get(grid);
  if (!byTile) {
    byTile = new Map();
    tileModsCache.set(grid, byTile);
  }
  const key = y * 1024 + x;
  let mods = byTile.get(key);
  if (!mods) {
    mods = computeTileModifiers(grid, x, y);
    byTile.set(key, mods);
  }
  return mods;
}

/** Elite amplification of a tile's bonuses; cached per source object like the bonuses. */
const eliteModsCache = new WeakMap<TileCombatModifiers, TileCombatModifiers>();

export function eliteModifiers(base: TileCombatModifiers): TileCombatModifiers {
  let m = eliteModsCache.get(base);
  if (m) return m;
  const amp = ELITE_AMPLIFY.elementPower;
  m = {
    ...base,
    damageMult: 1 + (base.damageMult - 1) * amp,
    fireRateMult: 1 + (base.fireRateMult - 1) * amp,
    extraSplashRadius: base.extraSplashRadius * amp,
    burnDpsRatio: base.burnDpsRatio * amp,
    poisonDpsRatio: base.poisonDpsRatio * amp,
    chainCount: base.chainCount > 0 ? base.chainCount + ELITE_AMPLIFY.extraChains : 0,
    pierceCount: base.pierceCount > 0 ? base.pierceCount + 1 : 0,
    slowFactor: base.slowFactor > 0 ? Math.min(0.75, base.slowFactor + ELITE_AMPLIFY.extraSlow) : 0,
    slowDuration: base.slowDuration * (base.slowFactor > 0 ? 1.25 : 1),
    critChance: base.critChance + ELITE_AMPLIFY.extraCrit,
  };
  eliteModsCache.set(base, m);
  return m;
}

/** The bonuses a tower actually fires with: its tile's, amplified if it is Elite. */
export function towerModifiers(grid: GridCell[][], tower: Tower): TileCombatModifiers {
  const base = cachedTileModifiers(grid, tower.x, tower.y);
  return tower.level === ELITE_LEVEL ? eliteModifiers(base) : base;
}

export function eliteCount(towers: Tower[]): number {
  return towers.reduce((n, t) => n + (t.level === ELITE_LEVEL ? 1 : 0), 0);
}

/** Whether this tower may be promoted to Elite right now (gold aside). */
export function canBecomeElite(tower: Tower, towers: Tower[]): boolean {
  return tower.level === ELITE_LEVEL - 1 && eliteCount(towers) < MAX_ELITE_TOWERS;
}

/**
 * Fliers ignore the maze: they fly in straight lines from Start through the three
 * checkpoints to the Exit. Those five tiles are fixed per map, so read them off the grid.
 */
const flightPathCache = new WeakMap<GridCell[][], Coord[]>();
const WAYPOINT_ORDER = ['START', ...CHECKPOINT_KINDS, 'EXIT'] as const;

export function flightPathFor(grid: GridCell[][]): Coord[] {
  let path = flightPathCache.get(grid);
  if (path) return path;
  const found = new Map<string, Coord>();
  for (const row of grid) {
    for (const cell of row) {
      if ((WAYPOINT_ORDER as readonly string[]).includes(cell.kind)) {
        found.set(cell.kind, { x: cell.x, y: cell.y });
      }
    }
  }
  path = WAYPOINT_ORDER.map((k) => found.get(k)).filter((c): c is Coord => Boolean(c));
  flightPathCache.set(grid, path);
  return path;
}

/** Distance along a route up to each of its stops, in tiles; worked out once per route. */
const routeLengths = new WeakMap<Coord[], number[]>();

/**
 * Share of its route a creep has covered, by distance, so ground creeps and fliers rank
 * fairly however long the stretches between their stops are.
 */
function routeProgress(c: Creep): number {
  let upTo = routeLengths.get(c.path);
  if (!upTo) {
    upTo = [0];
    for (let i = 1; i < c.path.length; i++) {
      upTo.push(upTo[i - 1]! + Math.hypot(c.path[i]!.x - c.path[i - 1]!.x, c.path[i]!.y - c.path[i - 1]!.y));
    }
    routeLengths.set(c.path, upTo);
  }
  const total = upTo[upTo.length - 1] || 1;
  const next = c.path[c.pathIndex];
  if (!next) return 1;
  const left =
    Math.hypot(next.x * TILE_SIZE + TILE_SIZE / 2 - c.x, next.y * TILE_SIZE + TILE_SIZE / 2 - c.y) / TILE_SIZE;
  return Math.max(0, upTo[c.pathIndex]! - left) / total;
}

// --- Creep movement -----------------------------------------------------------
/** A corner counts as reached this close to its centre, so creeps round it off. */
const TURN_ARRIVE = TILE_SIZE * 0.3;
/** Creeps turn along an arc of this radius instead of snapping to a new direction. */
const TURN_RADIUS = TILE_SIZE * 0.22;
/** Movement is advanced in steps of at most this many px, so arcs stay smooth at any game speed. */
const TURN_STEP = 3;

/** Default targeting for a tower on (x, y): venom-loaded towers spread their debuff. */
export function defaultTargetingFor(grid: GridCell[][], x: number, y: number): TargetingMode {
  const mods = computeTileModifiers(grid, x, y);
  return mods.slowFactor > 0 || mods.poisonDpsRatio > 0 ? 'fresh' : 'first';
}

/** Whether 'fresh' targeting means anything for a tower on (x, y). */
export function tileAppliesDebuff(grid: GridCell[][], x: number, y: number): boolean {
  const mods = computeTileModifiers(grid, x, y);
  return mods.slowFactor > 0 || mods.poisonDpsRatio > 0 || mods.burnDpsRatio > 0;
}

function buildJaggedPoints(from: Point, to: Point, segments: number, rng: () => number): Point[] {
  const pts: Point[] = [from];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jitter = (rng() - 0.5) * 14;
    pts.push({
      x: from.x + dx * t + nx * jitter,
      y: from.y + dy * t + ny * jitter,
    });
  }
  pts.push(to);
  return pts;
}

/**
 * Advances the match by one frame.
 *
 * @param rawDt seconds since the last frame (the caller clamps it); visual effects
 *              age in real time, combat runs at `rawDt * world.speed`.
 * @param nowMs a monotonic clock in milliseconds, only used to rate-limit shot sounds.
 * @param rng   random source in [0, 1); pass a seeded one for reproducible runs.
 */
export function stepSimulation(
  sim: SimState,
  world: SimWorld,
  rawDt: number,
  nowMs: number,
  events: SimEvents = {},
  rng: () => number = Math.random
): void {
  const dt = rawDt * world.speed;
  const waveDef = getWaveDefinition(world.wave, world.difficulty);

  const spawnBurst = (x: number, y: number, color: string, count = 6, maxSpeed = 85) => {
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const spd = 24 + rng() * maxSpeed;
      sim.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.floor(rng() * 3),
        color,
        ttl: 0.2 + rng() * 0.25,
        maxTtl: 0.45,
      });
    }
  };

  const spawnRing = (
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    ttl = 0.24,
    fillAlpha = 0
  ) => {
    sim.impactRings.push({ id: nextUid('rg'), x, y, maxRadius, color, fillAlpha, ttl, maxTtl: ttl });
  };

  // Numbers over creeps are short-lived and fanned out a little sideways, so a burst of
  // crits on a crowd does not stack into one unreadable blob.
  const addFloatingText = (x: number, y: number, text: string, color: string) => {
    sim.floatTextSlot = (sim.floatTextSlot + 1) % FLOAT_TEXT_FAN.length;
    const fx = x + FLOAT_TEXT_FAN[sim.floatTextSlot]!;
    sim.floatingTexts.push({ id: nextUid('ft'), x: fx, y, text, color, ttl: 0.45, maxTtl: 0.45 });
  };
  const addBanner = (x: number, y: number, text: string, color: string) => {
    sim.floatingTexts.push({ id: nextUid('ft'), x, y, text, color, ttl: 1.1, maxTtl: 1.1, big: true });
  };

  // Rally waves: every kill makes the rest of the wave tougher, including creeps not yet
  // spawned. The bonus adds up per kill and is capped, so rallyMult runs 1 → 1 + max.
  const onCreepKilled = (dead: Creep) => {
    if (waveDef.modifier !== 'rally') return;
    const next = Math.min(1 + RALLY_MAX_BONUS, sim.rallyMult + RALLY_TOUGHNESS_PER_KILL);
    if (next <= sim.rallyMult) return;
    const mult = next / sim.rallyMult;
    sim.rallyMult = next;
    for (const c of sim.creeps) {
      if (c === dead || c.hp <= 0) continue;
      c.hp *= mult;
      c.maxHp *= mult;
    }
  };

  /**
   * Armor only stops physical damage: direct hits from bolts, shells and the pulse ring.
   * Magic damage (lightning chains, splash on anyone but the main target) ignores it,
   * as does poison and burn, which are applied elsewhere. The Rail Sniper pierces armor.
   */
  const damageCreep = (
    creep: Creep,
    rawDamage: number,
    opts: { isCrit: boolean; ignoreArmor?: boolean; magic?: boolean; sourceTowerId: string }
  ) => {
    if (creep.hp <= 0) return;
    const effectiveArmor =
      opts.ignoreArmor || opts.magic
        ? 0
        : Math.max(0, creep.armor - (creep.shredTimer > 0 ? 0.25 : 0));
    const dealt = Math.max(1, rawDamage * (1 - effectiveArmor));
    creep.hp -= dealt;

    const srcTower = world.towers.find((t) => t.id === opts.sourceTowerId);
    if (srcTower) srcTower.totalDamage += dealt;

    if (opts.isCrit) {
      addFloatingText(creep.x + (creep.ox ?? 0), creep.y + (creep.oy ?? 0) - 12, `${Math.round(dealt)}!`, '#FDE047');
    }

    if (creep.hp <= 0) {
      sim.totalKills += 1;
      if (srcTower) srcTower.kills += 1;
      world.gold += creep.bounty;
      addFloatingText(creep.x + (creep.ox ?? 0), creep.y + (creep.oy ?? 0) - 8, `+${creep.bounty}g`, '#FBBF24');
      spawnBurst(
        creep.x,
        creep.y,
        creep.trait === 'boss' ? '#F43F5E' : '#F8FAFC',
        creep.trait === 'boss' ? BOSS_KILL_BURST : KILL_BURST
      );
      onCreepKilled(creep);
    }
  };

  // Arcane shots pass through: they also hit the nearest creeps just behind the target.
  const PIERCE_REACH = 46;
  const PIERCE_SHARE = 0.6;
  const pierceFrom = (target: Creep, count: number, damage: number, sourceTowerId: string, color: string) => {
    const hit = new Set<string>([target.id]);
    for (let n = 0; n < count; n++) {
      let next: Creep | null = null;
      let best = PIERCE_REACH;
      for (const c of sim.creeps) {
        if (c.hp <= 0 || hit.has(c.id)) continue;
        const d = Math.hypot(c.x - target.x, c.y - target.y);
        if (d < best) {
          best = d;
          next = c;
        }
      }
      if (!next) return;
      hit.add(next.id);
      spawnRing(next.x, next.y, 10, color, 0.12);
      damageCreep(next, damage * PIERCE_SHARE, { isCrit: false, magic: true, sourceTowerId });
    }
  };

  // Yellow Lightning chains jumping out from an impact target
  const triggerLightningChain = (
    originCreep: Creep,
    chainCount: number,
    baseDamage: number,
    opts: {
      sourceTowerId: string;
      spreadVenom: boolean;
      slowFactor: number;
      slowDuration: number;
      poisonDps: number;
    }
  ) => {
    if (chainCount <= 0) return;
    const hitIds = new Set<string>([originCreep.id]);
    const jaggedChain: Point[] = [];
    let prevPt: Point = drawnPos(originCreep);
    let chainDmg = baseDamage * 0.68;

    for (let jump = 0; jump < chainCount; jump++) {
      let nextTarget: Creep | null = null;
      let minDist = 115;
      for (const cand of sim.creeps) {
        if (cand.hp <= 0 || hitIds.has(cand.id)) continue;
        const d = Math.hypot(cand.x - prevPt.x, cand.y - prevPt.y);
        if (d < minDist) {
          minDist = d;
          nextTarget = cand;
        }
      }
      if (!nextTarget) break;

      hitIds.add(nextTarget.id);
      const seg = buildJaggedPoints(prevPt, drawnPos(nextTarget), 4, rng);
      if (jaggedChain.length === 0) jaggedChain.push(...seg);
      else jaggedChain.push(...seg.slice(1));
      prevPt = drawnPos(nextTarget);

      if (opts.spreadVenom && opts.slowFactor > 0) {
        nextTarget.slowTimer = Math.max(nextTarget.slowTimer, opts.slowDuration);
        nextTarget.slowFactor = Math.max(nextTarget.slowFactor, opts.slowFactor);
        nextTarget.poisonTimer = Math.max(nextTarget.poisonTimer, 3.2);
        nextTarget.poisonDps = Math.max(nextTarget.poisonDps, opts.poisonDps);
      }

      spawnRing(nextTarget.x, nextTarget.y, 14, opts.spreadVenom ? '#34D399' : '#FDE047', 0.14);
      damageCreep(nextTarget, chainDmg, {
        isCrit: false,
        magic: true,
        sourceTowerId: opts.sourceTowerId,
      });
      chainDmg *= 0.8;
    }

    if (jaggedChain.length >= 2) {
      sim.beams.push({
        id: nextUid('ch'),
        points: jaggedChain,
        color: opts.spreadVenom ? '#10B981' : '#F59E0B',
        coreColor: '#FEF08A',
        ttl: 0.16,
        maxTtl: 0.16,
        width: 2.5,
      });
    }
  };

  // Visual-only state ages in real time, in every phase.
  for (const t of world.towers) {
    if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - rawDt * 7);
    if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - rawDt);
  }

  for (let i = sim.beams.length - 1; i >= 0; i--) {
    const b = sim.beams[i]!;
    b.ttl -= rawDt;
    if (b.ttl <= 0) sim.beams.splice(i, 1);
  }
  for (let i = sim.impactRings.length - 1; i >= 0; i--) {
    const r = sim.impactRings[i]!;
    r.ttl -= rawDt;
    if (r.ttl <= 0) sim.impactRings.splice(i, 1);
  }
  for (let i = sim.particles.length - 1; i >= 0; i--) {
    const p = sim.particles[i]!;
    p.x += p.vx * rawDt;
    p.y += p.vy * rawDt;
    p.ttl -= rawDt;
    if (p.ttl <= 0) sim.particles.splice(i, 1);
  }
  for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
    const ft = sim.floatingTexts[i]!;
    ft.y -= (ft.big ? 26 : 44) * rawDt;
    ft.ttl -= rawDt;
    if (ft.ttl <= 0) sim.floatingTexts.splice(i, 1);
  }

  if (world.phase !== 'COMBAT') return;

  // 1. Spawn creeps. Each one keeps its own path snapshot, so deleting a gray wall
  //    mid-wave never makes creeps already walking clip or teleport.
  if (sim.spawnQueueLeft > 0) {
    sim.spawnTimer -= dt;
    const startTile = world.path[0];
    if (sim.spawnTimer <= 0 && startTile) {
      const index = sim.waveSpawned;
      const hero =
        waveDef.modifier === 'escort'
          ? index === 0
            ? ('vanguard' as const)
            : index === sim.waveTotal - 1
              ? ('warden' as const)
              : undefined
          : undefined;
      const hp = waveDef.hp * sim.rallyMult * (hero ? HERO_HP_MULT : 1);
      sim.creeps.push({
        id: nextUid('cr'),
        wave: world.wave,
        trait: waveDef.trait,
        x: startTile.x * TILE_SIZE + TILE_SIZE / 2,
        y: startTile.y * TILE_SIZE + TILE_SIZE / 2,
        // Ground creeps walk the maze path pulled tight (straight lines corner to corner).
        path:
          waveDef.trait === 'flier'
            ? flightPathFor(world.grid).slice()
            : walkRouteFor(world.grid, world.path).slice(),
        pathIndex: 1,
        hp,
        maxHp: hp,
        speed: waveDef.speed,
        armor: waveDef.armor,
        bounty: hero ? waveDef.bounty * HERO_BOUNTY_MULT : waveDef.bounty,
        slowTimer: 0,
        slowFactor: 0,
        poisonTimer: 0,
        poisonDps: 0,
        burnTimer: 0,
        burnDps: 0,
        shredTimer: 0,
        pinTimer: 0,
        animTime: rng() * 6,
        radius: waveDef.trait === 'boss' ? 13 : hero ? 11 : 8,
        hero,
      });
      sim.waveSpawned += 1;
      sim.spawnQueueLeft -= 1;
      sim.spawnTimer = waveDef.spawnInterval;
    }
  }

  // 2. Move creeps and tick Venom DoT / Fire burn / regeneration
  let vanguardAlive = false;
  let wardenAlive = false;
  for (const c of sim.creeps) {
    if (c.hp <= 0) continue;
    if (c.hero === 'vanguard') vanguardAlive = true;
    else if (c.hero === 'warden') wardenAlive = true;
  }

  let livesLostThisFrame = 0;
  for (let i = sim.creeps.length - 1; i >= 0; i--) {
    const c = sim.creeps[i]!;
    if (c.hp <= 0) {
      sim.creeps.splice(i, 1);
      continue;
    }

    c.animTime += dt;

    if (c.trait === 'regen' && c.hp < c.maxHp) {
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.055 * dt);
    }

    // Escort aura: the warden heals the rest of its wave while it lives. Venom blocks it.
    if (wardenAlive && !c.hero && c.poisonTimer <= 0 && c.hp < c.maxHp) {
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * WARDEN_REGEN_PER_SEC * dt);
    }

    if (c.slowTimer > 0) {
      c.slowTimer -= dt;
      if (c.slowTimer <= 0) c.slowFactor = 0;
    }
    if (c.shredTimer > 0) c.shredTimer -= dt;

    // Green Venom DoT ignores armor
    if (c.poisonTimer > 0) {
      c.poisonTimer -= dt;
      c.hp -= c.poisonDps * dt;
    }
    // Red Fire burn
    if (c.burnTimer > 0) {
      c.burnTimer -= dt;
      c.hp -= c.burnDps * dt;
    }

    if (c.hp <= 0) {
      sim.totalKills += 1;
      world.gold += c.bounty;
      addFloatingText(c.x + (c.ox ?? 0), c.y + (c.oy ?? 0) - 8, `+${c.bounty}g`, c.poisonTimer > 0 ? '#4ADE80' : '#FB923C');
      spawnBurst(c.x, c.y, c.poisonTimer > 0 ? '#10B981' : '#EF4444', KILL_BURST);
      onCreepKilled(c);
      sim.creeps.splice(i, 1);
      continue;
    }

    // Escort aura: while the vanguard lives the whole wave moves faster, the vanguard
    // included, so it stays out in front of the creeps it is leading.
    const auraSpeed = vanguardAlive ? 1 + VANGUARD_SPEED_BONUS : 1;
    // A Harpoon hit pins the creep in place for a moment.
    let pinned = false;
    if (c.pinTimer && c.pinTimer > 0) {
      c.pinTimer -= dt;
      pinned = true;
    }
    let remaining = pinned ? 0 : c.speed * auraSpeed * (1 - c.slowFactor) * TILE_SIZE * dt;
    while (remaining > 0 && c.pathIndex < c.path.length) {
      const targetTile = c.path[c.pathIndex]!;
      const tx = targetTile.x * TILE_SIZE + TILE_SIZE / 2;
      const ty = targetTile.y * TILE_SIZE + TILE_SIZE / 2;
      const dx = tx - c.x;
      const dy = ty - c.y;
      const dist = Math.hypot(dx, dy);
      const isExit = c.pathIndex === c.path.length - 1;

      // A corner is rounded off: the creep heads for the next stop a little before it
      // reaches this one. Only the exit has to be reached exactly.
      if (!isExit && dist <= TURN_ARRIVE) {
        c.pathIndex += 1;
        continue;
      }
      const step = Math.min(remaining, TURN_STEP);
      if (isExit && dist <= step) {
        c.x = tx;
        c.y = ty;
        remaining -= dist;
        c.pathIndex += 1;
        continue;
      }

      // Steer: turn towards the stop along an arc. Close to the stop, turn as hard as
      // needed, so a creep can never circle a stop that sits inside its turning circle.
      const want = Math.atan2(dy, dx);
      if (c.heading === undefined) c.heading = want;
      let diff = want - c.heading;
      if (diff > Math.PI) diff -= Math.PI * 2;
      else if (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = dist < TURN_RADIUS * 2.2 ? Math.PI : step / TURN_RADIUS;
      c.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));
      if (c.heading > Math.PI) c.heading -= Math.PI * 2;
      else if (c.heading < -Math.PI) c.heading += Math.PI * 2;
      c.x += Math.cos(c.heading) * step;
      c.y += Math.sin(c.heading) * step;
      remaining -= step;
    }

    if (c.pathIndex >= c.path.length) {
      livesLostThisFrame += c.trait === 'boss' ? 3 : c.hero ? HERO_LIVES_COST : 1;
      sim.creeps.splice(i, 1);
    }
  }

  separateCreeps(sim.creeps, dt);

  if (livesLostThisFrame > 0) {
    events.lifeLost?.();
    world.lives = Math.max(0, world.lives - livesLostThisFrame);
    if (world.lives <= 0) {
      events.defeat?.(Math.max(0, world.wave - 1));
    }
  }

  // 3. Weapons fire, using the element of the brick they stand on
  for (const tower of world.towers) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;

    const def = TOWER_DEFS[tower.type];
    const mods = towerModifiers(world.grid, tower);
    const scales = TOWER_LEVEL_SCALES[tower.level];
    const dmgScale = scales.damage;
    const rateScale = scales.fireRate;
    const rangeScale = scales.range;

    const rangePx = def.baseRange * rangeScale * mods.rangeMult * TILE_SIZE;
    const cx = tower.x * TILE_SIZE + TILE_SIZE / 2;
    const cy = tower.y * TILE_SIZE + TILE_SIZE / 2;

    const elColor = elementAccent(mods.primaryElement);
    const isCrit = rng() < mods.critChance;
    let dmg = def.baseDamage * dmgScale * mods.damageMult;
    if (isCrit) dmg *= 1.75;

    const poisonDps = mods.poisonDpsRatio > 0 ? dmg * mods.poisonDpsRatio : 0;
    const burnDps = mods.burnDpsRatio > 0 ? dmg * mods.burnDpsRatio : 0;

    // PULSE: 360° nova ring hitting every creep in range
    if (tower.type === 'pulse') {
      const inRange = sim.creeps.filter(
        (c) => c.hp > 0 && Math.hypot(c.x - cx, c.y - cy) <= rangePx
      );
      const first = inRange[0];
      if (!first) continue;

      const fireRate = def.baseFireRate * rateScale * mods.fireRateMult;
      tower.cooldown = 1 / Math.max(0.2, fireRate);
      tower.recoil = 0.8;

      if (nowMs - sim.lastShotAudioAt > 85) {
        events.shoot?.(0.8);
        sim.lastShotAudioAt = nowMs;
      }

      spawnRing(cx, cy, rangePx, elColor, 0.22, 0.07);
      if (mods.secondaryElement) {
        spawnRing(cx, cy, rangePx * 0.68, BRICK_COLORS[mods.secondaryElement].hex, 0.18, 0.05);
      }

      for (const c of inRange) {
        if (mods.slowFactor > 0) {
          c.slowTimer = Math.max(c.slowTimer, mods.slowDuration);
          c.slowFactor = Math.max(c.slowFactor, mods.slowFactor);
        }
        if (poisonDps > 0) {
          c.poisonTimer = Math.max(c.poisonTimer, 3.2);
          c.poisonDps = Math.max(c.poisonDps, poisonDps);
        }
        if (burnDps > 0) {
          c.burnTimer = Math.max(c.burnTimer, 2.5);
          c.burnDps = Math.max(c.burnDps, burnDps);
        }
        if (mods.armorShred) c.shredTimer = Math.max(c.shredTimer, 3.0);

        damageCreep(c, dmg, { isCrit: false, magic: mods.magicDamage, sourceTowerId: tower.id });
      }

      // Yellow Lightning on a Pulse arcs out from the first creep
      if (mods.chainCount > 0) {
        triggerLightningChain(first, mods.chainCount, dmg, {
          sourceTowerId: tower.id,
          spreadVenom: mods.spreadVenomOnChain,
          slowFactor: mods.slowFactor,
          slowDuration: mods.slowDuration,
          poisonDps,
        });
      }
      continue;
    }

    // Directional weapons (Repeater, Cannon, Rail Sniper)
    let best: Creep | null = null;
    let bestMetric = -Infinity;
    const appliesVenom = mods.slowFactor > 0 || mods.poisonDpsRatio > 0;
    const appliesBurn = mods.burnDpsRatio > 0;

    for (const c of sim.creeps) {
      if (c.hp <= 0) continue;
      // Cannon shells are lobbed at the ground: they can never hit a flier.
      if (tower.type === 'cannon' && c.trait === 'flier') continue;
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (d > rangePx) continue;

      let metric = 0;
      if (tower.targeting === 'first') metric = routeProgress(c) * 1000 - d * 0.01;
      else if (tower.targeting === 'strongest') metric = c.hp;
      else if (tower.targeting === 'fresh') {
        metric = routeProgress(c) * 1000 - d * 0.01;
        if (carriesDebuff(c, appliesVenom, appliesBurn)) metric -= 1e9;
      } else metric = -d;

      if (metric > bestMetric) {
        bestMetric = metric;
        best = c;
      }
    }

    if (!best) continue;
    const target: Creep = best;

    tower.angle = Math.atan2(target.y - cy, target.x - cx);
    tower.recoil = 1;
    tower.muzzleFlash = 0.075;

    const fireRate = def.baseFireRate * rateScale * mods.fireRateMult;
    tower.cooldown = 1 / Math.max(0.2, fireRate);

    if (nowMs - sim.lastShotAudioAt > 85) {
      events.shoot?.(tower.type === 'cannon' ? 0.62 : tower.type === 'sniper' ? 1.45 : 1.05);
      sim.lastShotAudioAt = nowMs;
    }

    const muzzleX = cx + Math.cos(tower.angle) * 13;
    const muzzleY = cy + Math.sin(tower.angle) * 13;

    if (tower.type === 'sniper') {
      // Instant rail beam, coloured by the brick element
      const totalSplash = mods.extraSplashRadius;
      sim.beams.push({
        id: nextUid('sn'),
        points:
          mods.primaryElement === 'yellow'
            ? buildJaggedPoints({ x: muzzleX, y: muzzleY }, drawnPos(target), 5, rng)
            : [{ x: muzzleX, y: muzzleY }, drawnPos(target)],
        color: elColor,
        coreColor: '#FFFFFF',
        ttl: 0.18,
        maxTtl: 0.18,
        width: isCrit ? 4 : 3,
      });

      if (mods.slowFactor > 0) {
        target.slowTimer = Math.max(target.slowTimer, mods.slowDuration);
        target.slowFactor = Math.max(target.slowFactor, mods.slowFactor);
      }
      if (poisonDps > 0) {
        target.poisonTimer = Math.max(target.poisonTimer, 3.4);
        target.poisonDps = Math.max(target.poisonDps, poisonDps);
      }
      if (burnDps > 0) {
        target.burnTimer = Math.max(target.burnTimer, 2.8);
        target.burnDps = Math.max(target.burnDps, burnDps);
      }
      if (mods.armorShred) target.shredTimer = Math.max(target.shredTimer, 3.2);

      damageCreep(target, dmg, { isCrit, ignoreArmor: true, sourceTowerId: tower.id });
      if (mods.pierceCount > 0) {
        pierceFrom(target, mods.pierceCount, dmg, tower.id, elColor);
      }

      if (totalSplash > 0) {
        const visSplash = Math.min(36, Math.max(16, totalSplash * 0.45));
        spawnRing(target.x, target.y, visSplash, '#EF4444', 0.16, 0.07);
        spawnBurst(target.x, target.y, '#FB923C', HIT_BURST, 60);
        for (const c of sim.creeps) {
          if (c.hp <= 0 || c.id === target.id) continue;
          if (Math.hypot(c.x - target.x, c.y - target.y) <= totalSplash) {
            damageCreep(c, dmg * 0.55, { isCrit: false, magic: true, sourceTowerId: tower.id });
          }
        }
      } else {
        spawnBurst(target.x, target.y, elColor, HIT_BURST, 80);
      }

      if (mods.chainCount > 0) {
        triggerLightningChain(target, mods.chainCount, dmg, {
          sourceTowerId: tower.id,
          spreadVenom: mods.spreadVenomOnChain,
          slowFactor: mods.slowFactor,
          slowDuration: mods.slowDuration,
          poisonDps,
        });
      }
    } else {
      // Projectile weapons: Repeater and Cannon
      const totalSplash = def.baseSplashRadius + mods.extraSplashRadius;
      const distTotal = Math.max(12, Math.hypot(target.x - muzzleX, target.y - muzzleY));

      sim.projectiles.push({
        id: nextUid('pr'),
        towerType: tower.type,
        element: mods.primaryElement,
        secondaryElement: mods.secondaryElement,
        x: muzzleX,
        y: muzzleY,
        startX: muzzleX,
        startY: muzzleY,
        targetId: target.id,
        targetX: target.x + (target.ox ?? 0),
        targetY: target.y + (target.oy ?? 0),
        angle: tower.angle,
        speed: def.projectileSpeed,
        distanceTotal: distTotal,
        distanceTraveled: 0,
        arcHeight: tower.type === 'cannon' ? Math.min(54, Math.max(26, distTotal * 0.28)) : 0,
        spin: 0,
        trail: [],
        damage: dmg,
        splashRadius: totalSplash,
        chainCount: mods.chainCount,
        slowFactor: mods.slowFactor,
        slowDuration: mods.slowDuration,
        poisonDps,
        poisonDuration: 3.4,
        burnDps,
        shredArmor: mods.armorShred,
        spreadVenomOnChain: mods.spreadVenomOnChain,
        isCrit,
        ignoreArmor: def.armorPierce,
        magic: mods.magicDamage,
        pierceCount: mods.pierceCount,
        sourceTowerId: tower.id,
      });
    }
  }

  // 4. Advance projectiles and trigger elemental impacts
  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const p = sim.projectiles[i]!;
    const liveTarget = sim.creeps.find((c) => c.id === p.targetId && c.hp > 0);
    if (liveTarget && p.towerType !== 'cannon') {
      p.targetX = liveTarget.x + (liveTarget.ox ?? 0);
      p.targetY = liveTarget.y + (liveTarget.oy ?? 0);
    }

    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;

    const progress = p.distanceTotal > 0 ? Math.min(1, p.distanceTraveled / p.distanceTotal) : 0;
    const z = p.arcHeight > 0 ? Math.sin(progress * Math.PI) * p.arcHeight : 0;
    p.trail.push({ x: p.x, y: p.y, z });
    if (p.trail.length > (p.towerType === 'cannon' ? 8 : 5)) {
      p.trail.shift();
    }

    p.spin += dt * 11;
    if (dist > 1) p.angle = Math.atan2(dy, dx);

    if (dist <= step + 6) {
      const impactX = p.targetX;
      const impactY = p.targetY;
      const elColor = elementAccent(p.element);

      const applyHit = (target: Creep, mult = 1) => {
        if (p.slowFactor > 0 && p.slowDuration > 0) {
          target.slowTimer = Math.max(target.slowTimer, p.slowDuration);
          target.slowFactor = Math.max(target.slowFactor, p.slowFactor);
        }
        if (p.poisonDps > 0) {
          target.poisonTimer = Math.max(target.poisonTimer, p.poisonDuration);
          target.poisonDps = Math.max(target.poisonDps, p.poisonDps);
        }
        if (p.burnDps > 0) {
          target.burnTimer = Math.max(target.burnTimer, 2.6);
          target.burnDps = Math.max(target.burnDps, p.burnDps);
        }
        if (p.shredArmor) {
          target.shredTimer = Math.max(target.shredTimer, 3.2);
        }
        // Harpoons: built for the air, weak against the ground; a direct hit pins.
        let typeMult = 1;
        if (p.towerType === 'harpoon') {
          typeMult = target.trait === 'flier' ? HARPOON_AIR_MULT : HARPOON_GROUND_MULT;
          if (target === liveTarget) {
            const pin = HARPOON_PIN_SECONDS * (target.trait === 'boss' ? HARPOON_BOSS_PIN_SHARE : 1);
            target.pinTimer = Math.max(target.pinTimer ?? 0, pin);
          }
        }
        damageCreep(target, p.damage * mult * typeMult, {
          isCrit: p.isCrit && mult === 1,
          ignoreArmor: p.ignoreArmor,
          // Arcane shots are all magic; otherwise splash on anything but the creep the
          // shot was aimed at is magic.
          magic: Boolean(p.magic) || target !== liveTarget,
          sourceTowerId: p.sourceTowerId,
        });
      };

      let chainAnchor: Creep | null = liveTarget ?? null;

      if (p.splashRadius > 0) {
        for (const c of sim.creeps) {
          if (c.hp <= 0) continue;
          // A cannon shell bursts on the ground; fliers are above the blast.
          if (p.towerType === 'cannon' && c.trait === 'flier') continue;
          const d = Math.hypot(c.x - impactX, c.y - impactY);
          if (d <= p.splashRadius) {
            if (!chainAnchor) chainAnchor = c;
            applyHit(c, d <= p.splashRadius * 0.45 ? 1 : 0.72);
          }
        }
        const visSplash = Math.min(40, Math.max(18, p.splashRadius * 0.44));
        spawnRing(impactX, impactY, visSplash, p.element === 'red' ? '#F97316' : elColor, 0.16, 0.08);
        spawnBurst(impactX, impactY, elColor, HIT_BURST, 65);
      } else if (liveTarget) {
        applyHit(liveTarget, 1);
        spawnBurst(impactX, impactY, elColor, HIT_BURST, 58);
        if (p.element === 'green') {
          spawnRing(impactX, impactY, 15, '#34D399', 0.15, 0.08);
        }
      }

      if (p.pierceCount && p.pierceCount > 0 && liveTarget) {
        pierceFrom(liveTarget, p.pierceCount, p.damage, p.sourceTowerId, elColor);
      }

      if (p.chainCount > 0 && chainAnchor) {
        triggerLightningChain(chainAnchor, p.chainCount, p.damage, {
          sourceTowerId: p.sourceTowerId,
          spreadVenom: p.spreadVenomOnChain,
          slowFactor: p.slowFactor,
          slowDuration: p.slowDuration,
          poisonDps: p.poisonDps,
        });
      }

      sim.projectiles.splice(i, 1);
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      p.distanceTraveled += step;
    }
  }

  // 5. Wave cleared
  if (
    sim.spawnQueueLeft === 0 &&
    sim.creeps.length === 0 &&
    world.lives > 0 &&
    !sim.matchEnded
  ) {
    sim.projectiles.length = 0;
    const clearedWave = world.wave;
    world.gold += waveDef.clearBonus;
    addBanner(CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.45, `Wave ${clearedWave} Cleared · +${waveDef.clearBonus}g`, '#34D399');
    events.waveCleared?.(clearedWave, waveDef.clearBonus, !world.endlessMode && clearedWave >= MAX_WAVES);
  }
}
