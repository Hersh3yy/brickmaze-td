// Marble Dash run controller: owns one run, runs the fixed-step loop, turns taps, clicks
// and Space into hops, and shares a few numbers with the UI.
//
// Performance note (same rule as the other toy games): the run state is a plain object,
// never reactive. The UI gets copies of the few numbers it shows, about ten times a second.

import { ref, shallowRef, onBeforeUnmount } from 'vue';
import { soundEngine } from '~/game/domain/audio';
import { TICK, metresOf, type CrashCause } from '~/games/dash/rules';
import { DashRenderer } from '~/games/dash/renderer';
import { canBowl, createRun, press as pressHop, score, speedOf, step, type RunState } from '~/games/dash/simulation';
import { loadBest, recordRun, type BestRun } from '~/games/dash/saves';
import { track } from '~/utils/track';

export interface DashHud {
  metres: number;
  score: number;
  combo: number;
  /** Fast enough to bowl a Scamp over. */
  fast: boolean;
  /** Board pixels per second, for the speed gauge. */
  speed: number;
}

export interface DashSummary {
  cause: CrashCause;
  score: number;
  metres: number;
  bowled: number;
  bestCombo: number;
  seconds: number;
  best: BestRun;
  isNewBest: boolean;
}

export type DashPhase = 'ready' | 'rolling' | 'paused' | 'over';

export function useDashRun(playerName: () => string) {
  let state: RunState | null = null;
  let renderer: DashRenderer | null = null;
  let rafId = 0;
  let last = 0;
  let acc = 0;
  let hudAcc = 0;
  let prevX = 0;
  let prevY = 0;
  let runs = 0;

  const phase = ref<DashPhase>('ready');
  const hud = shallowRef<DashHud>({ metres: 0, score: 0, combo: 0, fast: false, speed: 0 });
  const summary = shallowRef<DashSummary | null>(null);
  const best = shallowRef<BestRun | null>(loadBest(playerName()));

  function syncHud() {
    if (!state) return;
    hud.value = {
      metres: metresOf(state.x),
      score: score(state),
      combo: state.combo,
      fast: canBowl(state),
      speed: speedOf(state),
    };
  }

  function handleEvents() {
    if (!state) return;
    for (const e of state.events) {
      renderer?.event(e, state);
      if (e.kind === 'hop') soundEngine.playBrickSnap();
      else if (e.kind === 'bowl') soundEngine.playUpgrade();
      else if (e.kind === 'bounce') soundEngine.playInvalid();
      else if (e.kind === 'metres' && e.metres % 500 === 0) soundEngine.playWaveStart();
      else if (e.kind === 'crash') finish(e.cause);
    }
    state.events = [];
  }

  function finish(cause: CrashCause) {
    if (!state) return;
    phase.value = 'over';
    const result = { score: score(state), metres: metresOf(state.x), bowled: state.bowled, bestCombo: state.bestCombo };
    const saved = recordRun(playerName(), result);
    best.value = saved.best;
    if (saved.isNew) soundEngine.playVictory();
    else soundEngine.playDefeat();
    summary.value = { ...result, cause, seconds: Math.round(state.time), best: saved.best, isNewBest: saved.isNew };
    track('dash-end', {
      score: result.score,
      metres: result.metres,
      bowled: result.bowled,
      bestCombo: result.bestCombo,
      hops: state.hops,
      bounces: state.bounces,
      seconds: Math.round(state.time),
      cause,
      newBest: saved.isNew,
      run: runs,
    });
    syncHud();
  }

  function frame(now: number) {
    rafId = requestAnimationFrame(frame);
    if (!state || !renderer) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (phase.value === 'rolling') {
      acc += dt;
      while (acc >= TICK && phase.value === 'rolling') {
        prevX = state.x;
        prevY = state.y;
        step(state);
        acc -= TICK;
        handleEvents();
      }
      hudAcc += dt;
      if (hudAcc >= 0.1) {
        hudAcc = 0;
        syncHud();
      }
    }
    const a = phase.value === 'rolling' ? acc / TICK : 1;
    renderer.draw(state, { x: prevX + (state.x - prevX) * a, y: prevY + (state.y - prevY) * a });
  }

  function attach(canvas: HTMLCanvasElement) {
    renderer = new DashRenderer(canvas);
    cancelAnimationFrame(rafId);
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  /** A fresh hallway; the marble waits for the first press. */
  function reset(seed = (Date.now() >>> 0) ^ 0xd45e) {
    state = createRun({ seed });
    prevX = state.x;
    prevY = state.y;
    acc = 0;
    summary.value = null;
    phase.value = 'ready';
    renderer?.reset();
    best.value = loadBest(playerName());
    syncHud();
  }

  /** The one button. Starts the run, then hops. */
  function press() {
    if (!state) return;
    if (phase.value === 'ready') {
      phase.value = 'rolling';
      runs++;
      track('dash-start', { run: runs, best: best.value?.score ?? 0 });
      last = performance.now();
      return;
    }
    if (phase.value === 'paused') {
      phase.value = 'rolling';
      last = performance.now();
      return;
    }
    if (phase.value === 'rolling') pressHop(state);
  }

  function togglePause() {
    if (phase.value === 'rolling') phase.value = 'paused';
    else if (phase.value === 'paused') {
      phase.value = 'rolling';
      last = performance.now();
    }
  }

  function pointerDown(ev: PointerEvent) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    press();
  }

  function keyDown(ev: KeyboardEvent) {
    if (ev.key === ' ' || ev.key === 'ArrowUp' || ev.key === 'w' || ev.key === 'W') {
      ev.preventDefault();
      // Holding the key down does not hop again: one press, one hop.
      if (ev.repeat) return;
      if (phase.value === 'over') reset();
      else press();
    } else if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
      ev.preventDefault();
      togglePause();
    }
  }

  /** Hiding the tab pauses the run, so a phone call does not end it. */
  function onHide() {
    if (document.visibilityState === 'hidden' && phase.value === 'rolling') phase.value = 'paused';
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onHide);

  function stop() {
    cancelAnimationFrame(rafId);
  }

  onBeforeUnmount(() => {
    stop();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onHide);
  });

  return { phase, hud, summary, best, attach, reset, press, togglePause, pointerDown, keyDown, stop };
}
