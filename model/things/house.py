"""Pieces of a facade, all in the facade's own frame: x to the right as seen from the street, y up, z out of the wall."""
import numpy as np
from kit import JOINT, UP, UPRIGHT, about, block, brick, join, lit, marked, move, quad, sheet, tone, tube, unit

BRASS = tone((1.0, 0.587, 0.218), 0.24)
POLISHED = tone((0.98, 0.62, 0.264), 0.15)
BRONZE = tone((0.21, 0.11, 0.053), 0.34)
WORN = tone((0.65, 0.357, 0.158), 0.26)
FRAME = tone((0.157, 0.085, 0.045), 0.3)
CAST = tone((0.178, 0.106, 0.056), 0.62)
WALL, FACE, GLASS = -0.34, -0.95, -1.25  # how deep the wall behind the pillars, the window frames and the panes lie
rnd = np.random.default_rng(6)


def plate(x0, x1, y0, y1, look, z=0.0, side=(0.12, 0.05), ends=(0.13, 0.08), corner=(False, False), marks=1, joint=True, dens=1.0):
    """One milled plate of the cladding: a broken edge all round, a face that hand polishing left a little full. `side`, `ends`: how wide and how deep the edges are.
    `corner`: this edge is the corner of the house and meets the next wall at 45 degrees. `joint`: it lies next to others, and the groove between them is dark
    but for its lower lip, which lies in the same light as the plate."""
    (rx, dx), (ry, dy), big = side, ends, 0.7
    left, right = [(big, 0.293 * big, 0.293 * big) if c else (rx, 0.0, dx) for c in corner]
    xs, zx = np.array([x0 + left[1], x0 + left[0], x1 - right[0], x1 - right[1]]), np.array([-left[2], 0, 0, -right[2]])
    ys, zy = np.array([y0, y0 + ry, y1 - ry, y1]), np.array([-dy, 0, 0, -dy])
    full, tilt = np.radians(rnd.uniform(0.7, 1.5)), np.radians(rnd.normal(0, 0.5, 2))
    nx, ny = np.array([-1 if corner[0] else -0.4, -full, full, 1 if corner[1] else 0.4]), np.array([-0.4, -full, full, 0.4])
    p, n = np.zeros((4, 4, 3)), np.zeros((4, 4, 3))
    p[..., 0], p[..., 1], p[..., 2] = xs[:, None], ys[None], z + np.minimum(zx[:, None], zy[None])
    n[..., 0], n[..., 1], n[..., 2] = nx[:, None] + tilt[0], ny[None] + tilt[1], 1
    own = look * np.array([*[1 + rnd.normal(0, 0.035)] * 3, 1 + rnd.normal(0, 0.12)])
    dark = np.zeros((4, 4), bool); dark[0, :], dark[3, :], dark[:, 0] = joint and not corner[0], joint and not corner[1], joint
    made = marked(sheet(p, unit(n), np.stack([p[..., 0], p[..., 1]], 2), look=own, dens=dens), JOINT, dark.ravel())
    return marked(made, UPRIGHT) if marks else made


def reveal(x0, x1, y0, y1, near, far, look, dens=1.0, sides='rbtl'):
    """The four sides of an opening: right, bottom, top, left."""
    c = lambda x, y, z: (x, y, z)
    made = dict(l=lambda: quad([c(x0, y0, near), c(x0, y0, far), c(x0, y1, far), c(x0, y1, near)], (1, 0, 0), look, dens=dens),
                r=lambda: quad([c(x1, y0, near), c(x1, y0, far), c(x1, y1, far), c(x1, y1, near)], (-1, 0, 0), look, dens=dens),
                b=lambda: quad([c(x0, y0, near), c(x1, y0, near), c(x1, y0, far), c(x0, y0, far)], (0, 1, 0), look, dens=dens),
                t=lambda: quad([c(x0, y1, near), c(x1, y1, near), c(x1, y1, far), c(x0, y1, far)], (0, -1, 0), look, dens=dens))
    return join([made[side]() for side in sides])


def corners(w, d):
    return [(-w / 2, d / 2), (w / 2, d / 2), (w / 2, -d / 2), (-w / 2, -d / 2)]


def rim(line, runs, look):
    """A strip along a closed line of corners (x, z), seen from above and clockwise from the front left, mitred at each corner. `runs`: outwards from the line, and height."""
    line = np.asarray(line, float); way = unit(np.roll(line, -1, axis=0) - line); out = np.stack([-way[:, 1], way[:, 0]], 1); before = np.roll(out, 1, axis=0)
    mitre = (before + out) / (1 + (before * out).sum(1, keepdims=True)); strips = []
    for k in range(len(line)):
        far = (k + 1) % len(line)
        for q, m in runs:
            flat = np.stack([line[j] + mitre[j] * q[:, :1] for j in (k, far)]); p, n = np.zeros((2, len(q), 3)), np.zeros((2, len(q), 3))
            p[..., 0], p[..., 1], p[..., 2] = flat[..., 0], q[None, :, 1], flat[..., 1]
            n[..., 0], n[..., 1], n[..., 2] = out[k, 0] * m[None, :, 0], m[None, :, 1], out[k, 1] * m[None, :, 0]
            strips.append(sheet(p, n, look=look))
    return join(strips)


