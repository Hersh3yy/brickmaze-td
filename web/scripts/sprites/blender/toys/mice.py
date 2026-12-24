"""
The Wainscot Clan and the two heroes, traced off their sprites in app/lore/art.ts. `Art`
turns a cell of a sprite (column, row) into a point; y gives the width (the camera's side
is -y). Each mouse is one smooth skin with ears, eyes, paws and tail added.
"""

import math

from mathutils import Vector

from kit import Art, inside


def ear(k, a, col, row, y, radius, fur, inner='R'):
    """A cupped round ear, turned half forward so it shows from the front and the side."""
    side = 1 if y > 0 else -1
    normal = Vector((0.62, side * 0.76, 0.12)).normalized()
    at = a(col, row, y)
    k.unshaded(k.ball(at, (a.r(min(2.8, radius * 0.36)), a.r(radius), a.r(radius)), fur, direction=normal))
    k.plain(k.ball(at + normal * a.r(min(1.8, radius * 0.22)), (a.r(min(1.8, radius * 0.22)), a.r(radius * 0.68), a.r(radius * 0.68)), inner, direction=normal))


def eye(k, a, col, row, y, radius, glint=True):
    k.plain(k.ball(a(col, row, y), a.r(radius), 'E'))
    if glint:
        side = 1 if y > 0 else -1
        k.plain(k.ball(a(col + radius * 0.45, row - radius * 0.45, y + side * a.r(radius * 0.75)), a.r(radius * 0.45), 'X'))


def paw(k, a, start, end, y, radius=1.7, key='R'):
    """A foot from heel to toe."""
    k.tube([a(*start, y), a(*end, y)], [a.r(radius), a.r(radius * 0.75)], key)


def tail(k, a, points, radii, key='R'):
    """`points` are (column, row, y in units); radii are in design units."""
    with k.sway(a(*points[0]), 9):
        k.tube([a(c, rw, y) for c, rw, y in points], radii, key, segments=10)


def scamp(k):
    a = Art(0.27, 31, 37.5)
    r = a.r
    with k.skin('M', paint=[('m', inside(a(31, 27), (r(17), 9, r(5)))), ('m', inside(a(55, 18), (r(5), 9, r(3))))]) as s:
        s.ball(a(24, 17), (r(15), 2.9, r(11)))
        for y in (-1.7, 1.7):
            s.ball(a(21, 20, y), (r(9), r(6), r(9)))
        s.ball(a(36, 18), (r(9), 2.5, r(8.5)))
        s.ball(a(45, 14.5), (r(8.5), 2.1, r(7.5)))
        s.ball(a(40, 15.5), (r(8), 2.2, r(8)))
        s.tube([a(47, 14), a(53, 14.8), a(57.5, 15.2)], [r(6), r(3.6), r(2)])
    ear(k, a, 40.5, 8.5, -2.3, 6.2, 'M')
    ear(k, a, 44, 7, 2.1, 5.6, 'M')
    for y in (-2, 2):
        eye(k, a, 50.5, 11.5, y, 1.7)
    k.plain(k.ball(a(59, 15), r(1.9), 'R'))
    # Front legs mid step, then the hind feet.
    for points, y, key, toe, turn in (
        ([(37, 21), (39, 28), (42, 35)], -1.9, 'M', (45.5, 35.8), (-15, 25)),
        ([(40, 21), (44, 26), (48, 30)], 1.9, 'M:1', (51, 30.5), (0, -50)),
    ):
        with k.leg(a(*points[0], y), turn):
            k.tube([a(c, rw, y) for c, rw in points], [r(4.6), r(3), r(2)], key)
            paw(k, a, points[-1], toe, y)
    for start, end, y, turn in (((19, 32), (27.5, 35.8), -2.6, (-12, 32)), ((27, 29), (33, 32.5), 2.4, (0, -45))):
        with k.leg(a(21, 20, y), turn):
            paw(k, a, start, end, y, 2)
    tail(k, a, [(11, 21, 0), (5, 23, -0.6), (1.5, 28, -1.5), (3, 33, -2.6), (10, 35.5, -3.3), (19, 36, -3.4), (27, 37, -2.8)], [0.62, 0.58, 0.54, 0.5, 0.45, 0.4, 0.32])


