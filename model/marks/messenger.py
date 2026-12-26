"""A padlock whose body is a speech bubble. Run: blender -b --factory-startup -P model/marks/messenger.py"""
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from edge import chain, mirrored, runs, sweep
from fill import flat, revolve, ring
from lock import DOT, LEGS, PLATE, SCREWS, bushing, dot, plate, screw, shackle, shade, stamp
from shape import rounded, unit
from sight import sight
from solid import Solid, deliver, tidy

# Millimetres. The foot below is turned by the site itself (src/lib/lathe/parts.ts).
WIDE, LOW, HIGH = 28.0, 21.0, 64.0
SHUT = 91.0  # top of the shackle
OPEN = 5.0  # how far it stands out before the lock snaps shut, as in src/lib/lathe/figures/snap.ts
OUTLINE = [(WIDE, LOW, 13), (WIDE, HIGH, 13), (-WIDE, HIGH, 13), (-WIDE, LOW, 9), (-15, LOW, 2.5), (-21, 7.8, 1.4), (-6.3, LOW, 4)]
THICK, CROWN = 10.0, 170.0  # half the thickness in the middle, and how round the faces are
EDGE = chain((8.0, 29, 57, 6))
WALL = 14  # the wall between the two edges is a little round as well: it leans by as many degrees where they begin
DOTS = [np.array([x, 54.5]) for x in (-6.6, 0, 6.6)]
# Only throws its shade on the lock: the foot as the site turns it.
NECK = [(20, 0, 0, 0), (20, 4, 0, 0), (12, 7, 0.9, 0), (6, 12, 0.5, 0), (4.8, 16, 0, 0), (4.8, 22, 0, 0)]


def crown(spots):
    """The front bulges a little: its height, and which way it looks."""
    off = spots - [0, (LOW + HIGH) / 2]
    height = THICK - (off ** 2).sum(-1) / (2 * CROWN)
    return height, unit(np.concatenate([off / CROWN, np.ones((*off.shape[:-1], 1))], -1))


def narrows(places, inward):
    """How far in from each place the edge meets the one from the other side: the largest ball that fits there."""
    outline = rounded(OUTLINE, step=0.05, line=0.02)[0]
    limit = np.empty(len(places))
    for i, (p, n) in enumerate(zip(places, inward)):
        way = outline - p
        deep, far = way @ n, (way ** 2).sum(1)
        across = (far > 0.01) & (deep > 1e-6)
        limit[i] = (far[across] / (2 * deep[across])).min()
    return limit


def face(blue, loop, side, holes=(), extra=()):
    """One of the two domed faces, brushed upright. `extra`: more samples, round whatever stands on it."""
    grid = np.stack(np.meshgrid(np.arange(-WIDE, WIDE, 4.6), np.arange(5, HIGH, 4.0)), -1)
    grid[1::2, :, 0] += 2.3
    clear = [p for p in grid.reshape(-1, 2) if np.linalg.norm(np.concatenate([loop, *holes, *extra]) - p, axis=1).min() > 2]
    spots, faces = flat([loop, *holes], np.concatenate([clear, *extra]))
    height, look = crown(spots)
    across = np.cross([0, 1.0, 0], look)
    turn = [1, 1, side]
    blue.add(np.c_[spots, height] * turn, look * turn, across * turn, 1.0, spots, faces[:, ::side])


def body(blue, steel):
    places, inward, _ = rounded(OUTLINE, step=4, line=2.5)
    limit = narrows(places, inward)
    size = EDGE[:, 0].max()
    lift, _ = crown(places + inward * np.minimum(limit, size)[:, None])
    share = np.linspace(-1, 1, 5)[:, None]
    sweep(steel, places, inward, mirrored(EDGE), limit, -lift)
    sweep(blue, places, inward, share * [0, 0, np.radians(WALL)], lift=share * (lift + EDGE[0, 1]), finish=1.0)
    sweep(steel, places, inward, EDGE, limit, lift)
    for run in runs(limit >= size, 1):
        loop = (places + inward * np.minimum(limit, size)[:, None])[run]
        near = (0.06, 0.35, 0.9, 1.8, 3.2)
        face(blue, loop, 1, [ring(8.4, 72) + PLATE], [PLATE + shade(8.5, 72, near), *(at + shade(DOT, 36, near[:4]) for at in DOTS)])
        face(blue, loop, -1)


def main():
    blue, steel, brass, bow, neck = (Solid() for _ in range(5))
    body(blue, steel)
    plate(brass, blue)
    for x in SCREWS:
        screw(steel, x, PLATE[1])
    for x in (-LEGS, LEGS):
        bushing(brass, x, HIGH)
    for at in DOTS:
        dot(brass, *at, crown(at)[0])
    shackle(bow, SHUT)
    stamp(bow, SHUT)
    revolve(neck, NECK)
    lock = {name: tidy(*block.table()) for name, block in (('blue', blue), ('steel', steel), ('brass', brass))}
    bent = tidy(*bow.table())
    # The shackle carries its shade along, so it is measured with the lock open. Shut, the difference hides in the bushings.
    open_lock = {name: (rows - [0, OPEN, 0, *[0] * 9], faces) for name, (rows, faces) in lock.items()}
    nodes = {'lock': sight(lock, [bent, neck.table()]), 'shackle': sight({'steel': bent}, open_lock.values())}
    deliver(os.path.join(HERE, 'messenger.glb'), nodes, SHUT)


main()
