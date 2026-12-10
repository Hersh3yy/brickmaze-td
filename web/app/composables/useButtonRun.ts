// Button Run controller: owns one run, runs the fixed-step loop, turns keys and fingers
// into the driver's input for each step, and shares a few numbers with the UI.
//
// Performance note (same rule as the other games): the run state is a plain object, never
// reactive. The UI gets copies of the few numbers it shows, about ten times a second.

import { shallowRef, ref, onBeforeUnmount } from 'vue';
import { soundEngine } from '~/game/domain/audio';
import { BOARD_H, BOARD_W, HOURS, TICK, multiplierFor } from '~/games/button-run/rules';
import { ButtonRunRenderer, type Overlay } from '~/games/button-run/renderer';
import { ageFx, createRun, step, type DriveInput, type OverCause, type RunState } from '~/games/button-run/simulation';
import { bestRecord, restoreRun, runRecord, snapshotRun, type ButtonRunBest, type ButtonRunSave } from '~/games/button-run/saves';
import { createAutosaver } from '~/storage/autosave';

export interface ButtonRunHud {
  score: number;
  hour: number;
  /** Buttons still to take before the clock strikes. */
  toNextHour: number;
  /** What the next button is multiplied by. */
  mult: number;
  /** True while the top can still be called. */
  topReady: boolean;
}

export interface ButtonRunSummary {
  cause: OverCause;
  score: number;
  buttons: number;
  hour: number;
  seconds: number;
  knotted: number;
  biggestKnot: number;
  bestButton: number;
  newBest: boolean;
}

const GAS_KEYS = ['ArrowUp', 'w', 'W'];
const BRAKE_KEYS = ['ArrowDown', 's', 'S'];
const LEFT_KEYS = ['ArrowLeft', 'a', 'A'];
const RIGHT_KEYS = ['ArrowRight', 'd', 'D'];
const DRIVE_KEYS = [...GAS_KEYS, ...BRAKE_KEYS, ...LEFT_KEYS, ...RIGHT_KEYS];
/** Most steps one frame may run, so a long hitch does not turn into a jump. */
const MAX_STEPS = 6;

