"""The Veltos mark, milled from one block. Run: blender -b --factory-startup -P model/marks/veltos.py"""
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from edge import broken, mirrored, runs, sweep
from fill import facing
from mark import MM, WIDE, at, limits, outlines, stops
from shape import bow, rounded, unit
from sight import sight
from solid import Solid, deliver, tidy

# Everything else is in millimetres.
HALF = 7.5  # half the depth of the block
CHAMFER = 0.3  # any wider, and the round corners of the logo would look pointed on the face
WEB = 2.2  # half the depth of the dark plate between the cells
TONGUE = 1.2  # the same where the web ends between two round corners
FOOT, TOP = 33.0, 92.0  # heights of the mark's lower and upper edge. The turned neck below it is in src/lib/lathe/parts.ts


def section():
    """The edge from the back face to the front one, in three strips that share their borders."""
    front = broken(CHAMFER) + [0, HALF, 0]
    back = mirrored(front)
    steps = np.array([WEB + v for v in (0, 0.4, 1.4, 3.0)])
    middle = np.stack([np.zeros(8), np.concatenate([-steps[::-1], steps]), np.zeros(8)], -1)
    return back, np.concatenate([back[-1:], middle, front[:1]]), front


def cells(cut, face):
    back, wall, front = section()
    size = front[:, 0].max()
    for corners in outlines():
        places, inward, _ = rounded(corners, stops=stops(size))
        limit = limits(places, inward, size)
        sweep(cut, places, inward, back, limit)
        sweep(cut, places, inward, wall, finish=1.0, over=True)
        sweep(cut, places, inward, front, limit)
        for run in runs(limit >= size):
            for z in (HALF, -HALF):
                facing(face, [(places + inward * size)[run]], z, 1.0)


def tongue(dark, cut, knot, one, two):
    """Closes the web between the round corners of two cells. `one` and `two` run along the walls of the hole.
    Its end is bare metal: it is cut in one go with the outline, after the plate was anodised."""
    radius = WIDE * MM
    away = np.sin(np.arccos(-one @ two) / 2)
    first, second = (knot + unit(way) * radius / away for way in (one - two, two - one))
    half = np.linalg.norm(first - second) / 2
    centre = knot - unit(one + two) * np.sqrt((radius + TONGUE) ** 2 - half ** 2)
    end = bow(centre, TONGUE, first - centre, second - centre)
    side_a = bow(first, radius, knot + one * ((first - knot) @ one) - first, centre - first)
    side_b = bow(second, radius, centre - second, knot + two * ((second - knot) @ two) - second)
    loop = np.concatenate([side_a[:-1], end, side_b[1:], [knot]])
    if np.cross(np.c_[loop, loop * 0][:, :3], np.roll(np.c_[loop, loop * 0][:, :3], -1, 0))[:, 2].sum() < 0:
        end = end[::-1]
    for z in (WEB, -WEB):
        facing(dark, [loop], z, 1.0)
    normals = np.c_[unit(centre - end), np.zeros(len(end))][None]
    grid = np.stack([np.c_[end, np.full(len(end), z)] for z in (-WEB, WEB)])
    lines = np.stack(np.broadcast_arrays(np.arange(len(end))[None] * 0.3, np.array([[-WEB], [WEB]])), -1)
    cut.strip(grid, normals, np.stack([-normals[..., 1], normals[..., 0], normals[..., 2]], -1), 1.0, lines)


def web(dark, cut):
    """The dark plate that holds the cells, milled in level passes, and a small tongue at each open corner."""
    p = [at('c', 'low'), at('d', 'low'), at('d', 'mid'), at('c', 'mid')]
    # More samples along the walls, where the shade of the pocket changes quickly.
    share = np.array([0, 0.03, 0.08, 0.17, 0.32, 0.5, 0.68, 0.83, 0.92, 0.97, 1])
    u, v = share[None, :, None], share[:, None, None]
    spots = (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[3] * (1 - u) + p[2] * u) * v
    for z in (WEB, -WEB):
        turn = slice(None, None, 1 if z > 0 else -1)
        grid = np.concatenate([spots, np.full((*spots.shape[:2], 1), z)], -1)[:, turn]
        dark.strip(grid, [0, 0, np.sign(z)], [0, 1.0, 0], 1.0, grid[..., 1::-1])
    ways = [unit(p[(i + 1) % 4] - p[i]) for i in range(4)]
    for i in (0, 2):
        tongue(dark, cut, p[i], ways[i], -ways[i - 1])


def main():
    cut, face, dark = Solid(), Solid(), Solid()
    cells(cut, face)
    web(dark, cut)
    for block in (cut, face, dark):
        for row in block.rows:
            row[:, 1] += FOOT
    parts = {name: tidy(*block.table()) for name, block in (('cut', cut), ('face', face), ('dark', dark))}
    deliver(os.path.join(HERE, 'veltos.glb'), {'veltos': sight(parts)}, TOP)


main()
