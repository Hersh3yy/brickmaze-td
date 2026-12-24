"""
The five towers, traced off their sprites in app/lore/art.ts. Each uses `Art` to turn a cell
of its sprite (column, row) into a point, then gives the shape its width (y; the camera's
side is -y).
"""

import math

from mathutils import Vector

from kit import Art, inside


def clockwork_corporal(k):
    a = Art(0.335, 20, 59.5)
    r = a.r

    # The round base. His feet are cast onto it, so he walks by rocking from side to side.
    k.rock = (9, 5.5)
    k.lathe((0, 0, 0), [(0, 0), (5.5, 0), (5.85, 0.3), (5.9, 0.6), (5.7, 0.95), (5.3, 1.18), (4.8, 1.25), (0, 1.25)], 'H')

    # Legs in a firing stance: the left foot (far side) forward, the right one back.
    for hip, knee, ankle, y in (((17, 36), (15.5, 44), (12, 52), -1.7), ((23, 36), (27, 43.5), (27.5, 52), 1.7)):
        k.tube([a(*hip, y * 0.8), a(*knee, y), a(*ankle, y)], [r(4.8), r(3.9), r(3.0)], 'G')
    for col, y in ((13.5, -1.9), (28, 1.9)):
        k.box(a(col, 54, y), (r(10), r(7), r(5)), 'H', bevel=r(2.2))

    # Hips, belt, chest, and the pack on the back of the belt.
    with k.skin('G') as s:
        s.ball(a(20, 36), (r(6.8), r(7.6), r(5)))
        s.tube([a(20, 34), a(19, 29), a(19, 25)], [r(5.6), r(6.4), r(6.8)])
        s.ball(a(19, 25), (r(6.5), r(9.2), r(5)))
    k.lathe(a(20, 34), [(r(7.2), -r(1.7)), (r(7.9), 0), (r(7.2), r(1.7))], 'H:1')
    k.box(a(27, 34, -0.6), (r(2.4), r(3.4), r(3)), 'B', bevel=r(0.8))
    k.ball(a(10.5, 36, -1.2), (r(3), r(4), r(4.4)), 'H')

    # Neck and face.
    k.tube([a(21, 24), a(22, 19)], r(2.8), 'G')
    with k.skin('G') as s:
        s.ball(a(24, 15), (r(5.8), r(5.6), r(6)))
        s.ball(a(26, 17.5), (r(3.8), r(3.6), r(3)))
        s.ball(a(30, 15.5), (r(1.7), r(1.4), r(1.5)))
    for y in (-1, 1):
        k.plain(k.ball(a(28.9, 14.6, y * r(2.9)), (r(1.2), r(1.3), r(1.7)), 'E'))
        k.ball(a(22, 15.5, y * r(5.2)), (r(1.4), r(1), r(1.9)), 'G')
    k.plain(k.tube([a(29.2, 19, -r(1.3)), a(29.9, 19, 0), a(29.2, 19, r(1.3))], r(0.45), 'G:2'))

    # The helmet: a deep dome with a flared rim, tipped a little back so the face shows.
    tip = (-0.2, 0, 1)
    hat = a(21.6, 11.2)
    dome = k.lathe(hat, [(r(9.6), -r(0.6)), (r(9), r(0.6)), (r(8.4), r(1.4)), (r(8), r(4.4)), (r(6.6), r(7.6)), (r(3.8), r(9.8)), (0, r(10.5))], 'H', axis=tip)
    brim = k.lathe(hat, [(r(8.6), r(0.9)), (r(9.9), -r(0.7)), (r(8.8), -r(1.1))], 'H:1', axis=tip)
    lining = k.lathe(hat, [(0, -r(0.8)), (r(8.7), -r(0.8))], 'H:1', axis=tip)
    k.unshaded(dome, brim, lining)

    # The rifle, held to the right cheek.
    gun = -r(3.2)
    drop = 3
    g = lambda col, row, y=gun: a(col, row + drop, y)
    k.prism([g(c, rw) for c, rw in ((13, 20.5), (24, 20.5), (27, 22.5), (27, 26), (22, 25), (13, 27))], (0, r(3), 0), 'H')
    k.box(g(33.5, 24), (r(13), r(3.6), r(6.4)), 'B', bevel=r(0.8))
    k.tube([g(30.5, 20.5), g(31.5, 18.2), g(37, 18.2), g(38.5, 20.5)], r(0.95), 'B')
    k.prism([g(c, rw) for c, rw in ((33, 26.5), (37.5, 26.5), (39.5, 32), (35, 32.5))], (0, r(3), 0), 'H')
    k.tube([g(39, 22.6), g(46.5, 22.4)], [r(2.4), r(1.7)], 'B')
    k.tube([g(45, 21.6), g(57, 21.6)], r(1.15), 'B')
    k.tube([g(54.5, 21.5), g(55, 19.3)], r(0.9), 'H')

    # Arms: the near one folded to the grip, the far one reaching under the barrel.
    k.tube([a(17, 25, -r(8.6)), a(17.5, 33, -r(10.5)), a(27.5, 30, -r(6.5))], [r(3.8), r(3.1), r(2.5)], 'G')
    k.ball(a(29, 29, -r(5)), r(2.8), 'G')
    k.tube([a(20, 25, r(8.6)), a(30, 33, r(8)), a(40, 29, r(0.5))], [r(3.6), r(3), r(2.3)], 'G')
    k.ball(a(42, 28, gun), (r(3), r(2.8), r(2.6)), 'G')

    # The brass wind-up key in his back, turned a little so it shows from behind too.
    k.tube([a(15, 26.5), a(6.5, 26.5)], r(1.3), 'K')
    for row in (22.5, 30.5):
        k.ring(a(5, row), (0.35, -1, 0), r(3.6), r(1.15), 'K')