def nibbler(k):
    a = Art(0.18, 32, 48.5)
    r = a.r
    with k.skin('S', paint=[('s', inside(a(56, 32), (r(9), 9, r(4))))]) as s:
        s.ball(a(28, 37), (r(12), 2.1, r(10.5)))
        for y in (-1.3, 1.3):
            s.ball(a(25, 39, y), (r(8), r(5), r(8)))
        s.ball(a(37, 37), (r(9), 1.9, r(8)))
        s.ball(a(47, 25.5), (r(13.5), 2.6, r(12.5)))
        s.tube([a(52, 26), a(58, 27), a(62, 27)], [r(8), r(4.6), r(2.4)])
    ear(k, a, 33, 15.5, -2.7, 12.5, 'S')
    ear(k, a, 41.5, 12.5, 2.5, 10, 'S')
    # One big round eye a side, white with a dark pupil.
    for side in (-1, 1):
        normal = Vector((0.55, side * 0.83, 0.05)).normalized()
        at = a(51.5, 24.5, side * 2.65)
        k.plain(k.disc(at, normal, r(6.4), r(2), 'X'))
        k.plain(k.ball(at + normal * r(1.3) + Vector((r(1), 0, 0)), r(3.2), 'E'))
        k.plain(k.ball(at + normal * r(3.6) + Vector((r(2), 0, r(1.6))), r(1.1), 'X'))
    k.plain(k.ball(a(63.5, 27), r(2.6), 'E'))
    for points, y, turn in (([(40, 39), (43, 44), (46, 47)], -1.5, (-35, 15)), ([(43, 39), (48, 42), (49, 45)], 1.5, (0, -55))):
        with k.leg(a(*points[0], y), turn):
            k.tube([a(c, rw, y) for c, rw in points], [r(3.4), r(2.4), r(1.9)], 'S')
    for hip, start, end, y, turn in ((25, (24, 43), (19, 47), -1.9, (0, 60)), (31, (34, 44), (39, 47), 1.9, (0, -60))):
        with k.leg(a(hip, 37, y), turn):
            paw(k, a, start, end, y, 2.1)
    tail(k, a, [(18, 37, 0), (11, 42, -0.3), (5.5, 45, -0.8), (1, 42.5, -1)], [0.5, 0.44, 0.38, 0.3])


def capshield(k):
    a = Art(0.22, 29, 63)
    r = a.r
    with k.skin('A', paint=[('m', inside(a(38, 39), (r(7), 1.9, r(13))))]) as s:
        for y in (-1.6, 1.6):
            s.ball(a(24, 49, y), (r(8), r(5), r(8)))
        s.tube([a(25.5, 48), a(28, 41), a(31, 32), a(35, 24)], [r(11.5), r(10.5), r(8), r(6)])
        s.ball(a(37, 21), (r(9), 2.0, r(8)))
        s.tube([a(40, 21), a(45, 22), a(49.5, 23)], [r(6), r(3.6), r(1.8)])
    for y in (-2.0, 2.0):
        eye(k, a, 41, 18.5, y * 0.96, 1.7)
    k.plain(k.ball(a(50.5, 23), r(1.8), 'R'))

    # A sewing thimble for a helmet, pushed back on the head, dimpled all over.
    foot = a(34.5, 12.5)
    crown = a(29, 1.5)
    axis = crown - foot
    h = axis.length
    k.lathe(foot, [(r(9.2), 0), (r(8), h * 0.35), (r(6.8), h * 0.82), (r(5.4), h), (0, h * 1.03)], 'T', axis=axis)
    k.ring(foot + axis * 0.04, axis, r(9.2), r(1.2), 'T:1')
    q = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    for row, (up, radius) in enumerate(((0.33, 8.2), (0.58, 7.55), (0.82, 6.9))):
        for n in range(10):
            angle = 2 * math.pi * (n + row * 0.5) / 10
            local = Vector((math.cos(angle) * r(radius), math.sin(angle) * r(radius), h * up))
            k.plain(k.ball(foot + q @ local, r(1.15), 'T:2'))
    ear(k, a, 23, 13.5, -2.7, 7, 'A')
    ear(k, a, 43, 8, 2.3, 5, 'A')

    # The bottle cap, held up in front, turned so it shows from the side as well.
    normal = Vector((0.66, -0.74, 0.1)).normalized()
    centre = a(43.5, 40, -1.3)
    k.disc(centre, normal, r(9.6), r(3), 'F')
    face = centre + normal * r(1.6)
    k.plain(k.ring(face, normal, r(7), r(0.55), 'F:-1'))
    k.ring(centre + normal * r(0.6), normal, r(10), r(1.5), 'N:1')
    q = Vector((0, 0, 1)).rotation_difference(normal)
    for n in range(16):
        angle = 2 * math.pi * n / 16
        k.plain(k.ball(centre + q @ Vector((math.cos(angle) * r(11), math.sin(angle) * r(11), r(0.4))), r(1.1), 'N'))

    # Arms round the shield, legs striding, the tail in an S behind.
    k.tube([a(30, 30, -2.0), a(29, 37, -2.9), a(35, 40, -2.4)], [r(3.4), r(2.6), r(2)], 'A')
    k.ball(a(36, 40, -2.3), r(2), 'R')
    k.tube([a(32, 30, 1.8), a(42, 33, 2.2), a(47, 36, 0.8)], [r(3.2), r(2.4), r(1.8)], 'A')
    k.ball(a(48, 36.5, 0.5), r(1.9), 'R')
    with k.leg(a(23, 50, -1.8), (0, 50)):
        k.tube([a(23, 50, -1.8), a(18, 55, -2), a(18, 60, -2)], [r(5), r(3), r(2)], 'A')
        paw(k, a, (18, 60.5), (25, 62), -2.0, 2)
    with k.leg(a(31, 50, 1.8), (0, -55)):
        k.tube([a(31, 50, 1.8), a(38, 54, 2), a(40, 59, 2)], [r(4.6), r(2.8), r(2)], 'A:1')
        paw(k, a, (40, 59.5), (47, 59), 2.0, 2)
    tail(k, a, [(17, 53, 0), (8, 53, -0.3), (3.5, 47, -0.5), (5, 41, -0.5), (10.5, 33, -0.4), (12, 25, -0.3), (9, 20.5, -0.2), (2, 22, 0)], [0.6, 0.55, 0.52, 0.5, 0.46, 0.42, 0.38, 0.3])


