# Generated sprites

The toys and mice in BrickMaze TD (Lights Out), Hallway Siege and Ball Dash started as voxel models, then got generated art, and are now Blender models traced off that art. The art lives as plain pixel grids in `app/lore/art.ts`, so a change shows up as text in a diff and the colours cannot drift.

## How it is made

`scripts/sprites/cast.mjs` holds one prompt per character plus a shared style block: crisp pixel art, a 1-pixel `#1A1420` ink outline, side view facing right, flat magenta background, original designs only. `scripts/sprites/make.mjs` does the rest.

    GEMINI_API_KEY=... node scripts/sprites/make.mjs gen            # all characters without raw art
    GEMINI_API_KEY=... node scripts/sprites/make.mjs gen scamp --force
    node scripts/sprites/make.mjs lock                             # raw images to app/lore/art.ts

`gen` asks `gemini-3.1-flash-image` (Nano Banana 2) for a 1024x1024 image per character, about 0.07 USD each, and saves it in `scripts/sprites/raw/` (gitignored). `lock` removes the background, crops, snaps the image to a grid 64 art pixels on its longest side with at most 14 colours, turns near-black into the house ink and gives the silhouette a clean ink edge. It also writes `raw/preview.png`, a contact sheet to check by eye.

## How the games draw it

Every toy and mouse on the board is a render of its Blender model (below). The flat art is what those models are traced from, and the fallback: a character without a render is drawn from its art, and one without art from its voxel model.

`game/worlds/turns.ts` holds the shape of a render (`TurnArt`) and bakes a facing to a canvas. A walker has four steps: one leg forward, passing, the other leg forward, passing. The truck has no legs, so it bobs.

- BrickMaze TD: `sprites.turns` in the Lights Out World maps towers (16 directions), creeps and heroes (8) to `game/worlds/lightsOutTurns.ts`. An Elite tower is its own, larger render with the gold trim. The voxel model still gives the muzzle.
- Hallway Siege: `games/siege/turns.ts`, eight directions.
- Ball Dash: `games/dash/turns.ts`. Mice, rats, traps and pilots face right and left and fit the box their old pixel grid filled, so they match the hit box. The hero is two renders, the rider on top of the ball, and the ball really rolls: its eight frames are half a turn, after which the seams repeat.
- Button Run: `games/button-run/turns.ts`, the car in 24 directions, the mouse in 16 and the top in 8. The Pullback Racer (`toys/cars.py`) has no sprite; it follows its voxel model.
- Menus and home page: `modelIconUrl` uses the same renders.

## From Blender model to game

Each model in `scripts/sprites/blender/toys/` is traced off its sprite (`Art` in `kit.py` turns a grid cell into a point) and uses the house tones read from `lightsOutVoxels.ts`, or tones picked off the sprite (`ART_TONES` in `kit.py`) where the voxel file has none. One camera renders them all, direction 0 facing right and then clockwise. Blender runs offline and costs nothing; only the flat pixel grids ship.

    node scripts/sprites/game-turns.mjs brickmaze   # or siege, dash, button-run: run it after changing a model

This renders one game's cast at the frame size that makes each right-facing sprite as many pixel rows tall as the game drew its art, and writes that game's file (checked by `tests/turns.test.ts`). It takes a minute or two.

A model walks when it marks its moving parts (`kit.py`): `with k.leg(hip, turn=(from, to))` round the parts of a leg, `k.sway` round a tail or scarf, and `k.rock` for a toy cast onto its base, like the Corporal. `Kit.pose` turns those into the four steps, and `turn.py --walk` renders them. The Scurrier gallops, and the Paper Pilot flies with only his scarf and tail moving.

To look at a model while working on it:

    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/sprites/blender/turn.py -- scamp   # one id, or all
    node scripts/sprites/turn.mjs scamp            # renders to house pixel grids and a sheet per toy
    node scripts/sprites/turns-sheet.mjs out.png   # every toy beside its sprite, full and game size (add `siege` for that game's cast)

Output goes to `scripts/sprites/raw/turns/<id>/` (gitignored): `NN.png` renders, `grids.json` and `sheet.png`. The ids are the art ids, so the boss is `cellarKing`.
