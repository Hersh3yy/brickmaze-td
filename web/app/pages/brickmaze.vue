<script setup lang="ts">
import { ChevronDown, Lock, Play, User } from '@lucide/vue';
import { BOARD_THEMES, DIFFICULTY_DEFS, DIFFICULTY_LIST, getXpForNextLevel } from '~/game/domain/constants';
import type { BoardThemeId, DifficultyId } from '~/game/domain/types';
import { WORLDS, WORLD_LIST, setWorld, type WorldId } from '~/game/worlds';
import { runRecord } from '~/game/services/saves';

const {
  profile,
  transferCode,
  ensureLoaded,
  selectTheme,
  updateDisplayName,
  importCode,
  resetProfile,
} = useProfile();
const { selectedMap, selectedDifficulty, saveSetup } = useMatchSetup();

/** A match left mid-way (tab closed, or back to the lobby). The game is client-only. */
const savedRun = shallowRef(runRecord.load());
const savedRunLabel = computed(() => {
  const run = savedRun.value;
  return run ? `Wave ${run.wave}${run.endless ? ' (endless)' : ''} · ${DIFFICULTY_DEFS[run.difficulty].label}` : '';
});

function continueRun() {
  return navigateTo('/play');
}

const profileOpen = ref(false);

const nextXp = computed(() => getXpForNextLevel(profile.value.level));
const activeDiff = computed(() => DIFFICULTY_DEFS[selectedDifficulty.value]);

const themeIds = Object.keys(BOARD_THEMES) as BoardThemeId[];

const world = useWorld();

/** The whole game in three steps, shown small under the Start button. */
const HOW_TO_PLAY = [
  { title: 'Place four bricks', text: 'Keep one. The other three turn into walls.' },
  { title: 'Put a toy on it', text: "The brick's colour becomes its ammo." },
  { title: 'Send the wave', text: 'Walls bend the route. A longer route means more shots.' },
];

function worldButtonClass(id: WorldId): string {
  return [
    'w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-md border transition-colors cursor-pointer',
    world.value.id === id
      ? 'bg-[#283548] border-amber-400 text-slate-100'
      : 'bg-[#171E28] border-[#2C384B] text-slate-300 hover:bg-[#1F2937]',
  ].join(' ');
}

function difficultyButtonClass(diffId: DifficultyId): string {
  const active = selectedDifficulty.value === diffId;
  return [
    'min-h-[48px] px-2 py-2.5 rounded-md text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer border',
    active
      ? diffId === 'brutal'
        ? 'bg-rose-500/25 text-rose-100 border-rose-400/70'
        : diffId === 'hard'
          ? 'bg-amber-500/25 text-amber-100 border-amber-400/70'
          : 'bg-emerald-500/20 text-emerald-100 border-emerald-400/70'
      : 'text-slate-300 hover:text-white border-transparent hover:bg-white/5',
  ].join(' ');
}

function isThemeUnlocked(themeId: BoardThemeId): boolean {
  return profile.value.unlockedThemes.includes(themeId);
}

function themeButtonClass(themeId: BoardThemeId): string {
  const active = profile.value.selectedTheme === themeId;
  return [
    'flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-md border text-xs transition-colors',
    active
      ? 'bg-[#283548] border-amber-400 text-slate-100 font-semibold cursor-pointer'
      : isThemeUnlocked(themeId)
        ? 'bg-[#171E28] border-[#2C384B] text-slate-300 hover:bg-[#1F2937] cursor-pointer'
        : 'bg-[#141920] border-[#242E3D] text-slate-500 opacity-65 cursor-not-allowed',
  ].join(' ');
}

function startMatch() {
  // A new match replaces any saved one.
  runRecord.clear();
  saveSetup();
  track('match-start', {
    difficulty: selectedDifficulty.value,
    map: selectedMap.value,
    world: world.value.id,
    theme: profile.value.selectedTheme,
  });
  return navigateTo('/play');
}

onMounted(() => {
  ensureLoaded();
});
</script>

