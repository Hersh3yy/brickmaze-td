"""
The modelling kit for the Blender toys: smooth solids in the house toon tones.

Design units as in game/worlds/voxel.ts (the rifleman stands about 20 tall). A toy faces +x,
its left is +y (the camera sees its right side when it faces right), z is up and the ground
point is the origin.

`Art` turns a cell of the toy's sprite grid (app/lore/art.ts) into a point, so a model is
traced off its sprite: the same silhouette and proportions, then given width.
"""

import math
import os
import re
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
VOXELS = os.path.join(HERE, '..', '..', '..', 'app', 'game', 'worlds', 'lightsOutVoxels.ts')

# Where each colour ramp step starts, darkest first (away, across, lit, top).
# Most faces take the lit or across tone; the pale top tone is kept for highlights.
STOPS = (0.0, 0.14, 0.5, 0.92)
# Fur, cloth and tin keep their pale tone for a small glint: the sprites are mid-toned.
MATT = {'M', 'D', 'U', 'S', 'Q', 'A', 'F', 'V', 'T', 'rex', 'rexb', 'blue', 'tin', 'brown', 'brownL', 'rat'}
# Tones for the characters the voxel file does not colour well, picked off their sprites.
ART_TONES = {
    'rex': ['#9DCC7A', '#588F41', '#3A612B', '#2D561D'],
    'rexb': ['#B6D59E', '#A1CF79', '#588F41', '#3A612B'],
    'spot': ['#4E92B8', '#306B8E', '#28597A', '#1F4560'],
    'tin': ['#E1E8F0', '#B5C1CE', '#8496AC', '#6A8BA7'],
    'blue': ['#A5C7DA', '#51A6DE', '#3A7FB0', '#2F6288'],
    'brass': ['#E1CD7A', '#B87B42', '#8A5A30', '#574F57'],
    'gun': ['#A3B0BF', '#6F7594', '#574F57', '#33303A'],
    'brown': ['#BC875F', '#986643', '#73472F', '#57331F'],
    'brownL': ['#D29C74', '#BC875F', '#986643', '#73472F'],
    'pink': ['#F4BCC2', '#F8A8B0', '#CA7C6F', '#80524B'],
    'rat': ['#9E9AA0', '#746C73', '#57505A', '#423E45'],
    'wood': ['#F5C77D', '#DAA566', '#A6713E', '#7A4F28'],
    'steel': ['#B5BFC8', '#92A0AC', '#5F717E', '#47515D'],
    'hide': ['#F5A260', '#E6722C', '#C25A1C', '#A64B16'],
    'seam': ['#2A1A20', '#2A1A20', '#2A1A20', '#2A1A20'],
    'cheese': ['#F5C77D', '#DFA855', '#C98A3A', '#986330'],
}


def voxel_tones():
    """The house tones (top, lit side, side across, side away) from lightsOutVoxels.ts."""
    with open(VOXELS) as f:
        src = f.read()
    block = src[src.index('const MATERIALS') :]
    block = block[: block.index('};')]
    return {k: re.findall(r'#[0-9A-Fa-f]{6}', v) for k, v in re.findall(r'^\s+(\w): \[([^\]]*)\]', block, re.M)}


TONES = {**voxel_tones(), **ART_TONES}


def tones_of(key):
    """A material key is a house material, or `I:2` for that material two steps darker."""
    name, _, shift = key.partition(':')
    n = int(shift or 0)
    return [TONES[name][max(0, min(3, i + n))] for i in range(4)]


