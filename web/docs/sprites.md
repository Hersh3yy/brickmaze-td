# Generated sprites

The toys and mice in BrickMaze TD (Lights Out), Hallway Siege and Ball Dash are drawn from generated art, not from their voxel models. The art lives as plain pixel grids in `app/lore/art.ts`, so a change shows up as text in a diff and the colours cannot drift.

## How it is made

`scripts/sprites/cast.mjs` holds one prompt per character plus a shared style block: crisp pixel art, a 1-pixel `#1A1420` ink outline, side view facing right, flat magenta background, original designs only. `scripts/sprites/make.mjs` does the rest.

    GEMINI_API_KEY=... node scripts/sprites/make.mjs gen            # all characters without raw art
    GEMINI_API_KEY=... node scripts/sprites/make.mjs gen scamp --force
    node scripts/sprites/make.mjs lock                             # raw images to app/lore/art.ts

`gen` asks `gemini-3.1-flash-image` (Nano Banana 2) for a 1024x1024 image per character, about 0.07 USD each, and saves it in `scripts/sprites/raw/` (gitignored). `lock` removes the background, crops, snaps the image to a grid 64 art pixels on its longest side with at most 14 colours, turns near-black into the house ink and gives the silhouette a clean ink edge. It also writes `raw/preview.png`, a contact sheet to check by eye.

## How the games draw it

`game/worlds/art.ts` bakes a grid at the height the character's voxel model would have (90% of it), shrinking it with a most-common-colour vote and re-inking the edge. Big sizes use whole-pixel blocks so the art stays crisp. The art faces right, is mirrored to face left, and lifts one art pixel for its second walk frame.

- BrickMaze TD: `sprites.art` in the Lights Out World maps towers, creeps and heroes to art. `spriteAtlas` uses it in place of the voxel bake and keeps the model's size and muzzle. Elite towers get the gold trim.
- Hallway Siege: draws the eight rendered facings in `games/siege/turns.ts` (below); the art is still used for its menu and button icons.
- Ball Dash: mice, rats, traps and pilots use the same art, fitted inside the box their old pixel grid filled so it matches the hit box. The hero is two pieces, `ballRider` on top of `basketball`, so the ball can turn a quarter at a time under him; `ballCorporal` is the one-piece version for icons.

The voxel models stay as the fallback: drop an `art` entry and that character is 3D again.

## Every facing from a 3D model

The Lights Out toys and the Hallway Siege characters also exist as Blender models, to see whether rendering beats drawing one side view per character. Hallway Siege draws its units and towers from these renders; BrickMaze TD and Ball Dash still use the flat art. Each model in `scripts/sprites/blender/toys/` is traced off its sprite (`Art` in `kit.py` turns a grid cell into a point) and uses the house tones read from `lightsOutVoxels.ts`; the five Siege-only characters (`toys/siege.py`) use tones picked off their sprites (`ART_TONES` in `kit.py`), in the toys' blue. Every toy is rendered with one camera, 16 directions for Lights Out towers and 8 for everything that walks, direction 0 facing right and then clockwise, like the atlas. Blender runs offline, costs nothing and takes a couple of minutes for the whole cast; only flat pixel grids would ship.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/sprites/blender/turn.py -- all   # or one id
    node scripts/sprites/turn.mjs all              # renders to house pixel grids and a sheet per toy
    node scripts/sprites/turns-sheet.mjs out.png   # every toy beside its sprite, full and game size (add `siege` for that game's cast)

Output goes to `scripts/sprites/raw/turns/<id>/` (gitignored): `NN.png` renders, `grids.json` and `sheet.png`. The grids have no walk frames, no Elite trim and no element colour. The ids are the art ids, so the boss is `cellarKing`.


### Into Hallway Siege

    node scripts/sprites/siege-turns.mjs

This renders Siege's twelve characters again, each at the frame size that makes its right-facing sprite as many pixel rows tall as its art is once the game has shrunk it, and writes `app/games/siege/turns.ts` (checked by `tests/turns.test.ts`). Run it after changing a model. A walking unit still bobs one pixel; there are no leg poses yet.