def scurrier(k):
    a = Art(0.3, 34, 21.5)
    r = a.r
    with k.skin('Q', paint=[('q', inside(a(46, 17), (r(12), 9, r(3))))]) as s:
        s.ball(a(34, 12), (r(11), 2.1, r(6.8)))
        for y in (-1.2, 1.2):
            s.ball(a(31.5, 12.5, y), (r(6.5), r(4), r(6.5)))
        s.ball(a(42, 11.5), (r(8), 1.7, r(5.5)))
        s.ball(a(49.5, 9.8), (r(7), 1.7, r(5.8)))
        s.tube([a(52, 10), a(58, 10), a(62, 9.8)], [r(4.6), r(2.6), r(1.4)])
    # Ears flat back.
    for col, row, y, size in ((46.5, 5.5, -1.7, 4.2), (49.5, 4, 1.6, 3.6)):
        side = 1 if y > 0 else -1
        normal = Vector((0.25, side * 0.72, 0.65)).normalized()
        k.disc(a(col, row, y), normal, r(size), r(2), 'Q')
        k.plain(k.disc(a(col, row, y) + normal * r(1.1), normal, r(size * 0.68), r(1), 'R'))
    for y in (-1.55, 1.55):
        eye(k, a, 56, 8, y, 1.5)
    k.plain(k.ball(a(63.3, 9.8), r(1.4), 'R'))
    # Flat out: hind legs thrown back, front legs reaching. A gallop, so each pair swings
    # together and all four meet under the belly.
    for points, y, key, toe, turn in (
        ([(31, 13), (27, 17.5), (23, 19.5)], -1.7, 'Q', (19, 22), (0, 75)),
        ([(35, 14), (33, 17.5), (30, 18)], 1.7, 'Q:1', (26, 19), (0, 65)),
        ([(43, 13), (41, 18), (43, 20)], -1.4, 'Q', (49, 20.5), (10, -45)),
        ([(45, 13), (49, 17), (52, 17.5)], 1.4, 'Q:1', (56, 17), (0, -75)),
    ):
        with k.leg(a(*points[0], y), turn):
            k.tube([a(c, rw, y) for c, rw in points], [r(3), r(1.9), r(1.5)], key)
            paw(k, a, points[-1], toe, y, 1.4)
    tail(k, a, [(25, 12, 0), (19, 10, 0.3), (13, 6.5, 0.3), (7, 5.5, -0.2), (1, 9, -0.4)], [0.6, 0.54, 0.48, 0.42, 0.34])
    # Speed lines trailing behind.
    for c0, c1, row, y in ((28, 34, 1, -1), (21, 29, 4.5, 1.4), (9, 21, 15, -1.6), (13, 20, 19.5, 1.2)):
        k.plain(k.tube([a(c0, row, y), a(c1, row, y)], 0.13, 'E', segments=8))