def linear(hexcode):
    # Blender's colour ramp works in linear light; the house tones are sRGB.
    v = int(hexcode[1:], 16)
    return tuple(((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4) for c in (v >> 16, (v >> 8) & 255, v & 255))


def toon(key):
    """Diffuse light turned into the material's four house tones, darkest away from the light."""
    mat = bpy.data.materials.new(key)
    tree = mat.node_tree
    nodes = tree.nodes
    nodes.clear()
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
    to_rgb = nodes.new('ShaderNodeShaderToRGB')
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    colours = [linear(h) for h in reversed(tones_of(key))]
    elements = ramp.color_ramp.elements
    while len(elements) < 4:
        elements.new(0.5)
    stops = (*STOPS[:3], 1.02) if key.partition(':')[0] in MATT else STOPS
    for element, pos, colour in zip(elements, stops, colours):
        element.position = pos
        element.color = (*colour, 1)
    emission = nodes.new('ShaderNodeEmission')
    out = nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(diffuse.outputs[0], to_rgb.inputs[0])
    tree.links.new(to_rgb.outputs['Color'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], emission.inputs['Color'])
    tree.links.new(emission.outputs[0], out.inputs['Surface'])
    return mat


class Art:
    """
    Sprite grid cells to design units: `k` units per art pixel, column `cx` over the ground
    point, row `ground` on the floor. Heights are stretched to make up for the camera
    looking down, so a side view keeps the sprite's proportions.
    """

    def __init__(self, k, cx, ground, lift=1.1):
        self.k = k
        self.cx = cx
        self.ground = ground
        self.lift = lift

    def __call__(self, col, row, y=0.0):
        return Vector(((col - self.cx) * self.k, y, (self.ground - row) * self.k * self.lift))

    def r(self, cells):
        return cells * self.k


def _catmull(points, radii, steps):
    """A smooth path through the points, with the radius carried along."""
    if len(points) == 2:
        return [(points[0].lerp(points[1], i / steps), radii[0] + (radii[1] - radii[0]) * i / steps) for i in range(steps + 1)]
    out = []
    n = len(points)
    for s in range(n - 1):
        p0 = points[max(s - 1, 0)]
        p1 = points[s]
        p2 = points[s + 1]
        p3 = points[min(s + 2, n - 1)]
        for i in range(steps):
            t = i / steps
            p = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            out.append((p, radii[s] + (radii[s + 1] - radii[s]) * t))
    out.append((points[-1], radii[-1]))
    return out


def _ball_bm(center, radii, direction=None, segments=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=segments // 2 + 2, radius=1)
    if not isinstance(radii, (tuple, list)):
        radii = (radii, radii, radii)
    m = Matrix.Diagonal((*radii, 1))
    if direction is not None:
        # Turn the ball's x radius to lie along `direction`.
        m = Vector(direction).normalized().to_track_quat('X', 'Z').to_matrix().to_4x4() @ m
    bm.transform(Matrix.Translation(Vector(center)) @ m)
    return bm


def _tube_bm(points, radii, segments=14, steps=8, flat=None):
    """
    A round (or, with `flat` = (across, thick), an oval) tube along a smooth path, with
    rounded ends. `radii` is one number or one per point.
    """
    points = [Vector(p) for p in points]
    if not isinstance(radii, (tuple, list)):
        radii = [radii] * len(points)
    path = _catmull(points, list(radii), steps)
    tangents = []
    for i in range(len(path)):
        a = path[max(i - 1, 0)][0]
        b = path[min(i + 1, len(path) - 1)][0]
        t = b - a
        tangents.append(t.normalized() if t.length > 1e-6 else Vector((0, 0, 1)))
    across, thick = flat or (1.0, 1.0)
    # Parallel transport of the cross-section frame along the path.
    side = tangents[0].orthogonal().normalized()
    if flat:
        side = Vector((0, 1, 0))
    rings = []

    def ring(p, t, s, r):
        s = (s - t * s.dot(t)).normalized()
        u = t.cross(s)
        return [p + (s * math.cos(a) * across + u * math.sin(a) * thick) * r for a in (2 * math.pi * j / segments for j in range(segments))]

    frames = []
    for (p, r), t in zip(path, tangents):
        side = side - t * side.dot(t)
        side = side.normalized() if side.length > 1e-6 else t.orthogonal().normalized()
        frames.append((p, t, side.copy(), r))
    p, t, s, r = frames[0]
    for a in (60, 30):
        rings.append(ring(p - t * r * math.sin(math.radians(a)) * thick, t, s, r * math.cos(math.radians(a))))
    for p, t, s, r in frames:
        rings.append(ring(p, t, s, r))
    p, t, s, r = frames[-1]
    for a in (30, 60):
        rings.append(ring(p + t * r * math.sin(math.radians(a)) * thick, t, s, r * math.cos(math.radians(a))))

    bm = bmesh.new()
    verts = [[bm.verts.new(v) for v in row] for row in rings]
    for a, b in zip(verts, verts[1:]):
        for j in range(segments):
            bm.faces.new((a[j], a[(j + 1) % segments], b[(j + 1) % segments], b[j]))
    first, last = frames[0], frames[-1]
    start = bm.verts.new(first[0] - first[1] * first[3] * thick)
    end = bm.verts.new(last[0] + last[1] * last[3] * thick)
    for j in range(segments):
        bm.faces.new((start, verts[0][(j + 1) % segments], verts[0][j]))
        bm.faces.new((end, verts[-1][j], verts[-1][(j + 1) % segments]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


class Skin:
    """Balls and tubes that melt into one smooth surface (no ink where they join)."""

    def __init__(self):
        self.parts = []

    def ball(self, center, radii, direction=None):
        self.parts.append(_ball_bm(center, radii, direction))

    def tube(self, points, radii, flat=None):
        self.parts.append(_tube_bm(points, radii, flat=flat))


class Kit:
    def __init__(self, collection, plain_collection, root, screen):
        self.collection = collection
        self.plain_collection = plain_collection
        self.root = root
        # Things that stay put on screen while the toy turns (the top's hum lines).
        self.screen = screen
        self.mats = {}
        # Everything but the legs hangs on the body, which rises as the legs pass each other.
        self.body = self._empty('body', root)
        self.parent = self.body
        self.legs = []
        self.sways = []
        # For toys on a base: degrees they rock from side to side, and the base's radius.
        self.rock = None

    def _empty(self, name, parent):
        obj = bpy.data.objects.new(name, None)
        self.collection.objects.link(obj)
        obj.parent = parent
        return obj

    def mat(self, key):
        if key not in self.mats:
            self.mats[key] = toon(key)
        return self.mats[key]

    def _object(self, bm, key, sharp=45, name='part'):
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(self.mat(key))
        for poly in mesh.polygons:
            poly.use_smooth = True
        mesh.set_sharp_from_angle(angle=math.radians(sharp))
        obj = bpy.data.objects.new(name, mesh)
        self.collection.objects.link(obj)
        obj.parent = self.parent
        # Parts are modelled in place, so a joint must not move them by where it sits.
        obj.matrix_parent_inverse = Matrix.Translation(-self.parent.location)
        return obj

    @contextmanager
    def _under(self, parent):
        before, self.parent = self.parent, parent
        try:
            yield
        finally:
            self.parent = before

    def fixed(self):
        return self._under(self.screen)

    def _joint(self, name, at, parent):
        joint = self._empty(name, parent)
        joint.location = at
        return joint

    def leg(self, hip, turn=(0, 0), slide=(0, 0)):
        """
        The parts made inside are one leg. Over half a walk cycle it turns about the hip from
        the first angle to the second (degrees from how it is modelled, forward is positive)
        and slides along the floor likewise (units); the other half brings it back.
        """
        joint = self._joint('leg', hip, self.root)
        self.legs.append((joint, Vector(hip), turn, slide))
        return self._under(joint)

    def sway(self, at, degrees):
        """The parts made inside swing from side to side about `at` (a tail, a scarf)."""
        joint = self._joint('sway', at, self.parent)
        self.sways.append((joint, degrees))
        return self._under(joint)

    @property
    def walks(self):
        return bool(self.legs or self.sways or self.rock)

    def pose(self, step, pixel):
        """
        Step 0 to 3 of the walk: one leg forward, passing, the other forward, passing. `pixel`
        is one art pixel in units: the body rises by one, the passing foot lifts by two.
        Returns how far the whole toy tilts sideways (radians) and lifts for it.
        """
        along = (0, 0.5, 1, 0.5)[step]
        side = (0, 1, 0, -1)[step]
        for joint, hip, turn, slide in self.legs:
            angle, shift = (a + (b - a) * along for a, b in (turn, slide))
            # The foot is off the floor while it comes forward, and on it while it goes back.
            forward = 1 if turn[1] - turn[0] + slide[1] - slide[0] > 0 else -1
            joint.location = hip + Vector((shift, 0, 2 * pixel if side == forward else 0))
            joint.rotation_euler = (0, -math.radians(angle), 0)
        for joint, degrees in self.sways:
            joint.rotation_euler = (0, 0, math.radians(degrees * side))
        self.body.location = (0, 0, pixel if self.legs and side else 0)
        if not self.rock:
            return 0, 0
        degrees, radius = self.rock
        tilt = math.radians(degrees * side)
        return tilt, radius * abs(math.sin(tilt))

    def plain(self, *objs):
        """No ink line round these: small details keep their own colour."""
        for obj in objs:
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            self.plain_collection.objects.link(obj)
            obj.visible_shadow = False

    def unshaded(self, *objs):
        """These cast no shadow (a helmet must not black out the face under it)."""
        for obj in objs:
            obj.visible_shadow = False

    def ball(self, center, radii, key, direction=None):
        return self._object(_ball_bm(center, radii, direction), key, sharp=80)

    def tube(self, points, radii, key, flat=None, segments=14):
        return self._object(_tube_bm(points, radii, segments=segments, flat=flat), key, sharp=80)

    def box(self, center, size, key, bevel=0.0, rot=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bm.transform(Matrix.Diagonal((*size, 1)))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=0.5)
        m = Matrix.Translation(Vector(center))
        if rot:
            m = m @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
        bm.transform(m)
        return self._object(bm, key, sharp=40)

    def lathe(self, center, profile, key, axis=(0, 0, 1), segments=40, sharp=35, band=None):
        """
        A profile of (radius, height) points turned round an axis. `band(i)` may name a
        different material for face j of the strip between profile points i and i + 1.
        """
        bm = bmesh.new()
        rings = []
        for r, h in profile:
            if r <= 1e-6:
                rings.append([bm.verts.new((0, 0, h))])
            else:
                rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h)) for a in (2 * math.pi * j / segments for j in range(segments))])
        strips = []
        for i, (a, b) in enumerate(zip(rings, rings[1:])):
            for j in range(segments):
                k = (j + 1) % segments
                corners = [a[j % len(a)], a[k % len(a)], b[k % len(b)], b[j % len(b)]]
                unique = list(dict.fromkeys(corners))
                if len(unique) > 2:
                    face = bm.faces.new(unique)
                    strips.append((face, i, j))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        keys = [key]
        if band:
            for face, i, j in strips:
                k = band(i, j) or key
                if k not in keys:
                    keys.append(k)
                face.material_index = keys.index(k)
        q = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized())
        bm.transform(Matrix.Translation(Vector(center)) @ q.to_matrix().to_4x4())
        obj = self._object(bm, key, sharp=sharp)
        for k in keys[1:]:
            obj.data.materials.append(self.mat(k))
        return obj

    def disc(self, center, normal, radius, thick, key, bevel=None):
        """A coin facing `normal`, its rim rounded."""
        b = min(thick * 0.35, radius * 0.3) if bevel is None else bevel
        h = thick / 2
        return self.lathe(center, [(0, -h), (radius - b, -h), (radius, -h + b), (radius, h - b), (radius - b, h), (0, h)], key, axis=normal)

    def ring(self, center, normal, radius, tube, key):
        profile = [(radius + tube * math.cos(a), tube * math.sin(a)) for a in (2 * math.pi * i / 12 for i in range(13))]
        return self.lathe(center, profile, key, axis=normal, sharp=80)

    def prism(self, points, thick, key):
        """A flat shape (any polygon in 3D) given the thickness vector `thick`."""
        half = Vector(thick) / 2
        bm = bmesh.new()
        front = [bm.verts.new(Vector(p) - half) for p in points]
        back = [bm.verts.new(Vector(p) + half) for p in points]
        bm.faces.new(front)
        bm.faces.new(list(reversed(back)))
        for i in range(len(points)):
            j = (i + 1) % len(points)
            bm.faces.new((front[j], front[i], back[i], back[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._object(bm, key, sharp=30)

    def sheet(self, columns, thick, key):
        """A bent sheet (a flag): `columns` of points, each the same length, thickened by `thick`."""
        half = Vector(thick) / 2
        bm = bmesh.new()
        front = [[bm.verts.new(Vector(p) - half) for p in col] for col in columns]
        back = [[bm.verts.new(Vector(p) + half) for p in col] for col in columns]
        rows = len(columns[0])
        for i in range(len(columns) - 1):
            for j in range(rows - 1):
                bm.faces.new((front[i][j], front[i + 1][j], front[i + 1][j + 1], front[i][j + 1]))
                bm.faces.new((back[i][j], back[i][j + 1], back[i + 1][j + 1], back[i + 1][j]))
        rim = [(i, 0) for i in range(len(columns))] + [(len(columns) - 1, j) for j in range(1, rows)]
        rim += [(i, rows - 1) for i in range(len(columns) - 2, -1, -1)] + [(0, j) for j in range(rows - 2, 0, -1)]
        for (i, j), (u, v) in zip(rim, rim[1:] + rim[:1]):
            bm.faces.new((front[i][j], back[i][j], back[u][v], front[u][v]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._object(bm, key, sharp=45)

    def loft(self, rings, key, segments=40):
        """An open cloth shape through level ovals (centre, x radius, y radius), top to hem."""
        bm = bmesh.new()
        verts = [
            [bm.verts.new(Vector(c) + Vector((rx * math.cos(a), ry * math.sin(a), 0))) for a in (2 * math.pi * j / segments for j in range(segments))]
            for c, rx, ry in rings
        ]
        for a, b in zip(verts, verts[1:]):
            for j in range(segments):
                k = (j + 1) % segments
                bm.faces.new((a[j], b[j], b[k], a[k]))
        bm.faces.new(verts[0])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._object(bm, key, sharp=60)

    @contextmanager
    def skin(self, key, paint=(), voxel=0.13, soften=10):
        """`paint` is (key, test(point, normal)) pairs: the first test that holds wins."""
        skin = Skin()
        yield skin
        joined = bmesh.new()
        for part in skin.parts:
            temp = bpy.data.meshes.new('temp')
            part.to_mesh(temp)
            part.free()
            joined.from_mesh(temp)
            bpy.data.meshes.remove(temp)
        obj = self._object(joined, key, name='skin')
        remesh = obj.modifiers.new('remesh', 'REMESH')
        remesh.mode = 'VOXEL'
        remesh.voxel_size = voxel
        smooth = obj.modifiers.new('smooth', 'SMOOTH')
        smooth.factor = 0.6
        smooth.iterations = soften
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
        obj.modifiers.clear()
        obj.data = mesh
        mesh.materials.clear()
        keys = [key] + [k for k, _ in paint]
        for k in keys:
            mesh.materials.append(self.mat(k))
        for poly in mesh.polygons:
            poly.use_smooth = True
            poly.material_index = 0
            for i, (_, test) in enumerate(paint):
                if test(poly.center, poly.normal):
                    poly.material_index = i + 1
                    break


def inside(center, radii):
    """A paint test: the point lies in this ellipsoid."""
    c = Vector(center)
    if not isinstance(radii, (tuple, list)):
        radii = (radii, radii, radii)
    return lambda p, n: sum(((p[i] - c[i]) / radii[i]) ** 2 for i in range(3)) < 1
