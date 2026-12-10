# Button Run: design note

Working title: **Button Run**. Other ideas: *Skirting Board Rally*, *Lights Out Lap*, *The Button Heist*. Hiren picks the real one.

**Status (10 Dec 2026):** a first playable version is on the `button-run` branch, which is not pushed. Open `/button-run`. Hiren's answers to the four design questions are at the end. It has not been played in a browser yet: tests, type check and the static build pass, and the drawing code was run against a stand-in canvas.

The genre comes from an old browser game Hiren liked: a small boat collects coins while homing mines chase it. Only the genre and its mechanics come along. Every name, character, number, board and piece of art is our own.

## How the original plays (researched 10 Dec)

From four fan guides. No official rules page was found.

**Confirmed by two or more guides:**
- You steer a boat with the arrow keys: Up speeds up, Left and Right turn.
- One coin is on the water at a time. You collect it by driving over it.
- Every coin you collect makes one new mine appear. Mines home in on the boat and are a little slower than it.
- Touching a mine ends the game. There are no lives.
- Two mines that touch blow each other up, and mines close to the blast go too. Luring mines into each other is the whole skill.
- At most 9 mines are out at once.
- Coins come in seven kinds, worth more the rarer they are. Only coins score.
- Now and then a whirlpool appears for about 5 seconds. It pulls in nearby mines, and you too if you are close. A typed code calls one whirlpool, once per game.
- There are no levels. The game only gets harder.

**One guide only, or the guides disagree:**
- Mines get faster as the game goes on (one guide).
- A mine whose light blinks fast is about to blow up by itself (two guides, vague).
- Whether Down brakes or reverses.
- Mines can appear right under the boat (one guide).

**Could not confirm:** where coins and mines appear, the exact speeds, whether coins time out, and how the whirlpool is timed. The Flash game is retired, so nobody can check. Our numbers are our own anyway.

## The world

