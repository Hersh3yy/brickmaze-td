# Hallway Siege: design note

Working title: **Hallway Siege**. Other ideas: *Fort & Nest*, *Skirting Board War*, *Lights Out: The Long Hallway*. Hiren picks the real one.

**Status (2 Dec 2026):** a first playable version is on the `siege` branch, which is not pushed. Run it with the `hallway-siege` launch entry (port 3210) and open `/siege`. It was retuned after Hiren's first play (see the end of this note).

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

- **0:00** Each player starts with 205, enough for a melee and a ranged building.
- **About 0:30** The first units meet on the rug.
- **About 2:00** The plots are full, and gold goes into upgrades. Kills pay a bounty, so the team that wins fights can push.
- **8:00 (sudden death)** Castles take double damage, and the hallway slowly lights up.
- **10:00 (lights on)** If no castle has fallen yet, the match ends. The team whose castle has more health left wins. If that is level, the team with more kills wins.

In ten seeded matches between equal computer teams, all 10 end with a fallen castle, between 3:02 and 4:20. A team that builds nothing falls in about a minute.

A test plays a steady but plain player: a fixed build mix, upgrades, so-so spells, and no countering. With a computer teammate, it wins about 8 of 12 matches on Easy, 3 of 12 on Normal and none on Hard. A person who counters should do better.

## Who plays

- **2 against 2.** You and a computer teammate play the toys. Two computer players play the mice.
- **The computer player** is the same for teammates and opponents. It opens with melee, then ranged, then builds a mix. After a while it counter-builds against what the other team fields most. It upgrades once its plot is full, adds a tower when its castle is under pressure, and casts spells on big clashes.
- **Easy, Normal and Hard** change the opponents' income (72%, 82% or 110%), when they place their first building (after 15, 10 or 4 seconds), how often they think, how soon they start countering, and their spells. Easy mice never cast. Normal mice cast only on big crowds and often miss. Hard mice cast often and aim well.
- **Ready for multiplayer:** the simulation runs in fixed steps of 1/20 s and changes only through commands (build, upgrade, cast). With the same seed and the same commands, two computers play exactly the same match.

## Buildings and units

The rules (`app/games/siege/rules.ts`) only use plain ids. Names, characters and text live in `theme.ts`. Both sides have the same rules.

| Rule id | Cost | Unit | Toys (Night Shift) | Mice (Wainscot Clan) |
| --- | --- | --- | --- | --- |
| `melee` | 90 | a unit every 15 s, 230 health, Jab attack, Guarded armour | **Soldier Tin** sends Clockwork Corporals | **Crumb Burrow** sends Scamps |
| `ranged` | 115 | a unit every 19 s, 130 health, reach 100, Shot attack, Light armour | **Dino Den** sends Longnecks | **Straw Loft** sends Spitballers |
| `heavy` | 195 | a unit every 30 s, 540 health, slow, Crush attack, Plated armour | **Toy Garage** sends Tipper Trucks | **Cellar Hollow** sends Gnawers (rats) |
| `champion` | 370 | a unit every 50 s, 1500 health, bites around its target, Crush attack, Plated armour | **Rex Pen** sends Big Rexes | **Rat Throne** sends Cellar Kings |
| `artillery` | 320 | a unit every 42 s, 320 health, reach 180, splash, Blast attack, Light armour | **Mech Hangar** sends Tin Titans | **Paper Mill** sends Paper Pilots |
| `tower` | 345 | never moves, Spark attack, reach 130 | **Humming Top** | **Sprung Trap** |

Damage by attack (rows) and armour (columns):

| | Light | Guarded | Plated | Fort (buildings, castles) |
| --- | --- | --- | --- | --- |
| Jab | 150% | 100% | 50% | 50% |
| Shot | 100% | 75% | 175% | 50% |
| Crush | 50% | 150% | 100% | 150% |
| Spark | 100% | 100% | 100% | 25% |

In plain words: **melee beats ranged**, **ranged beats heavy**, and **heavy beats melee**. Heavy units also break buildings. A seeded test checks that each counter wins an even fight.

**Other rules:**
- A building adds 5.2% of its price to its owner's income. Upgrades do not.
- An upgrade costs 1.5 times the building's price (to level 2), then twice its price (to level 3). Each level gives +30% health and damage.
- A kill pays 6.1% of that unit's building price. Destroying a building pays 13% of its price.
- Each player can have at most 40 units alive at once.
- Castles have 5000 health. Every second they shoot at the three nearest attackers (30 damage each, reach 140).

