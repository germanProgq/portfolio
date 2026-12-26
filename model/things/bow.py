"""Ties the bow: two pairs of loops, two tails, one knot. The top of the lid is y = 0. Run: python -I bow.py OUT.npz"""
import math, os, sys
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from cloth import Cloth, pleats, strip

WIDE, KNOT = 11.0, 3.8  # width of the ribbon, height of the knot
HALF, SWELL, TURN = 20.8, 1.4, -21  # half the lid, how far its sides swell, degrees by which the box is turned under its bow


def bend(a, b, c, d, count=200):
    t = np.linspace(0, 1, count)[:, None]
    return (1 - t) ** 3 * np.array(a) + 3 * t * (1 - t) ** 2 * np.array(b) + 3 * t * t * (1 - t) * np.array(c) + t ** 3 * np.array(d)


def loop(turn, long, rise, low, lift=0.0, phase=0.0, lean=0.0, **more):
    """Out of the knot, over the top, round and back underneath. Angles in degrees."""
    a, r = math.radians(turn), math.radians(rise); b = math.radians(low)
    flat = bend((1.7, KNOT + 1.0 + lift), (1.7 + long * math.cos(r), KNOT + 1.0 + lift + long * math.sin(r)), (1.7 + long * 1.18 * math.cos(b), KNOT - 0.9 + lift + long * 1.18 * math.sin(b)), (1.7, KNOT - 0.9 + lift))
    out = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)])
    tip = unit(side + UP * math.tan(math.radians(lean)))
    return strip(flat[:, :1] * out + flat[:, 1:] * UP, tip, WIDE, phase=phase, **more), 3, 3


def tail(turn, long, swing, phase=0.0):
    """From under the knot over the lid and down its edge, with a swallow's end."""
    a = math.radians(turn); s = np.linspace(0, long, 200); t = s / long
    out = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)])
    y = 0.6 + 1.7 * np.exp(-s / 4) + 1.5 * np.sin(np.clip(t - 0.2, 0, 1) * 2.2 * math.pi) ** 2 * (1 - t * 0.4)
    way = np.array([math.cos(a + swing), 0, math.sin(a + swing)])
    line = (out * (1.5 + s)[:, None] * (1 - t[:, None] ** 2) + way * (1.5 + s)[:, None] * t[:, None] ** 2) + UP * y[:, None]
    return strip(line, side, WIDE, tight=(1.6, 0.0), reach=9, notch=4.2, phase=phase), 3, 0


def lid(x, gap=0.35, reach=28.7):
    """Keeps places outside the lid, a turned block with round edges and swollen sides, and inside the bar."""
    far = np.hypot(x[:, 0], x[:, 2]); shrink = np.minimum(1, reach / np.maximum(far, 1e-9))[:, None]
    x = np.where(far[:, None] > reach, x * np.concatenate([shrink, np.ones_like(shrink), shrink], 1), x)
    box = about(UP, TURN); b = x @ box; swell = lambda t: SWELL * np.clip(1 - (t / (HALF - 3.1)) ** 2, 0, 1)
    q = np.stack([np.abs(b[:, 0]) - HALF - swell(b[:, 2]), b[:, 1], np.abs(b[:, 2]) - HALF - swell(b[:, 0])], 1) + 2.2
    out = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 2.2
    n = np.where(q.max(1, keepdims=True) > 0, np.maximum(q, 0), (q == q.max(1, keepdims=True)) * 1.0) * np.stack([np.sign(b[:, 0]), np.ones(len(b)), np.sign(b[:, 2])], 1)
    deep = np.minimum(out - gap, 0)[:, None]
    return x - unit(n) @ box.T * deep


def knot(turn, across=25, rows=64):
    """A band drawn tight around the middle: narrow where it goes under, wide on top, with three soft folds that run round it."""
    a = math.radians(turn); out = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)])
    t = np.linspace(0, 2 * math.pi, rows); v = np.linspace(-1, 1, across); x = np.zeros((rows, across, 3))
    for i, angle in enumerate(t):
        up = 0.5 + 0.5 * math.sin(angle); wide = 3.1 + 1.3 * up; z = v * wide
        fold = (0.42 - 0.12 * up) * np.sin(2.35 * math.pi * v + 0.7 + 0.35 * math.sin(angle + 0.4)) * (1 - v ** 4)
        swell = np.sqrt(np.clip(1 - 0.5 * v ** 2 - 0.2 * v ** 8, 0.05, 1))
        x[i] = np.outer(z + 0.45 * np.sin(angle) * (1 - v * v), out) + np.outer((4.3 * swell + fold) * math.cos(angle), side) + np.outer(KNOT + 0.4 + (3.9 * swell + fold) * math.sin(angle), UP)
    return x, np.stack(np.meshgrid(t * 4.1, v * WIDE / 2, indexing='ij'), 2)


def tie(seconds=0.6, pull=500.0):
    more = dict(reach=17, folds=2.3)
    strips = [loop(-31, 40, 54, 5, phase=0.4, lean=12, **more), loop(149, 38, 50, 8, phase=2.4, lean=-10, **more), loop(35, 40, 84, 44, 1.1, phase=1.1, lean=-16, **more), loop(213, 42, 83, 43, 1.1, phase=2.9, lean=13, **more), tail(97, 27, 0.35, 0.7), tail(8, 27, 0.3, 2.0)]
    cloth = Cloth([(x, flat, a, b) for (x, flat), a, b in strips])
    left = cloth.settle(seconds, dict(u=0.004, v=0.03), pull=pull, outside=lid)
    print('still moving at', round(left), 'mm/s'); places, flats = cloth.pieces(); x, flat = knot(-31)
    return places + [x], flats + [flat]


