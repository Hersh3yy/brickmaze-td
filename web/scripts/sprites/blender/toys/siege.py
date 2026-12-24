"""
The Hallway Siege characters that are not in Lights Out: Big Rex, Tin Titan, Spitballer,
Gnawer and the Sprung Trap, traced off their sprites in app/lore/art.ts (tones: kit.ART_TONES).
"""

import math

from mathutils import Vector

from kit import Art, inside
from .mice import ear, eye, paw, tail


def big_rex(k):
    a = Art(0.40, 31, 49.5)
    r = a.r

    spots = [('spot', inside(a(c, rw), (r(rx), 9, r(rz)))) for c, rw, rx, rz in ((28.5, 16.5, 2.6, 2.2), (34, 16.5, 2.2, 1.8), (24, 20.5, 2.2, 1.8), (31.5, 21, 1.8, 1.7))]
    # Body, neck, skull and tail are one skin, paler down the front.
    with k.skin('rex', paint=spots + [('rexb', inside(a(43, 27), (r(5), 9, r(11)))), ('rexb', inside(a(60, 4), (r(8), 9, r(3))))]) as s:
        s.ball(a(31, 26), (r(12), 4.0, r(10.5)))
        for y in (-2.0, 2.0):
            s.ball(a(30, 28, y), (r(7.5), r(6), r(8.5)))
        s.tube([a(34, 23), a(41, 18), a(45, 9)], [r(8.5), r(7), r(5.5)])
        s.ball(a(47, 7.5), (r(7), 2.9, r(6.2)))
        s.tube([a(48, 6.5), a(55, 6.5), a(60, 7)], [r(5.6), r(4.2), r(2.9)])
        s.tube([a(24, 25), a(16, 27), a(8, 23.5), a(3.5, 18), a(1.2, 12.5)], [r(8), r(5.6), r(3.4), r(2), r(0.6)])

    # The lower jaw, dropped open, with the dark of the mouth behind it.
    with k.skin('rex', paint=[('rexb', inside(a(52, 21), (r(10), 9, r(2.5))))]) as s:
        s.tube([a(44, 15), a(50, 19), a(58.5, 18.8)], [r(4.2), r(2.9), r(1.8)])
    k.unshaded(k.ball(a(47.5, 13.5), (r(5.5), 2.0, r(4.5)), 'E'))
    for y in (-1.5, 1.5):
        for col, row, down in ((52, 11.5, 1), (55.5, 11.3, 1), (59.5, 10.8, 1), (50.5, 17.2, -1), (54.5, 17.6, -1), (58.5, 17.2, -1)):
            k.plain(k.lathe(a(col, row - down * 0.8, y * 0.95), [(r(1.1), 0), (0, r(2.6))], 'rexb', axis=(0, 0, -down), segments=10))
    for side in (-1, 1):
        k.plain(k.ball(a(48.5, 4.2, side * 2.85), r(1.6), 'E'))
        k.plain(k.ball(a(49.2, 3.6, side * 3.3), r(0.6), 'X'))
        k.tube([a(45, 3, side * 2.2), a(49, 1.8, side * 2.5), a(52.5, 3, side * 2.0)], [r(1.2), r(1.4), r(0.9)], 'rex:1')
        k.plain(k.ball(a(59.5, 5, side * 1.1), r(0.8), 'E'))

    # Legs: the near one steps back, the far one forward.
    for points, y, key, toe_from, toe_to, turn in (
        ([(30, 29), (33, 36.5), (23, 43.5), (22, 46.5)], -3.4, 'rex:1', (20.5, 47), (29.5, 47.5), (0, 40)),
        ([(39, 29), (43, 36), (40, 42), (40, 44.5)], 3.0, 'rex:1', (39, 45), (48.5, 45.5), (0, -40)),
    ):
        with k.leg(a(*points[0], y), turn):
            k.ball(a(points[0][0], points[0][1] + 2, y * 0.9), (r(6), r(4), r(8)), key)
            k.tube([a(c, rw, y) for c, rw in points], [r(5), r(3.8), r(2.6), r(2.4)], key)
            for spread in (-0.9, 0, 0.9):
                k.tube([a(*toe_from, y + spread * 0.6), a(*toe_to, y + spread)], [r(2), r(1.1)], key)
                k.plain(k.ball(a(toe_to[0] + 1, toe_to[1] + 0.3, y + spread), r(0.8), 'rexb'))

    # Tiny arms with two claws.
    for y in (-3.9, 3.9):
        k.tube([a(41, 23.5, y), a(42.5, 28.5, y * 1.12), a(48.5, 28, y)], [r(2.8), r(1.9), r(1.3)], 'rex')
        for row in (27, 29.5):
            k.tube([a(48.5, 28, y), a(51, row, y)], [r(0.9), r(0.5)], 'rexb')