## Spells

Each player has three spells with cooldowns, aimed on the board. They start half charged. The computer players use them too.

| Rule id | What it does | Cooldown | Toys | Mice |
| --- | --- | --- | --- | --- |
| `blast` | 70 damage in a small circle (half to buildings) | 40 s | **Marble Drop** | **Crumb Bomb** |
| `heal` | Heals your units in a circle for 90 | 45 s | **Patch-Up** | **Lick Wounds** |
| `rush` | Your units in a circle move and hit 30% faster for 5 s | 50 s | **Full Wind-Up** | **Squeak Rally** |

## Controls

- **Click a square in your plot** (marked YOU) to open its menu. On an empty square, pick a building (or press 1 to 4). On your own building, see its level and upgrade it (or press U).
- **Quick way:** press 1 to 4 first, then click empty squares. Hold Shift to place several.
- **Q, W, E** aim a spell, then click the board to cast it.
- **Space** pauses. You can still open menus and build while paused.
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

The toys and mice are drawn from the same 3D voxel models as BrickMaze TD's Lights Out (`app/lore/house.ts` holds them, `models.ts` bakes them). Each model is baked once per team, facing (8 directions) and walk frame, so a busy board with 40 units draws in about half a millisecond per frame.

| Path | What lives there |
| --- | --- |
| `app/games/siege/rules.ts` | Ids and numbers: units, buildings, damage table, spells, economy, board |
| `app/games/siege/simulation.ts` | The match: `createMatch`, `sendCommand`, `step`. No DOM |
| `app/games/siege/ai.ts` | The computer player, which acts through the same commands |
| `app/games/siege/theme.ts` | Names and characters per side. Swap the look here |
| `app/games/siege/renderer.ts` | Canvas renderer: background baked once, units drawn from baked models, hit effects |
| `app/games/siege/models.ts` | Bakes the 3D models into sprites, warmed up on the start screen |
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

## Retune after the first play (2 Dec)

Hiren's words: "overloaded", "mice too stronk", "pace is also too high", "towers more expensive".

- **Slower pace.** Units walk about 25% slower, and buildings send a unit about 40% less often. Sudden death moved to 6:00 and lights on to 8:00.
- **Towers cost more:** 200 instead of 120.
- **Weaker spells,** with longer cooldowns. The computer's spells were deciding almost every fight. A test player who never cast lost 12 of 12 even on Easy, and won 12 of 12 once the mice could not cast.
- **The mice play their difficulty.** Easy mice never cast. Normal mice cast less, only on big crowds, and miss more. Normal mice also earn 88% instead of 100%.
- **Tried and dropped:** a lower unit limit (25). It made both teams stall in the middle until lights on, because neither side could ever break through. The limit stays at 40.
- **To make up for the slower pace:** castles have 3000 health instead of 4000, and kills pay a bit more, so a team that wins fights can still push.

## Look and combat after the first play (2 Dec)

Hiren's words: "too 2d", "maybe too small", "the attacks/combat didnt look all that special". He chose 3D models for the units, with the board still seen from straight above.

- **3D models:** the Clockwork Corporal, Longneck, Tipper Truck, Humming Top, Scamp and rat come from Lights Out. The Spitballer (a Scamp with a straw) and the Sprung Trap are new. The rat is the rat boss without its crown.
- **Bigger:** units are about twice the size they were, and their bodies are wider to match.
- **Hits show the counter.** A counter hit lands as a big warm burst. A plain hit is a small white star, and a poor match is a grey puff.
- **Attack movement:** melee and heavy units lunge into their hit, and heavy hits kick up dust. Ranged units rock back as they spit cherry stones or paper wads, which fly on an arc with a short trail.
- **Defeated units** tip over and fade, with a puff of dust.
- **Towers:** the Humming Top spins and sends out a ring and a crackling bolt. The Sprung Trap jumps when it snaps.
- **Spells:** Marble Drop is a big marble falling from above, then a shockwave. Patch-Up sends rising plus signs, and Full Wind-Up spins speed dashes.
- **Shake:** a falling building, a landing marble and heavy counter hits shake the board a little.

