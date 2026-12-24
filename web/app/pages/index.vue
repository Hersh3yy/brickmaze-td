<script setup lang="ts">
import { Play } from '@lucide/vue';
import { CLAN, TOYS, type Character } from '~/lore/house';
import { modelIconUrl } from '~/games/siege/models';
import { modelIconUrl as buttonRunIcon } from '~/games/button-run/models';
import type { TeamId } from '~/games/siege/rules';

useHead({ title: 'Toy House — four toy games' });

const { name, save } = usePlayerName();
const { ensureLoaded, updateDisplayName } = useProfile();

const draft = ref(name.value);
const error = ref('');
const editing = ref(!name.value);

async function submitName() {
  const problem = save(draft.value);
  error.value = problem ?? '';
  if (problem) return;
  editing.value = false;
  // BrickMaze TD keeps its own profile; give it the same name.
  await ensureLoaded();
  await updateDisplayName(name.value);
}

function changeName() {
  draft.value = name.value;
  error.value = '';
  editing.value = true;
}

const icon = (ch: Character, team: TeamId) => modelIconUrl(ch, team);

const GAMES = [
  {
    to: '/brickmaze',
    title: 'BrickMaze TD',
    text: 'Build a maze of bricks and put toys on them. Hold the kitchen floor against waves of mice and their rat bosses.',
    tags: 'Tower defense · solo',
    cast: [icon(TOYS.clockworkCorporal, 0), icon(TOYS.longneck, 0), icon(TOYS.hummingTop, 0)],
  },
  {
    to: '/siege',
    title: 'Hallway Siege',
    text: 'The toy box against the nest in the wall. Place buildings, watch them send their units, counter what the mice send.',
    tags: 'Castle against castle · 2 against 2',
    cast: [icon(TOYS.bigRex, 0), icon(TOYS.tinTitan, 0), icon(CLAN.cellarKing, 1)],
  },
  {
    to: '/button-run',
    title: 'Button Run',
    text: 'Drive the pull-back racer over the kitchen floor and bring the buttons home. Every button brings out one more mouse.',
    tags: 'Arcade · one more run',
    cast: [buttonRunIcon(TOYS.pullbackRacer), buttonRunIcon(CLAN.scamp), buttonRunIcon(TOYS.hummingTop)],
  },
  {
    to: '/dash',
    title: 'Ball Dash',
    text: 'Ride a basketball down the dark hallway with the Ball Corporal. Bowl over Scamps, hop the rats and traps, and slip through the gaps in the furniture.',
    tags: 'Endless runner · one button',
    cast: [icon(TOYS.ballCorporal, 0), icon(CLAN.scamp, 1), icon(CLAN.paperPilot, 1)],
  },
];
</script>

<template>
  <div class="min-h-[100dvh] flex items-center justify-center p-4 bg-[#0E1218]">
    <div class="w-full max-w-5xl space-y-8">
      <div class="text-center space-y-2">
        <h1 class="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-amber-200">Toy House</h1>
        <p class="text-slate-300 max-w-2xl mx-auto" style="text-wrap: balance">
          When the lights go out, the toys wake up and hold the house against the mice and rats in the walls.
        </p>
      </div>

      <!-- First: who is playing. Kept in this browser until there is a scores server. -->
      <form v-if="editing" class="mx-auto w-full max-w-sm space-y-2" @submit.prevent="submitName">
        <label for="player-name" class="block text-sm font-semibold text-slate-200 text-center">Who's playing?</label>
        <div class="flex gap-2">
          <input
            id="player-name"
            v-model="draft"
            type="text"
            autocomplete="nickname"
            maxlength="20"
            placeholder="Your name"
            class="flex-1 min-w-0 rounded-md bg-[#12171E] border border-[#2C384B] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            autofocus
          />
          <TactileButton variant="amber" type="submit">Go</TactileButton>
        </div>
        <p v-if="error" class="text-xs text-rose-300 text-center">{{ error }}</p>
        <p v-else class="text-[11px] text-slate-500 text-center">2 to 20 letters or numbers. Saved in this browser only.</p>
      </form>
      <p v-else class="text-center text-sm text-slate-400">
        Playing as <span class="font-semibold text-slate-100">{{ name }}</span> ·
        <button type="button" class="underline decoration-dotted hover:text-slate-200 cursor-pointer" @click="changeName">change</button>
      </p>

      <div :class="['grid gap-4 sm:grid-cols-2 lg:grid-cols-3 transition-opacity', editing ? 'opacity-40 pointer-events-none' : '']">
        <NuxtLink
          v-for="g in GAMES"
          :key="g.to"
          :to="g.to"
          class="group rounded-lg bg-[#171E28] border border-[#2C384B] hover:border-amber-400/70 hover:bg-[#1C2532] p-5 flex flex-col gap-3 transition-colors"
        >
          <div class="flex items-end gap-2 h-16">
            <img v-for="(src, i) in g.cast" :key="i" :src="src" alt="" class="pixel-canvas h-16 w-auto object-contain" />
          </div>
          <div>
            <h2 class="text-xl font-bold text-slate-100">{{ g.title }}</h2>
            <div class="text-[11px] uppercase tracking-wide text-amber-300/80">{{ g.tags }}</div>
          </div>
          <p class="text-sm text-slate-400 leading-relaxed flex-1">{{ g.text }}</p>
          <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-200 group-hover:text-amber-100">
            <Play class="w-4 h-4" /> Play
          </span>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