def tin_titan(k):
    a = Art(0.36, 30, 62)
    r = a.r

    def block(c0, c1, row0, row1, half, key, y=0.0, bevel=0.3):
        """A box from column c0 to c1 and row row0 (top) to row1."""
        lo, hi = a(c0, row1), a(c1, row0)
        return k.box(((lo.x + hi.x) / 2, y, (lo.z + hi.z) / 2), (hi.x - lo.x, half * 2, hi.z - lo.z), key, bevel=bevel)

    # Head with a brass-browed visor, on a short neck.
    k.unshaded(block(21, 39, 1.5, 10.5, 3.3, 'tin', bevel=0.6))
    k.plain(block(31, 39.8, 5.2, 9.4, 3.5, 'brass:-1', bevel=0.1))
    k.plain(block(31, 40, 4.6, 5.8, 3.6, 'brass', bevel=0.05))
    for side in (-1, 1):
        k.plain(k.ball(a(24, 5, side * 3.35), r(0.9), 'tin:2'))
    block(23, 36, 10, 17.5, 2.2, 'tin:1')

    # Torso: a painted tin box, a paler lid, the waist plate under it.
    block(14, 46, 17.5, 39, 5.2, 'blue', bevel=0.5)
    k.plain(block(15, 45.5, 16.8, 18.6, 5.25, 'blue:-1', bevel=0.1))
    block(15, 44, 39, 43.5, 4.6, 'tin:1')

    # The launcher on the near shoulder, with its brass nose.
    k.tube([a(15, 12.5, -4.6), a(25, 12.5, -4.6)], r(2.6), 'tin')
    k.tube([a(25, 12.5, -4.6), a(28.5, 12.5, -4.6)], [r(2.6), r(1.2)], 'brass')
    block(17, 23, 14.5, 18, 1.0, 'tin:2', y=-4.6, bevel=0.1)

    # The long cannon on the far shoulder.
    y = 4.4
    block(33, 41, 9.5, 17.5, 1.5, 'gun:1', y=y)
    k.tube([a(40, 12.8, y), a(60, 12.8, y)], r(1.9), 'gun:2')
    k.tube([a(45, 12.8, y), a(56, 12.8, y)], r(2.05), 'gun')
    k.tube([a(58.5, 12.8, y), a(62, 12.8, y)], r(3.3), 'gun:2')

    # Legs: ball hips, two tin segments, long flat feet.
    for hip, knee, ankle, toe, side, key, turn in (
        ((25, 45), (23.5, 52), (18.5, 58.5), (25, 60), -3.0, 'tin', (0, 42)),
        ((36, 45), (37, 52), (39.5, 58), (49, 59.5), 3.0, 'tin:1', (0, -42)),
    ):
        with k.leg(a(*hip, side), turn):
            k.tube([a(*hip, side), a(*knee, side)], [r(3.9), r(3.6)], key)
            k.tube([a(*knee, side), a(*ankle, side)], [r(3.8), r(3.2)], key)
            k.ball(a(*knee, side), r(3.7), 'tin:2')
            k.box(a((ankle[0] + toe[0]) / 2 - 1, 60, side), (r(14), r(10), r(4.4)), key, bevel=r(1.6))

    # Arms: round shoulder joints, forearms angled to the front, two-claw hands.
    for side, shoulder, elbow, hand in ((-6.4, (23, 24), (21.5, 33), (30, 38.5)), (6.4, (34, 24), (41, 34), (47.5, 36))):
        k.disc(a(*shoulder, side), (0, 1, 0), r(4.8), r(5), 'tin:1')
        k.plain(k.disc(a(*shoulder, side * 1.22), (0, 1, 0), r(2), r(1.2), 'gun'))
        k.tube([a(*shoulder, side), a(*elbow, side * 1.08)], [r(3), r(2.6)], 'tin')
        k.tube([a(*elbow, side * 1.08), a(*hand, side)], [r(3.4), r(3)], 'tin')
        for drop in (-2.6, 3.2):
            k.tube([a(*hand, side), a(hand[0] + 4, hand[1] + drop, side), a(hand[0] + 6, hand[1] + drop * 0.35, side)], [r(1.4), r(1.2), r(0.8)], 'tin:1')

    # The brass winding key in his back: two loops on a stem, turned to show from behind too.
    k.tube([a(14, 29), a(7, 29)], r(2), 'brass')
    for row in (23, 35):
        k.ring(a(5.5, row), (0.35, -1, 0), r(4.3), r(1.5), 'brass')


