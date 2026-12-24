<script setup lang="ts">
import { ArrowLeft, RotateCcw, Trophy } from '@lucide/vue';
import {
  BUILDING_LIST,
  BUILDING_STATS,
  LIGHTS_ON_AT,
  SPELL_LIST,
  SPELL_STATS,
  SUDDEN_DEATH_AT,
  UNIT_STATS,
  type BuildingKind,
  type Difficulty,
  type UnitKind,
} from '~/games/siege/rules';
import { WALK_STEPS } from '~/game/worlds/turns';
import { modelIconUrl, warmUp } from '~/games/siege/models';
import { ARMOUR_NAMES, ATTACK_NAMES, GAME_TITLE, ROLES, SIDES, SPELL_TEXT, TAGLINE } from '~/games/siege/theme';
import { runRecord, setupRecord } from '~/games/siege/saves';

useHead({ title: `${GAME_TITLE} — a toy-house game` });

const match = useSiegeMatch();
const { name: playerName } = usePlayerName();
const { hud, picked, aiming, summary, flash, hint, menu, paused, team } = match;

const screen = ref<'menu' | 'play'>('menu');
const difficulty = ref<Difficulty>(setupRecord.load()?.difficulty ?? 'normal');
/** A match left mid-way (tab closed or Leave match). Read again each time the menu shows. */
const savedRun = shallowRef(runRecord.load());
const savedRunLabel = computed(() => {
  const run = savedRun.value;
  if (!run) return '';
  const d = DIFFICULTIES.find((x) => x.id === run.difficulty)?.label ?? run.difficulty;
  return `${clock(run.match.time)} in · ${d}`;
});
const canvas = ref<HTMLCanvasElement | null>(null);

const side = SIDES[team];
const enemy = SIDES[team === 0 ? 1 : 0];

const DIFFICULTIES: { id: Difficulty; label: string; text: string }[] = [
  { id: 'easy', label: 'Easy', text: 'The mice earn less, think slower and never cast spells.' },
  { id: 'normal', label: 'Normal', text: 'The mice earn a bit less than you and aim their spells loosely.' },
  { id: 'hard', label: 'Hard', text: 'The mice earn more, counter you fast and aim well.' },
];

const HOW_TO_PLAY = [
  { title: 'Place buildings', text: 'Click a square in your plot and pick one. Each sends its own unit, over and over.' },
  { title: 'Watch and counter', text: 'Melee beats ranged, ranged beats heavy, heavy beats melee. Build what beats theirs.' },
  { title: 'Tip the fight', text: 'Click your building to upgrade it. Three spells on Q, W, E. Space pauses.' },
];

const SPELL_KEYS = ['Q', 'W', 'E'];

const cards = BUILDING_LIST.map((kind, i) => {
  const b = side.buildings[kind];
  const unit = kind === 'tower' ? null : UNIT_STATS[kind as UnitKind];
  return {
    kind,
    key: String(i + 1),
    name: b.name,
    sends: b.sends,
    icon: modelIconUrl(b.character, team),
    cost: BUILDING_STATS[kind].cost,
    role: ROLES[kind],
    types: unit
      ? `${ATTACK_NAMES[unit.attack]} · ${ARMOUR_NAMES[unit.armour]}`
      : `${ATTACK_NAMES[BUILDING_STATS.tower.tower!.attack]}`,
  };
});

const gold = computed(() => Math.floor(hud.value?.gold ?? 0));

function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const timeLine = computed(() => {
  const t = hud.value?.time ?? 0;
  if (t >= SUDDEN_DEATH_AT) return `Lights on in ${clock(LIGHTS_ON_AT - t)} · castles take double damage`;
  return `Lights on at ${clock(LIGHTS_ON_AT)}`;
});

