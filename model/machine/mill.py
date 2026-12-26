"""A ball-nose end mill in a small live spindle. The tip is at the origin and the spindle rises along +Z."""
import math

import bmesh
from forge import DRILLED, TAU, box, carve, check, join, lathe, move, prism, shift, soften, solid, spin
from chuck import cap_screw
from mathutils import Vector
from shade import shade

R, FLUTES, EDGE_END, RUNOUT = 4.0, 4, 21.0, 27.0
LEAD = TAU * R / math.tan(math.radians(36))
"""One tooth, from its cutting edge forward into the flute and on to the back of the next one: share of the pitch, share of the radius."""
TOOTH = [(0, 1.0), (-0.012, 0.93), (-0.012, 0.84), (0.01, 0.74), (0.07, 0.645), (0.18, 0.585), (0.31, 0.575), (0.43, 0.625), (0.54, 0.72), (0.635, 0.845), (0.685, 0.925), (0.75, 0.957), (0.87, 0.982)]
"""Which corners of a tooth belong to one smooth face: the flute, the clearance behind its heel, the land behind the edge."""
FACES = [(0, 10), (10, 11), (11, len(TOOTH))]
"""Rows of points: over the ball, along the teeth, and where the flutes run out."""
BALL, ALONG, OUT = 12, 30, 9


def outline():
    """How far along its outline every corner of a tooth lies, in millimetres. The last one is the edge of the next tooth."""
    spots = [spin(-share / FLUTES * TAU) @ Vector((size * R, 0, 0)) for share, size in TOOTH + [(1, 1.0)]]
    return [sum((b - a).length for a, b in zip(spots[:i], spots[1:])) for i in range(len(spots))]


WAY = outline()


def place(tooth, i, z):
    """Where a corner goes on the sheet: every tooth is a strip, as if it were untwisted. Unwrapped by angle it would fall into splinters."""
    up = R * math.acos(1 - min(z, R) / R) + max(0, z - R) / math.cos(math.radians(36))
    return 1 + tooth * (WAY[-1] + 2) + WAY[i], 1 + up, 1


def spot(t, k):
    """The k-th corner of the ring in row t, which need not be a whole number."""
    if t < BALL:
        z = R * (1 - math.cos(math.pi / 2 * t / BALL))
    else:
        z = R + (EDGE_END - R) * (t - BALL) / ALONG if t < BALL + ALONG else EDGE_END + (RUNOUT - EDGE_END) * (t - BALL - ALONG) / OUT
    tooth, i = divmod(k, len(TOOTH))
    share, size = TOOTH[i]
    reach = math.sqrt(max(0.0, R * R - (R - z) ** 2)) if z < R else R
    fill = 0 if z < EDGE_END else ((z - EDGE_END) / (RUNOUT - EDGE_END)) ** 1.6
    # A right-hand helix that cuts clockwise, seen from the spindle: the flute runs ahead of the edge.
    a = (z / LEAD - (tooth + share) / FLUTES) * TAU
    r = reach * (size + (1 - size) * fill)
    return Vector((r * math.cos(a), r * math.sin(a), z))


