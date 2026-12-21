"""
Builds a house toy in Blender from the same solids as its voxel model, and renders it from the
game's 3/4 camera facing every direction. Run from web/, in the background:

  /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/sprites/blender/turn.py -- clockworkCorporal 16

Renders go to scripts/sprites/raw/turns/<id>/<dir>.png (gitignored), transparent, 256 x 256.
`node scripts/sprites/turn.mjs <id>` then snaps them to the house pixel grid.

Design units as in game/worlds/voxel.ts: x is the way the toy faces, y its width, z up,
the toy centred on (8, 8). Direction 0 faces right on screen, then clockwise, like the atlas.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, '..', 'raw', 'turns')

# The house tones from lightsOutVoxels.ts: top, lit side, side across, side away.
TONES = {
    'G': ['#C2DB7E', '#8FAE4C', '#5E7A30', '#41561F'],
    'H': ['#8AA64C', '#647F34', '#43581F', '#2E3D14'],
    'B': ['#A9C468', '#78963F', '#506A28', '#384B1B'],
    'K': ['#FFF0A8', '#E2B93A', '#A57D18', '#6E520C'],
}

SIZE = 256
ORTHO = 22.0
ELEVATION = 30.0
LOOK_AT = (0.0, 0.0, 8.5)


def rgb(hexcode):
    v = int(hexcode[1:], 16)
    # Blender's colour ramp works in linear light; the house tones are sRGB.
    return tuple(((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4) for c in (v >> 16, (v >> 8) & 255, v & 255))


def toon(name):
    """Diffuse light turned into the material's four house tones, darkest away from the light."""
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    nodes = tree.nodes
    nodes.clear()
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
    to_rgb = nodes.new('ShaderNodeShaderToRGB')
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    away, across, lit, top = (rgb(h) for h in reversed(TONES[name]))
    stops = [(0.0, away), (0.18, across), (0.42, lit), (0.78, top)]
    elements = ramp.color_ramp.elements
    while len(elements) < len(stops):
        elements.new(0.5)
    for element, (pos, colour) in zip(elements, stops):
        element.position = pos
        element.color = (*colour, 1)
    emission = nodes.new('ShaderNodeEmission')
    out = nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(diffuse.outputs[0], to_rgb.inputs[0])
    tree.links.new(to_rgb.outputs['Color'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], emission.inputs['Color'])
    tree.links.new(emission.outputs[0], out.inputs['Surface'])
    return mat


class Sculptor:
    """The VoxelSculptor calls, made as smooth solids instead of voxels."""

    def __init__(self, root):
        self.root = root
        self.mats = {}

    def mat(self, key):
        if key not in self.mats:
            self.mats[key] = toon(key)
        return self.mats[key]

    def _place(self, obj, key):
        obj.data.materials.append(self.mat(key))
        obj.parent = self.root
        for poly in obj.data.polygons:
            poly.use_smooth = True

    def box(self, x0, y0, z0, x1, y1, z1, key):
        # s.box grows the far corner by one unit.
        bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1 + 1) / 2 - 8, (y0 + y1 + 1) / 2 - 8, (z0 + z1 + 1) / 2))
        obj = bpy.context.object
        obj.scale = (x1 + 1 - x0, y1 + 1 - y0, z1 + 1 - z0)
        self._place(obj, key)
        for poly in obj.data.polygons:
            poly.use_smooth = False

    def cyl(self, cx, cy, z0, z1, r, key):
        # s.cyl grows the top by one unit.
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=z1 + 1 - z0, location=(cx - 8, cy - 8, (z0 + z1 + 1) / 2))
        self._place(bpy.context.object, key)

    def ell(self, cx, cy, cz, rx, ry, rz, key):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(cx - 8, cy - 8, cz))
        obj = bpy.context.object
        obj.scale = (rx, ry, rz)
        self._place(obj, key)

    def rod(self, x0, y0, z0, x1, y1, z1, r, key):
        a = Vector((x0 - 8, y0 - 8, z0))
        b = Vector((x1 - 8, y1 - 8, z1))
        axis = b - a
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=max(axis.length, 0.01), location=(a + b) / 2)
        obj = bpy.context.object
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = axis.to_track_quat('Z', 'Y')
        self._place(obj, key)
        for end in (a, b):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=r, location=end)
            self._place(bpy.context.object, key)