const statusLine = computed(() => {
  if (flash.value) return flash.value;
  if (aiming.value) return `Click the board to cast ${side.spells[aiming.value]}. Right-click or Esc to cancel.`;
  if (picked.value) return `Click a free square in your plot (YOU) to place ${side.buildings[picked.value].name}. Hold Shift to place more.`;
  if (hint.value) return hint.value;
  return 'Click a square in your plot (YOU) to build or upgrade (or press 1 to 6). Spells on Q, W, E. Space pauses.';
});

/** What the open square menu shows. */
const menuView = computed(() => {
  const m = menu.value;
  if (!m) return null;
  // Open to the right of the square; in the lower half, grow upwards so it stays on the board.
  const style = {
    left: `calc(${m.fx * 100}% + 22px)`,
    top: `${m.fy * 100}%`,
    transform: m.fy > 0.5 ? 'translateY(-85%)' : 'translateY(-15%)',
  };
  if (!m.building) return { style, building: null };
  const card = cards.find((c) => c.kind === m.building!.kind)!;
  const train = BUILDING_STATS[m.building.kind].trainTime;
  return {
    style,
    building: {
      ...m.building,
      card,
      line: train ? `Sends ${card.sends} every ${train} s.` : 'Shoots anything that comes near.',
    },
  };
});

async function begin() {
  screen.value = 'play';
  await nextTick();
  if (canvas.value) match.attach(canvas.value);
  match.start(difficulty.value);
}
async function continueRun() {
  const run = savedRun.value;
  if (!run) return;
  screen.value = 'play';
  await nextTick();
  if (canvas.value) match.attach(canvas.value);
  match.resume(run);
}

function again() {
  match.start(difficulty.value);
}

function toMenu() {
  match.stop();
  savedRun.value = runRecord.load();
  screen.value = 'menu';
}

function cardClass(kind: BuildingKind, cost: number) {
  return [
    'relative flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer min-h-[64px]',
    picked.value === kind ? 'bg-[#283548] border-amber-400' : 'bg-[#171E28] border-[#2C384B] hover:bg-[#1F2937]',
    gold.value < cost ? 'opacity-55' : '',
  ].join(' ');
}

function onKey(ev: KeyboardEvent) {
  if (screen.value === 'play') match.keyDown(ev);
}

