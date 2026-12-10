# Button Run: design note

Working title: **Button Run**. Other ideas: *Skirting Board Rally*, *Lights Out Lap*, *The Button Heist*. Hiren picks the real one.

**Status (10 Dec 2026):** a proposal, nothing built yet. Four questions for Hiren are at the end. The branch is `button-run`, which is not pushed.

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
2. Each button you take sends one more Scamp out of a mouse hole. Scamps run straight at you and are a little slower than the car at full speed.
3. Two Scamps that run into each other bonk heads and tumble off the floor. Scamps right next to a bonk tumble too. So you circle, bunch them up and cut between them.
4. A Scamp that touches the car catches it, and the run ends.
5. The oven clock counts the hours. Each hour the mice get a little faster and more of them fit on the floor.

## Controls

- **Keyboard, like a car:** Up or W is gas, Left and Right (or A and D) steer, Down or S brakes and then reverses slowly. Letting go of the gas rolls the car to a stop.
- **Touch or mouse:** hold a finger (or the mouse button) on the floor and the car drives towards it. The further away the finger, the more gas.
- **Space** (or the Top button on a phone) calls the Humming Top, once per run.
- **P** pauses.

The car has a turning circle and takes a moment to get to speed, so a dead stop next to a wall is dangerous. Skirting boards stop the car, they do not end the run.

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
- **Proposed, not in the original:** a bonk pays 2 points per Scamp, and each further Scamp in the same chain pays 2 more than the one before (2, 4, 6...). Luring is the skill, so it should score. Question 4 below.
- The score, the hour reached and the buttons taken are saved as your best on this device.

## The hazards

**Scamps (the mines).**
- They come out of one of six mouse holes, never the hole nearest the car. A hole glows for half a second before a Scamp comes out. The original could drop a mine right under you; ours always gives a warning.
- They steer straight at the car. They start at 84% of the car's top speed.
- At most 4 are on the floor in the first hour, rising to 9. When the floor is full, taking a button sends no new one.
- Two that touch both tumble. Any Scamp within a mouse-length of a bonk tumbles as well. The car is never hurt by a bonk, only by a Scamp that is still running.

**The Humming Top (the whirlpool).** A friendly toy that cannot tell friend from foe once it spins.
- About every 30 to 45 seconds a Humming Top drops onto the floor and spins for 5 seconds. A shadow shows where it will land one second ahead.
- It pulls in every Scamp within its ring and flings them off the floor. No bonk points for those.
- It pulls the car too. Touch the Top itself and the car is spun out, and the run ends.
- **Call the Top:** once per run, Space drops a Top right where the car is. It starts pulling after a short beat, so you have to drive out of your own rescue.

**Skirting boards.** Hitting one stops the car dead. With mice behind you, that is usually the end.

## The night (levels)

The original has no levels. Ours has hours, so a run has a shape and a line to brag with ("made it to 3 AM").

- The run starts at **9 PM**. Every 8 buttons the oven clock strikes the next hour.
- Each hour:
  - Scamps run 2% faster, up to 97% of the car's top speed. They never outrun a car at full speed, so a run is never impossible, only tighter.
  - The floor holds one more Scamp, from 4 up to 9.
  - From midnight, two Scamps can come out for one button now and then.
- **6 AM is dawn.** What happens there is question 3 below.

Later hours may bring rats (a Gnawer needs two bonks) and Paper Pilots. Not in the first version.

## Ready for a score server

- The simulation runs in fixed steps of 1/60 s and changes only through the driver's input for that step (gas, steering, a point to drive to, call the Top).
- Everything random (button kind and place, mouse hole, Top timing) comes from one seeded generator kept inside the run state.
- With the same seed and the same inputs, two computers play exactly the same run. A later Rust server can replay a run to check a score.
- A **daily seed** (everyone gets the same buttons that day) is a small step from there. Not in the first version.

## Saves

Same layer as the other games (`docs/saves.md`).

| Key | What | Written when |
| --- | --- | --- |
| `toyhouse:button-run:best` | best score, hour reached and buttons | run end |
| `toyhouse:button-run:run` | the run in progress | every 2 s, on pause, on leave, tab hidden |

A resumed run opens paused, so nobody is caught the moment the page loads.

## Stack and layout

Same choices as Hallway Siege: Canvas2D, a pure headless simulation with seeded tests, run state kept non-reactive, no backend.

- The floor is baked once into one image. A frame is that image plus at most a dozen sprites, so it stays light on old phones.
- The Pullback Racer gets a new voxel model in `app/lore/house.ts`. The Scamp and the Humming Top are the models the other two games already use. The car is baked in 24 facings so steering looks smooth.

| Path | What lives there |
| --- | --- |
| `app/games/button-run/rules.ts` | Ids and numbers: car, Scamps, buttons, Top, hours, board |
| `app/games/button-run/simulation.ts` | The run: `createRun`, `step`. No DOM |
| `app/games/button-run/theme.ts` | Names and text. Swap the look here |
| `app/games/button-run/renderer.ts` | Canvas renderer: floor baked once, sprites, effects |
| `app/games/button-run/saves.ts` | Best score and the run in progress |
| `app/lore/house.ts` | The Pullback Racer joins the toys |
| `app/composables/useButtonRun.ts` | Frame loop, input, sounds, the numbers the UI shows |
| `app/pages/button-run.vue` | Start screen, run and end screen |
| `tests/button-run.test.ts` | Seeded tests: replay, bonks, the Top, the hours |

## Questions for Hiren

1. **Controls.** Drive like a car on the keyboard (gas and steering, as the original) plus finger-follow on touch? Or the car follows the pointer everywhere?
2. **Getting caught.** One catch ends the run (as the original), or three lives?
3. **Dawn.** Endless, with the hours only as the ramp (as the original)? Or the night ends at 6 AM with a win and a dawn bonus?
4. **Bonk points.** Only buttons score (as the original), or bonks score too?