# ---------------------------------------------------------------------------------------------
# The army men, copied from lightsOutVoxels.ts (base, head, standingBody, rifleman).


def base(s):
    s.cyl(8, 8, 0, 0.8, 5.6, 'B')
    s.cyl(8, 8, 0, 1.2, 5, 'B')


def head(s, x, z):
    s.ell(x + 0.2, 8, z + 1.7, 1.6, 1.5, 1.7, 'G')
    s.ell(x, 8, z + 3.3, 2.5, 2.6, 1.6, 'G')
    s.cyl(x, 8, z + 2.5, z + 2.6, 3.1, 'H')


def standing_body(s, x):
    s.rod(x, 6.2, 2, x, 6.4, 7.5, 1.25, 'G')
    s.rod(x, 9.8, 2, x + 0.3, 9.6, 7.5, 1.25, 'G')
    s.ell(x + 0.8, 6.2, 2.2, 1.8, 1.1, 0.8, 'H')
    s.ell(x + 1.1, 9.8, 2.2, 1.8, 1.1, 0.8, 'H')
    s.ell(x + 0.1, 8, 10.6, 2.2, 3.4, 3.3, 'G')
    s.box(x - 1.9, 4.8, 8, x + 1.9, 11, 8.4, 'H')
    return 12.4


def clockwork_corporal(s):
    base(s)
    sh = standing_body(s, 7.5)
    head(s, 7.7, 13)
    s.rod(7.8, 4.6, sh, 10.2, 5.6, 10.4, 0.95, 'G')
    s.rod(7.8, 11.4, sh, 10.4, 9.4, 10.8, 0.95, 'G')
    s.rod(5.8, 8, 10.4, 15.5, 8, 11.2, 0.7, 'H')
    s.rod(5.2, 8, 9.8, 7.2, 8, 10.4, 1, 'H')
    s.rod(12.6, 8, 11.2, 12.8, 8, 12.4, 0.45, 'H')
    s.rod(3.4, 8, 10.8, 4.8, 8, 11, 0.6, 'K')
    s.ell(2.4, 8, 11.6, 0.6, 1.7, 1.1, 'K')
    # The ammo band takes the element colour in the game; here it stays the rifle's green.
    s.rod(13.6, 8, 11.1, 14.4, 8, 11.2, 0.8, 'H')


TOYS = {'clockworkCorporal': clockwork_corporal}


# ---------------------------------------------------------------------------------------------


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = SIZE
    sc.render.resolution_y = SIZE
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 2.0
    world = bpy.data.worlds.new('dark')
    sc.world = world
    world.color = (0, 0, 0)

    layer = sc.view_layers[0]
    lineset = layer.freestyle_settings.linesets[0] if layer.freestyle_settings.linesets else layer.freestyle_settings.linesets.new('ink')
    lineset.select_by_visibility = True
    lineset.select_silhouette = True
    lineset.select_border = True
    lineset.select_crease = True
    if lineset.linestyle is None:
        lineset.linestyle = bpy.data.linestyles.new('ink')
    lineset.linestyle.color = (0.0063, 0.0070, 0.0144)
    lineset.linestyle.thickness = 2.0

    # Light from the upper left of the screen, a little towards the viewer (voxel.ts LIGHT_X, LIGHT_Y).
    sun_data = bpy.data.lights.new('sun', 'SUN')
    sun_data.energy = 3.0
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
    return sc


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    toy = args[0] if args else 'clockworkCorporal'
    dirs = int(args[1]) if len(args) > 1 else 16
    sc = scene()
    root = bpy.data.objects.new(toy, None)
    sc.collection.objects.link(root)
    TOYS[toy](Sculptor(root))
    out = os.path.join(RAW, toy)
    os.makedirs(out, exist_ok=True)
    for d in range(dirs):
        # Clockwise on screen: direction 1 turns the face towards the viewer (down the screen).
        root.rotation_euler = (0, 0, -2 * math.pi * d / dirs)
        sc.render.filepath = os.path.join(out, f'{d:02d}.png')
        bpy.ops.render.render(write_still=True)
        print(f'rendered {toy} {d}')


main()