def marble_tipper(k):
    a = Art(0.30, 31, 41.5)
    r = a.r

    # Chassis, piston, rear flap.
    k.box(a(33, 32), (r(37), r(17), r(4)), 'O', bevel=r(0.8))
    k.tube([a(29, 31), a(33.5, 23)], r(1.5), 'N')
    # Black tyres with purple-grey hubs, at both sides.
    for col in (14.5, 43.5):
        k.tube([a(col, 35, -r(11)), a(col, 35, r(11))], r(1.4), 'i')
        for y in (-1, 1):
            k.disc(a(col, 35, y * r(13.5)), (0, 1, 0), r(7), r(5.4), 't', bevel=r(1.8))
            k.disc(a(col, 35, y * r(16.4)), (0, 1, 0), r(3.6), r(1.4), 'D')

    # Bumper and headlights at the cab end.
    k.box(a(4.5, 33), (r(5), r(27), r(4.6)), 'N', bevel=r(1.4))
    for y in (-1, 1):
        k.ball(a(4, 26.5, y * r(9)), (r(1.4), r(2.3), r(2.3)), 'Y')

    # The red cab, its nose sloped, windows all round.
    half = r(12.5)
    k.prism([a(c, rw) for c, rw in ((3.5, 33), (3.5, 21.5), (9.5, 11), (21, 11), (21, 33))], (0, half * 2, 0), 'F')
    for y in (-1, 1):
        k.prism([a(c, rw, y * (half + 0.06)) for c, rw in ((8, 20.5), (12, 13.5), (19, 13.5), (19, 20.5))], (0, 0.2, 0), 'u')
        k.plain(k.tube([a(13, 24, y * (half + 0.12)), a(17.5, 24, y * (half + 0.12))], r(0.7), 'F:2'))
        k.plain(k.tube([a(20.3, 12, y * half), a(20.3, 31, y * half)], r(0.5), 'F:2'))
    slope = Vector((-10.5, 0, 6)).normalized() * 0.1
    k.prism([a(c, rw, y) + slope for c, rw, y in ((4.8, 19.5, -r(10)), (8.6, 12.8, -r(10)), (8.6, 12.8, r(10)), (4.8, 19.5, r(10)))], slope, 'u')

    # The yellow bed, tipped up: floor, ribbed walls, headboard with its lip.
    wall = r(14)
    floor = [(24.5, 18), (53.5, 29)]
    top = [(28, 9.5), (57, 20.5)]
    k.prism([a(c, rw, y) for (c, rw), y in ((floor[0], -wall), (floor[1], -wall), (floor[1], wall), (floor[0], wall))], (0, 0, r(1.6)), 'O')
    side = [floor[0], top[0], top[1], floor[1]]
    for y in (-1, 1):
        k.prism([a(c, rw, y * wall) for c, rw in side], (0, r(2), 0), 'O')
        for t in (0.04, 0.27, 0.5, 0.73, 0.96):
            lo = (floor[0][0] + (floor[1][0] - floor[0][0]) * t, floor[0][1] + (floor[1][1] - floor[0][1]) * t)
            hi = (top[0][0] + (top[1][0] - top[0][0]) * t, top[0][1] + (top[1][1] - top[0][1]) * t)
            k.tube([a(lo[0] + 0.6, lo[1] - 1, y * (wall + r(1.1))), a(hi[0] - 0.6, hi[1] + 1, y * (wall + r(1.1)))], r(0.9), 'O:1')
        k.tube([a(*top[0], y * wall), a(*top[1], y * wall)], r(1.2), 'O')
    k.prism([a(c, rw, y) for c, rw, y in ((24.5, 18, -wall), (28, 9.5, -wall), (28, 9.5, wall), (24.5, 18, wall))], (r(1.8), 0, 0), 'O')
    k.tube([a(28, 9.5, 0), a(27, 4.5, 0), a(23, 2.5, 0)], r(1.5), 'O', flat=(2.4, 0.7))
    # The open tailgate hangs off the low end.
    k.tube([a(53, 29.5, -r(8)), a(58, 34, -r(8))], r(1), 'W')
    k.tube([a(53, 29.5, r(8)), a(58, 34, r(8))], r(1), 'W')

    # A heap of glass marbles, and one rolling off the tailgate.
    marbles = (
        (32, 10, -7, 'u'), (32.5, 9, 4, 'F'), (37, 9, -3, 'Y'), (38, 11.5, 8, 'u'), (37.5, 12, -9, 'S'), (41.5, 12.5, 1, 'L'),
        (43, 13.5, -8, 'u'), (44, 14, 8, 'F'), (47, 12.5, -1, 'u'), (48.5, 16, -8, 'O'), (49.5, 15.5, 7, 'L'), (52.5, 15.5, 0, 'u'),
        (53, 18.5, -7, 'F'), (55, 19, 6, 'S'), (40, 9, -1, 'u'), (34.5, 12.5, -2, 'L'), (50, 18.5, -1, 'S'), (45, 15, 0, 'Y'),
    )
    for col, row, y, key in marbles:
        k.ball(a(col, row, r(y)), r(3.1), key)
    k.ball(a(60.5, 29.5, -r(3)), r(3.3), 'u')
    k.plain(k.ball(a(60, 28.6, -r(5.8)), r(1.2), 'F'))