def sugarlump(k):
    a = Art(0.27, 32, 42.5)
    r = a.r
    with k.skin('M', paint=[('m', inside(a(52, 31), (r(8), 9, r(4))))]) as s:
        s.ball(a(31, 27.5), (r(17.5), 3.8, r(14)))
        for y in (-2.2, 2.2):
            s.ball(a(25, 30, y), (r(11), r(7), r(10.5)))
        s.ball(a(42, 28), (r(11), 3.3, r(11)))
        s.ball(a(50, 24), (r(10), 2.7, r(9.5)))
        s.tube([a(53, 24), a(58, 24.5), a(61.5, 25)], [r(7), r(4.6), r(2.8)])
    ear(k, a, 43, 17, -3.1, 6.8, 'M')
    ear(k, a, 50, 13.5, 2.5, 5, 'M')
    for y in (-2.6, 2.6):
        eye(k, a, 54.5, 21.5, y, 1.7)
    k.plain(k.ball(a(63.3, 25), r(1.9), 'R'))

    # The sugar cube, tied on with red string that goes round its middle.
    lo, hi = a(27, 16.5), a(42.5, 2)
    half = 2.3
    k.box(((lo.x + hi.x) / 2, 0, (lo.z + hi.z) / 2), (hi.x - lo.x, half * 2, hi.z - lo.z), 'X', bevel=0.45)
    loop = [(34, 1.3, 0), (33.6, 2, half + 0.15), (32.5, 15, half + 0.3), (33, 20, 3.55), (35.5, 29, 3.95), (37.5, 37, 2.9), (38.5, 40.5, 0)]
    for side in (-1, 1):
        k.tube([a(c, rw, side * y) for c, rw, y in loop], 0.27, 'F:1', segments=8)

    for col, row, y, toe, turn in (
        (23, 34, -2.8, (27, 41.5), (-24, 20)),
        (33, 36, 2.8, (37.5, 41.5), (10, -34)),
        (45, 33, -2.5, (52, 41.5), (5, -40)),
        (44, 33, 2.5, (47, 40), (-24, 20)),
    ):
        with k.leg(a(col, 28, y), turn):
            k.tube([a(col, row, y), a(col + 2, 40, y)], [r(4.2), r(2.4)], 'M' if y < 0 else 'M:1')
            paw(k, a, (col + 1.5, 40.5), toe, y, 1.9)
    tail(k, a, [(17, 30, 0), (13, 37, -0.3), (8, 40.5, -0.8), (1, 41.5, -1)], [0.75, 0.62, 0.5, 0.34])