## Third round after playing (2 Dec)

Hiren's words: "i should be able to click a tile and choose building", "i dont see how to upgrade my buildings", "pace too still high", "got overrun again pretty fast".

- **A menu on each square.** Clicking a square of your plot opens a menu right there, with the four buildings or the building's level and an Upgrade button. The square gets a gold outline while its menu is open.
- **Pause** on Space.
- **Slower again.** Walking is about 20% slower and training about 35% slower than in the second round. Sudden death is at 8:00 and lights on at 10:00.
- **A calmer start.** The mice place their first building after 15 s on Easy, 10 s on Normal and 4 s on Hard. Your teammate starts at once.
- **Castles hold longer.** They have 5000 health and fire a volley at the three nearest attackers. Before, a castle fell about 15 s after its first hit. Now there is about a minute between losing your first building and the end.
- **A bug fixed:** Easy mice earned slightly more than Normal ones. Easy is now 72% and Normal 82%.
- **Steady test player** (fixed build mix, so-so spells, no countering, with a computer teammate): it wins 11 of 12 on Easy, 5 of 12 on Normal and 0 of 12 on Hard. Equal computer teams end in 4:10 to 5:50.

## Fourth round: the T-Rex and the mech (2 Dec)

Hiren's words: "still overwhelmed fast on hard... but then when all towers fully upgraded i overwhelm them", "marble drop is weak and too long cd", "i want a T-Rex and a gundam unit creators", "pace can be slower, towers should be more expensive".

- **Two new buildings per side.** The mech is our own design, not the Gundam toy line: a wind-up tin mech with a missile pod, a cannon and a brass key.
  - `champion`: huge and slow, and bites every unit near its target. Ranged beats it. The toys get the Rex Pen, which sends Big Rex (a green plastic T-Rex). The mice get the Rat Throne, which sends Cellar Kings (the crowned rat, like Old Gnawbone).
  - `artillery`: lobs big shots far, hurting everything where they land, buildings too. Melee beats it. The toys get the Mech Hangar, which sends Tin Titans. The mice get the Paper Mill, which sends Paper Pilots (from Lights Out), gliding above the floor and dropping crumb bombs.
- **Numbers.** Champion: 320 to build, a unit every 50 s, 1500 health. Artillery: 280, every 42 s, reach 180, Blast attack. Seeded tests check that ranged beats the champion and melee beats the artillery in an even fight.
- **Hard has a new curve.** The mice start at 90% income and grow 6% every minute. They wait 10 s before their first building and start countering at 1:10. Hard is gentler early and keeps up with a fully upgraded player later. Normal grows 2% a minute.
- **Marble Drop:** 120 damage (was 70), a cooldown of 28 s (was 40), and a slightly wider circle.
- **Slower again,** with dearer towers. Walking is about 15% slower and training about 20% slower. Towers cost 300.
- **Steady test player:** it wins 10 of 12 on Easy, 3 of 12 on Normal and 1 of 12 on Hard. It never builds the new kinds, but the computer does after two minutes. On Hard, its first building now falls around 3:10 instead of 2:30. Equal computer teams end in 5:30 to 9:45.

## Fifth round (2 Dec)

Hiren's words: "overwhelmed on hard again fast", "patch up on buildings should make them all get armor", "wind up on buildings should make them produce faster".

- **A bug fixed: your computer teammate earned too little.** It got the opponents' Normal income (80%) instead of full income, so on every difficulty you had a weak teammate. Now the person and their teammate earn in full, and only the opponents earn by difficulty. A test checks this.
- **Patch-Up on buildings:** your buildings in the circle take half damage for 10 s, shown as a green plaster frame.
- **Full Wind-Up on buildings:** your buildings in the circle train twice as fast for 10 s, shown as a spinning brass key and a yellow progress bar.
- **Opponent income:** Easy 62%. Normal 72%, growing 2% a minute. Hard 80%, growing 8% a minute (about 120% by minute 5). Hard waits 15 s before its first building and starts countering at 1:30.
- **Steady test player:** it wins 12 of 12 on Easy, 7 of 12 on Normal and 1 of 12 on Hard. On Hard it now lasts about 5 minutes.

## Sixth round: gold that matters, and a way back (3 Dec)

