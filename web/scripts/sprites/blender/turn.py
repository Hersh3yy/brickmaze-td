"""
Builds house toys in Blender and renders each from the game's 3/4 camera facing every
direction. Run from web/:

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/sprites/blender/turn.py -- all
  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/sprites/blender/turn.py -- clockworkCorporal 16

The models are in toys/, traced off the sprites in app/lore/art.ts with the kit in kit.py.
Renders go to scripts/sprites/raw/turns/<id>/<dir>.png (gitignored), transparent, with a
meta.json that names the tones used. `node scripts/sprites/turn.mjs <id>` then snaps them to
the house pixel grid.

Every toy is rendered with one camera, so they share a scale and a ground point. A toy may
be asked for at another size, as `bigRex@212` (the frame in pixels, a multiple of CELL): the
same view with more or fewer art pixels, which is how game-turns.mjs matches the sizes a game
draws. `--out <folder>` writes somewhere other than raw/turns, and `--only 0,4` renders just
those directions. `--walk` renders the four steps of the walk (Kit.pose), every direction of
one step before the next; a toy that has no legs to move is rendered once as usual.
Direction 0 faces right on screen, then clockwise, like the sprite atlas.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from kit import Kit, tones_of  # noqa: E402
from toys import TOYS  # noqa: E402

RAW = os.path.join(HERE, '..', 'raw', 'turns')

# 4 render pixels become one art pixel (turn.mjs), at 11.64 pixels a design unit: the
# rifleman is about 56 art pixels tall. The frame is wide enough for the longest rat.
CELL = 4
SIZE = 384
ORTHO = 33.0
ELEVATION = 30.0
LOOK_AT = (0.0, 0.0, 8.5)


def scene(size=SIZE):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = size
    sc.render.resolution_y = size
    sc.render.film_transparent = True
    # No anti-aliasing: every pixel is one house tone, which the grid snap then votes on.
    sc.render.filter_size = 0.01
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    # The two thicknesses multiply: this is the line width in render pixels.
    sc.render.line_thickness = 2.8
    world = bpy.data.worlds.new('dark')
    sc.world = world
    world.color = (0, 0, 0)

    layer = sc.view_layers[0]
    lineset = layer.freestyle_settings.linesets[0] if layer.freestyle_settings.linesets else layer.freestyle_settings.linesets.new('ink')
    lineset.select_by_visibility = True
    lineset.select_silhouette = True
    lineset.select_border = True
    # Hard corners (boxes, rims) get an ink line; rounded solids do not reach this angle.
    lineset.select_crease = True
    layer.freestyle_settings.crease_angle = math.radians(128)
    lineset.select_material_boundary = False
    if lineset.linestyle is None:
        lineset.linestyle = bpy.data.linestyles.new('ink')
    lineset.linestyle.color = (0.0063, 0.0070, 0.0144)
    lineset.linestyle.thickness = 1.0
    # Parts in `plain` (eyes, dots, rivets) get no line, which would swallow them.
    plain = bpy.data.collections.new('plain')
    sc.collection.children.link(plain)
    lineset.select_by_collection = True
    lineset.collection = plain
    lineset.collection_negation = 'EXCLUSIVE'

    # Light from the upper left of the screen, a little towards the viewer (voxel.ts LIGHT_X, LIGHT_Y).
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 3.35
    sun = bpy.data.objects.new('sun', sun_data)
    sc.collection.objects.link(sun)
    towards_light = Vector((-0.6, -0.8, 1.1)).normalized()
    sun.rotation_euler = (-towards_light).to_track_quat('-Z', 'Y').to_euler()

    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = ORTHO
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    target = Vector(LOOK_AT)
    e = math.radians(ELEVATION)
    cam.location = target + Vector((0, -math.cos(e), math.sin(e))) * 60
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    return sc, plain


def render(toy, dirs=None, size=SIZE, root_dir=RAW, only=None, walk=False):
    build, default_dirs, *rolls = TOYS[toy]
    dirs = default_dirs if rolls else dirs or default_dirs
    sc, plain = scene(size)
    root = bpy.data.objects.new(toy, None)
    screen = bpy.data.objects.new('screen', None)
    sc.collection.objects.link(root)
    sc.collection.objects.link(screen)
    kit = Kit(sc.collection, plain, root, screen)
    build(kit)
    out = os.path.join(root_dir, toy)
    os.makedirs(out, exist_ok=True)
    for name in os.listdir(out):
        if name.endswith('.png') and name[:-4].isdigit():
            os.remove(os.path.join(out, name))
    steps = 4 if walk and kit.walks else 1
    # One art pixel on the screen, as a height in the scene.
    pixel = ORTHO * CELL / size / math.cos(math.radians(ELEVATION))
    for step, d in [(s, d) for s in range(steps) for d in only or range(dirs)]:
        tilt, lift = kit.pose(step, pixel) if steps > 1 else (0, 0)
        if rolls:
            # Rolling to the right about its middle, which sits a radius above the floor.
            root.location = (0, 0, rolls[0])
            root.rotation_euler = (0, math.pi * d / dirs, 0)
        else:
            # Clockwise on screen: direction 1 turns the face towards the viewer (down the screen).
            root.location = (0, 0, lift)
            root.rotation_euler = (tilt, 0, -2 * math.pi * d / dirs)
        sc.render.filepath = os.path.join(out, f'{step * dirs + d:02d}.png')
        bpy.ops.render.render(write_still=True)
    # The ground point in art pixels, for when the game draws these.
    ground_row = (size / 2 + LOOK_AT[2] * math.cos(math.radians(ELEVATION)) * size / ORTHO) / CELL
    meta = {'dirs': dirs, 'steps': steps, 'cell': CELL, 'ground': [size / CELL / 2, round(ground_row, 1)], 'tones': {k: tones_of(k) for k in kit.mats}}
    with open(os.path.join(out, 'meta.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print(f'rendered {toy}: {dirs} directions, {steps} steps')


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = RAW
    if '--out' in args:
        at = args.index('--out')
        out = os.path.abspath(args[at + 1])
        del args[at : at + 2]
    only = None
    if '--only' in args:
        at = args.index('--only')
        only = [int(d) for d in args[at + 1].split(',')]
        del args[at : at + 2]
    walk = '--walk' in args
    if walk:
        args.remove('--walk')
    dirs = int(args.pop()) if args and args[-1].isdigit() else None
    wanted = [a.partition('@') for a in (list(TOYS) if not args or args == ['all'] else args)]
    names = [n for n, _, _ in wanted]
    unknown = [n for n in names if n not in TOYS]
    if unknown:
        sys.exit(f'unknown toys {unknown}; known: {list(TOYS)}')
    for name, _, size in wanted:
        render(name, dirs, int(size or SIZE), out, only, walk)


main()