def cellar_king(k):
    a = Art(0.36, 34, 40.5)
    r = a.r
    with k.skin('D:1', paint=[('d:1', inside(a(57, 21), (r(8), 9, r(3.5))))]) as s:
        s.ball(a(28.5, 18), (r(16.5), 3.6, r(12.5)))
        for y in (-2.3, 2.3):
            s.ball(a(24, 22, y), (r(10.5), r(6), r(10.5)))
        s.ball(a(39, 20), (r(10), 3.0, r(10)))
        s.ball(a(47.5, 17), (r(8.5), 2.5, r(8)))
        s.tube([a(49, 17), a(56, 17), a(62, 15.8)], [r(7), r(4.4), r(2.2)])
    # Small ears, the near one nicked.
    normal = Vector((0.55, -0.83, 0.05)).normalized()
    centre = a(40, 9.5, -2.9)
    across = normal.cross(Vector((0, 0, 1))).normalized()
    up = across.cross(normal).normalized()
    ring = [math.radians(t) for t in range(0, 360, 24)]
    points = [centre + (across * math.cos(t) + up * math.sin(t)) * r(5) * (0.35 if 130 < math.degrees(t) < 160 else 1) for t in ring]
    k.prism(points, normal * r(1.8), 'D:1')
    k.plain(k.disc(centre + normal * r(1.3), normal, r(3), r(1), 'R:1'))
    ear(k, a, 45.5, 7.5, 2.7, 4.4, 'D:1', 'R:1')
    for y in (-2.35, 2.35):
        eye(k, a, 50.5, 12.5, y, 1.6)
    k.plain(k.ball(a(63.3, 15.5), r(2), 'R'))
    for y in (-0.5, 0.5):
        k.box(a(58.5, 20.8, y), (r(2.4), 0.75, r(3.6)), 'Y', bevel=0.12)

    # The crown: a crimped golden bottle cap.
    foot = a(47.5, 10)
    axis = Vector((-0.14, 0, 1)).normalized()
    k.lathe(foot, [(r(5.6), 0), (r(6.2), r(1)), (r(5.8), r(4.6)), (r(5), r(5)), (0, r(5))], 'Y', axis=axis)
    q = Vector((0, 0, 1)).rotation_difference(axis)
    for n in range(6):
        angle = 2 * math.pi * (n + 0.25) / 6
        at = Vector((math.cos(angle) * r(5.2), math.sin(angle) * r(5.2), r(4.4)))
        k.lathe(foot + q @ at, [(r(1.9), 0), (r(0.9), r(2.4)), (0, r(4.4))], 'Y', axis=axis, segments=10)

    # Legs: one hind foot lifted and one front paw reaching.
    for points, y, key, toe, turn in (
        ([(22, 25), (15, 29), (13, 32.5)], -3.1, 'D:1', (17, 34.5), (0, 60)),
        ([(28, 27), (32, 33), (34, 38)], 3.0, 'D:2', (39, 39), (0, -50)),
        ([(40, 24), (38, 31), (40, 37)], -2.8, 'D:1', (44.5, 38.8), (-10, 35)),
        ([(44, 24), (48, 30), (51, 32)], 2.8, 'D:2', (54, 33.5), (0, -55)),
    ):
        with k.leg(a(*points[0], y), turn):
            k.tube([a(c, rw, y) for c, rw in points], [r(4.4), r(2.6), r(1.7)], key)
            paw(k, a, points[-1], toe, y, 1.6)
    tail(k, a, [(14, 22, 0), (6, 24, -0.4), (2, 29, -1.2), (3, 35, -2.4), (10, 38.5, -3.4), (20, 39.5, -3.8), (30, 38.5, -3.6), (38, 39, -3.4)], [1.0, 0.92, 0.84, 0.76, 0.66, 0.54, 0.44, 0.32])


def paper_pilot(k):
    a = Art(0.278, 33, 46)
    r = a.r

    # The plane: two swept wings, a keel under them, the school paper's blue lines.
    nose = a(64, 32.5)
    spine = a(14, 37.5)
    keel = a(19, 45.5)
    for side in (-1, 1):
        tip = a(4, 35.5, side * 7.6)
        k.prism([nose, tip, spine], (0, 0, 0.32), 'J')
        for s in (0.34, 0.66):
            lift = Vector((0, 0, 0.24))
            k.plain(k.tube([nose.lerp(tip, s).lerp(spine.lerp(tip, s), 0.06) + lift, spine.lerp(tip, s) + lift], 0.17, 'L', segments=8))
    k.prism([nose + Vector((0, 0, -0.1)), spine, keel], (0, 0.5, 0), 'j')

    with k.skin('M', paint=[('m', inside(a(55, 19), (r(6), 9, r(3))))]) as s:
        s.ball(a(35, 26), (r(9.5), 2.3, r(9)))
        for y in (-1.5, 1.5):
            s.ball(a(32, 29, y), (r(7), r(4), r(6.5)))
        s.ball(a(39.5, 23), (r(7), 2.0, r(7)))
        s.ball(a(47, 15), (r(8), 2.4, r(7.8)))
        s.tube([a(50, 15.5), a(54, 16), a(57, 16.5)], [r(5.6), r(3.6), r(2.2)])
    ear(k, a, 38.5, 9, -2.9, 6, 'M')
    ear(k, a, 45.5, 5, 2.5, 5, 'M')
    for y in (-2.25, 2.25):
        eye(k, a, 51, 14, y, 1.6)
    k.plain(k.ball(a(58.5, 16.8), r(1.7), 'R'))
    # Brass goggles pushed up on the brow.
    for side in (-1, 1):
        normal = Vector((0.7, side * 0.62, 0.35)).normalized()
        at = a(50, 8.5, side * 1.6)
        k.plain(k.disc(at, normal, r(3), r(1.6), 'u'))
        k.plain(k.ring(at + normal * r(0.5), normal, r(3.1), r(1), 'K'))
    k.plain(k.tube([a(47, 9, -2.4), a(43, 10, -1.8), a(42, 9, 0), a(43, 10, 1.8), a(47, 9, 2.4)], 0.22, 'W', segments=8))

    # A red scarf: round the neck, then streaming back.
    k.ring(a(43, 21), (0.55, 0, 0.83), r(6.4), r(2.4), 'F')
    with k.sway(a(39, 19, -1), 14):
        k.tube([a(39, 19, -1), a(32, 12.5, -0.8), a(24, 12, -0.5), a(15, 14.5, -0.3), a(9, 11.5, 0)], [r(2.6), r(2.8), r(2.6), r(2.4), r(2)], 'F', flat=(1.7, 0.8))
        k.tube([a(11, 12.5, 0), a(4, 8, 0.4)], [r(2), r(0.9)], 'F')

    for y in (-2.0, 2.0):
        k.tube([a(40, 24, y), a(43, 29, y * 1.05), a(46, 31.5, y * 0.9)], [r(3), r(2.2), r(1.6)], 'M')
        k.ball(a(46.5, 32, y * 0.9), r(1.8), 'R')
        paw(k, a, (33, 33), (39, 33.5), y * 1.1, 2, 'M:1')
    tail(k, a, [(28, 30, 0), (20, 29, -0.8), (13, 24.5, -1.2), (8, 21.5, -1.2), (1, 23, -1)], [0.55, 0.5, 0.44, 0.38, 0.3])


