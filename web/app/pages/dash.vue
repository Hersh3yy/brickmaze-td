<script setup lang="ts">
import { ArrowLeft, Pause, RotateCcw, Trophy } from '@lucide/vue';
import { CLAN } from '~/lore/house';
import { modelIconUrl } from '~/games/siege/models';
import { SPEED } from '~/games/dash/rules';
import { CRASH_LINES, GAME_TITLE, HERO, HOW_TO_PLAY, TAGLINE, cheer } from '~/games/dash/theme';

useHead({ title: `${GAME_TITLE} — a toy-house game` });

const { name: playerName } = usePlayerName();
const run = useDashRun(() => playerName.value);
const { phase, hud, summary, best } = run;

const screen = ref<'menu' | 'play'>('menu');
const canvas = ref<HTMLCanvasElement | null>(null);

const cast = [modelIconUrl(HERO, 0), modelIconUrl(CLAN.scamp, 1), modelIconUrl(CLAN.gnawer, 1), modelIconUrl(CLAN.paperPilot, 1)];

/** How fast, from the slowest pace (0) to top pace with a full roll (1). */
const speedShare = computed(() => {
  const s = hud.value.speed;
  return Math.max(0, Math.min(1, (s - SPEED.start) / (SPEED.top + SPEED.rollMax - SPEED.start)));
});

const hint = computed(() => {
  if (phase.value === 'over') return 'Roll again, or press Space.';
  if (phase.value === 'ready') return 'The first press starts the roll.';
  if (phase.value === 'paused') return 'Paused. Tap or press Space to roll on.';
  if (hud.value.fast) return 'Rolling fast: stay on the floor and the next Scamp goes over.';
  return 'Tap, click or Space to hop. Stay on the floor to build speed. P pauses.';
});

async function begin() {
  screen.value = 'play';
  await nextTick();
  if (canvas.value) run.attach(canvas.value);
  run.reset();
}

function again() {
  run.reset();
}

function toMenu() {
  run.stop();
  screen.value = 'menu';
}

