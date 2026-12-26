"""An apartment house of six floors, milled from brass and patinated bronze, on its own piece of ground.
Run: python -I residents.py WORKFOLDER"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from atlas import save
from house import *
from kit import UP, about, block, brick, fillet, join, lit, move, moulding, quad, ring, tone, tube, turned

BASE, GROUND, LINE, STOREY, FLOORS = 10.0, 10.5, 11.7, 9.6, 6
WIDE, DEEP, BACK, TURN = 42.0, 27.0, 2.5, 16
TOP = LINE + STOREY * FLOORS  # where the last floor ends
ENTRANCE, STAIRS = 0, 1  # lamps; every other window has its own, from 2 on

# Openings from left to right: from, to, what it is
FRONT = [(-18, -13.2, 'window'), (-11, -4.4, 'french'), (-2.2, 2.2, 'stairs'), (4.4, 11, 'french'), (13.2, 18, 'window')]
STREET = [(-18, -13.2, 'window'), (-11, -6.2, 'window'), (-4.4, 4.4, 'door'), (6.2, 11, 'window'), (13.2, 18, 'window')]
SIDE = [(-10.5, -5.7, 'railed'), (-1.3, 1.3, 'small'), (5.7, 10.5, 'window')]
REAR = [(-18, -13.2, 'window'), (-9.9, -7.3, 'small'), (-4.1, -1.5, 'small'), (3.4, 8.2, 'yard'), (13.2, 18, 'window')]
SPANS = dict(window=(2.7, 8.1), small=(4.0, 8.1), french=(0.45, 8.1), railed=(0.45, 8.1), yard=(0.45, 8.1), stairs=(0, STOREY), door=(0, 8.4))
SOLID, GLAZED = {(1, 2), (3, 4)}, {(3, 1), (1, 4)}  # balconies that are not barred: (which opening, which floor)


def window(x0, x1, kind, line, lamp, fine):
    """Reveal, frame, sill and glass."""
    y0, y1 = (line + y for y in SPANS[kind]); middle = (x0 + x1) / 2; dens = 1.0 if fine else 0.35
    metal = [reveal(x0, x1, y0, y1, WALL - 0.02, FACE if fine else GLASS, BRASS * [0.8, 0.78, 0.75, 1], dens * 0.7)]
    if kind in ('window', 'small'): metal.append(brick((x0 - 0.35, y0 - 0.32, WALL), (x1 + 0.35, y0 + 0.04, 0.42), POLISHED, skip=('-z', '-y'), dens=dens))
    if kind == 'window': xs, ys = bars(x0, x1, 0.4, middle), bars(y0, y1, 0.4)
    elif kind == 'small': xs, ys = bars(x0, x1, 0.38), bars(y0, y1, 0.38)
    else: xs, ys = bars(x0, x1, 0.42, x0 + (x1 - x0) * 0.4, half=0.2), bars(y0, y1, 0.42)
    if fine: metal.append(frame(xs, ys, FACE, GLASS, FRAME))
    return [lit(m, lamp) for m in metal], [lit(glass(x0, x1, y0, y1, GLASS, 'room' if fine else 'far', line), lamp)]


def stairwell(x0, x1, line, last):
    """The shaft of glass bricks above the entrance: its crossbars sit where the floors are. The bricks are drawn by the site."""
    y1 = line + (8.7 if last else STOREY)
    metal = [reveal(x0, x1, line, y1, WALL - 0.02, FACE + 0.3, BRASS * [0.8, 0.78, 0.75, 1], 0.7, 'lr'),
             frame(bars(x0, x1, 0.4), [line - 0.12, line + 0.12, y1 - (0.4 if last else 0.12), y1], FACE + 0.3, GLASS, FRAME)]
    return [lit(m, STAIRS) for m in metal], [lit(glass(x0, x1, line, y1, GLASS, 'stairs', LINE), STAIRS)]


def storey(openings, wide, floor, lamps, fine):
    """One floor of one wall: pillars from corner to corner, plates above and below the openings, windows, balconies."""
    line, base, last = LINE + STOREY * floor, floor == 0, floor == FLOORS - 1; edges = [-wide / 2, *[x for o in openings for x in o[:2]], wide / 2]
    skin, dens = BRONZE if base else BRASS, 1.0 if fine else 0.35
    fill = lambda a, b, c, d: plate(a, b, line + c, line + d, skin, z=WALL, marks=0, dens=dens)
    metal = [plate(edges[k], edges[k + 1], line, line + STOREY, skin, side=(0.2, -WALL), corner=(k == 0, k == len(edges) - 2), dens=dens) for k in range(0, len(edges), 2)]
    panes = []
    for k, (x0, x1, kind) in enumerate(openings):
        lamp = lamps + k; low, high = SPANS[kind]
        if low > 0.6: metal.append(fill(x0, x1, 0, low))
        if kind != 'stairs': metal.append(fill(x0, x1, high, STOREY))
        elif last: metal.append(fill(x0, x1, 8.7, STOREY))
        if kind == 'stairs': m, g = stairwell(x0, x1, line, last)
        elif kind == 'door': m, g = door(line)
        elif kind == 'french' and (k, floor) in GLAZED: m, g = loggia((x0 + x1) / 2, line, lamp)
        else: m, g = window(x0, x1, kind, line, lamp, fine)
        metal += m; panes += g
        if kind == 'french' and (k, floor) not in GLAZED: metal.append(balcony((x0 + x1) / 2, line + 0.42, 8.5, 3.4, 'panel' if (k, floor) in SOLID else 'bars', lamp))
        if kind == 'yard' and 0 < floor < FLOORS - 1: metal.append(balcony((x0 + x1) / 2, line + 0.42, 6.8, 2.3, 'panel' if floor == 2 else 'bars', lamp))
        elif kind in ('railed', 'yard'): metal.append(railing(x0, x1, line, lamp, fine))
    return metal, panes


def railing(x0, x1, line, lamp, fine):
    """The guard in front of a tall window without a balcony."""
    out = [brick((x0 - 0.25, line + 3.9, 0.1), (x1 + 0.25, line + 4.25, 0.5), POLISHED, skip=('-y',)), brick((x0 - 0.25, line + 0.42, 0.18), (x1 + 0.25, line + 0.66, 0.46), WORN, skip=('-y',))]
    return lit(join(out + (rails(x0 + 0.1, x1 - 0.1, line + 0.6, line + 4, 0.32, WORN) if fine else [])), lamp)


def loggia(x, line, lamp):
    """A balcony that its owner has glazed, as people do."""
    low, high, half, deep = line + 0.42, line + STOREY - 0.3, 4.25, 3.4
    metal = [block((-half, low - 0.72, 0), (half, low, deep), BRONZE, r=0.13, skip=('-z', '-y'), wear=WORN), plate(-half + 0.1, half - 0.1, low, low + 3.3, BRASS, z=deep - 0.1, marks=0, joint=False),
             frame(bars(-half + 0.1, half - 0.1, 0.36, -2.05, 0, 2.05, half=0.16), bars(low + 3.3, high, 0.36), deep - 0.15, deep - 0.4, FRAME)]
    panes = [glass(-half + 0.1, half - 0.1, low + 3.3, high, deep - 0.4, 'loggia', line)]
    for s in (-1, 1):
        a, b = (-deep + 0.1, 0.1) if s > 0 else (-0.1, deep - 0.1)
        metal += turn_side([frame(bars(a, b, 0.36), bars(low + 3.3, high, 0.36), 0, -0.25, FRAME), plate(a, b, low, low + 3.3, BRASS, z=0.05, marks=0, joint=False)], s * (half - 0.15))
        panes += turn_side([glass(a, b, low + 3.3, high, -0.25, 'loggia', line)], s * (half - 0.15))
    metal.append(quad([(-half, high, 0), (half, high, 0), (half, high, deep), (-half, high, deep)], (0, 1, 0), FRAME))
    return [move(lit(m, lamp), (x, 0, 0)) for m in metal], [move(lit(g, lamp), (x, 0, 0)) for g in panes]


def door(line):
    """The one door: a portal with side lights, two leaves with long handles, a canopy on two columns, lamps under it, and steps."""
    stone = POLISHED * [1, 1, 1, 1.5]; roof = line + 8.65
    metal = [reveal(-4.4, 4.4, line, line + 8.4, WALL - 0.02, -0.1, POLISHED),
             frame(bars(-4.4, 4.4, 0.42, -2.6, 0, 2.6, half=0.17), bars(line, line + 8.4, 0.42, line + 6.9, half=0.16), -0.1, -0.7, POLISHED * [0.9, 0.86, 0.8, 1.2], sides='rlb')]
    metal += [tube([(s * 0.52, line + 1.6, 0.35), (s * 0.52, line + 5.4, 0.35)], 0.13, POLISHED, seg=6) for s in (-1, 1)]
    metal += [tube([(s * 0.52, line + y, -0.2), (s * 0.52, line + y, 0.35)], 0.09, POLISHED, seg=3, ends=False) for s in (-1, 1) for y in (1.9, 5.1)]
    metal += [block((-5.9, roof, 0), (5.9, roof + 0.62, 5.6), BRONZE, r=0.16, steps=2, skip=('-z', '-y'), wear=POLISHED), block((-6.0, roof + 0.62, 0), (6.0, roof + 0.78, 5.7), POLISHED, r=0.06, skip=('-z', '-y'))]
    column = [(0.62, GROUND), (0.62, GROUND + 0.35), (0.34, GROUND + 0.5), (0.34, roof - 0.35), (0.6, roof - 0.1), (0.6, roof)]
    metal += [move(turned(column, POLISHED, radius=0.06, steps=1, seg=12, dens=0.7), (s * 5.2, 0, 4.9)) for s in (-1, 1)]
    metal += [block((-5.4, GROUND, 0), (5.4, GROUND + 0.6, 4.2), stone, r=0.1, skip=('-z', '-y')), block((-4.9, GROUND + 0.6, 0), (4.9, GROUND + 1.2, 2.9), stone, r=0.1, skip=('-z', '-y'))]
    lamps = [move(glass(-0.9, 0.9, -0.9, 0.9, 0, 'lamp', 0), (x, roof - 0.02, 2.8), about((1, 0, 0), 90)) for x in (-3.2, 0, 3.2)]
    return [lit(m, ENTRANCE) for m in metal], [lit(g, ENTRANCE) for g in [glass(-4.4, 4.4, line, line + 8.4, -0.7, 'lobby', line), *lamps]]


def downpipes():
    """Two pipes bring the rain down the back: a box under the roof, clips, and an elbow at the bottom."""
    out = []
    for x in (-11.6, 10.7):
        out += [tube([(x, GROUND + 1.0, 1.5), (x, GROUND + 1.9, 0.6), (x, TOP, 0.6)], 0.44, WORN, seg=8), brick((x - 0.95, TOP - 0.3, 0), (x + 0.95, TOP + 1.3, 1.35), WORN, skip=('-z',))]
        out += [brick((x - 0.62, LINE + STOREY * k, 0), (x + 0.62, LINE + STOREY * k + 0.3, 1.12), FRAME, skip=('-z',)) for k in (1.4, 3.4, 5.4)]
    return [move(p, (0, 0, -DEEP / 2), about(UP, 180)) for p in out]


def walls():
    metal, panes, lamps = [], [], 2
    for openings, wide, off, angle, fine in ((FRONT, WIDE, DEEP / 2, 0, True), (SIDE, DEEP, WIDE / 2, 90, False), (SIDE, DEEP, WIDE / 2, -90, True), (REAR, WIDE, DEEP / 2, 180, False)):
        turn = about(UP, angle); out = turn @ np.array([0, 0, off])
        for floor in range(FLOORS):
            m, g = storey(STREET if angle == 0 and floor == 0 else openings, wide, floor, lamps, fine); lamps += len(openings)
            metal += [move(p, out, turn) for p in m]; panes += [move(p, out, turn) for p in g]
    print('lamps', lamps)
    return metal, panes


def antenna(at, angle, long, count, tilt=0):
    """A television aerial: a boom with rods, the longest at the back, and the loop that feels the waves."""
    out = [tube([(-long * 0.35, 0, 0), (long * 0.65, 0, 0)], 0.13, POLISHED, seg=6, dens=0.4)]
    for k in range(count):
        x = -long * 0.33 + long * 0.96 * k / (count - 1); half = 1.75 - 0.07 * k if k else 1.95
        out.append(tube([(x, 0.1, -half), (x, 0.1, half)], 0.09, POLISHED, seg=5, ends=False, dens=0.4))
    loop = [(-long * 0.2, 0.1 + 0.32 * math.sin(a), 1.65 * math.cos(a) / max(abs(math.cos(a)), 0.86)) for a in np.linspace(0, 2 * math.pi, 13)]
    out.append(tube(loop, 0.08, POLISHED, seg=5, ends=False, dens=0.4))
    return move(join(out), at, about(UP, angle) @ about((1, 0, 0), tilt))


def dish(at, angle):
    bowl = [(0.0, 0.0), (0.7, 0.08), (1.3, 0.3), (1.8, 0.62), (1.86, 0.66), (1.8, 0.7), (1.3, 0.4), (0.7, 0.19), (0.0, 0.1)]
    out = [turned(bowl, tone((0.84, 0.527, 0.238), 0.28), radius=0, seg=28, dens=0.7), tube([(0, 0.1, 1.5), (0, 1.75, 0.25)], 0.07, POLISHED, seg=5, dens=0.4), brick((-0.22, 1.6, 0), (0.22, 2.1, 0.44), FRAME)]
    return move(join(out), at, about(UP, angle) @ about((1, 0, 0), 62))


def roof():
    """Parapet, the small technical room, vents, aerials."""
    y = TOP + 0.6; metal = []
    for wide, off, angle, dens in ((WIDE, DEEP / 2, 0, 1), (DEEP, WIDE / 2, 90, 1), (DEEP, WIDE / 2, -90, 1), (WIDE, DEEP / 2, 180, 0.5)):
        turn = about(UP, angle); cuts = np.linspace(-wide / 2, wide / 2, 6 if wide > 30 else 4)
        metal += [move(plate(a, b, TOP, TOP + 2.3, BRASS, side=(0.1, 0.06), corner=(k == 0, k == len(cuts) - 2), marks=0, dens=dens), turn @ np.array([0, 0, off]), turn) for k, (a, b) in enumerate(zip(cuts, cuts[1:]))]
    metal.append(rim(corners(WIDE + 0.9, DEEP + 0.9), fillet([(-0.5, TOP + 2.25, 0), (0, TOP + 2.25), (0, TOP + 2.85), (-1.9, TOP + 2.85), (-1.9, y, 0)], 0.14, 2), POLISHED))
    metal.append(brick((1.4 - WIDE / 2, y - 1, 1.4 - DEEP / 2), (WIDE / 2 - 1.4, y, DEEP / 2 - 1.4), CAST * [1, 1, 1, 0.8], skip=('-x', '+x', '-z', '+z', '-y')))
    w, d, z, high = 5.6, 4.6, -4.2, y + 7.4
    for angle, wide, off in ((0, w, d), (90, d, w), (-90, d, w), (180, w, d)):
        turn = about(UP, angle); metal.append(move(plate(-wide, wide, y, high, BRONZE, corner=(True, True), marks=0), turn @ np.array([0, 0, off]) + [0, 0, z], turn))
    metal += [block((-w - 0.6, high, z - d - 0.6), (w + 0.6, high + 0.7, z + d + 0.6), POLISHED * [0.96, 0.94, 0.9, 1.5], r=0.16, skip=('-y',))]
    metal += [block((-4.4, y, z + d - 0.02), (-1.8, y + 5, z + d + 0.16), FRAME, r=0.06, wear=WORN), tube([(-2.2, y + 2.3, z + d + 0.16), (-2.2, y + 2.3, z + d + 0.34)], 0.14, POLISHED, seg=6)]
    metal += [move(brick((0.6, 0, 0), (4.4, 0.16, 0.42), WORN), (0, y + 2.6 + 0.5 * k, z + d), about((1, 0, 0), 28)) for k in range(6)]
    pipe = lambda r, h: [(r, y), (r, y + h), (r * 0.8, y + h + 0.12), (r * 0.8, y + h + 0.4), (r * 1.75, y + h + 0.5), (r * 1.7, y + h + 0.72), (0.05, y + h + 1.15)]
    metal += [move(turned(pipe(r, h), look, radius=0.05, steps=1, seg=12, dens=0.7), at) for r, h, look, at in ((0.75, 2.2, POLISHED, (12.5, 0, 3.5)), (0.55, 1.6, WORN, (15.4, 0, 1.2)), (0.75, 2.4, POLISHED, (-13.5, 0, 4.4)), (0.55, 1.8, WORN, (-16.4, 0, -5)))]
    for x, zz in ((11.5, -7.5), (-10.5, -8)): metal += [block((x - 2.2, y, zz - 1.1), (x + 2.2, y + 2.4, zz + 1.1), BRASS, r=0.1, skip=('-y',)), block((x - 2.6, y + 2.75, zz - 1.5), (x + 2.6, y + 3.2, zz + 1.5), BRONZE, r=0.1, wear=WORN, skip=('-y',)), brick((x - 1.9, y + 2.4, zz - 0.8), (x + 1.9, y + 2.75, zz + 0.8), FRAME, skip=('-y', '+y'))]
    mast = high + 0.7
    metal += [turned([(0.7, mast), (0.7, mast + 0.25), (0.24, mast + 0.4), (0.24, mast + 5.6), (0.16, mast + 5.8), (0.16, 89.2), (0.26, 89.3), (0.0, 89.6)], POLISHED, radius=0.04, steps=1, seg=10, dens=0.6)]
    metal = metal[:-1] + [move(metal[-1], (1.6, 0, z + 0.4)), antenna((1.6, 88.0, z + 0.4), 24, 8.4, 9), antenna((1.6, 84.8, z + 0.4), -58, 6.4, 7), dish((-4.7, high + 2.5, z + 3.2), -20), tube([(-4.7, high + 0.6, z + 3.0), (-4.7, high + 2.5, z + 3.0)], 0.13, POLISHED, seg=6)]
    return metal


def ground():
    """The disc the house stands on: cast lawn, a brass path to the door, a kerb, and trees as model makers turn them."""
    metal = [moulding(ring(96), fillet([(27.0, BASE), (27.0, GROUND), (12.0, GROUND, 0)], 0.18, 2), CAST, dens=0.75)]
    w, d = WIDE / 2 + 1.3, DEEP / 2 + 1.3; kerb = [(-w, d), (w, d), (w, 2.7 - d), (w - 2, -d), (2 - w, -d), (-w, 2.7 - d)]  # its rear corners would hang over the edge of the disc
    metal.append(move(rim(kerb, fillet([(0, GROUND - 0.1), (0, GROUND + 0.22), (-1.6, GROUND + 0.22)], 0.1, 1), POLISHED * [0.85, 0.82, 0.78, 1.8]), (0, 0, -BACK)))
    near, far = DEEP / 2 - BACK + 4, 26.2
    metal += [plate(-3.1, 3.1, -b, -a, POLISHED * [0.95, 0.93, 0.9, 1.9], side=(0.12, 0.12), ends=(0.12, 0.12)) for a, b in zip(np.linspace(near, far, 5), np.linspace(near, far, 5)[1:])]
    metal[2:] = [move(p, (0, GROUND + 0.14, 0), np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)) for p in metal[2:]]
    for x, z, r, h in ((-14.6, 18.6, 3.1, 4.6), (-20.6, 13.9, 2.3, 3.6), (15.6, 18.2, 2.6, 4.0)):
        a = np.linspace(-math.pi / 2 + 0.12, math.pi / 2, 12); crown = [(max(r * math.cos(t), 0.0), GROUND + h + r + r * math.sin(t)) for t in a]
        metal.append(move(turned([(0.9, GROUND), (0.62, GROUND + 0.3), (0.3, GROUND + 0.7), (0.26, GROUND + h + 0.1)], WORN, radius=0.1, steps=1, seg=10, dens=0.6), (x, 0, z)))
        metal.append(move(turned(crown, tone((0.525, 0.29, 0.106), 0.22), radius=0, seg=22), (x, 0, z)))
    return [lit(m, ENTRANCE) for m in metal]


if __name__ == '__main__':
    place = lambda pieces: [move(p, (0, 0, -BACK)) for p in pieces]
    metal, panes = walls()
    save('residents', {'house': {'metal': place(metal + downpipes() + roof()) + ground(), 'glass': place(panes)}}, sys.argv[1], turn=TURN)