def humming_top(k):
    a = Art(0.29, 27.5, 63.5)
    r = a.r

    def z(row):
        return a(27.5, row).z

    # Steel tip, then a deep blue cone, so it shows under the body from above.
    k.lathe((0, 0, 0), [(0, z(63.3)), (r(2), z(58.5)), (r(2), z(56))], 'N')
    k.lathe((0, 0, 0), [(r(2.4), z(58.5)), (r(23), z(35)), (r(22), z(34)), (0, z(34))], 'I:1')

    # The striped body: one band per ring of the profile, rings on top as on the sides.
    profile = [
        (21, 35.5), (25.5, 34.5), (27.2, 33), (27.8, 31.5), (27.8, 29), (27, 27), (25.5, 25),
        (23, 23.5), (18.5, 21.8), (12, 20.6), (5, 20), (0, 19.8),
    ]
    colours = ['F', 'F', 'P', 'F', 'F', 'P', 'P', 'F', 'P', 'F', 'F']
    dotted = {2, 5}
    k.lathe((0, 0, 0), [(r(w), z(row)) for w, row in profile], 'P', segments=96, sharp=60,
            band=lambda i, j: 'F' if i in dotted and j % 10 < 2 else colours[i])

    # Wooden handle and its knob.
    k.tube([a(27.5, 20), a(27.5, 8)], r(2.1), 'W')
    k.ball(a(27.5, 5), (r(5.2), r(5.2), r(5)), 'Z')

    # Hum lines: they stay at the screen's left and right whichever way the top faces.
    with k.fixed():
        for side in (-1, 1):
            k.plain(k.tube([a(27.5 + side * 29, 43, -3), a(27.5 + side * 27.5, 47, -3), a(27.5 + side * 24.5, 50, -3)], r(0.75), 'E'))
            k.plain(k.tube([a(27.5 + side * 25, 53.5, -3), a(27.5 + side * 21.5, 55.5, -3)], r(0.75), 'E'))