It is the same house and the same night as BrickMaze TD's Lights Out and Hallway Siege. The Wainscot Clan has raided the Toy Box and carried off the toys' buttons (the toys' money in Hallway Siege). On the way back to the walls the mice dropped them all over the kitchen floor.

- **You drive the Pullback Racer**, a red pull-back racing car and the first of the toy cars. It is the only toy fast enough to cross the kitchen floor before the mice do.
- **You collect buttons**, one at a time, and bring the Toy Box's savings home.
- **The mice are Scamps** from the Wainscot Clan. Each button you take brings one more out of a mouse hole in the skirting board, and it runs after you.
- **The board: the kitchen floor at night,** seen from straight above. Lino tiles, skirting boards on all four sides with mouse holes in them, the oven clock glowing in a corner.

## Core loop

1. One button lies on the floor. Drive over it to take it.
2. Each button you take sends one more Scamp out of a mouse hole. Scamps run straight at you and are slower than the car at full speed.
3. Two Scamps that touch get their tails knotted. A knot sits still and squeaks for a couple of seconds, then the mice drag each other home. Any Scamp that runs into a knot gets tied in too. So you circle, bunch them up and cut between them.
4. Every knotted mouse makes your next button worth more.
5. A running Scamp that touches the car catches it, and the run ends.
6. The oven clock counts the hours. Each hour the mice get a little faster and more of them fit on the floor. There is no last hour.

## Controls

- **Keyboard, like a car:** Up or W is gas, Left and Right (or A and D) steer, Down or S brakes and then reverses slowly. Letting go of the gas rolls the car to a stop.
- **Touch or mouse:** hold a finger (or the mouse button) on the floor and the car drives towards it. The further away the finger, the more gas.
- **Space** (or the Call the Top button) calls the Humming Top, once per run.
- **P** or Esc pauses. The run also pauses when the tab is hidden.
- **Enter** on the end screen starts the next run.

The car has a turning circle and takes a moment to get to speed, so a dead stop next to a wall is dangerous. A skirting board takes away the speed you drive into it with: head on you stop dead, along it you keep rolling. It never ends the run by itself.

## Buttons and scoring

Rarer buttons are worth more. The kind is drawn from the run's seed.

| Button | Points | How often |
| --- | --- | --- |
| Shirt button | 1 | 40% |
| Coat button | 3 | 26% |
| Brass button | 6 | 16% |
| Pearl button | 12 | 10% |
| Gold cufflink | 30 | 6% |
| Grandma's brooch | 75 | 2% |

- A button stays until you take it. There is no timer on it.
- **Knots multiply the next button.** Every mouse knotted since your last button adds one: two mice make the next button count 3 times, four mice 5 times. 5 times is the most. Taking the button uses the multiplier up.
- You can see which button is lying there. So when a Gold cufflink turns up, it pays to tie a big knot first and only then take it.
- The best score, the latest hour reached and the number of runs are saved on this device.

### Other ways knots could score

Hiren asked for a few options (10 Dec). All three are one number in `SCORING` in `rules.ts`.

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| **Multiplier (built)** | Knotted mice multiply the next button, up to 5 times | Buttons stay the only thing that scores, as in the original. Adds a choice: take the button now, or knot first | A rare button with a big knot swings a run |
| Points per mouse | A knot pays 2 points per mouse straight away | Simple to read | Knots happen by themselves when mice bunch up, so it pays for luck too |
| Buttons only | Knots only keep you alive | Exactly the original | The main skill never shows in the score |

## The hazards

**Scamps (the mines).**
- They come out of one of six mouse holes, never one of the two nearest the car. A hole glows and two eyes show for 0.6 seconds before a Scamp comes out. The original could drop a mine right under you; ours always gives a warning.
- They steer for the car but cannot turn on the spot, so a sharp cut shakes one off.
- In the first hour they run at 78% of the car's top speed. Each mouse is up to 8% slower than that, so a pack strings out.
- At most 3 are on the floor in the first hour, rising to 10. When the floor is full, taking a button sends no new one.
- Two that touch knot their tails (see the core loop). The original's mines blow up; ours get tied together, which fits mice better and gives you a target to lure more into.
- A knot never hurts the car. Only a Scamp that is still running does.

**The Humming Top (the whirlpool).** A friendly toy that cannot tell friend from foe once it spins.
- The first Humming Top falls after 20 to 30 seconds, then one every 30 to 45 seconds. It spins for 5 seconds. A shadow and a ring show where it will land one second ahead, never closer than 170 to the car.
- It pulls in every Scamp within its ring and flings them off the floor. Flung mice add nothing to the multiplier.
- It pulls the car too. Touch the Top itself and the car is spun out, and the run ends.
- **Call the Top:** once per run, Space drops a Top right where the car is. It lands after 0.7 seconds, so you have to drive out of your own rescue. A car that stays put is spun out.

**Skirting boards.** Hitting one head on stops the car dead. With mice behind you, that is usually the end.

## The night (levels)

The original has no levels. Ours has hours, so a run has a shape and a line to brag with ("made it to 3 AM"). The run is endless: the clock just keeps counting, and after 24 hours it is night 2.

- The run starts at **9 PM**. Every 8 buttons the oven clock strikes the next hour.
- Each hour:
  - Scamps run 3% faster, from 78% up to 97% of the car's top speed (reached around 3 AM). They never outrun a car at full speed, so a run is never impossible, only tighter.
  - Scamps turn a little sharper.
  - The floor holds one more Scamp, from 3 up to 10.
  - From midnight, one button can bring out two Scamps: a 25% chance, rising to 60%.

Later hours may bring rats (a Gnawer that needs two knots) and Paper Pilots. Not in the first version.

**Measured with test drivers** (seeded runs, no person):
- A driver that looks most of a second ahead and picks the safest way to the button, 12 runs: the shortest is caught at 10 PM with 15 buttons, 8 of the 12 end between 2 AM and 10 AM, and the longest was still driving after 10 minutes with 232 buttons. So the late hours can be driven, and nothing makes a run impossible.
- A driver that heads straight for every button and never dodges is caught after 3 or 4 buttons. Dodging is the game from the second mouse on.
- No person has played it yet. The first hour is a guess and will need a retune after Hiren's first runs.

## The score, for the house economy

Toy House is meant to become a hub where the first plays of a day turn a game's score into a shared currency (Hiren, 10 Dec). None of that is built. For this game it means:

- **A run ends in one plain number:** the score. The hour reached and the buttons taken are for bragging only.
- **What a score is made of.** A button is worth 6.6 points on average. A driver who knots mice before taking buttons gets about 15 per button. An hour is 8 buttons, so a good hour is worth roughly 120 points.
- **What a good score looks like.** These come from test drivers, not from people, so treat them as a first guess:

| Who | Score | Where the run ends |
| --- | --- | --- |
| Never dodges | about 25 | 9 PM, after 3 or 4 buttons |
| First runs (guess) | 30 to 150 | 9 PM to 10 PM |
| Getting it (guess) | 150 to 500 | 11 PM to 1 AM |
| Good (guess) | 500 to 1,500 | 2 AM to dawn |
| Careful look-ahead test driver, 12 runs | 190 to 4,900, half of them above 1,400 | mostly 2 AM to 10 AM |

- **For an exchange rate:**
  - The run is endless, so the score has no ceiling. The rate should flatten at the top (for example full value up to 500, then less and less), or the best players print money.
  - One lucky button can swing a run: Grandma's brooch with a full multiplier is 375 points. A rate on the best of the day's three plays is steadier than a rate on their sum.
  - Set the rate after real runs. The guesses above will move with the first retune.

## Ready for a score server

- The simulation runs in fixed steps of 1/60 s and changes only through the driver's input for that step (gas, steering, a point to drive to, call the Top).
- Everything random (button kind and place, mouse hole, Top timing) comes from one seeded generator kept inside the run state.
- With the same seed and the same inputs, two computers play exactly the same run. A later Rust server can replay a run to check a score.
- Finger positions are rounded to whole board pixels before they reach the simulation.
- **Not done yet:** the inputs of a run are not recorded. A finger-driven run changes its input almost every step, so a 5-minute run is about 18,000 entries. That is fine to send to a server once, but too much to rewrite into the browser's save every 2 seconds, so recording needs its own small design. And the simulation uses `Math.sin`, `Math.cos` and `Math.atan2`, which may differ in the last digit between a browser and Rust. A replay server needs either a shared table for those or its own rule for ties.
- A **daily seed** (everyone gets the same buttons that day) is a small step from there. Not in the first version.

## Saves

Same layer as the other games (`docs/saves.md`).

| Key | What | Written when |
| --- | --- | --- |
| `toyhouse:button-run:best` | best score with its buttons, latest hour reached, runs finished | run end |
| `toyhouse:button-run:run` | the run in progress | every 2 s, on pause, on leave, tab hidden |

A resumed run opens paused, so nobody is caught the moment the page loads.

## Stack and layout

Same choices as Hallway Siege: Canvas2D, a pure headless simulation with seeded tests, run state kept non-reactive, no backend.

- The floor is baked once into one image. A frame is that image plus about a dozen sprites and a few circles, so it stays light on old phones. The frame time has not been measured in a browser yet.
- The Pullback Racer is a new voxel model in `app/lore/house.ts`. The Scamp and the Humming Top are the models the other two games already use.
- The car is baked in 24 facings and the mice in 16, so steering looks smooth. All of it is baked while the start screen is up.
- The board is 880 by 660 (4:3), so it is taller than Hallway Siege's and leaves more room on a phone held upright.

| Path | What lives there |
| --- | --- |
| `app/games/button-run/rules.ts` | Ids and numbers: car, Scamps, buttons, Top, hours, board |
| `app/games/button-run/simulation.ts` | The run: `createRun`, `step`. No DOM |
| `app/games/button-run/theme.ts` | Names and text. Swap the look here |
| `app/games/button-run/renderer.ts` | Canvas renderer: floor baked once, sprites, effects |
| `app/games/button-run/models.ts` | Bakes the 3D models into sprites, warmed up on the start screen |
| `app/games/button-run/saves.ts` | Best score and the run in progress |
| `app/lore/house.ts` | The Pullback Racer joins the toys |
| `app/composables/useButtonRun.ts` | Frame loop, input, sounds, the numbers the UI shows |
| `app/pages/button-run.vue` | Start screen, run and end screen |
| `tests/button-run.test.ts` | Seeded tests: replay, save and restore, the car, knots, the Top, the hours |

## Decided with Hiren (10 Dec)

1. **Controls:** drive like a car on the keyboard, plus finger-follow on touch and mouse.
2. **Getting caught:** one catch ends the run.
3. **Dawn:** endless. His words: "it should be endless if possible".
4. **When mice touch:** his idea: "if two mice touch each other, maybe their tails tangle? or a slightly different mechanic to fit with setting". That became the knot, which also catches every mouse that runs into it.
5. **Knot points:** "not sure, think of a few options". The three options are under Buttons and scoring. The multiplier is built, and it is his to change.

## Later

- a retune after the first real runs: first hour, top speed of the mice, how often the Top falls
- record a run's inputs, for replays and the score server
- a daily seed
- rats and Paper Pilots in the late hours
- tyre marks, dust and a lighter floor towards dawn
- its own sounds (it borrows BrickMaze TD's for now)
- on-screen gas and steering buttons for phones, if finger-follow is not enough
