"""The front of the headstock: a steel spindle nose, the bolted cover of its bearing and the painted casting. It begins 76 mm behind the face of the chuck.
In the machine -X is up and -Y is where the visitor stands."""
import math

import bmesh
from atlas import FAR
from forge import DRILLED, TAU, carve, check, join, lathe, move, shift, soften, solid, spin
from mathutils import Matrix
from shade import shade

BOLTS = 8
"""Where the casting's flat wall stands, and how far it reaches: up, towards the visitor, down out of the picture, to the back."""
WALL, REACH = -196.0, (-128, -136, 460, 136)


def wall(corner=26, edge=11, back=-900, steps=5):
    """A block with round corners whose front edge is as round as sand leaves it."""
    up, near, down, away = REACH
    middles = ((up + corner, near + corner), (down - corner, near + corner), (down - corner, away - corner), (up + corner, away - corner))
    turns = [(k, math.pi + TAU / 4 * (k + i / steps)) for k in range(4) for i in range(steps + 1)]
    bends = [TAU / 4 * i / steps for i in range(steps + 1)]
    levels = [(corner - edge * (1 - math.sin(a)), WALL - edge * (1 - math.cos(a))) for a in bends] + [(corner, FAR), (corner, back)]
    bm = bmesh.new()
    rings = [[bm.verts.new((middles[k][0] + r * math.cos(a), middles[k][1] + r * math.sin(a), z)) for k, a in turns] for r, z in levels]
    for one, two in zip(rings, rings[1:]):
        for i in range(len(one)):
            j = (i + 1) % len(one)
            bm.faces.new((one[i], one[j], two[j], two[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return solid('wall', bm, 'paint')


def boss():
    """The round part of the casting around the front bearing. It grows out of the wall in one sweep, as it was poured."""
    flare = [(78 + 34 * (1 - math.cos(a)), WALL + 34 - 34.6 * math.sin(a)) for a in (TAU / 4 * i / 7 for i in range(8))]
    round_ = lathe('boss', [(0, -104.6), (74.4, -104.6), (75.6, -105.8), *flare, (0, flare[-1][1])], 'paint', 84)
    return soften(round_, 0.7, 2, angle=40, keep=lambda e: min(v.co.z for v in e.verts) < -110)


def oiler():
    """A brass ball oiler, where the hand with the oil can reaches it."""
    ob = lathe('oiler', [(0, 1.1), (1.6, 0.7), (2.0, 0.1), (3.4, 0.5), (4.0, 0.0), (4.0, -3), (0, -3)], 'brass', 28)
    return move(ob, spin(-math.pi / 2, 'Y'), shift(-77.6, 0, -136), spin(0.5))


def build():
    nose = lathe('nose', [(30, -92), (58, -92), (58, -84), (68, -83), (68, -76.02), (30, -76.02)], 'spindle', 72, loop=True)
    cover = lathe('cover', [(59, -104), (81, -104), (81, -93), (79, -91), (62, -91), (59, -93)], 'paint', 84, loop=True)
    carve(cover, *[move(lathe('sink', [(0, -99.4), (7, -99.4), (7, -80), (0, -80)], DRILLED, 28), shift(71), spin(TAU * k / BOLTS)) for k in range(BOLTS)])
    parts = [shade(soften(part, width, 2, keep=lambda e: not e.is_convex)) for part, width in ((nose, 0.5), (cover, 0.8))]
    parts += [shade(part, turned=False, sharp=sharp) for part, sharp in ((boss(), 34), (wall(), 34), (oiler(), 50))]
    return {'housing': check(join('housing', parts))}


def places():
    return [(f'bolt_h_{k + 1}', 'nose', spin(TAU * k / BOLTS) @ shift(71, 0, -99.4) @ spin(k) @ Matrix.Scale(0.8, 4)) for k in range(BOLTS)]