def longneck(k):
    a = Art(0.33, 31, 56.5)
    r = a.r

    def paint_belly(p, n):
        # The pale front of the neck and chest, and the belly patch between the legs.
        chest = n.x > 0.55 and p.x > a(42, 0).x
        belly = n.z < -0.25 and a(19, 0).x < p.x < a(48, 0).x and p.z > a(0, 52).z
        return chest or belly

    spots = [inside(a(c, rw, y), (r(rad), r(rad), r(rad + 0.6))) for c, rw, y, rad in (
        (23.5, 32.5, -r(7), 3.4), (31, 30.5, -r(5), 3.6), (37, 31, -r(8), 3.0), (32, 34, -r(11), 2.2),
        (23.5, 32.5, r(7), 3.4), (31, 30.5, r(5), 3.6), (37, 31, r(8), 3.0),
    )]

    with k.skin('I:1', soften=8, paint=[('I:3', lambda p, n: any(s(p, n) for s in spots)), ('I:-1', paint_belly)]) as s:
        s.ball(a(31, 39.5), (r(15.5), r(11.5), r(10)))
        s.ball(a(41, 37), (r(9), r(9.5), r(10)))
        s.ball(a(22, 39), (r(9), r(9.5), r(8.5)))
        # Tail down to the floor behind.
        s.tube([a(21, 35), a(14, 43.5), a(9, 51), a(2, 55)], [r(6.5), r(4), r(2.6), r(1.0)])
        # Neck up and forward, then the head.
        s.tube([a(42, 37), a(47, 30), a(49.5, 20), a(50.5, 11), a(52.5, 7)], [r(7.5), r(4.6), r(3.5), r(3.3), r(3.6)])
        s.ball(a(54, 5.8), (r(6.2), r(5.6), r(5.4)))
        s.tube([a(55, 5), a(61, 5.8)], [r(3.4), r(2.4)])

    # The open lower jaw, the eyes and the nostrils.
    k.tube([a(52.5, 9.5), a(56, 11.6), a(60.5, 11.6)], [r(2.6), r(2.2), r(1.6)], 'I:1')
    k.plain(k.tube([a(55, 8.3), a(59, 8.6)], r(1.1), 'E'))
    for y in (-1, 1):
        k.plain(k.ball(a(56.5, 4.2, y * r(5)), (r(1.5), r(1.3), r(2)), 'E'))
        k.plain(k.ball(a(61.6, 4.6, y * r(2.1)), r(0.9), 'E'))

    # Four legs, the far pair a step ahead and a shade darker.
    for col, top, y, key, turn in (
        (22.5, 40, -r(7.5), 'I:1', (-20, 20)),
        (39, 40, -r(7.5), 'I:1', (20, -20)),
        (30.5, 43, r(7), 'I:1', (20, -20)),
        (46, 43, r(7), 'I:2', (-20, 20)),
    ):
        with k.leg(a(col, 38, y * 0.8), turn):
            k.tube([a(col, top, y * 0.8), a(col - 0.3, 48, y), a(col, 53.5, y)], [r(5), r(3.7), r(3.5)], key)
            k.lathe(a(col + 0.6, 56.5, y), [(0, 0), (r(4.6), 0), (r(4.4), r(2.6)), (r(2.6), r(4.2)), (0, r(4.2))], key)


