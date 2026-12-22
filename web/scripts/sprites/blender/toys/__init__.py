"""Every Lights Out toy: its sprite's art id -> (builder, directions)."""

from . import mice, towers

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
}
