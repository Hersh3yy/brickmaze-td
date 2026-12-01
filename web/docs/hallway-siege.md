# Hallway Siege: design note

Working title: **Hallway Siege**. Other ideas: *Fort & Nest*, *Skirting Board War*, *Lights Out: The Long Hallway*. Hiren picks the real one.

**Status (2 Dec 2026):** a first playable version is on the `siege` branch, which is not pushed. Run it with the `hallway-siege` launch entry (port 3210) and open `/siege`.

The genre comes from a Warcraft 3 custom map Hiren loved. Only the genre and its mechanics come along. Every name, unit, building, number, board and piece of art is our own.

## The world

It is the same house as BrickMaze TD's Lights Out world. When the lights go out, the toys wake up (the Night Shift). The mice and rats in the walls (the Wainscot Clan) come out.

- **The toys' castle: the Toy Box.** A toy chest turned into a fort, with alphabet blocks as battlements.
- **The mice's castle: the Nest.** A mouse hole in the skirting board, with a crumb pile and a stolen sugar cube.
- **The board: the hallway floor at night.** Toy Box on the left, Nest on the right, a rug in the middle where the fighting happens.

## What Hiren loved about the map (1 Dec)

- **Build, then watch.** You place buildings, and the units fight on their own.
- **Counter-building.** You read the enemy's army and build what beats it.
- **Playing as a team.**
- **Control in a fight:** a few spells, beyond placing buildings.

Real multiplayer is a separate project with its own planning session: the whole client-server part, with a Rust server on Coolify that Hiren writes himself. Until then, "team" means you plus a computer teammate.

## Core loop

1. Every 5 seconds each player gets income: buttons for the toys, crumbs for the mice.
2. You spend it on buildings in your own plot, a grid of 3 by 4 squares next to your castle.
3. Each building sends out its own unit on a timer. The unit walks to the enemy castle and fights whatever it meets, and you never steer it.
4. Every unit has an attack type and an armour type, so you read what the other team sends and build what beats it. Buildings also raise your income, and you can upgrade them twice.
5. Three spells with cooldowns let you tip a fight, until one castle falls.

## A match

These timings come from computer-only test matches.

- **0:00** Each player starts with 180, enough for two buildings.
- **About 0:30** The first units meet on the rug.
- **About 2:00** The plots are full, and gold goes into upgrades. Kills pay a small bounty, so the team that wins fights can push.
- **4:00 (sudden death)** Castles take double damage, and the hallway slowly lights up.
- **6:00 (lights on)** If no castle has fallen yet, the match ends. The team whose castle has more health left wins. If that is level, the team with more kills wins.

In ten seeded matches between equal computer teams, 8 end with a fallen castle between 3:47 and 5:34, and 2 reach lights on. The toys won 6, the mice 4. A team that builds nothing falls in about a minute.

## Who plays

- **2 against 2.** You and a computer teammate play the toys. Two computer players play the mice.
- **The computer player** is the same for teammates and opponents. It opens with melee, then ranged, then builds a mix. After a while it counter-builds against what the other team fields most. It upgrades once its plot is full, adds a tower when its castle is under pressure, and casts spells on big clashes.
- **Easy, Normal and Hard** change the opponents' income (85%, 100% or 115%), how often they think, and how soon they start countering.
- **Ready for multiplayer:** the simulation runs in fixed steps of 1/20 s and changes only through commands (build, upgrade, cast). With the same seed and the same commands, two computers play exactly the same match.

## Buildings and units

The rules (`app/games/siege/rules.ts`) only use plain ids. Names, characters and text live in `theme.ts`. Both sides have the same rules.

| Rule id | Cost | Unit | Toys (Night Shift) | Mice (Wainscot Clan) |
| --- | --- | --- | --- | --- |
| `melee` | 80 | a unit every 8 s, 230 health, Jab attack, Guarded armour | **Soldier Tin** sends Clockwork Corporals | **Crumb Burrow** sends Scamps |
| `ranged` | 100 | a unit every 10 s, 130 health, reach 100, Shot attack, Light armour | **Dino Den** sends Longnecks | **Straw Loft** sends Spitballers |
| `heavy` | 170 | a unit every 16 s, 540 health, slow, Crush attack, Plated armour | **Toy Garage** sends Tipper Trucks | **Cellar Hollow** sends Gnawers (rats) |
| `tower` | 120 | never moves, Spark attack, reach 130 | **Humming Top** | **Sprung Trap** |

