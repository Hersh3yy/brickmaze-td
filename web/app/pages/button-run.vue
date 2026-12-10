<script setup lang="ts">
import { ArrowLeft, RotateCcw, Trophy } from '@lucide/vue';
import { BUTTON_KINDS, SCORING } from '~/games/button-run/rules';
import { modelIconUrl, warmUp } from '~/games/button-run/models';
import { WARM_UP_JOBS } from '~/games/button-run/renderer';
import { BUTTON_NAMES, CAST, GAME_TITLE, HOW_TO_PLAY, OVER_TITLE, TAGLINE, hourLabel } from '~/games/button-run/theme';
import { runRecord } from '~/games/button-run/saves';

useHead({ title: `${GAME_TITLE} — a toy-house game` });

const run = useButtonRun();
const { name: playerName } = usePlayerName();
const { hud, summary, best, paused, driven } = run;

const screen = ref<'menu' | 'play'>('menu');
/** A run left mid-way (tab closed or Leave). Read again each time the menu shows. */
const savedRun = shallowRef(runRecord.load());
const savedRunLabel = computed(() => {
  const save = savedRun.value;
  return save ? `${save.run.score} points · ${hourLabel(save.run.hour)}` : '';
});
const canvas = ref<HTMLCanvasElement | null>(null);

const cast = [modelIconUrl(CAST.car), modelIconUrl(CAST.mouse), modelIconUrl(CAST.top)];

const hourLine = computed(() => {
  const h = hud.value;
  if (!h) return '';
  return `${h.toNextHour} to ${hourLabel(h.hour + 1)}`;
});

async function begin() {
  screen.value = 'play';
  await nextTick();
  if (canvas.value) run.attach(canvas.value);
  run.start();
}
async function continueRun() {
  const save = savedRun.value;
  if (!save) return;
  screen.value = 'play';
  await nextTick();
  if (canvas.value) run.attach(canvas.value);
  run.resume(save);
}

function again() {
  run.start();
}

function toMenu() {
  run.stop();
  savedRun.value = runRecord.load();
  screen.value = 'menu';
}

function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function onKeyDown(ev: KeyboardEvent) {
  if (screen.value !== 'play') return;
  // The end screen: Enter plays again, so a new run is one key away.
  if (summary.value) {
    if (ev.key === 'Enter') again();
    return;
  }
  if (run.keyDown(ev)) ev.preventDefault();
}
function onKeyUp(ev: KeyboardEvent) {
  run.keyUp(ev);
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // Bake the car, the mice and the top in all their facings while the start screen is up.
  void warmUp(WARM_UP_JOBS);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
});
</script>