<template>
  <div class="relative min-h-[100dvh] flex flex-col bg-[#0E1218] text-slate-100 overflow-hidden">
    <!-- A match playing itself, blurred: atmosphere only -->
    <LobbyDemoBackdrop :theme-id="profile.selectedTheme" />

    <header class="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
      <NuxtLink to="/" class="font-display text-base font-bold tracking-tight text-slate-200 hover:text-white whitespace-nowrap">
        ← BrickMaze TD
      </NuxtLink>
      <div class="flex items-center gap-3">
        <span class="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
          Rank {{ profile.level }} · {{ profile.xp }}/{{ nextXp }} XP · Best wave {{ profile.stats.highestWave }}
        </span>
        <TactileButton variant="ghost" size="sm" @click="profileOpen = true">
          <User class="w-3.5 h-3.5" />
          <span>Profile</span>
        </TactileButton>
      </div>
    </header>

    <main class="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pb-10 gap-8 sm:gap-10">
      <div class="text-center space-y-3 max-w-xl">
        <h1 class="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white" style="text-wrap: balance">
          {{ world.name }}
        </h1>
        <p class="text-sm sm:text-base text-slate-300 leading-relaxed" style="text-wrap: balance">
          {{ world.tagline }}
        </p>
      </div>

      <!-- The one decision: how hard. Then go. -->
      <div class="w-full max-w-sm space-y-3">
        <div
          class="grid grid-cols-3 gap-1.5 p-1.5 rounded-lg bg-[#141A22]/85 border border-[#2C384B] backdrop-blur-sm"
          role="group"
          aria-label="Difficulty"
        >
          <button
            v-for="diffId in DIFFICULTY_LIST"
            :key="diffId"
            type="button"
            :aria-pressed="selectedDifficulty === diffId"
            :class="difficultyButtonClass(diffId)"
            @click="selectedDifficulty = diffId"
          >
            {{ DIFFICULTY_DEFS[diffId].label }}
          </button>
        </div>
        <p class="text-xs text-slate-400 text-center min-h-[1rem]">{{ activeDiff.tagline }}</p>
        <template v-if="savedRun">
          <TactileButton variant="primary" size="lg" full-width class="!py-3.5 !text-base" @click="continueRun">
            <Play class="w-4 h-4 fill-current" />
            <span>Continue · {{ savedRunLabel }}</span>
          </TactileButton>
          <TactileButton variant="secondary" size="md" full-width @click="startMatch">
            <span>New match (ends the saved one)</span>
          </TactileButton>
        </template>
        <TactileButton v-else variant="primary" size="lg" full-width class="!py-3.5 !text-base" @click="startMatch">
          <Play class="w-4 h-4 fill-current" />
          <span>Start</span>
        </TactileButton>
      </div>

      <ol class="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 w-full max-w-3xl">
        <li v-for="(step, i) in HOW_TO_PLAY" :key="step.title" class="flex sm:flex-col items-start gap-3 sm:gap-1.5">
          <span class="font-mono text-xs text-amber-300/90 tabular-nums shrink-0 pt-0.5 sm:pt-0">0{{ i + 1 }}</span>
          <span>
            <span class="block text-sm font-semibold text-slate-100">{{ step.title }}</span>
            <span class="block text-xs text-slate-400 leading-relaxed">{{ step.text }}</span>
          </span>
        </li>
      </ol>

      <!-- Looks only, folded away: nothing here changes the rules -->
      <details class="group w-full max-w-sm">
        <summary
          class="flex items-center justify-center gap-1.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-[40px] text-xs text-slate-400 hover:text-slate-200"
        >
          <span>Looks: {{ world.name }} · {{ world.boards[profile.selectedTheme].name }}</span>
          <ChevronDown class="w-4 h-4 transition-transform group-open:rotate-180" />
        </summary>
        <div class="mt-2 p-4 rounded-lg bg-[#141A22]/90 border border-[#2C384B] backdrop-blur-sm space-y-4">
          <div class="space-y-2">
            <h2 class="text-xs font-bold text-slate-200">World</h2>
            <button
              v-for="id in WORLD_LIST"
              :key="id"
              type="button"
              :class="worldButtonClass(id)"
              @click="setWorld(id)"
            >
              <span class="block text-sm font-semibold">{{ WORLDS[id].name }}</span>
              <span class="block text-xs text-slate-400 mt-0.5 leading-snug">{{ WORLDS[id].tagline }}</span>
            </button>
          </div>
          <div class="space-y-2">
            <h2 class="text-xs font-bold text-slate-200">Board</h2>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="themeId in themeIds"
                :key="themeId"
                type="button"
                :disabled="!isThemeUnlocked(themeId)"
                :class="themeButtonClass(themeId)"
                @click="selectTheme(themeId)"
              >
                <span class="flex items-center gap-2 truncate">
                  <span
                    class="w-3 h-3 rounded-[2px] border border-white/20 shrink-0"
                    :style="{ backgroundColor: world.boards[themeId].cellFill }"
                  />
                  <span class="truncate">{{ world.boards[themeId].name }}</span>
                </span>
                <span
                  v-if="!isThemeUnlocked(themeId)"
                  class="inline-flex items-center gap-1 font-mono text-[10px] shrink-0"
                >
                  <Lock class="w-3 h-3" />
                  Lv.{{ BOARD_THEMES[themeId].unlockLevel }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </details>
    </main>

    <ProfileTransferModal
      v-if="profileOpen"
      :profile="profile"
      :transfer-code="transferCode"
      :import-code="importCode"
      @close="profileOpen = false"
      @update-display-name="updateDisplayName"
      @reset-profile="resetProfile"
    />
  </div>
</template>
