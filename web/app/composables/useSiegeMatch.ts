// Hallway Siege match controller: owns one match, runs the fixed-step loop, turns clicks
// and keys into commands, and shares a few numbers with the UI.
//
// Performance note (same rule as BrickMaze TD): the match state is a plain object, never
// reactive. The UI gets copies of the few numbers it shows, about ten times a second.

import { shallowRef, ref, onBeforeUnmount } from 'vue';
import { soundEngine } from '~/game/domain/audio';
import {
  BOARD_H,
  BOARD_W,
  BUILDING_LIST,
  BUILDING_STATS,
  SPELL_LIST,
  SPELL_STATS,
  TEAM_OF,
  TICK,
  cellAt,
  upgradeCost,
  type BuildingKind,
  type Difficulty,
  type PlayerId,
  type SpellKind,
  type TeamId,
} from '~/games/siege/rules';
import { SiegeRenderer, type Overlay } from '~/games/siege/renderer';
import { createMatch, isCellFree, sendCommand, step, type MatchState } from '~/games/siege/simulation';

export interface SiegeHud {
  time: number;
  gold: number;
  income: number;
  castleHp: [number, number];
  castleMax: number;
  spellCooldown: Record<SpellKind, number>;
  units: [number, number];
}

export interface SiegeSummary {
  won: boolean;
  lightsOn: boolean;
  seconds: number;
  built: number;
  sent: number;
  kills: number;
  difficulty: Difficulty;
}

const HUMAN: PlayerId = 0;