onMounted(() => {
  window.addEventListener('keydown', onKey);
  // Bake every unit's sprite in all facings while the start screen is up.
  void warmUp(
    ([0, 1] as const).flatMap((t) =>
      BUILDING_LIST.map((kind) => ({ ch: SIDES[t].buildings[kind].character, team: t, steps: kind === 'tower' ? WALK_STEPS.slice(0, 1) : WALK_STEPS }))
    )
  );
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="min-h-full flex flex-col">
    <!-- Start screen -->
    <div v-if="screen === 'menu'" class="flex-1 flex items-center justify-center p-4">
      <div class="w-full max-w-lg space-y-6">
        <div class="text-center space-y-2">
          <h1 class="text-4xl font-bold tracking-tight text-amber-200">{{ GAME_TITLE }}</h1>
          <p class="text-slate-300">{{ TAGLINE }}</p>
          <p class="text-xs text-slate-500">
            {{ playerName }}, you and a toy teammate hold {{ side.castle }}. Two mouse players attack from {{ enemy.castle }}.
          </p>
        </div>

        <div class="grid grid-cols-3 gap-2 rounded-lg bg-[#12171E] border border-[#2C384B] p-1.5">
          <button
            v-for="d in DIFFICULTIES"
            :key="d.id"
            type="button"
            :class="[
              'min-h-[48px] rounded-md text-sm font-semibold border transition-colors cursor-pointer',
              difficulty === d.id ? 'bg-amber-500/20 text-amber-100 border-amber-400/70' : 'text-slate-300 border-transparent hover:bg-white/5',
            ]"
            @click="difficulty = d.id"
          >
            {{ d.label }}
          </button>
        </div>
        <p class="text-center text-xs text-slate-400 -mt-3">{{ DIFFICULTIES.find((d) => d.id === difficulty)?.text }}</p>

        <template v-if="savedRun">
          <TactileButton variant="amber" size="lg" full-width @click="continueRun">Continue the night · {{ savedRunLabel }}</TactileButton>
          <TactileButton variant="ghost" full-width @click="begin">New night (ends the saved one)</TactileButton>
        </template>
        <TactileButton v-else variant="amber" size="lg" full-width @click="begin">Start the night</TactileButton>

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

    <!-- Match -->
    <div v-else class="flex-1 flex flex-col items-center gap-2 p-2 sm:p-3">
      <div class="w-full max-w-[1200px] grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div class="space-y-1">
          <div class="flex justify-between text-xs">
            <span class="font-semibold" :style="{ color: SIDES[0].colour }">{{ SIDES[0].castle }}</span>
            <span class="font-mono tabular-nums text-slate-300">{{ Math.ceil(hud?.castleHp[0] ?? 0) }}</span>
          </div>
          <ProgressTrackBar :value="hud?.castleHp[0] ?? 0" :max="hud?.castleMax ?? 1" fill-class="bg-sky-400" ariaLabel="Toy Box health" />
        </div>
        <div class="text-center">
          <div class="font-mono text-lg font-bold tabular-nums">{{ clock(hud?.time ?? 0) }}</div>
          <div class="text-[10px] text-slate-400">{{ timeLine }}</div>
        </div>
        <div class="space-y-1">
          <div class="flex justify-between text-xs">
            <span class="font-mono tabular-nums text-slate-300">{{ Math.ceil(hud?.castleHp[1] ?? 0) }}</span>
            <span class="font-semibold" :style="{ color: SIDES[1].colour }">{{ SIDES[1].castle }}</span>
          </div>
          <ProgressTrackBar :value="hud?.castleHp[1] ?? 0" :max="hud?.castleMax ?? 1" fill-class="bg-orange-400" ariaLabel="Nest health" />
        </div>
      </div>

      <!-- The board shrinks to leave room for the dock on short screens. -->
      <div class="relative w-full" style="max-width: min(1200px, calc((100vh - 250px) * 16 / 9))">
        <canvas
          ref="canvas"
          class="pixel-canvas block w-full aspect-[16/9] rounded-md border border-[#2C384B] bg-[#1F1612] cursor-crosshair touch-none"
          @pointermove="match.pointerMove"
          @pointerleave="match.pointerLeave"
          @pointerdown="match.pointerDown"
          @contextmenu.prevent
        />

        <!-- The square's menu: build on an empty square, upgrade an own building. -->
        <div
          v-if="menuView"
          class="absolute z-10 w-64 rounded-lg bg-[#1D2531]/95 border border-[#3A4D66] shadow-2xl p-2 text-left"
          :style="menuView.style"
          @pointerdown.stop
        >
          <div class="flex items-center justify-between px-1 pb-1.5">
            <span class="text-xs font-semibold text-slate-200">{{ menuView.building ? menuView.building.card.name : 'Build here' }}</span>
            <button type="button" class="text-slate-400 hover:text-white text-sm leading-none px-1 cursor-pointer" aria-label="Close" @click="match.closeMenu()">×</button>
          </div>

          <div v-if="!menuView.building" class="grid gap-1">
            <button
              v-for="c in cards"
              :key="c.kind"
              type="button"
              :disabled="gold < c.cost"
              class="flex items-center gap-2 rounded-md px-1.5 py-1.5 text-left border border-transparent hover:bg-white/5 hover:border-[#3A4D66] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              @click="match.menuBuild(c.kind)"
            >
              <img :src="c.icon" alt="" class="pixel-canvas w-8 h-8 object-contain shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline gap-1.5">
                  <span class="text-sm font-semibold text-slate-100">{{ c.name }}</span>
                  <span class="font-mono text-xs text-amber-300 tabular-nums">{{ c.cost }}</span>
                </span>
                <span class="block text-[11px] text-slate-400 leading-snug">{{ c.role }}</span>
              </span>
              <span class="font-mono text-[10px] text-slate-500 self-start">{{ c.key }}</span>
            </button>
          </div>

          <div v-else class="space-y-2 px-1">
            <div class="flex items-center gap-2">
              <img :src="menuView.building.card.icon" alt="" class="pixel-canvas w-10 h-10 object-contain shrink-0" />
              <div class="text-[11px] text-slate-300 leading-snug">
                <div class="font-semibold text-slate-100">Level {{ menuView.building.level }} of 3</div>
                <div>{{ menuView.building.line }}</div>
              </div>
            </div>
            <TactileButton
              v-if="menuView.building.upgradeCost !== null"
              variant="amber"
              size="sm"
              full-width
              :disabled="gold < menuView.building.upgradeCost"
              @click="match.menuUpgrade()"
            >
              Upgrade to level {{ menuView.building.level + 1 }} · {{ menuView.building.upgradeCost }}
            </TactileButton>
            <div v-else class="text-[11px] text-amber-200">Top level.</div>
            <p class="text-[10px] text-slate-500">Each level: +30% health and damage. Key U upgrades.</p>
            <template v-if="menuView.building.sendNowCost !== null">
              <TactileButton
                variant="secondary"
                size="sm"
                full-width
                :disabled="gold < menuView.building.sendNowCost"
                @click="match.menuSendNow()"
              >
                Send one now · {{ menuView.building.sendNowCost }}
              </TactileButton>
              <p class="text-[10px] text-slate-500">Finishes the unit it is training right away. Key S.</p>
            </template>
          </div>
        </div>

        <div v-if="paused" class="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none">
          <span class="rounded-md bg-[#1D2531] border border-[#3A4D66] px-4 py-2 text-lg font-bold">Paused · Space to go on</span>
        </div>
      </div>

      <div class="w-full max-w-[1200px] text-xs text-slate-300 min-h-[18px]">{{ statusLine }}</div>

      <div class="w-full max-w-[1200px] grid gap-2 grid-cols-[auto_1fr] items-stretch">
        <div class="rounded-md bg-[#12171E] border border-[#2C384B] px-3 py-2 flex flex-col justify-center gap-1 min-w-[110px]">
          <div>
            <div class="text-[10px] uppercase tracking-wide text-slate-500">{{ side.money }}</div>
            <div class="font-mono text-2xl font-bold tabular-nums text-amber-200">{{ gold }}</div>
          </div>
          <div class="text-[11px] text-slate-400">+{{ Math.round(hud?.income ?? 0) }} every 5 s</div>
          <button
            type="button"
            class="mt-1 rounded border border-[#3A4D66] px-2 py-1 text-[11px] text-left text-slate-200 hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            :disabled="hud?.repairCost == null || gold < (hud?.repairCost ?? 0) || (hud?.castleHp[team] ?? 0) >= (hud?.castleMax ?? 0)"
            :title="hud?.repairCost == null ? 'No repairs once the lights start coming on' : 'Heals your castle. Each repair costs a bit more. Key R.'"
            @click="match.repairCastle()"
          >
            Repair castle +500 · {{ hud?.repairCost ?? '—' }}
          </button>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-3 gap-2">
          <button v-for="c in cards" :key="c.kind" type="button" :class="cardClass(c.kind, c.cost)" @click="match.pickBuilding(c.kind)">
            <img :src="c.icon" alt="" class="pixel-canvas w-10 h-10 object-contain shrink-0" />
            <div class="min-w-0">
              <div class="flex items-baseline gap-1.5">
                <span class="text-sm font-semibold text-slate-100 truncate">{{ c.name }}</span>
                <span class="font-mono text-xs text-amber-300 tabular-nums">{{ c.cost }}</span>
              </div>
              <div class="text-[11px] text-slate-400 leading-snug">{{ c.role }}</div>
              <div class="text-[10px] text-slate-500">{{ c.sends ? `${c.sends} · ` : '' }}{{ c.types }}</div>
            </div>
            <span class="absolute top-1 right-1.5 font-mono text-[10px] text-slate-500">{{ c.key }}</span>
          </button>
        </div>

        <div class="col-span-2 grid grid-cols-3 gap-2">
          <button
            v-for="(s, i) in SPELL_LIST"
            :key="s"
            type="button"
            :title="SPELL_TEXT[s]"
            :class="[
              'relative overflow-hidden rounded-md border px-2.5 py-2 text-left min-w-[96px] cursor-pointer transition-colors',
              aiming === s ? 'bg-[#283548] border-amber-400' : 'bg-[#171E28] border-[#2C384B] hover:bg-[#1F2937]',
            ]"
            @click="match.pickSpell(s)"
          >
            <div
              class="absolute inset-x-0 bottom-0 bg-black/50"
              :style="{ height: `${((hud?.spellCooldown[s] ?? 0) / SPELL_STATS[s].cooldown) * 100}%` }"
            />
            <div class="relative">
              <div class="text-sm font-semibold text-slate-100">{{ side.spells[s] }}</div>
              <div class="text-[10px] text-slate-400 leading-snug">{{ SPELL_TEXT[s] }}</div>
              <div class="font-mono text-[10px] text-slate-500 mt-0.5">
                {{ SPELL_KEYS[i] }}{{ (hud?.spellCooldown[s] ?? 0) > 0 ? ` · ${Math.ceil(hud?.spellCooldown[s] ?? 0)} s` : ' · ready' }}
                <span
                  v-if="(hud?.spellCooldown[s] ?? 0) > 0"
                  :class="gold >= (hud?.rechargeCost[s] ?? Infinity) ? 'text-amber-300' : 'text-slate-600'"
                >
                  · buy now {{ hud?.rechargeCost[s] }}
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div class="w-full max-w-[1200px] flex justify-between text-[11px] text-slate-500">
        <span>Click a square in your plot to build, upgrade or send a unit now. Spare gold: repair the castle (R) or buy a spell back.</span>
        <span class="flex gap-4">
          <button type="button" class="hover:text-slate-300 cursor-pointer" @click="match.togglePause()">{{ paused ? 'Go on' : 'Pause' }} (Space)</button>
          <button type="button" class="hover:text-slate-300 cursor-pointer" @click="toMenu">Leave match</button>
        </span>
      </div>
    </div>

    <!-- End screen -->
    <div v-if="summary && screen === 'play'" role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div class="w-full max-w-sm rounded-lg bg-[#1D2531] border border-[#3A4D66] shadow-2xl p-6 space-y-5">
        <div>
          <div class="flex items-center gap-2">
            <Trophy v-if="summary.won" class="w-5 h-5 text-amber-400" />
            <h2 :class="['text-xl font-bold', summary.won ? 'text-emerald-300' : 'text-rose-300']">
              {{ summary.won ? 'The hallway is ours' : 'The toy box has fallen' }}
            </h2>
          </div>
          <p class="text-xs text-slate-400 mt-1">
            <template v-if="summary.lightsOn">
              The lights came on at {{ clock(summary.seconds) }}. {{ summary.won ? 'Your castle stood stronger.' : 'Their castle stood stronger.' }}
            </template>
            <template v-else>
              {{ summary.won ? `${enemy.castle} fell` : `${side.castle} fell` }} after {{ clock(summary.seconds) }}.
            </template>
          </p>
        </div>
        <div class="grid grid-cols-3 gap-3 text-xs">
          <div>
            <div class="text-slate-400">Built</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.built }}</div>
          </div>
          <div>
            <div class="text-slate-400">Sent</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.sent }}</div>
          </div>
          <div>
            <div class="text-slate-400">Beaten</div>
            <div class="font-mono text-lg font-bold tabular-nums">{{ summary.kills }}</div>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <TactileButton variant="primary" full-width @click="again">
            <RotateCcw class="w-4 h-4" />
            <span>Play again</span>
          </TactileButton>
          <TactileButton variant="ghost" full-width @click="toMenu">Change difficulty</TactileButton>
        </div>
      </div>
    </div>
  </div>
</template>
