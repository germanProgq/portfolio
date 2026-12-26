"""Meshes in millimetres, y up, z towards the viewer. Every surface is a sheet that knows its exact normals,
its own flat coordinates (for the baked pictures) and the run of its tool marks (along them, across them)."""
import json, math, os
from dataclasses import dataclass, field, replace
import numpy as np

UP = np.array([0.0, 1.0, 0.0])


@dataclass(frozen=True)
class Piece:
    p: np.ndarray  # places
    n: np.ndarray  # normals
    uv: np.ndarray  # flat coordinates inside the island
    g: np.ndarray  # along the tool marks, across them
    i: np.ndarray  # island of each corner
    c: np.ndarray  # red, green, blue, roughness
    f: np.ndarray  # triangles
    dens: tuple = field(default=())  # how much picture each island deserves
    l: np.ndarray = None  # number of the lamp that lights each corner, DARK for none; UPRIGHT more if the tool marks run up and down, JOINT more in the grooves between plates


DARK, UPRIGHT, JOINT = 127, 128, 256


def lamps(piece):
    return np.full(len(piece.p), DARK) if piece.l is None else piece.l


def lit(piece, lamp):
    return replace(piece, l=lamps(piece) // UPRIGHT * UPRIGHT + lamp)


def marked(piece, flag, where=True):
    return replace(piece, l=lamps(piece) + flag * np.broadcast_to(where, len(piece.p)))


def join(pieces):
    pieces = [p for p in pieces if len(p.f)]
    base = np.cumsum([0] + [len(p.p) for p in pieces])
    isle = np.cumsum([0] + [len(p.dens) for p in pieces])
    cat = lambda name: np.concatenate([getattr(p, name) for p in pieces])
    return Piece(cat('p'), cat('n'), cat('uv'), cat('g'),
                 np.concatenate([p.i + isle[k] for k, p in enumerate(pieces)]), cat('c'),
                 np.concatenate([p.f + base[k] for k, p in enumerate(pieces)]), sum((p.dens for p in pieces), ()),
                 np.concatenate([lamps(p) for p in pieces]))


def tone(color, rough):
    return np.array([*color, rough], float)


def paint(piece, look):
    return replace(piece, c=np.broadcast_to(look, (len(piece.p), 4)).copy())


def move(piece, by=(0, 0, 0), turn=None, grow=1.0):
    """Turns (3 by 3 matrix), then shifts. A matrix that mirrors turns the triangles over as well."""
    m = np.eye(3) if turn is None else turn
    return replace(piece, p=piece.p @ m.T * grow + np.asarray(by, float), n=piece.n @ m.T, f=piece.f if np.linalg.det(m) > 0 else piece.f[:, ::-1])


def about(axis, degrees):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    a = math.radians(degrees); c, s = math.cos(a), math.sin(a); k = 1 - c
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def run(points):
    """Length along a line of points, starting at 0."""
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])