def tin_dartbot(k):
    a = Art(0.305, 26, 63.5)
    r = a.r

    def block(c0, c1, row0, row1, width, key, bevel=1.0, y=0.0):
        lo = a(c0, row1)
        hi = a(c1, row0)
        k.box(((lo.x + hi.x) / 2, r(y), (lo.z + hi.z) / 2), (hi.x - lo.x, r(width), hi.z - lo.z), key, bevel=r(bevel))

    # Feet and legs.
    for y in (-7, 7):
        block(18, 33, 58.5, 63.5, 10, 'T', 1.4, y)
        block(19, 29, 49, 59, 8, 'T', 1.0, y)
        k.ball(a(24, 54, r(y * 1.62)), (r(1.3), r(0.9), r(1.3)), 'i')

    # Torso with a waist plate, and the launcher hatch on its front.
    block(16, 36, 28, 50, 25, 'T', 1.6)
    block(16.5, 35.5, 48, 51, 23, 'i', 0.8)
    block(35.2, 37, 31.5, 45, 17, 'i', 0.8)
    for y in (-10.5, 10.5):
        for row in (31.5, 46.5):
            k.plain(k.ball(a(34, row, r(y * 1.2)), r(1), 'i'))
    for row in (31.5, 46.5):
        for col in (19, 33):
            k.plain(k.ball(a(col, row, -r(12.5)), r(1), 'i'))

    # Red shoulders, ribbed arms, grabber hands.
    for y in (-1, 1):
        block(18, 29, 27.5, 35.5, 8.5, 'F', 3, y * 16.5)
        arm = y * r(16.5)
        k.tube([a(23.5, 35, arm), a(23.5, 46, arm)], r(3), 'T')
        for row in (38, 41, 44):
            k.plain(k.ring(a(23.5, row, arm), (0, 0, 1), r(3.1), r(0.8), 'T:2'))
        k.ball(a(23.5, 49, arm), (r(3.8), r(3.4), r(3)), 'N')
        for col in (21, 27):
            k.tube([a(col, 49, arm), a(col, 53, arm), a(col + (1 if col < 24 else -1), 54, arm)], r(1.1), 'N')

    # Neck and the square head, lamp eyes and a grille in front, a bolt on each side.
    block(19, 30, 24, 28.5, 14, 'i', 0.6)
    block(13, 33, 10, 25, 22, 'T', 1.4)
    face = a(33, 0).x
    for y in (-5.2, 5.2):
        k.plain(k.disc((face + 0.1, r(y), a(0, 15.5).z), (1, 0, 0), r(3.8), r(1.8), 'Z'))
        k.plain(k.disc((face + 0.35, r(y), a(0, 15.5).z), (1, 0, 0), r(2.6), r(1.6), 'X'))
        k.plain(k.ball((face + 0.75, r(y * 0.92), a(0, 15.8).z), r(0.9), 'E'))
    k.plain(k.box((face + 0.12, 0, a(0, 21.8).z), (0.3, r(15), r(3.6)), 'i:1'))
    for y in (-4.5, -1.5, 1.5, 4.5):
        k.plain(k.box((face + 0.28, r(y), a(0, 21.8).z), (0.2, r(1.6), r(2.2)), 'N'))
    for y in (-1, 1):
        k.disc(a(20, 17, y * r(11.3)), (0, 1, 0), r(4), r(2), 'N')

    # Antenna with its red bulb.
    k.lathe(a(23, 10), [(r(4), 0), (r(3.4), r(1.4)), (0, r(2))], 'N')
    k.tube([a(23, 9), a(23, 4)], r(0.9), 'i')
    k.ball(a(23, 3), (r(2.2), r(2.2), r(2.6)), 'F')

    # The dart launcher in its chest: tube, muzzle, dart and suction cup.
    k.tube([a(35, 37), a(43, 37)], r(4.6), 'T')
    k.disc(a(43.5, 37), (1, 0, 0), r(5.6), r(3), 'N')
    k.lathe(a(45, 37), [(0, 0), (r(4.8), 0), (r(2), r(4)), (0, r(4))], 't', axis=(1, 0, 0))
    k.tube([a(47, 37), a(50.5, 37)], r(1.2), 'P')
    k.lathe(a(49.5, 37), [(0, 0), (r(2.2), 0), (r(6.4), r(3.6)), (r(6.2), r(4.6)), (r(2.8), r(3.6)), (0, r(3.6))], 'F', axis=(1, 0, 0))

    # The brass winding key in its back.
    k.tube([a(16, 37), a(7, 37)], r(1.2), 'K')
    for row in (33.5, 40.5):
        k.ring(a(5, row), (0.35, -1, 0), r(2.9), r(1.4), 'K')
