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
  GAME_SPEED,
  SPELL_LIST,
  SPELL_STATS,
  TEAM_OF,
  TICK,
  cellAt,
  cellCenter,
  rechargeCost,
  repairCost,
  sendNowCost,
  SUDDEN_DEATH_AT,
  upgradeCost,
  type BuildingKind,
  type Difficulty,
  type PlayerId,
  type SpellKind,
  type TeamId,
} from '~/games/siege/rules';
import { SiegeRenderer, type Overlay } from '~/games/siege/renderer';
import { SIDES } from '~/games/siege/theme';
import { createMatch, isCellFree, sendCommand, step, type MatchState } from '~/games/siege/simulation';
import { restoreMatch, runRecord, setupRecord, snapshotMatch, type SiegeRun } from '~/games/siege/saves';
import { createAutosaver } from '~/storage/autosave';

export interface SiegeHud {
  time: number;
  gold: number;
  income: number;
  castleHp: [number, number];
  castleMax: number;
  spellCooldown: Record<SpellKind, number>;
  /** Gold to make each spell ready at once. */
  rechargeCost: Record<SpellKind, number>;
  /** Gold for the next castle repair, or null when repairs are over (sudden death). */
  repairCost: number | null;
  units: [number, number];
}

/** The little menu that opens on a clicked square of the player's plot. */
export interface SiegeTileMenu {
  cell: number;
  /** Where the square is on the board, as a share of its width and height (0 to 1). */
  fx: number;
  fy: number;
  /** The player's building on that square, or null for an empty square. */
  building: {
    id: number;
    kind: BuildingKind;
    level: number;
    upgradeCost: number | null;
    /** Gold to send its next unit now, or null for a tower. */
    sendNowCost: number | null;
  } | null;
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

  const overlay: Overlay = { human: HUMAN, mouse: null, build: null, hoverCell: -1, hoverOk: false, aim: null, selectedCell: -1 };

  const hud = shallowRef<SiegeHud | null>(null);
  const picked = ref<BuildingKind | null>(null);
  const aiming = ref<SpellKind | null>(null);
  const summary = shallowRef<SiegeSummary | null>(null);
  const menu = shallowRef<SiegeTileMenu | null>(null);
  const paused = ref(false);
  const flash = ref('');
  /** What a click on the hovered cell would do. */
  const hint = ref('');
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  const team: TeamId = TEAM_OF[HUMAN];

