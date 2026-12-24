# Saves: how the toy-house games remember things

Every game in the toy house keeps its data in the browser, so closing the tab, reloading or
coming back tomorrow picks up where the player left off. This note explains the layers, the
key list, and the rules for adding or changing a save.

## Layers

```
 game code (useArenaMatch, useSiegeMatch, lobby pages)
        │  load() / save() / clear()
        ▼
 records            app/storage/record.ts   defineRecord: key, version, migrations, parse
 per-game records   app/game/services/saves.ts, app/games/<game>/saves.ts, app/storage/shared.ts
        │  strings
        ▼
 store              app/storage/store.ts    localStorage, or memory when the browser blocks it
```

Only `app/storage/store.ts` touches `localStorage`. Nothing else may; a grep for
`localStorage` outside `app/storage/` should come back empty.

The patterns, by name, so the code reads as one design:

- **Adapter** (`KeyValueStore`): `WebStorageStore` wraps localStorage, `MemoryStore` is the
  fallback and the test double. A different backing (IndexedDB, a native wrapper) is one
  more class with four methods.
- **Repository** (`ProfileRepository` in `profileRepository.ts`): the UI asks for a profile
  and never sees where it lives. The planned Rust server gets an `ApiProfileRepository`
  with the same interface.
- **Versioned envelope with a migration chain** (`defineRecord`): every record is saved as
  `{ v, savedAt, data }`. Old saves are upgraded step by step on load and written back.
- **Memento** (run snapshots): each game turns its match into plain data and back. The game
  owns its snapshot code, next to its rules, because only the game knows what matters.

## Keys

All keys start with `toyhouse:`. Areas: `player` and `settings` are shared; everything else
is `<game>:<name>`.

| Key | What | Written when |
| --- | --- | --- |
| `toyhouse:player` | `{ name }`, chosen on the home screen | name picked or changed |
| `toyhouse:settings` | `{ muted }`, shared by both games | sound toggled |
| `toyhouse:brickmaze:profile` | rank, XP, themes, lifetime stats | match end, theme or name change |
| `toyhouse:brickmaze:setup` | last map, difficulty and World | match start, World picked |
| `toyhouse:brickmaze:run` | the match in progress | any build action, before Send, tab hidden |
| `toyhouse:siege:setup` | last difficulty | match start |
| `toyhouse:siege:run` | the match in progress | every 2 s while running, on pause, on leave, tab hidden |
| `toyhouse:button-run:best` | best score with its buttons, latest hour reached, runs finished | run end |
| `toyhouse:button-run:run` | the run in progress | every 2 s while running, on pause, on leave, tab hidden |
| `toyhouse:dash:best` | Marble Dash: the best run per player name (score, metres, bowled, best combo, when) | a run ends with a new best |

Older builds used `toyhouse.username`, `brickmaze_td_profile_v1` and `brickmaze.world`.
Records read those once when their own key is empty and leave the old keys in place, so
going back to an older build loses nothing. Delete the legacy readers (and the old keys,
with a one-off clean-up) once every player has been on this build for a while.

## What a run save holds

**BrickMaze TD** saves only between waves. The snapshot holds the board, towers, draft,
gold, lives, wave and speed. A wave in progress is not saved: Send writes a checkpoint
first, so a reload mid-wave returns to the moment before Send, with the same board. Saving
creeps and shots would cost a lot of code for a wave that lasts half a minute. A side
effect is that a player can reload to replay a wave they were losing; for a single-player
game that is fine, and Umami's `match-resume` event shows how often it happens.

**Hallway Siege** saves the whole match state, every 2 seconds. The simulation is
deterministic and keeps its random-number state inside the match, so a restored match plays
on exactly as the original would have (`tests/saves.test.ts` checks this tick for tick).
Unit targets are object references, so the snapshot stores the target's id and restore
points it back. A restored match starts paused.

**Marble Dash** saves no run in progress. A run lasts a minute or two, and hiding the tab
pauses it. It keeps only the best run per player name; names are matched without caring
about case or spaces round them.

Both BrickMaze TD and Hallway Siege clear their run when the match is decided, and the lobby's "New match" clears
it too. Starting a new match always replaces the saved one: there is one run per game.

## Changing a save's shape

1. Change the type and the `parse` function.
2. Bump `version` in the record.
3. Add `migrations[oldVersion]`, turning the old data into the new shape. Never edit an
   existing migration; saves in the wild may still need it.
4. Add a test in `tests/saves.test.ts` that loads an old envelope and checks the result.

Adding an optional field with a default in `parse` needs no version bump.

`parse` is hand-written with the small checks at the bottom of `record.ts`. If records grow
deeply nested, swap them for a schema library (valibot is the small one) rather than
writing longer checks.

## Size and speed

localStorage allows about 5 MB per site and every write blocks the main thread. A Siege
save is about 16 KB at one minute and levels off near 40 KB once the board is full (about
70 units); a BrickMaze run is about 10 KB. Both are far below the limit. Writes are
throttled by `createAutosaver` (at most once per delay, and always on `pagehide` and when the
tab is hidden, since phones often kill hidden tabs without another event).

If a write is refused (full or blocked storage), `save()` returns false and the game keeps
going; the save then lasts for this visit only.

## Later: the server

The Rust server on Coolify (see `api/` and the Hallway Siege note) changes two things, and
neither touches the game code:

- **Profiles and stats** move behind the repository. The local record stays as an offline
  cache: load it at once, then refresh from the server; write locally, then push. The
  `savedAt` in each envelope is the timestamp a sync needs to pick the newer copy.
- **Online Siege** sends commands, not snapshots. The deterministic simulation already makes
  that possible; a saved run could then also be a seed plus a command log (event sourcing)
  instead of a full state, which is smaller and doubles as a replay.

Run saves stay local. A match in progress belongs to one browser.
