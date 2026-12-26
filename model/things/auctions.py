"""A jeweller's gift box: polished copper, brushed lid, red satin. Run: python -I auctions.py WORKFOLDER"""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from atlas import save
from bow import HALF, SWELL, TURN, bow

COPPER, BRUSHED, SATIN, LIT = tone((0.95, 0.4, 0.262), 0.15), tone((0.95, 0.43, 0.295), 0.24), tone((0.46, 0.011, 0.021), 0.2), tone((1, 1, 1), 1)
DISCS, FELT = tone((0.95, 0.42, 0.28), 0.2), tone((0.2, 0.13, 0.095), 0.45)
DISC, FLOOR, RIM, HEM, TOP = 8.6, 12.0, 50.6, 48.4, 62.8  # top of the disc it stands on, bottom of the box, its upper edge, lower edge of the lid, top of the lid
DEEP = RIM - 13  # where the light lies in the box
BODY, LID, WIDE = 38.8, 2 * HALF, 9.0  # sizes across, width of the ribbon
ASIDE = -4.6  # degrees the tied gift is turned further, so that the lamp lies across its front in every position of the sway


def pillow(a, b, lift, count=5):
    """A straight side that swells a little: flat metal reflects one flat grey."""
    t = np.linspace(-1, 1, count + 1)[1:-1]
    return [(a[0] + (b[0] - a[0]) * (x + 1) / 2 + lift * (1 - x * x), a[1] + (b[1] - a[1]) * (x + 1) / 2) for x in t]


def body():
    outline = slab(BODY, BODY, 2.4, bulge=SWELL, steps=3, longest=4.5)
    side = fillet([(-1.4, FLOOR), (0, FLOOR, 1.1), *pillow((0, FLOOR + 1.1), (0, RIM - 0.5), 0.3), (0, RIM, 0.5), (-1.6, RIM, 0.35), (-1.6, RIM - 0.6)], 0.4, 3)
    return [moulding(outline, side, COPPER, marks=1), cap(outline, -1.4, FLOOR, FELT, up=-1, dens=0.2)]


def lamp():
    """What shines when the lid is up: a plate deep in the box, and its light on the copper walls. It gets redder and darker towards the rim and into the corners."""
    outline = slab(BODY, BODY, 2.4, bulge=SWELL, steps=2, longest=4.5)
    walls = moulding(outline, fillet([(-1.6, y) for y in np.linspace(RIM - 0.6, DEEP - 0.5, 6)], 0), LIT, dens=0.1)
    deep = np.clip((RIM + 1 - walls.p[:, 1:2]) / (RIM + 1 - DEEP), 0, 1); aside = np.abs(walls.p[:, [0, 2]]).min(axis=1, keepdims=True) / (BODY / 2 - 1.6)
    shine = deep ** [1.2, 1.7, 2.4] * (1 - 0.65 * np.minimum(aside, 1) ** 3)
    return [cap(outline, -1.55, DEEP, LIT, dens=0.2), replace(walls, c=np.hstack([shine, np.ones_like(deep)]))]


def lid():
    outline = slab(LID, LID, 3.1, bulge=SWELL, steps=4, longest=6)
    skirt = fillet([(-1.1, HEM + 2), (-1.1, HEM, 0.2), (0.36, HEM, 0.32), (0.36, HEM + 1.7, 0.5), (0, HEM + 2.2, 0.5), *pillow((0, HEM + 2.4), (0, TOP - 1.9), 0.12, 3), (0, TOP, 1.8), (-2.4, TOP)], 0.3, 3)
    return [moulding(outline, skirt, BRUSHED), cap(outline, -2.4, TOP, BRUSHED, rings=5, dome=0.45)]