def herald(k):
    a = Art(0.235, 24, 63)
    r = a.r
    with k.skin('M', paint=[('m', inside(a(34, 42), (r(6), 1.8, r(14))))]) as s:
        for y in (-1.6, 1.6):
            s.ball(a(22, 49, y), (r(8), r(5), r(8.5)))
        s.tube([a(22.5, 48), a(24.5, 42), a(28, 33), a(31, 26)], [r(11.5), r(10.5), r(7.8), r(6)])
        s.ball(a(32.5, 24.5), (r(8), 1.9, r(7)))
        s.tube([a(34, 25), a(38, 28.5), a(41.5, 30.5)], [r(5.4), r(3), r(1.6)])
    ear(k, a, 22.5, 25, -2.5, 6.8, 'M')
    ear(k, a, 31.5, 19.5, 2.1, 5, 'M')
    for y in (-1.75, 1.75):
        eye(k, a, 34.5, 24.5, y, 2.1)
    k.plain(k.ball(a(42.8, 31), r(1.8), 'R'))

    # The toothpick standard, held up in the near paw, and its swallow-tailed pennant.
    pole_y = -2.7
    k.unshaded(k.tube([a(29.5, 42, pole_y), a(22, 0.5, pole_y)], [r(1.2), r(0.8)], 'Z', segments=10))
    columns = []
    for i in range(9):
        t = i / 8
        col = 23.3 - 12 * t
        top = 3 + 3.6 * t
        bottom = 12.5 + 3.2 * t
        wave = math.sin(t * math.pi * 1.6) * 0.8 - t * 1.9
        notch = 3.2 * max(0, t - 0.55) / 0.45
        columns.append([a(col, top, pole_y + wave), a(col + notch, (top + bottom) / 2, pole_y + wave), a(col, bottom, pole_y + wave)])
    k.unshaded(k.sheet(columns, (0, 0.35, 0), 'F'))

    k.tube([a(26.5, 33, -2.0), a(24.5, 39.5, -3.1), a(27.5, 38.5, -3.0)], [r(3.4), r(2.6), r(2)], 'M')
    k.ball(a(28.5, 37.5, -2.9), r(2.2), 'R')
    k.tube([a(30, 35, 1.8), a(33, 43, 2.2), a(36.5, 45, 1.8)], [r(3.2), r(2.4), r(1.8)], 'M')
    k.ball(a(37.5, 45.5, 1.7), r(1.9), 'R')

    with k.leg(a(20, 51, -1.9), (0, 48)):
        k.tube([a(20, 51, -1.9), a(16, 56, -2.2), a(17, 60, -2.2)], [r(5), r(3), r(2)], 'M')
        paw(k, a, (16.5, 60.5), (22, 63), -2.2, 2)
    with k.leg(a(29, 51, 1.9), (0, -55)):
        k.tube([a(29, 51, 1.9), a(34, 55, 2.2), a(34, 58, 2.2)], [r(4.6), r(2.8), r(2)], 'M:1')
        paw(k, a, (33.5, 58.5), (40, 58), 2.2, 2)
    tail(k, a, [(13, 55, 0), (7, 53, -0.3), (4, 49, -0.5), (6.5, 43.5, -0.5), (10, 39, -0.4), (7.5, 34.5, -0.3), (1.5, 35.5, -0.2)], [0.62, 0.56, 0.52, 0.48, 0.44, 0.38, 0.3])


