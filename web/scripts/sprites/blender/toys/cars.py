"""
The toy cars of Button Run. They have no sprite to trace: the Pullback Racer follows its
voxel model in app/lore/house.ts (20 long, 12 wide, 8 tall), with its corners rounded off.
"""


def pullback_racer(k):
    # Fat rubber tyres on tin hubs.
    for x in (-5, 5.2):
        for side in (-1, 1):
            k.disc((x, side * 3.9, 1.9), (0, 1, 0), 1.9, 2.0, 't', bevel=0.5)
            k.disc((x, side * 4.95, 1.9), (0, 1, 0), 0.95, 0.35, 'N')

    # One smooth red shell: a broad tail, a waist between the wheels, a low round nose. The
    # white racing stripe is painted down the middle of its top.
    with k.skin('F', paint=(('X', lambda p, n: abs(p.y) < 0.75 and n.z > 0.25),), voxel=0.12) as s:
        s.ball((-4.2, 0, 2.7), (4.0, 3.0, 1.5))
        s.tube([(-6.5, 0, 2.3), (0, 0, 2.3), (7.2, 0, 1.9)], [2.6, 2.7, 2.1], flat=(1.05, 0.5))
        s.ball((7.0, 0, 1.9), (2.3, 2.3, 0.95))
        # Mudguards over the wheels.
        for x in (-5, 5.2):
            for side in (-1, 1):
                s.ball((x, side * 2.7, 3.0), (2.3, 1.0, 0.95))

    # The blue bubble canopy.
    k.ball((-0.8, 0, 3.5), (3.0, 2.0, 1.9), 'I')

    # A dark wing on two posts at the back, and two headlights.
    for side in (-1, 1):
        k.tube([(-6.8, side * 1.7, 3.2), (-7.2, side * 1.7, 5.0)], 0.32, 'N')
        k.plain(k.ball((8.5, side * 1.35, 2.2), (0.55, 0.65, 0.55), 'Y'))
    k.box((-7.3, 0, 5.3), (2.1, 6.4, 0.55), 'i', bevel=0.2)