def finer(x, flat):
    """The rows of the simulation are far apart and shake a little: a smooth curve through them has twice as many."""
    rows = np.arange(len(x)); half = np.linspace(0, len(x) - 1, 2 * len(x) - 1); calm = gaussian_filter1d(x, 1.2, axis=0, mode='nearest'); calm[0], calm[-1] = x[0], x[-1]
    return CubicSpline(rows, calm)(half), CubicSpline(rows, flat)(half)


def ribbon(x, flat, look, thick=0.28, turn=5.0, fine=8.0, shortest=0.75, longest=6.0, closed=False, skip=6):
    """A thick ribbon from the simulated sheet: many corners in the folds, few where it runs straight."""
    if not closed: x, flat = finer(x, flat)
    normal = unit(np.cross(np.gradient(x, axis=0), np.gradient(x, axis=1))); way = unit(np.gradient(x, axis=0)); rows, across = x.shape[:2]
    if closed: normal[0] = normal[-1] = unit(normal[0] + normal[-1])
    keep, angle = [0], 0.0
    for i in range(1, rows - 1):
        angle += math.degrees(np.arccos(np.clip((way[i] * way[i - 1]).sum(1), -1, 1)).max())
        far = np.linalg.norm(flat[i] - flat[keep[-1]], axis=1).max()
        if angle > turn and far > shortest or far > longest: keep.append(i); angle = 0.0
    keep = np.array(keep + [rows - 1]); far = np.minimum(flat[keep, across // 2, 0], (flat[-1, across // 2, 0] if not flat[-1, 0, 0] > flat[-1, across // 2, 0] + 1 else 1e9) - flat[keep, across // 2, 0])
    dense = np.ones(len(keep), bool) if closed else far < fine
    f, n = [], np.arange(len(keep) * across).reshape(len(keep), across)
    for r in range(len(keep) - 1):
        a, b = n[r], n[r + 1]
        if dense[r] and dense[r + 1]: f += [t for j in range(across - 1) for t in ((a[j], b[j], b[j + 1]), (a[j], b[j + 1], a[j + 1]))]; continue
        even = [t for j in range(0, across - 1, skip) for t in ((a[j], b[j], b[j + skip]), (a[j], b[j + skip], a[j + skip]))]
        if dense[r] or dense[r + 1]:
            a, b, flip = (a, b, 1) if dense[r] else (b, a, -1); half = skip // 2 + 1
            even = [t[::flip] for j in range(0, across - 1, skip) for t in [(a[j + m], b[j] if m < half else b[j + skip], a[j + m + 1]) for m in range(skip)] + [(a[j + half], b[j], b[j + skip])]]
        f += even
    f = np.array(f); used, back = np.unique(f, return_inverse=True); f = back.reshape(-1, 3); P, N, U = x[keep].reshape(-1, 3)[used], normal[keep].reshape(-1, 3)[used], flat[keep].reshape(-1, 2)[used]
    colour = np.broadcast_to(look, (len(P), 4)).copy(); sides = []
    for s in (1, -1):
        g = f if ((np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]) * N[f[:, 0]]).sum(1) * s > 0).mean() > 0.5 else f[:, ::-1]
        sides.append(Piece(P + N * s * thick / 2, N * s, U.copy(), U * [1, 10 / WIDE], np.zeros(len(P), int), colour, g, (1.0,)))
    rim = [(x[keep][:, 0], normal[keep][:, 0], -1), (x[keep][:, -1], normal[keep][:, -1], 1)]; out = np.gradient(x, axis=1)[keep]
    for (p, m, s), j in zip(rim, (0, -1)):
        away = unit(out[:, j]) * s; q = np.stack([p + m * thick / 2, p + away * thick * 0.4, p - m * thick / 2], 1); k = np.stack([unit(m + away * 0.3), away, unit(away * 0.3 - m)], 1)
        edge = sheet(q, k, look=look * [0.9, 0.9, 0.9, 1.5], dens=0.6)  # the woven edge is duller
        sides.append(replace(edge, g=np.stack([edge.uv[:, 0], np.full(len(edge.p), 4.9)], 1)))
    if not closed:
        m, away = normal[-1], way[-1]; q = np.stack([x[-1] + m * thick / 2, x[-1] - m * thick / 2], 1); sides.append(sheet(q, np.stack([away, away], 1), look=look, dens=0.6))
    return join(sides)


def bow(file, look, height):
    d = np.load(file); count = int(d['count'])
    return [move(ribbon(d[f'x{k}'], d[f'f{k}'], look, closed=k == count - 1), (0, height, 0)) for k in range(count)]


if __name__ == '__main__':
    places, flats = tie(float(sys.argv[2]) if len(sys.argv) > 2 else 0.5)
    np.savez(sys.argv[1], count=len(places), **{f'x{k}': x for k, x in enumerate(places)}, **{f'f{k}': x for k, x in enumerate(flats)})
    whole = np.concatenate([x.reshape(-1, 3) for x in places]); print('low', whole.min(0).round(1), 'high', whole.max(0).round(1), 'reach', np.linalg.norm(whole[:, [0, 2]], axis=1).max().round(1))