export function useButtonRun() {
  let state: RunState | null = null;
  let renderer: ButtonRunRenderer | null = null;
  let canvasEl: HTMLCanvasElement | null = null;
  let rafId = 0;
  let last = 0;
  let acc = 0;
  let hudAcc = 0;
  let summaryTimer: ReturnType<typeof setTimeout> | undefined;

  const held = new Set<string>();
  /** The pointer that is steering (one finger at a time), or null. */
  let steeringPointer: number | null = null;
  let wantTop = false;
  const overlay: Overlay = { point: null };

  const hud = shallowRef<ButtonRunHud | null>(null);
  const summary = shallowRef<ButtonRunSummary | null>(null);
  const best = shallowRef<ButtonRunBest | null>(bestRecord.load());
  const paused = ref(false);
  /** True once the driver has done anything in this run, to hide the first hint. */
  const driven = ref(false);

  // A run in progress is written every couple of seconds while it runs, and at once when
  // the tab is hidden or closed, when the player pauses, or leaves the run.
  function persist() {
    if (state && !state.over) runRecord.save({ run: snapshotRun(state) });
  }
  const autosaver = createAutosaver(persist, 2000);

  function syncHud() {
    if (!state) return;
    hud.value = {
      score: state.score,
      hour: state.hour,
      toNextHour: HOURS.buttonsPerHour - (state.buttons % HOURS.buttonsPerHour),
      mult: multiplierFor(state.pending),
      topReady: state.topCalls > 0,
    };
  }

  /** What the driver is doing right now. Keys win over a finger. */
  function readInput(): DriveInput {
    const any = (keys: string[]) => keys.some((k) => held.has(k));
    const gas = (any(GAS_KEYS) ? 1 : 0) - (any(BRAKE_KEYS) ? 1 : 0);
    const steer = (any(RIGHT_KEYS) ? 1 : 0) - (any(LEFT_KEYS) ? 1 : 0);
    const keys = gas !== 0 || steer !== 0;
    const input: DriveInput = { gas, steer, point: keys ? null : overlay.point, callTop: wantTop };
    wantTop = false;
    if (keys || input.point || input.callTop) driven.value = true;
    return input;
  }

  function handleEvents() {
    if (!state) return;
    for (const e of state.events) {
      switch (e.kind) {
        case 'button':
          if (e.mult > 1) soundEngine.playFuseMaster();
          else soundEngine.playKeepBrick();
          syncHud();
          break;
        case 'hole':
          soundEngine.playShoot(2.4);
          break;
        case 'knot':
          soundEngine.playRelocate();
          syncHud();
          break;
        case 'join':
          soundEngine.playBrickSnap();
          syncHud();
          break;
        case 'hour':
          soundEngine.playWaveStart();
          break;
        case 'topWarn':
          soundEngine.playSell();
          syncHud();
          break;
        case 'topLands':
          soundEngine.playPlaceTower();
          break;
        case 'flung':
          soundEngine.playShoot(1.6);
          break;
        case 'bump':
          soundEngine.playInvalid();
          break;
        case 'over':
          finish();
          break;
      }
    }
    state.events = [];
  }

  function finish() {
    if (!state || !state.over) return;
    // Decided: nothing left to continue.
    runRecord.clear();
    const before = best.value;
    const newBest = state.score > (before?.score ?? 0);
    const next: ButtonRunBest = {
      score: newBest ? state.score : (before?.score ?? 0),
      buttons: newBest ? state.buttons : (before?.buttons ?? 0),
      hour: Math.max(before?.hour ?? 0, state.hour),
      runs: (before?.runs ?? 0) + 1,
    };
    bestRecord.save(next);
    best.value = next;
    soundEngine.playDefeat();
    syncHud();
    const result: ButtonRunSummary = {
      cause: state.over,
      score: state.score,
      buttons: state.buttons,
      hour: state.hour,
      seconds: state.time,
      knotted: state.stats.knotted,
      biggestKnot: state.stats.biggestKnot,
      bestButton: state.stats.bestButton,
      newBest,
    };
    // A beat to see what happened, then the end screen.
    clearTimeout(summaryTimer);
    summaryTimer = setTimeout(() => {
      summary.value = result;
      if (newBest) soundEngine.playVictory();
    }, 900);
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    if (!state || !renderer) return;
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    if (state.over) {
      ageFx(state, dt);
    } else if (!paused.value) {
      acc += dt;
      let steps = 0;
      while (acc >= TICK && steps < MAX_STEPS) {
        step(state, readInput());
        acc -= TICK;
        steps++;
        handleEvents();
        if (state.over) break;
      }
      if (acc >= TICK) acc = 0;
      if (!state.over) autosaver.schedule();
      hudAcc += dt;
      if (hudAcc >= 0.1) {
        hudAcc = 0;
        syncHud();
      }
    }
    const t0 = performance.now();
    renderer.draw(state, state.over || paused.value ? 1 : acc / TICK, overlay);
    if (import.meta.dev) {
      // Development only: average draw time in ms, read it in the console as __buttonRunDrawMs.
      const w = window as unknown as { __buttonRunDrawMs?: number };
      w.__buttonRunDrawMs = (w.__buttonRunDrawMs ?? 0) * 0.95 + (performance.now() - t0) * 0.05;
    }
  }

  function attach(canvas: HTMLCanvasElement) {
    canvasEl = canvas;
    renderer = new ButtonRunRenderer(canvas);
    cancelAnimationFrame(rafId);
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function reset() {
    acc = 0;
    held.clear();
    steeringPointer = null;
    overlay.point = null;
    wantTop = false;
    clearTimeout(summaryTimer);
    summary.value = null;
    driven.value = false;
  }

  function start(seed = (Date.now() >>> 0) ^ 0xb077) {
    // A new run replaces any saved one; the autosave writes the new one shortly.
    runRecord.clear();
    state = createRun(seed);
    reset();
    paused.value = false;
    syncHud();
  }

  /** Pick up a saved run. It starts paused, so nobody is caught the moment the page loads. */
  function resume(save: ButtonRunSave) {
    state = restoreRun(save.run);
    reset();
    driven.value = true;
    paused.value = true;
    syncHud();
  }

  function stop() {
    persist();
    cancelAnimationFrame(rafId);
    clearTimeout(summaryTimer);
  }

  function setPaused(value: boolean) {
    if (!state || state.over || paused.value === value) return;
    paused.value = value;
    held.clear();
    steeringPointer = null;
    overlay.point = null;
    if (value) persist();
  }

  function togglePause() {
    setPaused(!paused.value);
  }

  function callTop() {
    if (!state || state.over || paused.value) return;
    if (state.topCalls <= 0 || state.top) {
      soundEngine.playInvalid();
      return;
    }
    wantTop = true;
  }

  // --- Input ---------------------------------------------------------------------------

  /** The board point under a pointer, in whole board pixels (whole numbers replay the same everywhere). */
  function toBoard(ev: { clientX: number; clientY: number }) {
    if (!canvasEl) return null;
    const r = canvasEl.getBoundingClientRect();
    return {
      x: Math.round(((ev.clientX - r.left) / r.width) * BOARD_W),
      y: Math.round(((ev.clientY - r.top) / r.height) * BOARD_H),
    };
  }

  function pointerDown(ev: PointerEvent) {
    if (!state || state.over || ev.button === 2) return;
    if (paused.value) {
      setPaused(false);
      return;
    }
    steeringPointer = ev.pointerId;
    canvasEl?.setPointerCapture?.(ev.pointerId);
    overlay.point = toBoard(ev);
  }

  function pointerMove(ev: PointerEvent) {
    if (steeringPointer === ev.pointerId) overlay.point = toBoard(ev);
  }

  function pointerUp(ev: PointerEvent) {
    if (steeringPointer !== ev.pointerId) return;
    steeringPointer = null;
    overlay.point = null;
  }

  /** True when the key was ours, so the page can keep it from scrolling. */
  function keyDown(ev: KeyboardEvent): boolean {
    if (!state || ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    if (DRIVE_KEYS.includes(ev.key)) {
      if (!state.over && !paused.value) held.add(ev.key);
      return true;
    }
    if (ev.repeat) return ev.key === ' ';
    if (ev.key === ' ') {
      if (paused.value) setPaused(false);
      else callTop();
      return true;
    }
    if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
      togglePause();
      return true;
    }
    return false;
  }

  function keyUp(ev: KeyboardEvent) {
    held.delete(ev.key);
    // Shift changes the letter a key reports: let go of both spellings.
    if (ev.key.length === 1) {
      held.delete(ev.key.toLowerCase());
      held.delete(ev.key.toUpperCase());
    }
  }

  /** An action game cannot run on while nobody is looking. */
  function onHide() {
    if (document.visibilityState === 'hidden') setPaused(true);
  }
  function onBlur() {
    held.clear();
  }
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('blur', onBlur);
  }

  onBeforeUnmount(() => {
    stop();
    autosaver.dispose();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('blur', onBlur);
  });

  return {
    hud,
    summary,
    best,
    paused,
    driven,
    attach,
    start,
    resume,
    stop,
    togglePause,
    callTop,
    pointerDown,
    pointerMove,
    pointerUp,
    keyDown,
    keyUp,
  };
}