Damage by attack (rows) and armour (columns):

| | Light | Guarded | Plated | Fort (buildings, castles) |
| --- | --- | --- | --- | --- |
| Jab | 150% | 100% | 50% | 50% |
| Shot | 100% | 75% | 175% | 50% |
| Crush | 50% | 150% | 100% | 150% |
| Spark | 100% | 100% | 100% | 25% |

In plain words: **melee beats ranged**, **ranged beats heavy**, and **heavy beats melee**. Heavy units also break buildings. A seeded test checks that each counter wins an even fight.

**Other rules:**
- A building adds 10% of its price to its owner's income.
- An upgrade costs the building's price (to level 2), then 1.5 times its price (to level 3). Each level gives +30% health and damage.
- A kill pays 6% of that unit's building price. Destroying a building pays 25% of its price.
- Each player can have at most 40 units alive at once.
- Castles have 4000 health and shoot back a little.

## Spells

Each player has three spells with cooldowns, aimed on the board. They start half charged. The computer players use them too.

| Rule id | What it does | Cooldown | Toys | Mice |
| --- | --- | --- | --- | --- |
| `blast` | 130 damage in a small circle (half to buildings) | 25 s | **Marble Drop** | **Crumb Bomb** |
| `heal` | Heals your units in a circle for 160 | 30 s | **Patch-Up** | **Lick Wounds** |
| `rush` | Your units in a circle move and hit 50% faster for 6 s | 35 s | **Full Wind-Up** | **Squeak Rally** |

## Controls

- **1 to 4** pick a building, then click a free square in your plot (marked YOU). Hold Shift to place several.
- **Click an own building** to upgrade it.
- **Q, W, E** aim a spell, then click the board to cast it.
- **Esc or a right-click** cancels.

## Later

- a rat boss or a toy champion as a rare unit (Old Gnawbone and friends could come back)
- more toy families (baby toys, more cars)
- 3 against 3
- playing the mice yourself
- selling buildings
- speed buttons
- a self-playing match behind the start screen, as in BrickMaze TD
- a real game picker as the start page
- real people in the team slots (the multiplayer session)

## Stack and layout

These are BrickMaze TD's choices:
- Nuxt 4, client only
- Canvas2D
- a pure, headless simulation with seeded tests
- the match state kept non-reactive
- TypeScript 6.x
- no backend

Unlike BrickMaze TD's Lights Out, it uses no voxel 3D. Its pixel-grid sprites are baked once with Scale2x, as in BrickMaze TD.

| Path | What lives there |
| --- | --- |
| `app/games/siege/rules.ts` | Ids and numbers: units, buildings, damage table, spells, economy, board |
| `app/games/siege/simulation.ts` | The match: `createMatch`, `sendCommand`, `step`. No DOM |
| `app/games/siege/ai.ts` | The computer player, which acts through the same commands |
| `app/games/siege/theme.ts` | Names and characters per side. Swap the look here |
| `app/games/siege/renderer.ts` | Canvas renderer: background baked once, sprites baked once |
| `app/lore/house.ts` | The toys and mice as plain data, shared between the games |
| `app/composables/useSiegeMatch.ts` | Frame loop, input, sounds, the numbers the UI shows |
| `app/pages/siege.vue` | Start screen, match and end screen |
| `tests/siege.test.ts` | Seeded tests: replay, rules, counters, spells, balance guard |

## One app for all the toy games (decided 1 Dec)

- The games live in this one app, and the player picks which game to play.
- **Shared:**
  - the atoms (`TactileButton`, `ProgressTrackBar`)
  - the fonts and Tailwind setup
  - the sound engine
  - the sprite refining (`refine.ts`)
  - the lore in `app/lore/`
- **Not shared:** each game keeps its own rules and simulation under `app/games/<game>/`.
- BrickMaze TD is parked until January and has not moved. Moving it into `app/games/brickmaze/` and turning the start page into a picker is a January job. Until then, a link on its start screen leads here.
- BrickMaze TD's own World still mixes lore with its rule ids. When it moves, its characters can come from `app/lore/` too.
