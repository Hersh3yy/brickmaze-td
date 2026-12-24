"""
Ball Dash's hero: a Clockwork Corporal balancing on a toy basketball, traced off the
`ballRider`, `basketball` and `ballCorporal` sprites. The game draws the rider and the ball
apart, so the ball can roll under him; the Ball Corporal is both in one, for the menus.
"""

import math

from mathutils import Vector

from kit import Art

K = 0.22
LIFT = 1.1
# For the one-piece Ball Corporal; in the game each part is drawn at its own size.
RIDER_HEIGHT = 63 * K * LIFT
BALL_RADIUS = RIDER_HEIGHT * 0.3


def _ball(k, center):
    """
    An orange ball with its four seams: two great circles that cross on the side the camera
    sees, and a bowed loop towards the front and the back. Half a turn about y gives the same
    ball again, so half a turn of roll is the whole loop.
    """
    big = BALL_RADIUS
    c = Vector(center)
    k.ball(c, big, 'hide')
    n = 48

    def seam(at):
        points = [c + at(2 * math.pi * i / n) * big for i in range(n + 1)]
        k.plain(k.tube(points, big * 0.055, 'seam', segments=8))

    seam(lambda t: Vector((math.cos(t), math.sin(t), 0)))
    seam(lambda t: Vector((0, math.cos(t), math.sin(t))))
    for end in (-1, 1):

        def loop(t, end=end):
            # The angle from the x axis: wider across the sides than over the top.
            wide = math.radians(48 - 12 * math.cos(2 * t))
            return Vector((end * math.cos(wide), math.sin(wide) * math.cos(t), math.sin(wide) * math.sin(t)))

        seam(loop)


def _rider(k, floor):
    """The Corporal with his arms out for balance, his soles at height `floor`."""
    a = Art(K, 22, 63 + floor / (K * LIFT), LIFT)
    r = a.r

    # Legs, knees a little bent, the far foot behind; boots flat on the ball.
    for hip, knee, ankle, y, turn in (((20, 37), (18.5, 47), (18, 56), 2.2, (-8, 22)), ((23.5, 37), (27, 46.5), (25.5, 56), -2.2, (10, -20))):
        with k.leg(a(*hip, r(y)), turn):
            k.tube([a(*hip, r(y)), a(*knee, r(y * 1.3)), a(*ankle, r(y * 1.4))], [r(4.4), r(3.7), r(3.0)], 'G')
            k.box(a(ankle[0] + 1.5, 60.3, r(y * 1.4)), (r(8.6), r(5.4), r(5.6)), 'H', bevel=r(1.8))

    # Hips, belt, chest.
    with k.skin('G', voxel=0.1) as s:
        s.ball(a(21.5, 35.5), (r(6), r(6.8), r(4.6)))
        s.tube([a(21.5, 34), a(21.8, 27), a(22, 22)], [r(5.2), r(5.8), r(6)])
        s.ball(a(22, 21.5), (r(5.6), r(7.6), r(4.4)))
    k.lathe(a(21.6, 31), [(r(6.3), -r(1.5)), (r(6.9), 0), (r(6.3), r(1.5))], 'H:1')

    # Neck and face.
    k.tube([a(22, 20), a(22.4, 15)], r(2.6), 'G')
    with k.skin('G', voxel=0.1) as s:
        s.ball(a(23.8, 11.8), (r(5.6), r(5.2), r(5.6)))
        s.ball(a(25.8, 14.4), (r(3.6), r(3.4), r(2.8)))
        s.ball(a(29.4, 12.6), (r(1.5), r(1.2), r(1.3)))
    for y in (-1, 1):
        k.plain(k.ball(a(28.6, 11.6, y * r(2.6)), (r(1.1), r(1.2), r(1.6)), 'E'))
        k.ball(a(21.6, 12.4, y * r(4.8)), (r(1.3), r(0.9), r(1.7)), 'G')

    # The helmet, tipped a little back so the face shows.
    tip = (-0.34, 0, 1)
    hat = a(21.4, 8.4)
    dome = k.lathe(hat, [(r(8.6), -r(0.6)), (r(8.1), r(0.6)), (r(7.6), r(1.2)), (r(7.2), r(3.8)), (r(5.9), r(6.6)), (r(3.4), r(8.4)), (0, r(9))], 'H', axis=tip)
    brim = k.lathe(hat, [(r(7.7), r(0.8)), (r(8.9), -r(0.7)), (r(7.9), -r(1))], 'H:1', axis=tip)
    lining = k.lathe(hat, [(0, -r(0.7)), (r(7.8), -r(0.7))], 'H:1', axis=tip)
    k.unshaded(dome, brim, lining)

    # Arms straight out, one ahead and one behind, each a little to its own side.
    for shoulder, elbow, wrist, hand, y in (((25, 20.5), (30, 20), (35, 19.5), (38, 19), -1), ((19, 20.5), (12, 19.5), (6, 19), (2.5, 18.6), 1)):
        k.tube([a(*shoulder, r(y * 6)), a(*elbow, r(y * 6.4)), a(*wrist, r(y * 5.4))], [r(3.1), r(2.6), r(2.1)], 'G')
        k.ball(a(*hand, r(y * 5)), (r(2.6), r(1.8), r(1.7)), 'B')

    # The brass wind-up key in his back.
    k.tube([a(17, 26.5), a(10.5, 26.5)], r(1.1), 'K')
    for row in (23.2, 29.8):
        k.ring(a(9.5, row), (0.35, -1, 0), r(3), r(1), 'K')


def ball_rider(k):
    _rider(k, 0)


def basketball(k):
    # Centred on the origin: turn.py rolls it about its middle (see TOYS).
    _ball(k, (0, 0, 0))


def ball_corporal(k):
    _ball(k, (0, 0, BALL_RADIUS))
    # His soles sink a little into the curve of the ball.
    _rider(k, BALL_RADIUS * 2 - K * 1.5)