def bars(first, last, edge, *middles, half=0.15):
    """Where the bars of a frame begin and end: the outer ones, and one at each of `middles`."""
    return [first, first + edge, *[m + s * half for m in middles for s in (-1, 1)], last - edge, last]


def frame(xs, ys, face, pane, look, dens=1.0, sides='rb'):
    """A window frame cut from one plate. Every second field is open. Of the thickness of its bars only the sides that a visitor can see are there."""
    p = np.zeros((len(xs), len(ys), 3)); p[..., 0], p[..., 1], p[..., 2] = np.array(xs)[:, None], np.array(ys)[None], face
    n = np.zeros_like(p); n[..., 2] = 1
    cut = np.zeros((len(xs) - 1, len(ys) - 1), bool); cut[1::2, 1::2] = True
    holes = [reveal(xs[i], xs[i + 1], ys[j], ys[j + 1], face, pane, look, dens * 0.6, sides) for i in range(1, len(xs) - 1, 2) for j in range(1, len(ys) - 1, 2)]
    return join([sheet(p, n, look=look, cut=cut, dens=dens), *holes])


KINDS = dict(room=0, stairs=1, lobby=2, lamp=3, loggia=4, far=5)


def glass(x0, x1, y0, y1, z, kind, floor):
    """One pane behind a whole frame. Its corners say what is behind it: g is the place from the middle of the window and above the floor, the colour holds half the width, the height and the kind."""
    middle, half = (x0 + x1) / 2, (x1 - x0) / 2; look = np.array([half / 8, (y1 - floor) / 12, KINDS[kind] / 8, (y0 - floor) / 12])
    return quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, 1), look, uv=[[-half, y0 - floor], [-half, y1 - floor], [half, y0 - floor], [half, y1 - floor]], dens=0.35)


def rails(x0, x1, y0, y1, z, look, step=0.8, thick=0.11, dens=0.5):
    """Thin round bars side by side, as they are soldered into brass models."""
    count = max(1, round((x1 - x0) / step))
    return [tube([(x, y0, z), (x, y1, z)], thick, look, seg=3, ends=False, dens=dens) for x in np.linspace(x0, x1, count + 1)]


def turn_side(pieces, x):
    """Swings something made for the front of a balcony round to its left (x below 0) or right side."""
    m = np.array([[0, 0, 1.0], [0, 1, 0], [-1, 0, 0]]) if x > 0 else np.array([[0, 0, -1.0], [0, 1, 0], [1, 0, 0]])
    return [move(piece, (x, 0, 0), m) for piece in pieces]


def balcony(x, y, wide, deep, style, lamp):
    """`y` is the top of its floor. Styles: bars, panel."""
    half = wide / 2
    slab = block((-half, y - 0.72, 0), (half, y, deep), BRONZE, r=0.13, skip=('-z', '-y'), wear=WORN)
    z, high = deep - 0.3, y + 3.5
    out = [slab, brick((-half + 0.12, high, z - 0.2), (half - 0.12, high + 0.34, z + 0.2), POLISHED, skip=('-y',)), *[brick((s * (half - 0.32) - 0.2, high, 0), (s * (half - 0.32) + 0.2, high + 0.34, z - 0.2), POLISHED, skip=('-z', '+z', '-y')) for s in (-1, 1)]]
    if style == 'bars':
        out += [*rails(-half + 0.32, half - 0.32, y, high, z, WORN), brick((-half + 0.25, y + 0.42, z - 0.1), (half - 0.25, y + 0.62, z + 0.1), WORN, skip=('-x', '+x', '-y'))]
        for s in (-1, 1): out += turn_side(rails(-z + 0.6, -0.35, y, high, 0, WORN), s * (half - 0.32)) if s > 0 else turn_side(rails(0.35, z - 0.6, y, high, 0, WORN), s * (half - 0.32))
    else:
        front = plate(-half + 0.2, half - 0.2, y + 0.4, high - 0.12, BRASS, z=z + 0.1, side=(0.1, 0.1), ends=(0.1, 0.1), marks=0, joint=False)
        back = move(plate(-half + 0.2, half - 0.2, y + 0.4, high - 0.12, BRASS, z=0, side=(0.1, 0.1), ends=(0.1, 0.1), marks=0, joint=False, dens=0.6), (0, 0, z - 0.1), np.diag([-1.0, 1, -1]))
        out += [front, back, *rails(-half + 0.5, half - 0.5, y, y + 0.45, z, WORN, step=2.4)]
        for s in (-1, 1): out += turn_side([plate(*((-z + 0.35, -0.15) if s > 0 else (0.15, z - 0.35)), y + 0.4, high - 0.12, BRASS, z=0.1, side=(0.1, 0.1), ends=(0.1, 0.1), marks=0, joint=False)], s * (half - 0.32))
    return move(lit(join(out), lamp), (x, 0, 0))
