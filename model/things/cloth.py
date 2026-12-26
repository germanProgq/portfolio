"""Satin ribbon by position based dynamics: it cannot stretch, resists bending, falls, and lies on itself and on the lid."""
import math
import numpy as np
from scipy.spatial import cKDTree
from kit import unit


def pleats(across, tight, folds, phase):
    """A ribbon pushed together sideways folds up in waves. Gives (sideways, out of the plane) for places across it."""
    v = across / (across[-1] - across[0]); fine = np.linspace(v[0], v[-1], 400)
    lean = tight * np.sin(2 * math.pi * folds * (fine - v[0]) + phase); step = (across[-1] - across[0]) * (fine[1] - fine[0])
    z, y = np.cumsum(np.cos(lean)) * step, np.cumsum(np.sin(lean)) * step
    z -= z.mean(); y -= np.polyval(np.polyfit(z, y, 1), z)
    return np.interp(v, fine, z), np.interp(v, fine, y)


def strip(line, side, wide, across=19, step=0.8, tight=(1.75, 1.75), reach=11.0, folds=2.5, notch=0.0, phase=0.0):
    """Lays a ribbon along a line in space. `tight`: how much it is gathered at each end. Gives (places, flat places)."""
    line = np.asarray(line, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    rows = max(4, round(s[-1] / step) + 1); at = np.linspace(0, s[-1], rows)
    mid = np.stack([np.interp(at, s, line[:, k]) for k in range(3)], 1); way = unit(np.gradient(mid, axis=0)); up = unit(np.cross(way, side))
    v = np.linspace(-wide / 2, wide / 2, across); X = np.zeros((rows, across, 3)); flat = np.zeros((rows, across, 2))
    fade = lambda d: 0.5 + 0.5 * np.cos(math.pi * np.clip(d / reach, 0, 1))
    for i in range(rows):
        a = tight[0] * fade(at[i]) + tight[1] * fade(s[-1] - at[i])
        z, y = pleats(v, a, folds, phase); X[i] = mid[i] + np.outer(z, side) + np.outer(y, up[i])
        long = at[i] - notch * (1 - np.abs(2 * v / wide)) * np.clip((at[i] - s[-1] + 9) / 9, 0, 1)
        flat[i] = np.stack([long, v], 1)
        X[i] += np.outer(long - at[i], way[i])
    return X, flat


class Cloth:
    def __init__(self, strips, thick=0.7, frill=0.012):
        """`strips`: list of (places, flat places, pinned rows at the start, at the end)."""
        self.shapes = [x.shape[:2] for x, _, _, _ in strips]; self.start = np.cumsum([0] + [a * b for a, b in self.shapes])
        self.x = np.concatenate([x.reshape(-1, 3) for x, _, _, _ in strips]); self.flat = np.concatenate([f.reshape(-1, 2) for _, f, _, _ in strips])
        self.own = np.concatenate([np.full(a * b, k) for k, (a, b) in enumerate(self.shapes)]); self.w = np.ones(len(self.x))
        for k, (_, _, first, last) in enumerate(strips):
            a, b = self.shapes[k]; free = np.ones((a, b)); free[:first] = 0; free[a - last:] = 0; self.w[self.start[k]:self.start[k + 1]] = free.ravel()
        self.v = np.zeros_like(self.x); self.thick = thick; self.frill = frill; self.pairs = np.zeros((0, 2), int); self.links()

    def links(self):
        """Groups of springs that share no corner, so that each group can be solved in one go."""
        two, three = {}, {}
        for k, (a, b) in enumerate(self.shapes):
            n = np.arange(a * b).reshape(a, b) + self.start[k]
            def add(book, key, *ends): book.setdefault(key, []).append(np.stack([e.ravel() for e in ends], 1))
            for r in range(2):
                add(two, ('u', r), n[r:-1:2], n[r + 1::2]); add(two, ('v', r), n[:, r:-1:2], n[:, r + 1::2])
                add(two, ('d', r), n[r:-1:2, :-1], n[r + 1::2, 1:]); add(two, ('e', r), n[r:-1:2, 1:], n[r + 1::2, :-1])
            for r in range(3):
                add(three, ('u', r), n[r:-2:3], n[r + 1:-1:3], n[r + 2::3]); add(three, ('v', r), n[:, r:-2:3], n[:, r + 1:-1:3], n[:, r + 2::3])
        self.two, self.three = [], []
        for key, sets in two.items():
            e = np.concatenate(sets); rest = np.linalg.norm(self.flat[e[:, 0]] - self.flat[e[:, 1]], axis=1); w = self.w[e]; keep = w.sum(1) > 0
            if key[0] == 'u': rest = rest * (1 + self.frill * (np.abs(self.flat[e[:, 0], 1]) / np.abs(self.flat[:, 1]).max()) ** 4)  # woven edges are a little longer than the middle
            self.two.append((e[keep, 0], e[keep, 1], rest[keep], w[keep], 0.0 if key[0] in 'uv' else 0.35))
        for key, sets in three.items():
            e = np.concatenate(sets); l1 = np.linalg.norm(self.flat[e[:, 0]] - self.flat[e[:, 1]], axis=1); l2 = np.linalg.norm(self.flat[e[:, 2]] - self.flat[e[:, 1]], axis=1)
            a, b = l2 / (l1 + l2), l1 / (l1 + l2); w = self.w[e]; total = w[:, 0] * a * a + w[:, 1] + w[:, 2] * b * b; keep = total > 0
            self.three.append((e[keep], a[keep], b[keep], w[keep], total[keep], key[0]))

    def meet(self):
        """Pairs of places that could touch although they are not neighbours on the ribbon."""
        near = cKDTree(self.x).query_pairs(self.thick * 1.6, output_type='ndarray')
        if not len(near): self.pairs = near; return
        apart = (self.own[near[:, 0]] != self.own[near[:, 1]]) | (np.linalg.norm(self.flat[near[:, 0]] - self.flat[near[:, 1]], axis=1) > self.thick * 2.2)
        self.pairs = near[apart & (self.w[near].sum(1) > 0)]

    def step(self, dt, soft, pull=9800.0, drag=0.4, outside=None):
        before = self.x.copy(); free = self.w > 0
        self.v[free, 1] -= pull * dt; self.x[free] += self.v[free] * dt
        for e, a, b, w, total, key in self.three:
            d = a[:, None] * self.x[e[:, 0]] + b[:, None] * self.x[e[:, 2]] - self.x[e[:, 1]]; d = d / (total + soft[key])[:, None]
            self.x[e[:, 0]] -= d * (w[:, 0] * a)[:, None]; self.x[e[:, 1]] += d * w[:, 1:2]; self.x[e[:, 2]] -= d * (w[:, 2] * b)[:, None]
        for i, j, rest, w, give in self.two:
            d = self.x[j] - self.x[i]; size = np.linalg.norm(d, axis=1); d *= ((size - rest) / np.maximum(size, 1e-9) / (w.sum(1) + give))[:, None]
            self.x[i] += d * w[:, :1]; self.x[j] -= d * w[:, 1:]
        if len(self.pairs):
            i, j = self.pairs.T; d = self.x[j] - self.x[i]; size = np.linalg.norm(d, axis=1); hit = size < self.thick
            i, j, d, size = i[hit], j[hit], d[hit], size[hit]; w = self.w[np.stack([i, j], 1)]
            push = d * ((size - self.thick) / np.maximum(size, 1e-9) / np.maximum(w.sum(1), 1e-9) * 0.5)[:, None]
            np.add.at(self.x, i, push * w[:, :1]); np.add.at(self.x, j, -push * w[:, 1:])
        if outside is not None:
            moved = outside(self.x); touch = np.linalg.norm(moved - self.x, axis=1) > 0
            touch &= free; self.x[touch] = moved[touch] - 0.6 * ((moved - before) * [1, 0, 1])[touch]  # grips a little
        self.v = (self.x - before) / dt * (1 - drag * dt * 60)

    def settle(self, seconds, soft, dt=1 / 900, **more):
        for k in range(round(seconds / dt)):
            if k % 12 == 0: self.meet()
            self.step(dt, soft, **more)
        return float(np.abs(self.v).max())

    def pieces(self):
        return [self.x[self.start[k]:self.start[k + 1]].reshape(a, b, 3) for k, (a, b) in enumerate(self.shapes)], [self.flat[self.start[k]:self.start[k + 1]].reshape(a, b, 2) for k, (a, b) in enumerate(self.shapes)]