def spitballer(k):
    a = Art(0.205, 29, 52.5)
    r = a.r
    with k.skin('brown', paint=[('brownL', inside(a(40, 28), (r(5), 1.9, r(10)))), ('brownL', inside(a(45, 12), (r(5), 9, r(3))))]) as s:
        s.ball(a(26, 38), (r(13), 3.1, r(12.5)))
        for y in (-1.9, 1.9):
            s.ball(a(24, 41, y), (r(9.5), r(6), r(10)))
        s.tube([a(27, 36), a(29, 29), a(31.5, 22), a(32, 17)], [r(11), r(9.8), r(8.2), r(7)])
        s.ball(a(32.5, 13.5), (r(11.5), 3.0, r(10.8)))
        s.tube([a(37, 13), a(42, 14.5), a(46, 15)], [r(8), r(4.8), r(2.4)])
    # A cheek full of chewed paper.
    for y in (-1.9, 1.9):
        k.ball(a(35.5, 19.5, y * 1.15), (r(8), r(5.8), r(7.4)), 'brown')
    ear(k, a, 22, 8.5, -3.2, 7.6, 'brown', 'pink:1')
    ear(k, a, 30, 3.5, 2.6, 5.6, 'brown:1', 'pink:1')
    for y in (-2.9, 2.9):
        eye(k, a, 36.5, 11, y, 1.9)
    k.plain(k.ball(a(46.5, 13.8), r(1.7), 'pink'))

    # The drinking straw, striped.
    start, end = a(42, 18, -1.0), a(63, 18, -1.0)
    stripes = 7
    for i in range(stripes):
        p, q = start.lerp(end, i / stripes), start.lerp(end, (i + 1) / stripes)
        k.tube([p, q], r(1.9), 'pink:-1' if i % 2 else 'brown')

    # Forepaws folded on the chest, hind feet flat on the floor.
    for side, key in ((-3.1, 'brown'), (3.1, 'brown:1')):
        k.tube([a(29, 27, side * 0.9), a(30, 34.5, side), a(38, 35, side * 0.7)], [r(3.6), r(2.8), r(1.9)], key)
        k.ball(a(40, 35, side * 0.65), r(2.1), 'pink:1')
    for side, key in ((-3.0, 'brown'), (3.0, 'brown:1')):
        k.ball(a(31, 43, side * 0.85), (r(8), r(3.6), r(8)), key)
        # Long flat feet, so they shuffle along the floor instead of swinging.
        ahead = r(6) * math.copysign(1, side)
        with k.leg(a(31, 43, side), slide=(ahead, -ahead)):
            k.tube([a(33, 46, side), a(27, 50.5, side)], [r(3), r(2)], key)
            paw(k, a, (27, 50.8), (42, 51), side, 1.7, 'pink:1')
    tail(k, a, [(18, 49, 0), (10, 48, -0.6), (4, 44, -1.0), (3.2, 39, -1.0), (6.5, 34, -0.8), (9.5, 28, -0.6), (9, 22.5, -0.4), (6, 18.5, -0.2), (1, 17, 0)], [0.66, 0.62, 0.56, 0.52, 0.46, 0.42, 0.36, 0.3, 0.22], 'pink')