function onKey(ev: KeyboardEvent) {
  if (screen.value === 'play') run.keyDown(ev);
  else if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    void begin();
  }
}

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="min-h-full flex flex-col">
    <!-- Start screen -->
    <div v-if="screen === 'menu'" class="flex-1 flex items-center justify-center p-4">
      <div class="w-full max-w-lg space-y-6">
        <div class="text-center space-y-2">
          <div class="flex items-end justify-center gap-2 h-16">
            <img v-for="(src, i) in cast" :key="i" :src="src" alt="" class="pixel-canvas h-14 w-auto object-contain" />
          </div>
          <h1 class="text-4xl font-bold tracking-tight text-amber-200">{{ GAME_TITLE }}</h1>
          <p class="text-slate-300">{{ TAGLINE }}</p>
          <p class="text-xs text-slate-500">{{ playerName || 'You' }}, roll {{ HERO.name }} down the hallway as far as it will go.</p>
        </div>

        <div v-if="best" class="rounded-lg bg-[#12171E] border border-[#2C384B] px-4 py-3 flex items-center gap-3">
          <Trophy class="w-5 h-5 text-amber-300 shrink-0" />
          <div class="text-sm text-slate-300">
            Your best: <span class="font-mono font-bold text-amber-200 tabular-nums">{{ best.score }}</span>
            <span class="text-slate-500"> · {{ best.metres }} m · {{ best.bowled }} Scamps bowled</span>
          </div>
        </div>

        <TactileButton variant="amber" size="lg" full-width @click="begin">Start rolling</TactileButton>

        <ol class="grid gap-3 sm:grid-cols-3">
          <li v-for="(s, i) in HOW_TO_PLAY" :key="s.title" class="rounded-md bg-[#171E28] border border-[#2C384B] p-3">
            <div class="text-xs font-semibold text-amber-200">{{ i + 1 }}. {{ s.title }}</div>
            <div class="text-xs text-slate-400 mt-1">{{ s.text }}</div>
          </li>
        </ol>
        <div class="text-center">
          <NuxtLink to="/" class="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
            <ArrowLeft class="w-3.5 h-3.5" /> All games
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Run -->
    <div v-else class="flex-1 flex flex-col items-center gap-2 p-2 sm:p-3">
      <div class="w-full max-w-[1100px] flex items-center gap-3 text-sm">
        <button type="button" class="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer" @click="toMenu">
          <ArrowLeft class="w-3.5 h-3.5" /> Menu
        </button>
        <div class="flex-1 flex items-baseline justify-center gap-5">
          <div class="text-center">
            <div class="text-[10px] uppercase tracking-wide text-slate-500">Score</div>
            <div class="font-mono text-xl font-bold tabular-nums text-amber-200">{{ hud.score }}</div>
          </div>
          <div class="text-center">
            <div class="text-[10px] uppercase tracking-wide text-slate-500">Distance</div>
            <div class="font-mono text-lg tabular-nums text-slate-200">{{ hud.metres }} m</div>
          </div>
          <div class="text-center min-w-[52px]">
            <div class="text-[10px] uppercase tracking-wide text-slate-500">Combo</div>
            <div :class="['font-mono text-lg tabular-nums', hud.combo > 1 ? 'text-amber-300' : 'text-slate-500']">x{{ Math.max(1, hud.combo) }}</div>
          </div>
          <div class="text-center hidden sm:block">
            <div class="text-[10px] uppercase tracking-wide text-slate-500">Best</div>
            <div class="font-mono text-lg tabular-nums text-slate-400">{{ best?.score ?? 0 }}</div>
          </div>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer disabled:opacity-40"
          :disabled="phase !== 'rolling' && phase !== 'paused'"
          @click="run.togglePause()"
        >
          <Pause class="w-3.5 h-3.5" /> Pause
        </button>
      </div>

      <!-- The whole board is the button: tap anywhere on it to hop. -->
      <div
        class="relative w-full select-none touch-none"
        style="max-width: min(1100px, calc((100dvh - 150px) * 16 / 9))"
        @pointerdown="run.pointerDown"
        @contextmenu.prevent
      >
        <canvas ref="canvas" class="pixel-canvas block w-full aspect-[16/9] rounded-md border border-[#2C384B] bg-[#252A3B] cursor-pointer" />

        <div v-if="phase === 'ready'" class="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div class="rounded-md bg-[#1D2531]/90 border border-[#3A4D66] px-5 py-3 text-center">
            <div class="text-lg font-bold text-amber-100">Tap, click or press Space to roll</div>
            <div class="text-xs text-slate-400 mt-1">Every press after that is a hop.</div>
          </div>
        </div>
        <div v-if="phase === 'paused'" class="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none">
          <span class="rounded-md bg-[#1D2531] border border-[#3A4D66] px-4 py-2 text-lg font-bold">Paused · tap or Space to roll on</span>
        </div>

        <!-- End of the run -->
        <div v-if="phase === 'over' && summary" class="absolute inset-0 flex items-center justify-center bg-black/45 p-3" @pointerdown.stop>
          <div class="w-full max-w-sm rounded-lg bg-[#1D2531]/95 border border-[#3A4D66] shadow-2xl p-5 space-y-4 text-center">
            <p class="text-sm text-slate-300">{{ CRASH_LINES[summary.cause] }}</p>
            <div>
              <div class="text-[10px] uppercase tracking-wide text-slate-500">Score</div>
              <div class="font-mono text-4xl font-extrabold tabular-nums text-amber-200">{{ summary.score }}</div>
              <div v-if="summary.isNewBest" class="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                <Trophy class="w-3.5 h-3.5" /> New best
              </div>
              <div v-else class="mt-1 text-xs text-slate-400">Best: {{ summary.best.score }}</div>
            </div>
            <div class="grid grid-cols-3 gap-2 text-xs">
              <div class="rounded-md bg-[#12171E] border border-[#2C384B] py-2">
                <div class="font-mono text-base text-slate-100 tabular-nums">{{ summary.metres }} m</div>
                <div class="text-slate-500">rolled</div>
              </div>
              <div class="rounded-md bg-[#12171E] border border-[#2C384B] py-2">
                <div class="font-mono text-base text-slate-100 tabular-nums">{{ summary.bowled }}</div>
                <div class="text-slate-500">bowled</div>
              </div>
              <div class="rounded-md bg-[#12171E] border border-[#2C384B] py-2">
                <div class="font-mono text-base text-slate-100 tabular-nums">x{{ Math.max(1, summary.bestCombo) }}</div>
                <div class="text-slate-500">best combo</div>
              </div>
            </div>
            <p class="text-xs text-slate-400">{{ cheer(summary.metres) }}</p>
            <div class="flex gap-2">
              <TactileButton variant="ghost" class="flex-1" @click="toMenu">Menu</TactileButton>
              <TactileButton variant="amber" class="flex-[2] inline-flex items-center justify-center gap-1.5" @click="again">
                <RotateCcw class="w-4 h-4" /> Roll again
              </TactileButton>
            </div>
            <p class="text-[10px] text-slate-500">or press Space</p>
          </div>
        </div>
      </div>

      <div class="w-full max-w-[1100px] flex items-center gap-3">
        <div class="flex-1 text-xs text-slate-300 min-h-[18px]">{{ hint }}</div>
        <div class="w-32 shrink-0" title="Speed">
          <div class="h-1.5 rounded-full bg-[#12171E] border border-[#2C384B] overflow-hidden">
            <div
              :class="['h-full transition-[width] duration-100', hud.fast ? 'bg-amber-400' : 'bg-sky-500/70']"
              :style="{ width: `${Math.round(speedShare * 100)}%` }"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
