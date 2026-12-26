"""A parting and grooving tool. The cutting edge is at the origin, the shank rises along +Z, the rake face looks to -Y: that is the viewer."""
import math

import bmesh
from chuck import cap_screw
from forge import TAU, box, carve, check, join, lathe, move, prism, shift, soften, solid, spin
from shade import shade

"""Half the width of the insert, and where the blade ends and the head begins."""
HALF, ROOT = 1.2, 38.0


def half_width(z):
    return math.sqrt(max(0.0, HALF**2 - (HALF - z) ** 2)) if z < HALF else HALF - (z - HALF) * 0.02


"""The chip breaker along the insert: distance from the tip, depth. A trough behind the edge, then the wall that curls the chip."""
WALL = [(1.9, 0.27), (2.35, 0.26), (2.7, 0.2), (2.95, 0.08), (3.15, -0.05), (3.35, -0.13), (3.6, -0.16), (4.2, -0.16), (5.2, -0.16), (6.9, -0.16)]


def rake(x, z, floor):
    """How deep the rake face lies: a narrow flat land along the edge, then down to `floor`."""
    edge = HALF - math.hypot(x, HALF - z) if z < HALF else half_width(z) - abs(x)
    return min(floor, max(0.0, edge - 0.14) * 0.5)


def insert(across=16, deep=4.4):
    # The rows bend back in the middle, so that the wall is a clean V.
    rows = [(HALF * (1 - math.cos(math.pi / 2 * i / 8)), 0.3, 0) for i in range(9)] + [(z, floor, min(1, i / 2) * 0.5) for i, (z, floor) in enumerate(WALL)]
    bm = bmesh.new()
    top, low = [], []
    for z, floor, bend in rows:
        w = max(half_width(z), 0.05)
        shares = [math.sin(math.pi / 2 * (2 * j / across - 1)) for j in range(across + 1)]
        backs = [z - bend * abs(s) * w for s in shares]
        top.append([bm.verts.new((half_width(b) * s if b > HALF else w * s, rake(w * s, z, floor), b)) for s, b in zip(shares, backs)])
        lean = 0.12 * deep * max(0.0, 1 - z / 3)
        low.append([bm.verts.new((w * s * 0.9, deep, b + lean)) for s, b in zip(shares, backs)])
    for i in range(len(rows) - 1):
        for j in range(across):
            bm.faces.new((top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]))
            bm.faces.new((low[i][j], low[i + 1][j], low[i + 1][j + 1], low[i][j + 1]))
        for j, order in ((0, 1), (across, -1)):
            bm.faces.new((top[i][j], top[i + 1][j], low[i + 1][j], low[i][j])[::order])
    for k, order in ((0, 1), (-1, -1)):
        for j in range(across):
            bm.faces.new((top[k][j], low[k][j], low[k][j + 1], top[k][j + 1])[::order])
    tip = solid('insert', bm, 'insert')
    waist = box('waist', (-0.82, 0.25, 5.6), (0.82, deep, 16.5), 'insert')
    return [shade(tip, turned=False), shade(soften(waist, 0.12, 2), turned=False)]


def concave(e):
    return not e.is_convex


def blade():
    """One piece of steel from the mouth that holds the insert up to the shank."""
    # They end just inside the head, and so does the shank: deeper in, the bake would take them for an edge.
    into = ROOT - 1.5
    under = [(4.45, 3.4), (4.45, 16.8), (0.5, 16.8), (0.5, into), (26, into), (26, 17), (11, 3.4)]
    over = [(-0.2, 5.3), (-0.35, 16.6), (-0.35, into), (-4.2, into), (-4.2, 11), (-3.1, 7.2), (-1.2, 5.3)]
    lips = [prism('lip', outline, -0.96, 0.96, 'holder', 'X') for outline in (under, over)]
    # Seen by the viewer: straight on the side of the chuck, slanted on the other, so that a chip finds its way out.
    face = [(-4.2, ROOT - 3), (3.4, ROOT - 3), (14.5, ROOT + 8.5), (14.5, 66), (-6.6, 66), (-6.6, ROOT - 0.6)]
    head = prism('head', face, -4.4, 26, 'holder', 'Y')
    carve(head, prism('heel', [(8, ROOT - 9), (40, ROOT - 9), (40, ROOT + 23)], -20, 30, 'holder', 'X'))
    soften(head, 0.7, 2, keep=concave)
    # The mouth is a saw cut that ends in a round hole, so that the upper lip can bend down on the insert.
    carve(head, box('saw', (-9, -0.35, ROOT - 5), (20, 0.5, 58), 'pocket'))
    carve(head, move(lathe('stop', [(0, -10), (2.1, -10), (2.1, 18), (0, 18)], 'pocket', 24), spin(math.pi / 2, 'Y'), shift(0, 0.1, 58)))
    carve(head, move(lathe('sink', [(0, 0), (5.7, 0), (5.7, 9), (0, 9)], 'pocket', 40), spin(math.pi / 2, 'X'), shift(4.2, 1.4, 52)))
    shank = box('shank', (-6, 0, 65), (14, 20, 176), 'shank')
    return [soften(lip, 0.3, 2, keep=concave) for lip in lips] + [head, soften(shank, 0.7, 2)]


def post():
    """The block of the tool post, with the set screws that hold the shank."""
    block = box('post', (-17, -13, 88), (25, 33, 178), 'holder')
    carve(block, box('bed', (-30, -0.4, 80), (14.4, 20.4, 190), 'pocket'))
    screws = []
    for z in (109, 131, 153):
        carve(block, move(lathe('tap', [(0, 0), (5.1, 0), (5.1, 20), (0, 20)], 'pocket', 32), spin(math.pi / 2, 'X'), shift(4, 1, z)))
        screws.append(move(cap_screw('set', 5, 12, 5, 5, z * 0.7, 0.9, seg=20), spin(math.pi / 2, 'X'), shift(4, -3.4, z)))
    return [soften(block, 0.9, 2, keep=concave)], screws


def build():
    parts = [shade(part, turned=False) for part in blade()]
    blocks, screws = post()
    screws.append(move(cap_screw('clamp', 5, 5.6, 5, 3.4, 0.5, seg=28), spin(math.pi / 2, 'X'), shift(4.2, 1.2, 52)))
    parts += [shade(part, turned=False) for part in blocks + screws]
    return {'tool': check(join('tool', insert() + parts))}