Hiren's words: "gold at end is useless" and "on normal i almost lost and once i gained a bit of an advantage, snowballed to win".

**Measured before the change** (seeded matches):
- **Gold piled up.** At the end the richest player held 7,000 to 33,000 unspent. Each player spent 1½ to 2 minutes of a match with everything built and fully upgraded.
- **The lead almost never changed sides.** Across 12 Normal matches it swapped only 5 times. After a team lost its first building, the match ended about a minute later.

**What changed:**
- **Send one now** (building menu, key S): the building finishes the unit it is training at once, and the next one starts from scratch. It costs half the building's price, times its level bonus. The unit cap still applies.
- **Repair castle** (dock, key R): +500 health for 150, and each repair by you costs 50 more. No repairs from sudden death on.
- **Buy a spell back:** click a spell that is still cooling down to make it ready at once. It costs 120, and 60 more each time for that spell.
- **Home ground:** units within 230 of their own castle hit 15% harder and take 10% less damage. A faint dashed ring shows the area. It switches off at sudden death (8:00).
- **Smaller rewards for winning fights:** 7% of a unit's price per kill (was 10%) and 15% for a building (was 30%). Buildings add 6% of their price to income (was 10%).
- **The computer repairs and buys back Marble Drop, but never uses Send now.** Measured: a computer that used Send now, even only when behind, kept both teams at the unit cap, and 8 of 8 equal matches stalled until the lights came on. Without it, 8 of 8 ended with a fallen castle. Send now is a tool for people.
- **Fixed in the simulation:** with no person playing, the mice were still earning the Normal opponents' income. That only skewed computer-only tests.

**Measured after:**
- **Equal computer teams:** 5 wins each. Every match ends with a fallen castle between 5:20 and 8:10. The lead changed sides 11 times in 10 matches (it was 4).
- **Steady test player** (a fixed mix, never uses the new buys): wins 8 of 12 on Normal and none on Hard. A person who repairs, sends and buys back spells should do better.

## Seventh round: a slower build-up, and never maxed out for long (22 Dec)

Hiren's words: "not necesserily about speed but like cost of things etc, pace is high" and "for a long time i am maxed out" (on Normal). So units walk and fight as fast as before, and the economy is slower.

**The cause:** upgrades raised income, so each one paid for the next faster and faster. The test player had all 12 buildings at level 3 at 3:30 of a 5:21 match, and ended it with 7,000 unspent.

**What changed:**
- **Upgrades no longer raise income.** Only buildings do.
- **Upgrades cost more:** 1.5 times the building's price to level 2 and twice to level 3 (was 1 and 1.5 times), rounded to 5.
- **Everything else costs about 15% more:** buildings, and with them Send now, plus castle repairs (175, then 60 more each time) and spell buy-backs (140, then 70 more each time).
- **Building income and bounties stay the same in gold.** They are shares of the price, so the shares went down: 5.2% of a price to income (was 6%), 6.1% per kill (was 7%) and 13% for a building (was 15%). Without this, dearer buildings pay more too, and part of the change cancels out.
- **The start still buys the opening pair:** 205 gold (was 180) for one melee and one ranged building.
- **Normal opponents earn 79%** (was 72%), so Normal stays as hard as it was.

**Measured on Normal, before and after** (300 seeded matches each, median times). "Steady" is the test player. "Keen" acts every half second, counters what it sees and builds the big ones. Neither uses repairs, buy-backs or Send now.

| | Steady, before | Steady, after | Keen, before | Keen, after |
| --- | --- | --- | --- | --- |
| Plot full (12 buildings) | 1:57 | 2:18 | 2:41 | 3:06 |
| Matches that ever max out | all | 39% | all | 25% |
| Maxed out at, in those matches | 3:30 | 6:15 | 4:16 | 7:27 |
| Average share of a match spent maxed out | 36% | 7% | 31% | 3% |
| Gold left at the end | 7,025 | 234 | 9,887 | 300 |
| Match length | 5:21 | 5:59 | 6:05 | 6:35 |
| Wins | 81% | 79% | 87% | 90% |

**Other difficulties** share the prices. Easy: still nearly always won, and almost never maxed out. Hard: easier for the steady player (2% to about 27% wins), about the same for the keen one (39% to about 44%). More income for the Hard opponents barely moved the first and hurt the second, so it stays at 80%.