export function useSiegeMatch() {
  let state: MatchState | null = null;
  let renderer: SiegeRenderer | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let rafId = 0;
  let last = 0;
  let acc = 0;
  let hudAcc = 0;
  let lastCastleSound = 0;
  let difficulty: Difficulty = 'normal';

  const overlay: Overlay = { human: HUMAN, mouse: null, build: null, hoverCell: -1, hoverOk: false, aim: null };

  const hud = shallowRef<SiegeHud | null>(null);
  const picked = ref<BuildingKind | null>(null);
  const aiming = ref<SpellKind | null>(null);
  const summary = shallowRef<SiegeSummary | null>(null);
  const flash = ref('');
  /** What a click on the hovered cell would do. */
  const hint = ref('');
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  const team: TeamId = TEAM_OF[HUMAN];

  function say(text: string) {
    flash.value = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (flash.value = ''), 1600);
  }

  function syncHud() {
    if (!state) return;
    const p = state.players[HUMAN]!;
    const units: [number, number] = [0, 0];
    for (const u of state.units) units[u.team]++;
    hud.value = {
      time: state.time,
      gold: p.gold,
      income: p.income,
      castleHp: [Math.max(0, state.castles[0].hp), Math.max(0, state.castles[1].hp)],
      castleMax: state.castles[0].maxHp,
      spellCooldown: { ...p.spellCooldown },
      units,
    };
    hint.value = hoverHint();
  }

  function handleEvents() {
    if (!state) return;
    for (const e of state.events) {
      switch (e.kind) {
        case 'built':
          if (e.player === HUMAN) soundEngine.playPlaceTower();
          break;
        case 'upgraded':
          if (e.player === HUMAN) soundEngine.playUpgrade();
          break;
        case 'rejected':
          if (e.player === HUMAN) {
            soundEngine.playInvalid();
            say(e.reason === 'gold' ? 'Not enough buttons yet' : e.reason === 'level' ? 'Already at the top level' : e.reason === 'cooldown' ? 'Not ready yet' : 'That spot is taken');
          }
          break;
        case 'spell':
          if (TEAM_OF[e.player] === team) soundEngine.playWaveStart();
          break;
        case 'buildingLost':
          if (e.player === HUMAN) soundEngine.playSell();
          break;
        case 'castleHit':
          if (e.team === team && state.time - lastCastleSound > 1.5) {
            lastCastleSound = state.time;
            soundEngine.playLifeLost();
          }
          break;
        case 'end':
          finish();
          break;
      }
    }
    state.events = [];
  }

  function finish() {
    if (!state || state.winner === null) return;
    const p = state.players[HUMAN]!;
    const won = state.winner === team;
    if (won) soundEngine.playVictory();
    else soundEngine.playDefeat();
    summary.value = {
      won,
      lightsOn: state.lightsOn,
      seconds: state.time,
      built: p.built,
      sent: p.sent,
      kills: p.kills,
      difficulty,
    };
    syncHud();
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    if (!state || !renderer) return;
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    if (state.winner === null) {
      acc += dt;
      while (acc >= TICK) {
        step(state);
        acc -= TICK;
        handleEvents();
        if (state.winner !== null) break;
      }
      hudAcc += dt;
      if (hudAcc >= 0.1) {
        hudAcc = 0;
        syncHud();
      }
    }
    refreshHover();
    const t0 = performance.now();
    renderer.draw(state, state.winner === null ? acc / TICK : 1, overlay);
    if (import.meta.dev) {
      // Development only: average draw time in ms, read it in the console as __siegeDrawMs.
      const w = window as unknown as { __siegeDrawMs?: number };
      w.__siegeDrawMs = (w.__siegeDrawMs ?? 0) * 0.95 + (performance.now() - t0) * 0.05;
    }
  }

  function attach(canvas: HTMLCanvasElement) {
    canvasEl = canvas;
    renderer = new SiegeRenderer(canvas);
    cancelAnimationFrame(rafId);
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function start(diff: Difficulty, seed = (Date.now() >>> 0) ^ 0x5eed) {
    difficulty = diff;
    state = createMatch({ seed, humans: [HUMAN], difficulty: diff });
    acc = 0;
    summary.value = null;
    picked.value = null;
    aiming.value = null;
    syncHud();
  }

  // --- Input ---------------------------------------------------------------------------

  function toBoard(ev: { clientX: number; clientY: number }) {
    if (!canvasEl) return null;
    const r = canvasEl.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * BOARD_W, y: ((ev.clientY - r.top) / r.height) * BOARD_H };
  }

  function refreshHover() {
    overlay.build = picked.value;
    overlay.aim = aiming.value ? { spell: aiming.value, radius: SPELL_STATS[aiming.value].radius } : null;
    const m = overlay.mouse;
    overlay.hoverCell = m ? cellAt(HUMAN, m.x, m.y) : -1;
    overlay.hoverOk = false;
    if (!state || overlay.hoverCell < 0) return;
    const gold = state.players[HUMAN]!.gold;
    if (picked.value) {
      overlay.hoverOk = isCellFree(state, HUMAN, overlay.hoverCell) && gold >= BUILDING_STATS[picked.value].cost;
    } else {
      const b = state.buildings.find((x) => x.owner === HUMAN && x.cell === overlay.hoverCell);
      const cost = b ? upgradeCost(b.kind, b.level) : null;
      overlay.hoverOk = cost !== null && gold >= cost;
    }
  }

  /** What clicking the hovered cell would do, for the status line. */
  function hoverHint(): string {
    if (!state || overlay.hoverCell < 0 || picked.value) return '';
    const b = state.buildings.find((x) => x.owner === HUMAN && x.cell === overlay.hoverCell);
    if (!b) return '';
    const cost = upgradeCost(b.kind, b.level);
    return cost === null ? 'Top level' : `Click to upgrade to level ${b.level + 1} for ${cost}`;
  }

  function pointerMove(ev: PointerEvent) {
    overlay.mouse = toBoard(ev);
  }

  function pointerLeave() {
    overlay.mouse = null;
  }

  function pointerDown(ev: PointerEvent) {
    if (!state || state.winner !== null) return;
    if (ev.button === 2) {
      cancel();
      return;
    }
    const m = toBoard(ev);
    if (!m) return;
    overlay.mouse = m;
    if (aiming.value) {
      sendCommand(state, { kind: 'cast', player: HUMAN, spell: aiming.value, x: m.x, y: m.y });
      aiming.value = null;
      return;
    }
    const cell = cellAt(HUMAN, m.x, m.y);
    if (cell < 0) return;
    const existing = state.buildings.find((x) => x.owner === HUMAN && x.cell === cell);
    if (existing) {
      sendCommand(state, { kind: 'upgrade', player: HUMAN, building: existing.id });
      return;
    }
    if (picked.value) {
      sendCommand(state, { kind: 'build', player: HUMAN, cell, building: picked.value });
      // Keep the building picked when Shift is held, to place several in a row.
      if (!ev.shiftKey) picked.value = null;
    } else {
      say('Pick a building first (1 to 4)');
    }
  }

  function pickBuilding(kind: BuildingKind) {
    aiming.value = null;
    picked.value = picked.value === kind ? null : kind;
  }

  function pickSpell(spell: SpellKind) {
    if (!state) return;
    picked.value = null;
    if (state.players[HUMAN]!.spellCooldown[spell] > 0) {
      soundEngine.playInvalid();
      say('Not ready yet');
      return;
    }
    aiming.value = aiming.value === spell ? null : spell;
  }

  function cancel() {
    picked.value = null;
    aiming.value = null;
  }

  function keyDown(ev: KeyboardEvent) {
    if (!state || state.winner !== null || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const n = Number(ev.key);
    if (n >= 1 && n <= BUILDING_LIST.length) pickBuilding(BUILDING_LIST[n - 1]!);
    else if (ev.key === 'q' || ev.key === 'Q') pickSpell(SPELL_LIST[0]!);
    else if (ev.key === 'w' || ev.key === 'W') pickSpell(SPELL_LIST[1]!);
    else if (ev.key === 'e' || ev.key === 'E') pickSpell(SPELL_LIST[2]!);
    else if (ev.key === 'Escape') cancel();
    else return;
    ev.preventDefault();
  }

  function stop() {
    cancelAnimationFrame(rafId);
    clearTimeout(flashTimer);
  }

  onBeforeUnmount(stop);

  return {
    hud,
    picked,
    aiming,
    summary,
    flash,
    hint,
    team,
    attach,
    start,
    stop,
    pointerMove,
    pointerLeave,
    pointerDown,
    pickBuilding,
    pickSpell,
    cancel,
    keyDown,
  };
}