def helical(ob):
    """Gives the teeth their place on the sheet and the normals of the true screw surface. Averaged over the facets, the light in the flutes would wobble."""
    data, n, end = ob.data, FLUTES * len(TOOTH), BALL + ALONG + OUT
    normals = [corner.vector.copy() for corner in data.corner_normals]
    strip = data.attributes.new('strip', 'FLOAT_VECTOR', 'CORNER').data
    for p in data.polygons:
        spots = [divmod(v - 1, n) for v in p.vertices]
        if all(row == end - 1 for row, _ in spots):
            continue
        around = {k for row, k in spots if row >= 0}
        left = n - 1 if around == {0, n - 1} else min(around)
        first, last = next(face for face in FACES if face[0] <= left % len(TOOTH) < face[1])
        tooth = left - left % len(TOOTH)
        for loop, v, (row, k) in zip(p.loop_indices, p.vertices, spots):
            t, i = row + 1, left - tooth + (row >= 0 and k != left)
            strip[loop].vector = place(tooth // len(TOOTH), i, data.vertices[v].co.z)
            if row < 0:
                normals[loop] = Vector((0, 0, -1))
                continue
            chords = [(spot(t, tooth + j + 1) - spot(t, tooth + j)).normalized() for j in (max(first, i - 1), min(last - 1, i))]
            climb = spot(min(t + 0.1, end), tooth + i) - spot(t - 0.1, tooth + i)
            normals[loop] = climb.cross(chords[0] + chords[1]).normalized()
    data.normals_split_custom_set(normals)
    return ob


def cutter():
    bm = bmesh.new()
    tip = bm.verts.new((0, 0, 0.02))
    rings = [[bm.verts.new(spot(t, k)) for k in range(FLUTES * len(TOOTH))] for t in range(1, BALL + ALONG + OUT + 1)]
    n = len(rings[0])
    for i in range(n):
        bm.faces.new((tip, rings[0][i], rings[0][(i + 1) % n]))
    for low, high in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((low[i], low[j], high[j], high[i]))
    bm.faces.new(rings[-1])
    teeth = helical(shade(solid('cutter', bm, 'carbide'), turned=False, sharp=62))
    shank = shade(lathe('stem', [(0, RUNOUT - 0.05), (R, RUNOUT - 0.05), (R, 52), (0, 52)], 'carbide', 40))
    return [teeth, shank]


def nut():
    """A small collet nut: six flats milled into a turned ring, and the slit collet inside."""
    ring = lathe('nut', [(4.6, 47.4), (7.4, 46), (9.6, 46), (11.6, 48.4), (11.6, 64), (4.6, 64)], 'nut', 72, loop=True)
    flats = [move(box('flat', (10.7, -7, 52), (14, 7, 66), 'nut'), spin(TAU * k / 6)) for k in range(6)]
    carve(ring, *flats)
    soften(ring, 0.28, 2, keep=lambda e: not e.is_convex)
    collet = lathe('collet', [(R + 0.02, 52), (R + 0.02, 46.7), (R + 0.3, 46.45), (7.1, 46.45), (7.6, 46.9), (7.6, 52)], 'spindle', 48, loop=True)
    carve(collet, *[move(box('slit', (3, -0.28, 40), (9, 0.28, 54), 'pocket'), spin(TAU * (k + 0.5) / 8)) for k in range(8)])
    nose = lathe('nose', [(0, 63), (10.6, 63), (10.6, 70.6), (13.4, 71.4), (13.4, 78), (0, 78)], 'spindle', 72)
    return [shade(ring), shade(collet), shade(soften(nose, 0.35, 2, keep=lambda e: not e.is_convex))]


def spindle():
    front = lathe('front', [(13.9, 74.5), (18.2, 74.5), (20.8, 77.2), (20.8, 84), (13.9, 84)], 'nut', 72, loop=True)
    holes = [move(lathe('sink', [(0, 72), (1.9, 72), (1.9, 77), (0, 77)], DRILLED, 16), shift(16.4), spin(TAU * k / 6)) for k in range(6)]
    carve(front, *holes)
    soften(front, 0.35, 2, keep=lambda e: not e.is_convex)
    case = lathe('case', [(0, 84.4), (20.2, 84.4), (21, 85.2), (21, 104), (20.2, 104.6), (20.2, 106.4), (21, 107), (21, 176), (26, 181), (26, 215), (0, 215)], 'spindle', 72)
    soften(case, 0.3, 2, keep=lambda e: not e.is_convex)
    screws = [move(cap_screw('pin', 1.75, 1.8, 1.5, 1.0, k * 0.8, 0.25, seg=18), spin(math.pi, 'X'), shift(16.4, 0, 76.6), spin(TAU * k / 6)) for k in range(6)]
    return [shade(front), shade(case)] + [shade(s, turned=False) for s in screws]


def build():
    return {'cutter': check(join('cutter', cutter() + nut())), 'spindle': check(join('spindle', spindle()))}