<template>
  <div class="min-h-full flex flex-col">
    <!-- Start screen -->
    <div v-if="screen === 'menu'" class="flex-1 flex items-center justify-center p-4">
      <div class="w-full max-w-lg space-y-6">
        <div class="text-center space-y-2">
          <div class="flex items-end justify-center gap-3 h-16">
            <img v-for="(src, i) in cast" :key="i" :src="src" alt="" class="pixel-canvas h-16 w-auto object-contain" />
          </div>
          <h1 class="text-4xl font-bold tracking-tight text-amber-200">{{ GAME_TITLE }}</h1>
          <p class="text-slate-300" style="text-wrap: balance">{{ TAGLINE }}</p>
          <p class="text-xs text-slate-500">
            {{ playerName }}, you drive the {{ CAST.car.name }}. One catch ends the run.
            <template v-if="best"> Your best: {{ best.score }} points, as late as {{ hourLabel(best.hour) }}.</template>
          </p>
        </div>

        <template v-if="savedRun">
          <TactileButton variant="amber" size="lg" full-width @click="continueRun">Continue the run · {{ savedRunLabel }}</TactileButton>
          <TactileButton variant="ghost" full-width @click="begin">New run (ends the saved one)</TactileButton>
        </template>
        <TactileButton v-else variant="amber" size="lg" full-width @click="begin">Start the run</TactileButton>

        <ol class="grid gap-3 sm:grid-cols-3">
          <li v-for="(s, i) in HOW_TO_PLAY" :key="s.title" class="rounded-md bg-[#171E28] border border-[#2C384B] p-3">
            <div class="text-xs font-semibold text-amber-200">{{ i + 1 }}. {{ s.title }}</div>
            <div class="text-xs text-slate-400 mt-1">{{ s.text }}</div>
          </li>
        </ol>

        <div class="rounded-md bg-[#12171E] border border-[#2C384B] px-3 py-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
          <span v-for="b in BUTTON_KINDS" :key="b.kind">
            {{ BUTTON_NAMES[b.kind] }} <span class="font-mono text-amber-300 tabular-nums">{{ b.points }}</span>
          </span>
        </div>

        <div class="text-center">
          <NuxtLink to="/" class="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
            <ArrowLeft class="w-3.5 h-3.5" /> All games
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Run -->
    <div v-else class="flex-1 flex flex-col items-center gap-2 p-2 sm:p-3">
      <!-- The board shrinks to leave room for the two bars on short screens. -->
      <div class="w-full flex flex-col gap-2" style="max-width: min(1000px, calc((100dvh - 120px) * 4 / 3))">
        <div class="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
          <div>
            <div class="font-mono text-2xl font-bold tabular-nums text-amber-200 leading-none">{{ hud?.score ?? 0 }}</div>
            <div class="text-[10px] text-slate-500 mt-1">
              <template v-if="(hud?.mult ?? 1) > 1">
                <span class="font-semibold text-amber-300">next button ×{{ hud?.mult }}</span>
              </template>
              <template v-else>best {{ best?.score ?? 0 }}</template>
            </div>
          </div>
          <div class="text-center">
            <div class="font-mono text-lg font-bold tabular-nums leading-none">{{ hourLabel(hud?.hour ?? 0) }}</div>
            <div class="text-[10px] text-slate-400 mt-1">{{ hourLine }}</div>
          </div>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              :disabled="!hud?.topReady"
              class="rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors disabled:cursor-default"
              :class="hud?.topReady ? 'bg-sky-500/15 border-sky-400/60 text-sky-100 hover:bg-sky-500/25' : 'border-[#2C384B] text-slate-600'"
              :title="`Drops the ${CAST.top.name} on your car. It pulls in mice, and you too. Once per run.`"
              @click="run.callTop()"
            >
              {{ hud?.topReady ? 'Call the Top' : 'Top used' }}
            </button>
          </div>
        </div>

        <div class="relative">
          <canvas
            ref="canvas"
            class="pixel-canvas block w-full aspect-[4/3] rounded-md border border-[#2C384B] bg-[#11161B] cursor-crosshair touch-none select-none"
            @pointerdown.prevent="run.pointerDown"
            @pointermove="run.pointerMove"
            @pointerup="run.pointerUp"
            @pointercancel="run.pointerUp"
            @contextmenu.prevent
          />

          <div v-if="!driven && !paused && !summary" class="absolute inset-x-0 bottom-[12%] flex justify-center pointer-events-none">
            <span class="rounded-md bg-[#1D2531]/90 border border-[#3A4D66] px-3 py-1.5 text-xs text-slate-200 text-center">
              Up or W is gas, Left and Right steer. Or hold a finger on the floor.
            </span>
          </div>

          <div v-if="paused" class="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none">
            <span class="rounded-md bg-[#1D2531] border border-[#3A4D66] px-4 py-2 text-lg font-bold text-center">Paused · Space or a tap to go on</span>
          </div>
        </div>

        <div class="flex justify-between text-[11px] text-slate-500">
          <span class="hidden sm:inline">Space calls the Top. Knotted mice multiply your next button, up to ×{{ SCORING.multCap }}.</span>
          <span class="flex gap-4 ml-auto">
            <button type="button" class="hover:text-slate-300 cursor-pointer" @click="run.togglePause()">{{ paused ? 'Go on' : 'Pause' }} (P)</button>
            <button type="button" class="hover:text-slate-300 cursor-pointer" @click="toMenu">Leave</button>
          </span>
        </div>
      </div>
    </div>

    <!-- End screen -->
    <div v-if="summary && screen === 'play'" role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div class="w-full max-w-sm rounded-lg bg-[#1D2531] border border-[#3A4D66] shadow-2xl p-6 space-y-5">
        <div>
          <div class="flex items-center gap-2">
            <Trophy v-if="summary.newBest" class="w-5 h-5 text-amber-400" />
            <h2 :class="['text-xl font-bold', summary.newBest ? 'text-emerald-300' : 'text-rose-300']">
              {{ summary.newBest ? 'A new best' : OVER_TITLE[summary.cause] }}
            </h2>
          </div>
          <p class="text-xs text-slate-400 mt-1">
            <template v-if="summary.newBest">{{ OVER_TITLE[summary.cause] }}, at </template>
            <template v-else>At </template>
            {{ hourLabel(summary.hour) }}, after {{ clock(summary.seconds) }}.
            <template v-if="!summary.newBest"> Your best is {{ best?.score ?? 0 }}.</template>
          </p>
        </div>
        <div class="text-center">
          <div class="font-mono text-5xl font-bold tabular-nums text-amber-200">{{ summary.score }}</div>
          <div class="text-[11px] uppercase tracking-wide text-slate-500">points</div>
        </div>
        <div class="grid grid-cols-3 gap-3 text-xs">
          <div>
            <div class="text-slate-400">Buttons</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.buttons }}</div>
          </div>
          <div>
            <div class="text-slate-400">Mice knotted</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.knotted }}</div>
          </div>
          <div>
            <div class="text-slate-400">Best button</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.bestButton }}</div>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <TactileButton variant="primary" full-width @click="again">
            <RotateCcw class="w-4 h-4" />
            <span>Play again (Enter)</span>
          </TactileButton>
          <TactileButton variant="ghost" full-width @click="toMenu">Back</TactileButton>
        </div>
      </div>
    </div>
  </div>
</template>
