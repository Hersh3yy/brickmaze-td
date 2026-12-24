# Ball Dash: design note

Working title: **Ball Dash** (it started as Marble Dash; Hiren said on 11 Dec that the name can be anything for now). Other ideas: *Lights Out Run*, *The Long Hallway*, *Skirting Board Sprint*.

**11 Dec 2026, hero change:** Hiren asked for a toy soldier on top of a basketball instead of a glass marble. The hero is now the **Ball Corporal**, a Clockwork Corporal (the house's green army man) standing on a toy basketball. The rider has his own hit box on top of the ball, so he is part of what can crash. To keep the course as fair as before, the gaps grew by his height: Paper Pilot lanes moved up, the table gap and the chair and radiator gaps are 8 to 16 px bigger. The 2,000 m autopilot still gets through every seed. Below, "the marble" means the ball with its rider.

**Status (11 Dec 2026):** the game is live at some-td.netlify.app/dash. Run `npm run dev -- --port 3220` in `web/` and open `/dash`.

## What was borrowed

Only two mechanics. Every name, character, picture, sound, number and course is our own.

- **From rolling-ball games:** a round thing rolls along and gathers speed, and the fun is choosing when to bump into things and when to get out of the way.
- **From the tap-to-flap genre:** one press gives an upward kick against gravity, and you thread gaps.

No names, characters, art, sounds or levels come from any other game. The hero is a new toy, the mice and rats are the house's own (from Lights Out and Hallway Siege), and the course is laid out by our own seeded generator.

## The world

The same house, the same night. The lights are out, and the **Ball Corporal** rides his basketball down the long hallway: past the doors, under the moonlit window, past the picture of a hill and the clock that says it is very late. The Wainscot Clan is out on the floor.

## Controls

One input. Tap, click or press Space (or the up arrow) to hop. Holding the key does not hop again. P or Esc pauses, and hiding the tab pauses too.

## The two halves

**Roll and bump.** On the floor Glassie builds up roll, on top of the hallway's pace. Once the roll is high enough the marble glows warm and trails speed streaks. Rolling into a **Scamp** like that bowls it over for points. Touch a Scamp any other way (too slow, or from the air) and Glassie bounces off it, loses all its roll and breaks the combo. So the choice at every Scamp is: stay down and bowl it, or hop over it. One hop from full roll leaves just enough to bowl; two close together do not, and it takes a second on the floor to build back up. A run with no presses at all ends between 40 and 350 m.

**Hop and thread.** A hop sets the upward speed (it does not add up), so tapping again in the air is a flap. **Gnawers** (rats) and **Sprung Traps** end the run, so you hop them. **Paper Pilots** fly in three lanes: the low one is just above a rolling marble, so you stay down and let it pass over. Furniture leaves one gap each:

| Gate | Above | Below | Where the gap is |
| --- | --- | --- | --- |
| Kitchen table | a tablecloth hanging from the table edge | nothing | on the floor: stay down and roll under |
| Hall chair | the seat, its legs and a cardigan hung over it | a stack of books | in the middle |
| Radiator | the curtain and the windowsill | the radiator | up high |

Touching any furniture ends the run.

## Speed and score

- **The pace** rises from 14 m/s to 32 m/s over the first 1,200 m. Roll adds up to 6 m/s more while on the floor and fades in the air.
- **Score** is one point per metre plus the bowling points. A Scamp is worth 10 points times the combo, up to x5. The combo stays open for 3 seconds after each bowl.
- **The best run** is saved per player name, with the name from the home page (`toyhouse:dash:best`, see `saves.md`).
- **The end card** says what stopped Glassie, the score, the best and a line about how far it got, with Roll again (or Space).

## Fairness

The simulation is pure and deterministic. The course comes from a seeded generator whose state lives inside the run, so the same seed and the same presses always play the same run.

The course is laid out one beat at a time (a line of up to three Scamps, a rat, a trap, a pilot or a gate). Spacing keeps it playable:

- every beat is followed by clear floor, measured for top speed: 150 to 250 px plus a random extra that shrinks from 260 to 80 px as the course gets harder;
- something that walks towards the marble is placed further out by as far as it can walk, so it never eats into that spacing;
- a gate after a gate gets extra room for the climb or drop between the two gaps;
- gates come in after 60 m and Paper Pilots after 150 m. The gaps shrink from 120 to 100 px by 1,500 m (the ball is 20 px across and the rider adds 20 px on top, a hop rises about 50 px).

`tests/dash.test.ts` holds an autopilot that never misses: it tries "hop" and "no hop" every 3 ticks and backs up when a choice ends the run. It plays 2,000 m at top speed on six seeds and 800 m at the normal pace on three more. While tuning, 60 seeds were checked for 3,000 m at top speed and 1,500 m at the normal pace, and all of them got through.

## Numbers

All in `app/games/dash/rules.ts`. The board is 480 by 270 board pixels, 10 px is a metre, and the simulation steps at 60 Hz.

| What | Value |
| --- | --- |
| Gravity | 1,100 px/s² |
| Hop | sets upward speed to 330 px/s (about 50 px high) |
| Pace | 140 to 320 px/s over 1,200 m |
| Roll | up to 60 px/s, +36 a second on the floor, −40 a second in the air |
| Bowl needs | 36 roll |
| Bounce | 220 px/s up, roll to 0 |
| Scamp, Gnawer, Pilot speed | 20, 30, 60 px/s once the marble is within 300 px |

## Stack and layout

The same choices as the other toy games: Nuxt 4, client only, Canvas2D, a pure headless simulation with seeded tests, and the run state kept non-reactive.

| Path | What lives there |
| --- | --- |
| `app/games/dash/rules.ts` | Ids and numbers: physics, speed, score, hit boxes, gates, course spacing |
| `app/games/dash/simulation.ts` | The run: `createRun`, `press`, `step`. No DOM |
| `app/games/dash/course.ts` | Lays out the hallway ahead of the marble from the run's seed |
| `app/games/dash/theme.ts` | Names, the cast and every line of text |
| `app/games/dash/renderer.ts` | Side-view canvas renderer: baked wall and floor, pixel sprites, furniture, effects |
| `app/games/dash/saves.ts` | Best run per player |
| `app/lore/house.ts` | The Ball Corporal joins the toys there: four roll frames, the seams turning a quarter each frame and the rider stepping in place |
| `app/composables/useDashRun.ts` | Frame loop, input, sounds, Umami events, the numbers the UI shows |
| `app/pages/dash.vue` | Start screen, the run and the end card |
| `tests/dash.test.ts` | Hop, gravity, bowling, crashes, gates, replay, the 2,000 m autopilot, best scores |

## Open questions for Hiren

- The name ("whatever for now").
- Is the rider readable at this size, or should the sprite be bigger? A second session is looking at AI-made sprites for the whole house.
- Is 1,200 m the right ramp? At top speed something comes up about every 0.7 s.
- Should a bounce off a Scamp cost more than the roll and the combo?
- The chair gate has books under it, because a toy-scale chair leg would block the whole floor. Is that readable?

## Later

- an online high-score table once the scores server exists
- a ghost of your best run rolling alongside
- a self-playing run behind the start screen, using the test's autopilot
- other rides to unlock with distance (a toy car, a skateboard)
- the Cellar King as a rare big obstacle you can only hop with a full flap