def sheet(p, n, uv=None, g=None, look=(0.8, 0.8, 0.8, 0.3), dens=1.0, marks=0, cut=None):
    """A grid of places. `marks` says which way the tool went: 0 along the rows' index, 1 along the columns'."""
    a, b = p.shape[:2]
    if uv is None:
        u = np.concatenate([np.zeros((1, b)), np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=2), axis=0)])
        v = np.concatenate([np.zeros((a, 1)), np.cumsum(np.linalg.norm(np.diff(p, axis=1), axis=2), axis=1)], axis=1)
        uv = np.stack([np.broadcast_to(u.mean(axis=1, keepdims=True), (a, b)), np.broadcast_to(v.mean(axis=0, keepdims=True), (a, b))], axis=2)
    g = (uv if marks == 0 else uv[..., ::-1]) if g is None else g
    k = np.arange(a * b).reshape(a, b)
    q = np.stack([k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]], axis=2).reshape(-1, 4)
    if cut is not None: q = q[~cut.reshape(-1)]
    P, N = p.reshape(-1, 3), n.reshape(-1, 3)
    short = np.linalg.norm(P[q[:, 0]] - P[q[:, 2]], axis=1) <= np.linalg.norm(P[q[:, 1]] - P[q[:, 3]], axis=1)
    f = np.concatenate([np.where(short[:, None], q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(short[:, None], q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
    side = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    f = f[np.linalg.norm(side, axis=1) > 1e-9]
    side = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    out = (side * N[f].sum(axis=1)).sum(axis=1) < 0
    f[out] = f[out][:, ::-1]
    return Piece(P, N, uv.reshape(-1, 2).copy(), g.reshape(-1, 2).copy(), np.zeros(a * b, int), np.broadcast_to(np.asarray(look, float), (a * b, 4)).copy(), f, (dens,))


def fillet(points, radius, steps=3, closed=False, smooth=25):
    """Breaks the corners of a line. Gives runs of (places, normals): a run ends where a corner stays sharp (radius 0).
    Gentle bends count as one curve. The normal points to the right of the way the line runs."""
    q = [np.asarray(x[:2], float) for x in points]
    own = [x[2] if len(x) > 2 else radius for x in points]
    count = len(q)
    last = count if closed else count - 1
    way = [unit(q[(k + 1) % count] - q[k]) for k in range(last)]
    size = [np.linalg.norm(q[(k + 1) % count] - q[k]) for k in range(last)]
    right = lambda d: np.array([d[1], -d[0]])
    runs, now = [], []
    for k in range(count):
        if not closed and k in (0, count - 1):
            now.append((q[k], right(way[0 if k == 0 else -1]))); continue
        a, b = way[k - 1], way[k % last]
        bend = math.atan2(a[0] * b[1] - a[1] * b[0], a @ b)
        if abs(math.degrees(bend)) < smooth:
            now.append((q[k], unit(right(a) + right(b)))); continue
        if own[k] <= 0:
            now.append((q[k], right(a))); runs.append(now); now = [(q[k], right(b))]; continue
        reach = min(own[k] * abs(math.tan(bend / 2)), 0.48 * size[k - 1], 0.48 * size[k % last])
        r = reach / abs(math.tan(bend / 2)); turn = 1 if bend > 0 else -1
        middle = q[k] - a * reach - right(a) * r * turn
        for s in range(steps + 1):
            t = bend * s / steps; n0 = right(a)
            n = np.array([n0[0] * math.cos(t) - n0[1] * math.sin(t), n0[0] * math.sin(t) + n0[1] * math.cos(t)])
            now.append((middle + n * r * turn, n))
    runs.append(now)
    if closed:
        if len(runs) > 1: runs = [runs[-1] + runs[0]] + runs[1:-1]
        else: runs[0].append(runs[0][0])
    return [(np.array([x[0] for x in r]), np.array([x[1] for x in r])) for r in runs]


def divide(points, normals, longest):
    """Puts more places on long straight stretches."""
    P, N = [points[0]], [normals[0]]
    for a, b, m, n in zip(points, points[1:], normals, normals[1:]):
        k = max(1, math.ceil(np.linalg.norm(b - a) / longest))
        for s in range(1, k + 1): P.append(a + (b - a) * s / k); N.append(unit(m + (n - m) * s / k))
    return np.array(P), np.array(N)


def ring(seg=96):
    """An outline without size: a moulding around it is a turned part."""
    a = np.linspace(0, 2 * math.pi, seg + 1)
    n = np.stack([np.sin(a), np.cos(a)], axis=1)
    return [(np.zeros_like(n), n)]


def slab(w, d, r, bulge=0.0, steps=5, longest=99.0):
    """A rectangle with round corners, seen from above, as four sides that meet in the middle of the corners. `bulge` swells the sides."""
    sides = []
    for k in range(4):
        half, deep = ((w, d) if k % 2 == 0 else (d, w)); half /= 2; deep /= 2
        t = np.linspace(-1, 1, max(2, math.ceil(2 * (half - r) / longest) + 1))
        x = t * (half - r); lift = bulge * (1 - t ** 2); lean = 2 * bulge * t / max(half - r, 1e-6)
        flat, tilt = np.stack([x, deep + lift], 1), unit(np.stack([lean, np.ones_like(t)], 1))
        a = np.radians(np.linspace(45, 0, steps + 1)[:-1]); end = math.atan2(lean[-1], 1)
        a2 = end + (math.pi / 4 - end) * np.arange(1, steps + 1) / steps
        left = np.stack([-(half - r) - r * np.sin(a2[::-1]), deep - r + r * np.cos(a2[::-1])], 1), np.stack([-np.sin(a2[::-1]), np.cos(a2[::-1])], 1)
        P = np.concatenate([left[0], flat, left[0][::-1] * [-1, 1]]); N = np.concatenate([left[1], tilt, left[1][::-1] * [-1, 1]])
        turn = np.array([[1, 0], [0, 1]]) if k == 0 else np.linalg.matrix_power(np.array([[0, 1], [-1, 0]]), k)
        sides.append((P @ turn.T, N @ turn.T))
    return sides


def moulding(outline, runs, look, dens=1.0, marks=0, grain=None):
    """Carries a profile of (outwards, height) around an outline, the way a cutter goes round a block."""
    out = []
    for o, m in outline:
        for q, k in runs:
            p = np.zeros((len(o), len(q), 3)); n = np.zeros_like(p)
            flat = o[:, None] + m[:, None] * q[None, :, :1]
            p[..., 0], p[..., 2], p[..., 1] = flat[..., 0], flat[..., 1], q[None, :, 1]
            n[..., 0], n[..., 2], n[..., 1] = m[:, None, 0] * k[None, :, 0], m[:, None, 1] * k[None, :, 0], k[None, :, 1]
            widest = np.argmax(np.abs(q[:, 0]) + 1e-9 * np.arange(len(q)))
            uv = np.stack(np.broadcast_arrays(run(p[:, widest])[:, None], run(q)[None]), axis=2)
            out.append(sheet(p, n, uv, look=look, dens=dens, marks=marks))
    return join(out)


def turned(points, look, radius=0.3, steps=3, seg=96, dens=1.0, smooth=25):
    """`points`: (distance from the axis, height), from bottom to top along the outside."""
    return moulding(ring(seg), fillet(points, radius, steps, smooth=smooth), look, dens)


def cap(outline, inset, y, look, up=1, rings=1, dome=0.0, dens=1.0, marks=0):
    """Fills an outline, seen from above. With `dome` it swells a little towards the middle."""
    P = np.concatenate([o + m * inset for o, m in outline]); keep = np.concatenate([[True], np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-7]); P = P[keep]
    middle = (P.min(axis=0) + P.max(axis=0)) / 2
    t = np.linspace(1, 0, rings + 1)
    flat = middle + (P[:, None] - middle) * t[None, :, None]
    p = np.zeros((len(P), rings + 1, 3)); n = np.zeros_like(p)
    p[..., 0], p[..., 2], p[..., 1] = flat[..., 0], flat[..., 1], y + up * dome * (1 - t ** 2)
    far = np.linalg.norm(P - middle, axis=1)[:, None]
    lean = 2 * dome * t[None] / np.maximum(far, 1e-6)
    away = unit(P - middle)
    n[..., 0], n[..., 2], n[..., 1] = away[:, None, 0] * lean, away[:, None, 1] * lean, up
    return sheet(p, unit(n), flat, look=look, dens=dens, marks=marks)


def block(lo, hi, look, r=0.15, steps=1, dens=1.0, grain=None, skip=(), wear=None):
    """A box with broken edges. `skip` leaves out sides nobody can see: '-x', '+y' and so on. `wear`: the look of edges that many hands have touched."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); half = (hi - lo) / 2; mid = (hi + lo) / 2; r = min(r, half.min() * 0.95)
    out = []
    for axis in range(3):
        for sign in (-1, 1):
            if ('-' if sign < 0 else '+') + 'xyz'[axis] in skip: continue
            u, v = (axis + 1) % 3, (axis + 2) % 3
            line = lambda h: np.concatenate([-h + r - r * np.tan(np.linspace(math.pi / 4, 0, steps + 1)), h - r + r * np.tan(np.linspace(0, math.pi / 4, steps + 1))])
            a, b = np.meshgrid(line(half[u]), line(half[v]), indexing='ij')
            q = np.zeros((*a.shape, 3)); q[..., u], q[..., v], q[..., axis] = a, b, sign * half[axis]
            core = np.clip(q, -(half - r), half - r); n = unit(q - core)
            rim = (np.abs(a) > half[u] - 1e-6) | (np.abs(b) > half[v] - 1e-6)
            worn = look if wear is None else np.where(rim[..., None], wear, look).reshape(-1, 4)
            out.append(sheet(mid + core + n * r, n, np.stack([a, b], 2), look=worn, dens=dens, marks=1 if half[v] > half[u] else 0))
    piece = join(out)
    return piece if grain is None else replace(piece, g=piece.p[:, list(grain)])


def skin(p, look, marks=0, dens=1.0, uv=None):
    """A grid of places whose normals come from the grid itself. They point to the side where rows and columns turn left."""
    n = unit(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    return sheet(p, n, uv, look=look, marks=marks, dens=dens)


def quad(corners, normal, look, uv=None, dens=1.0):
    """Four corners, counted around."""
    a, b, c, d = [np.asarray(x, float) for x in corners]; p = np.array([[a, d], [b, c]]); wide, tall = np.linalg.norm(b - a), np.linalg.norm(d - a)
    flat = np.array([[[0, 0], [0, tall]], [[wide, 0], [wide, tall]]]) if uv is None else np.asarray(uv, float).reshape(2, 2, 2)
    return sheet(p, np.broadcast_to(np.asarray(normal, float), (2, 2, 3)).copy(), flat, look=look, dens=dens)


def brick(lo, hi, look, skip=(), dens=1.0):
    """A plain box with sharp edges, for things so small that nobody sees their edges."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); out = []
    for axis in range(3):
        for sign in (-1, 1):
            if ('-' if sign < 0 else '+') + 'xyz'[axis] in skip: continue
            u, v = (axis + 1) % 3, (axis + 2) % 3; corners = []
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q = np.zeros(3); q[axis] = (lo, hi)[sign > 0][axis]; q[u] = (lo, hi)[a][u]; q[v] = (lo, hi)[b][v]; corners.append(q)
            out.append(quad(corners, np.eye(3)[axis] * sign, look, dens=dens))
    return join(out)


def tube(path, radius, look, seg=8, ends=True, dens=1.0):
    """A round bar along a path. `radius` may change on the way."""
    path = np.asarray(path, float); r = np.broadcast_to(np.asarray(radius, float), len(path))
    t = unit(np.gradient(path, axis=0)); side = np.cross(t[0], UP if abs(t[0][1]) < 0.9 else np.array([1.0, 0, 0]))
    frames = []
    for k in range(len(path)):
        side = unit(side - t[k] * (side @ t[k])); frames.append((side, np.cross(t[k], side)))
    a = np.linspace(0, 2 * math.pi, seg + 1)
    n = np.array([[f[0] * math.cos(x) + f[1] * math.sin(x) for x in a] for f in frames])
    p = path[:, None] + n * r[:, None, None]
    out = [sheet(p, n, look=look, dens=dens)]
    if ends:
        for k, s in ((0, -1), (-1, 1)):
            disc = np.stack([p[k], np.repeat(path[k][None], seg + 1, 0)], 1)
            out.append(sheet(disc, np.broadcast_to(t[k] * s, disc.shape).copy(), np.stack([n[k] @ frames[k][0], n[k] @ frames[k][1]], 1)[:, None] * r[k] * np.array([1, 0])[None, :, None], look=look, dens=dens))
    return join(out)