def mendwife(k):
    a = Art(0.208, 37, 57.5)
    r = a.r
    with k.skin('U:1', paint=[('U', inside(a(47, 41), (r(8), 2.6, r(10))))]) as s:
        s.ball(a(36.5, 42), (r(13), 3.2, r(12)))
        for y in (-2.0, 2.0):
            s.ball(a(33, 44, y), (r(9), r(6), r(9.5)))
        s.ball(a(41, 38), (r(10), 2.8, r(10)))
        s.ball(a(39, 28), (r(10), 2.5, r(10)))
        s.ball(a(50.5, 17.5), (r(10), 2.5, r(9)))
        s.tube([a(53, 18), a(58, 19), a(61.5, 20)], [r(6.6), r(4), r(2.4)])
    ear(k, a, 40, 10.5, -2.8, 7.6, 'U:1', 'm')
    ear(k, a, 46.5, 8.5, 2.5, 5.8, 'U:1', 'm')
    # Round spectacles.
    for side in (-1, 1):
        eye(k, a, 52.5, 15.5, side * 2.3, 1.6, glint=False)
        normal = Vector((0.5, side * 0.86, 0.05)).normalized()
        k.plain(k.ring(a(52.5, 15.8, side * 2.75), normal, r(3.3), r(0.55), 'N:1'))
    k.plain(k.tube([a(55.5, 13.5, -2.2), a(58.5, 13.5, 0), a(55.5, 13.5, 2.2)], 0.14, 'N:1', segments=8))
    k.plain(k.ball(a(63, 20.5), r(2), 'm'))

    # A violet shawl over the shoulders, knotted in front.
    def oval(col, row, rx, ry):
        return (a(col, row), r(rx), r(ry))

    k.loft([oval(43, 19.5, 6.5, 8), oval(40.5, 23, 10.5, 11.5), oval(38, 28.5, 12.8, 13), oval(37.5, 33, 13.6, 13.8)], 'V')
    k.ball(a(50.5, 33, -0.6), r(3), 'V:1')
    for y in (-1.4, 0.4):
        k.tube([a(50.5, 33.5, y), a(50 + y, 41, y - 0.3)], [r(1.9), r(1)], 'V')

    for y in (-2.9, 2.9):
        k.tube([a(43, 34, y), a(44, 38, y * 1.12), a(48, 38, y)], [r(3), r(2.4), r(1.8)], 'U:1')
        k.ball(a(49, 38.5, y * 0.98), r(2), 'm')
    with k.leg(a(30, 45, -2.2), (-10, 45)):
        k.tube([a(30, 48, -2.2), a(28, 53, -2.4)], [r(5), r(2.4)], 'U:1')
        paw(k, a, (28.5, 54), (34, 57), -2.4, 2, 'm')
    with k.leg(a(43, 44, 2.2), (0, -60)):
        k.tube([a(44, 47, 2.2), a(48, 51, 2.4)], [r(5), r(2.4)], 'U:2')
        paw(k, a, (48, 52), (55, 51.5), 2.4, 2, 'm')

    # The roll of sticking plaster she drags, with its strip.
    half = 1.15
    hole, rim = r(2.6), r(8.8)
    k.lathe(a(9.5, 48.5, -0.6), [(hole, -half), (rim - 0.35, -half), (rim, -half + 0.35), (rim, half - 0.35), (rim - 0.35, half), (hole, half), (hole, -half)], 'Z', axis=(0, 1, 0))
    for y in (-1.5, 0.3):
        k.plain(k.ring(a(9.5, 48.5, y - 0.6 + half * (1 if y > 0 else -0.62)), (0, 1, 0), r(3.4), r(0.9), 'W:1'))
    k.tube([a(10, 56.5, -0.6), a(18, 56, -0.5), a(22, 50, -0.2), a(27, 45, 0)], r(1.1), 'Z', flat=(2.4, 0.6))