  // A match in progress is written every couple of seconds while it runs, and at once when
  // the tab is hidden or closed, when the player pauses, or leaves the match.
  function persist() {
    if (state && state.winner === null) runRecord.save({ difficulty, match: snapshotMatch(state) });
  }
  const autosaver = createAutosaver(persist, 2000);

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
      rechargeCost: {
        blast: rechargeCost(p.recharges.blast),
        heal: rechargeCost(p.recharges.heal),
        rush: rechargeCost(p.recharges.rush),
      },
      repairCost: state.time >= SUDDEN_DEATH_AT ? null : repairCost(p.repairs),
      units,
    };
    hint.value = hoverHint();
    if (menu.value) menu.value = menuFor(menu.value.cell);
  }

  function menuFor(cell: number): SiegeTileMenu | null {
    if (!state) return null;
    const c = cellCenter(HUMAN, cell);
    const b = state.buildings.find((x) => x.owner === HUMAN && x.cell === cell);
    return {
      cell,
      fx: c.x / BOARD_W,
      fy: c.y / BOARD_H,
      building: b
        ? {
            id: b.id,
            kind: b.kind,
            level: b.level,
            upgradeCost: upgradeCost(b.kind, b.level),
            sendNowCost: b.kind === 'tower' ? null : sendNowCost(b.kind, b.level),
          }
        : null,
    };
  }

  function openMenu(cell: number) {
    menu.value = menu.value?.cell === cell ? null : menuFor(cell);
  }

  function closeMenu() {
    menu.value = null;
  }

  function menuBuild(kind: BuildingKind) {
    if (!state || !menu.value || menu.value.building) return;
    sendCommand(state, { kind: 'build', player: HUMAN, cell: menu.value.cell, building: kind });
    menu.value = null;
  }

  function menuUpgrade() {
    if (!state || !menu.value?.building) return;
    sendCommand(state, { kind: 'upgrade', player: HUMAN, building: menu.value.building.id });
  }

  function menuSendNow() {
    if (!state || !menu.value?.building || menu.value.building.sendNowCost === null) return;
    sendCommand(state, { kind: 'sendNow', player: HUMAN, building: menu.value.building.id });
  }

  function repairCastle() {
    if (!state || state.winner !== null) return;
    sendCommand(state, { kind: 'repair', player: HUMAN });
  }

  function togglePause() {
    if (!state || state.winner !== null) return;
    paused.value = !paused.value;
    if (paused.value) persist();
  }

  function handleEvents() {
    if (!state) return;
    for (const e of state.events) {
      switch (e.kind) {
        case 'built':
          if (e.player === HUMAN) soundEngine.playPlaceTower();
          break;
        case 'sentNow':
          if (e.player === HUMAN) soundEngine.playPlaceTower();
          break;
        case 'repaired':
          if (e.player === HUMAN) soundEngine.playUpgrade();
          break;
        case 'recharged':
          if (e.player === HUMAN) {
            soundEngine.playUpgrade();
            say(`${SIDES[team].spells[e.spell]} is ready. Click the board to cast it.`);
            aiming.value = e.spell;
          }
          break;
        case 'upgraded':
          if (e.player === HUMAN) soundEngine.playUpgrade();
          break;
        case 'rejected':
          if (e.player === HUMAN) {
            soundEngine.playInvalid();
            say(
              {
                gold: 'Not enough buttons yet',
                level: 'Already at the top level',
                cooldown: 'Not now',
                cell: 'That spot is taken',
                cap: 'Your side already has the most units it can have out',
                full: 'Your castle is not damaged',
              }[e.reason]
            );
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
    // Decided: nothing left to continue.
    runRecord.clear();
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
    if (state.winner === null && !paused.value) {
      acc += dt * GAME_SPEED;
      while (acc >= TICK) {
        step(state);
        acc -= TICK;
        handleEvents();
        if (state.winner !== null) break;
      }
      if (state.winner === null) autosaver.schedule();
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
    setupRecord.save({ difficulty: diff });
    // A new match replaces any saved one; the autosave writes the new one shortly.
    runRecord.clear();
    state = createMatch({ seed, humans: [HUMAN], difficulty: diff });
    acc = 0;
    summary.value = null;
    menu.value = null;
    paused.value = false;
    picked.value = null;
    aiming.value = null;
    syncHud();
  }

  /** Pick up a saved match. It starts paused, so the player can look before it runs on. */
  function resume(run: SiegeRun) {
    difficulty = run.difficulty;
    state = restoreMatch(run.match);
    acc = 0;
    summary.value = null;
    menu.value = null;
    paused.value = true;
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
    overlay.selectedCell = menu.value?.cell ?? -1;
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
    return cost === null ? 'Top level. Click for details.' : `Click to open its menu: upgrade to level ${b.level + 1} for ${cost}`;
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
    if (cell < 0) {
      closeMenu();
      return;
    }
    const existing = state.buildings.some((x) => x.owner === HUMAN && x.cell === cell);
    // Quick way for pros: a building picked with 1 to 6 goes straight onto an empty square.
    if (picked.value && !existing) {
      sendCommand(state, { kind: 'build', player: HUMAN, cell, building: picked.value });
      if (!ev.shiftKey) picked.value = null;
      return;
    }
    picked.value = null;
    openMenu(cell);
  }

  function pickBuilding(kind: BuildingKind) {
    aiming.value = null;
    menu.value = null;
    picked.value = picked.value === kind ? null : kind;
  }

  function pickSpell(spell: SpellKind) {
    if (!state) return;
    picked.value = null;
    menu.value = null;
    const p = state.players[HUMAN]!;
    if (p.spellCooldown[spell] > 0) {
      // Not ready: buy it back now if there is gold for it.
      if (p.gold >= rechargeCost(p.recharges[spell])) {
        sendCommand(state, { kind: 'recharge', player: HUMAN, spell });
        return;
      }
      soundEngine.playInvalid();
      say(`Not ready yet. Buy it now for ${rechargeCost(p.recharges[spell])}.`);
      return;
    }
    aiming.value = aiming.value === spell ? null : spell;
  }

  function cancel() {
    picked.value = null;
    aiming.value = null;
    menu.value = null;
  }

  function keyDown(ev: KeyboardEvent) {
    if (!state || state.winner !== null || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const n = Number(ev.key);
    if (ev.key === ' ') togglePause();
    else if (n >= 1 && n <= BUILDING_LIST.length) {
      const kind = BUILDING_LIST[n - 1]!;
      // With a square's menu open, the number builds right there.
      if (menu.value && !menu.value.building) menuBuild(kind);
      else pickBuilding(kind);
    } else if ((ev.key === 'u' || ev.key === 'U') && menu.value?.building) menuUpgrade();
    else if ((ev.key === 's' || ev.key === 'S') && menu.value?.building) menuSendNow();
    else if (ev.key === 'r' || ev.key === 'R') repairCastle();
    else if (ev.key === 'q' || ev.key === 'Q') pickSpell(SPELL_LIST[0]!);
    else if (ev.key === 'w' || ev.key === 'W') pickSpell(SPELL_LIST[1]!);
    else if (ev.key === 'e' || ev.key === 'E') pickSpell(SPELL_LIST[2]!);
    else if (ev.key === 'Escape') cancel();
    else return;
    ev.preventDefault();
  }

  function stop() {
    persist();
    cancelAnimationFrame(rafId);
    clearTimeout(flashTimer);
  }

  onBeforeUnmount(() => {
    stop();
    autosaver.dispose();
  });

  return {
    hud,
    picked,
    aiming,
    summary,
    flash,
    hint,
    menu,
    paused,
    team,
    attach,
    start,
    resume,
    stop,
    pointerMove,
    pointerLeave,
    pointerDown,
    pickBuilding,
    pickSpell,
    cancel,
    keyDown,
    menuBuild,
    menuUpgrade,
    menuSendNow,
    repairCastle,
    closeMenu,
    togglePause,
  };
}