def stand():
    """Four turned balls under the corners, and the disc they rest on. The disc shows the rings of a fine turning cut, closer than the marks of a mill."""
    ball = [(1.05, DISC), *[(1.95 * math.cos(a), DISC + 1.55 + 1.95 * math.sin(a)) for a in np.radians(np.linspace(-52, 48, 8))], (1.3, FLOOR - 0.35), (1.6, FLOOR - 0.3, 0.1), (1.6, FLOOR + 0.1)]
    feet = [move(turned(ball, COPPER, 0.2, 1, seg=16), (x, 0, z)) for x in (-15, 15) for z in (-15, 15)]
    top = cap(ring(), 27.0, DISC, DISCS, dens=0.7)
    return [*feet, turned([(25.0, DISC - 1.4), (27.5, DISC - 1.4, 0), (27.5, DISC, 0.5), (27.0, DISC)], DISCS, dens=0.5), replace(top, g=np.stack([np.zeros(len(top.p)), 2.5 * np.linalg.norm(top.uv, axis=1)], 1))]


def strap(path, normal, wide, look, thick=0.42, crown=0.1):
    """A ribbon laid over a line in the plane of `path` (outwards, up). `wide` may change on the way.
    It is shaded as if it swelled more than it does: satin that is quite flat shows one flat red."""
    wide = np.broadcast_to(np.asarray(wide, float), len(path)) / 2; r = thick / 2; p, n = [], []
    half = [(-1, r * math.sin(t) + r, -math.cos(t), math.sin(t)) for t in (-1.2, 0, 0.8)] + [(x, thick + crown * (1 - x * x), 0.28 * x, 1) for x in (-0.94, -0.5, 0)]
    section = half + [(-x, h, -a, b) for x, h, a, b in half[-2::-1]]
    for (o, y), (m0, m1), w in zip(path, normal, wide):
        p.append([(x * w, y + m1 * h, o + m0 * h) for x, h, a, b in section]); n.append([(a, m1 * b, m0 * b) for x, h, a, b in section])
    piece = sheet(np.array(p), unit(np.array(n)), look=look); across = np.tile([x * 5 for x, *_ in section], len(path))
    return replace(piece, g=np.stack([piece.uv[:, 0], across], 1))


def ribbons():
    side = BODY / 2 + SWELL - 0.02
    up = [divide(*fillet([(side - 2.2, FLOOR - 0.02), (side, FLOOR - 0.02, 1.1), *[(side + x, y) for x, y in pillow((0, FLOOR + 1.1), (0, RIM - 0.5), 0.3)], (side, RIM - 0.4)], 1.1, 3)[0], 9)]
    taut = SATIN * [0.64, 0.5, 0.5, 1]  # stretched flat, it looks straight into the lamp
    straps = [strap(q, n, WIDE, taut) for q, n in up]
    half = LID / 2 + SWELL - 0.02
    over = fillet([(half + 0.37, HEM + 0.05), (half + 0.37, HEM + 1.7), (half, TOP, 1.8), (0, TOP + 0.42)], 1.8, 5)[0]  # taut from the hem to the edge of the top
    q, n = divide(*over, 3.2)
    straps_lid = [strap(q, n, WIDE - 2.6 * np.clip(1 - np.abs(q[:, 0]) / 9, 0, 1) ** 1.5, taut)]
    around = lambda pieces: [move(piece, turn=about(UP, 90 * k)) for piece in pieces for k in range(4)]
    return around(straps), around(straps_lid)


def build(work):
    below, above = ribbons()
    return {'body': {'metal': body() + stand(), 'satin': below, 'light': lamp()}, 'lid': {'metal': lid(), 'satin': above},
            'bow': {'satin': [move(piece, turn=about(UP, -TURN)) for piece in bow(f'{work}/bow.npz', SATIN, TOP + 0.62)]}}


def face(model, degrees):
    """Turns everything, so that the broad side looks into the light."""
    return {node: {mat: [move(piece, turn=about(UP, degrees)) for piece in pieces] for mat, pieces in mats.items()} for node, mats in model.items()}


if __name__ == '__main__': save('auctions', face(build(sys.argv[1]), TURN + ASIDE), sys.argv[1])
