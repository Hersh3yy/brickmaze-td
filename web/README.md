# BrickMaze TD (web)

Mazing tower defense. Nuxt 4 + Vue 3 + Tailwind 4, drawn on a 2D canvas. Client-only
(`ssr: false`), so the build is a folder of static files.

Ported from the React prototype made in AI Studio (kept in `../untitled`). The original
handover and roadmap is in [docs/handover-react-prototype.md](docs/handover-react-prototype.md);
its file paths describe the React layout, the table below is the current one.

## Commands

```bash
npm run dev         # dev server
npm run typecheck   # vue-tsc
npm test            # headless simulation tests (vitest)
npm run generate    # static build -> .output/public
```

Everything works offline once `node_modules` is installed: fonts are bundled from npm,
sounds are synthesised, sprites are drawn in code.

## Layout

| Path | What lives there |
| --- | --- |
| `app/game/domain/` | Pure rules: types, constants (towers, waves, difficulty), pathfinding, synergy, audio |
| `app/game/domain/simulation.ts` | The combat tick (creeps, towers, projectiles). No DOM, runs in tests |
| `app/game/engine/` | Canvas renderer and the procedural sprite atlas. Swap sprites here |
| `app/game/services/` | Profile save/load (localStorage today, API later) |
| `app/composables/useArenaMatch.ts` | One match: state, the frame loop, player actions |
| `app/composables/useProfile.ts`, `useMatchSetup.ts` | Profile and lobby choices shared between pages |
| `app/pages/index.vue` | Home: the player's name and a choice of the four games |
| `app/pages/brickmaze.vue`, `play.vue` | BrickMaze TD lobby and arena |
| `app/components/{atoms,molecules,organisms,templates}` | UI, atomic design, auto-imported by file name |
| `tests/` | Vitest. `simulation.test.ts` shows how to play a wave headlessly with a seeded RNG |
| `app/storage/`, `*/saves.ts` | Saves for both games: records, migrations, autosave. See [docs/saves.md](docs/saves.md) |
| `app/games/siege/`, `app/pages/siege.vue` | Hallway Siege, the second toy-house game (castle against castle). See [docs/hallway-siege.md](docs/hallway-siege.md) |
| `app/games/button-run/`, `app/pages/button-run.vue` | Button Run, the third toy-house game (drive, collect buttons, knot the mice's tails). See [docs/button-run.md](docs/button-run.md) |
| `app/games/dash/`, `app/pages/dash.vue` | Marble Dash, the fourth toy-house game (a one-button runner). See [docs/marble-dash.md](docs/marble-dash.md) |
| `app/lore/` | The toys and mice as plain data, shared between the games |
| `app/composables/usePlayerName.ts` | The player's name for all games (localStorage key `toyhouse.username`), asked on the home screen |

## Notes

- Grid, towers and the simulation arrays are deliberately not deeply reactive (see the
  comment at the top of `useArenaMatch.ts`). Keep it that way for frame rate.
- Every tile action (keep, fuse, build, upgrade, move, sell, targeting) goes through the
  on-board `TileActionMenu`. `ContextInspectorRail` (and the phone bottom sheet) only shows
  details. Keep it that way so desktop and phone behave the same.
- `BuildControlDock` has one fixed height in every phase, so the board never resizes
  between steps. Put new per-phase info in the stage status strip, not in the dock.
- `TOWER_LIST` order is the shop order, the tile menu order and the number keys;
  `tests/ui-rules.test.ts` guards that.
- TypeScript is pinned to 6.x because `vue-tsc` does not run on TypeScript 7 yet.
- `noUncheckedIndexedAccess` is off in `nuxt.config.ts` for the ported game code.
- The lobby hero and emblem images were not part of the AI Studio download. Drop them in
  `public/images/brickmaze_hero.jpg` and `brickmaze_emblem.jpg`; until then a fallback shows.

## Analytics

Umami (cloud) is loaded in `nuxt.config.ts` and only counts `some-td.netlify.app`, so
localhost and deploy previews send nothing. Events go through `app/utils/track.ts`, which
does nothing when Umami is missing and never throws. Umami groups events into cookieless
visit sessions, so one session's timeline reads as the story of a run. Data is flat
(strings, numbers, booleans) with no personal data or free text.

| Event | Fires in | Data |
| --- | --- | --- |
| `match-start` | `startMatch()` in `pages/brickmaze.vue` | difficulty, map, world, theme |
| `match-resume` | `useArenaMatch.ts` on mount, when a saved run was picked up | wave, difficulty, phase |
| `wave-end` | `simEvents.waveCleared` in `useArenaMatch.ts`, every wave incl. the last | wave, difficulty, livesLeft, livesLost, gold, pathLength, towers, elites, synergies, seconds, gameSeconds, speed, endless |
| `match-end` | `finishMatch()` in `useArenaMatch.ts` (win or loss) | won, difficulty, map, wavesCleared, kills, synergies, longestPath, minutes, speed, towersBuilt, upgrades, elitesBuilt, sells, rerolls, fusions, relocates |
| `match-quit` | leaving `/play` (unmount or `pagehide`) before the match ended, once | wave, phase, minutes, speed |
| `endless-continue` | `continueEndless()` | wave, difficulty |
| `play-again` | `playAgain()` | wave, difficulty |
| `profile-transfer` | `TransferCodeField.vue`, after a successful copy or import | action (`export` or `import`) |
| `dash-start` | Marble Dash: the first press of a run, in `useDashRun.ts` | run (number of runs this visit), best |
| `dash-end` | Marble Dash: the marble crashes, in `useDashRun.ts` | score, metres, bowled, bestCombo, hops, bounces, seconds, cause, newBest, run |

In Marble Dash, `run` counts runs since the page was
opened, so `run` above 1 in `dash-end` means someone pressed Roll again. `cause` is what
stopped the marble: `gnawer`, `trap`, `pilot`, `table`, `chair` or `radiator`.

The action totals in `match-end` are plain counters in `useArenaMatch.ts`, not refs, for
the same frame-rate reason as the rest of the match state. `seconds` and `minutes` are
real time. `gameSeconds` is the wave's combat time at 1x (real time times the speed
multiplier), so `gameSeconds / seconds` is the average multiplier during the wave. `speed`
is the multiplier (1, 2 or 3) at the moment the event fires.
