"""
Every modelled toy: its sprite's art id -> (builder, directions). A third entry is the radius
of something that rolls: its frames are steps of half a turn forward instead of directions.
"""

from . import cars, dash, mice, siege, towers

TOWER_DIRS = 16
WALK_DIRS = 8

TOYS = {
    'clockworkCorporal': (towers.clockwork_corporal, TOWER_DIRS),
    'marbleTipper': (towers.marble_tipper, TOWER_DIRS),
    'hummingTop': (towers.humming_top, TOWER_DIRS),
    'longneck': (towers.longneck, TOWER_DIRS),
    'tinDartbot': (towers.tin_dartbot, TOWER_DIRS),
    'scamp': (mice.scamp, WALK_DIRS),
    'nibbler': (mice.nibbler, WALK_DIRS),
    'capshield': (mice.capshield, WALK_DIRS),
    'scurrier': (mice.scurrier, WALK_DIRS),
    'sugarlump': (mice.sugarlump, WALK_DIRS),
    # The voxel set calls this one ratKing; its art is cellarKing.
    'cellarKing': (mice.cellar_king, WALK_DIRS),
    'paperPilot': (mice.paper_pilot, WALK_DIRS),
    'herald': (mice.herald, WALK_DIRS),
    'mendwife': (mice.mendwife, WALK_DIRS),
    # Hallway Siege only.
    'bigRex': (siege.big_rex, WALK_DIRS),
    'tinTitan': (siege.tin_titan, WALK_DIRS),
    'spitballer': (siege.spitballer, WALK_DIRS),
    'gnawer': (siege.gnawer, WALK_DIRS),
    'sprungTrap': (siege.sprung_trap, WALK_DIRS),
    # Button Run's car; it has no sprite, only a voxel model.
    'pullbackRacer': (cars.pullback_racer, 24),
    # Ball Dash's hero, in two parts and in one.
    'ballRider': (dash.ball_rider, WALK_DIRS),
    'basketball': (dash.basketball, 8, dash.BALL_RADIUS),
    'ballCorporal': (dash.ball_corporal, WALK_DIRS),
}