def gnawer(k):
    a = Art(0.37, 32, 35.5)
    r = a.r
    with k.skin('rat', paint=[('rat:1', inside(a(24, 27), (r(16), 9, r(7))))]) as s:
        s.ball(a(27, 14), (r(14.5), 3.8, r(12)))
        for y in (-2.3, 2.3):
            s.ball(a(22.5, 17, y), (r(10), r(6), r(10)))
        s.ball(a(37, 16), (r(9.5), 3.1, r(9)))
        s.ball(a(46, 13), (r(8), 2.4, r(7)))
        s.tube([a(49, 13), a(55, 13.5), a(61.5, 15)], [r(5.8), r(3.8), r(1.9)])
        s.tube([a(48, 17), a(55, 18), a(58, 17.8)], [r(3), r(1.9), r(1.2)])
    ear(k, a, 42.5, 7.5, -2.9, 5, 'rat', 'pink:2')
    ear(k, a, 47.5, 7, 2.2, 4.2, 'rat:1', 'pink:2')
    for y in (-2.3, 2.3):
        eye(k, a, 51, 11.5, y, 1.5)
        k.plain(k.tube([a(48, 9.5, y * 1.02), a(53.5, 11, y * 0.92)], 0.2, 'E', segments=8))
    k.plain(k.ball(a(62.3, 15), r(1.9), 'pink:1'))
    for y in (-0.5, 0.5):
        k.box(a(60, 19, y), (r(1.8), 0.7, r(2.8)), 'pink:-1', bevel=0.1)

    # Heavy legs mid prowl, one front paw raised.
    for points, y, key, toe, turn in (
        ([(19, 20), (14, 26), (13.5, 31.5)], -3.3, 'rat:1', (19, 33), (0, 45)),
        ([(30, 22), (27, 27), (26, 31)], 3.0, 'rat:2', (32, 31.5), (20, -28)),
        ([(39, 21), (38, 28), (41, 32)], -2.8, 'rat:1', (45.5, 33), (-15, 30)),
        ([(43, 20), (46, 25), (50, 27)], 2.8, 'rat:2', (52, 30), (0, -55)),
    ):
        with k.leg(a(*points[0], y), turn):
            k.tube([a(c, rw, y) for c, rw in points], [r(4.6), r(2.6), r(1.7)], key)
            paw(k, a, points[-1], toe, y, 1.6, 'rat:2')
    tail(k, a, [(13, 21, 0), (6, 23.5, -0.4), (2.5, 28, -1.0), (3, 33, -1.8), (8, 35.5, -2.8), (18, 35.5, -3.6), (28, 36, -3.6), (36, 36.5, -3.2)], [0.95, 0.88, 0.8, 0.7, 0.6, 0.5, 0.4, 0.28], 'pink:1')


def sprung_trap(k):
    a = Art(0.31, 31.5, 32.5)
    r = a.r
    top = a(0, 26).z
    half = 5.6

    # The board.
    k.box((a(31.5, 0).x, 0, top / 2), (r(62), half * 2, top), 'wood', bevel=0.35)
    k.plain(k.box((a(31.5, 0).x, 0, top + 0.02), (r(56), half * 1.6, 0.06), 'wood:1'))

    def wire(points, thick, key='steel'):
        for p, q in zip(points, points[1:]):
            k.tube([p, q], thick, key, segments=10)

    def at(col, y, up=0.0):
        return Vector((a(col, 0).x, y, top + up))

    # The raised bar: two arms from the pivot up to a crossbar, ready to snap.
    pivot, high = 34, a(17, 4).z - top
    for y in (-3.8, 3.8):
        wire([at(pivot, y, 0.5), at(19, y, high)], 0.42)
    wire([at(19, -3.8, high), at(19, 3.8, high)], 0.42)
    # The spring round the pivot.
    wire([at(pivot, -4.6, 0.6), at(pivot, 4.6, 0.6)], 0.3, 'steel:2')
    for y in (-2.6, -1.7, -0.8, 0.8, 1.7, 2.6):
        k.ring(at(pivot, y, 0.6), (0, 1, 0), 0.75, 0.26, 'steel')
    # The lower half of the bar, lying flat towards the back end.
    wire([at(pivot, -4.2, 0.3), at(8, -4.2, 0.3), at(8, 4.2, 0.3), at(pivot, 4.2, 0.3)], 0.34, 'steel:1')

    # The catch and its bait.
    wire([at(36, 0, 0.3), at(57, 0, 0.3)], 0.36, 'steel:1')
    k.box(at(50, 0, 0.3), (r(12), r(12), 0.4), 'steel:1', bevel=0.1)
    k.box(at(52, 0, 1.9), (r(8), r(9), 2.9), 'cheese', bevel=0.35, rot=(0, 0, 0.35))
    for c, y, up in ((50.5, -1.45, 1.7), (53.5, -1.4, 2.6)):
        k.plain(k.ball(at(c, y, up), 0.34, 'cheese:2'))
