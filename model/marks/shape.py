"""Flat outlines made of straight lines and round corners. The material is always on the left of the line."""
import numpy as np


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def left(v):
    return np.stack([-v[..., 1], v[..., 0]], -1)


def corner(p, before, after, radius, step):
    """Samples of the arc that rounds the corner p: places and normals pointing into the material."""
    turn = np.arctan2(before[0] * after[1] - before[1] * after[0], before @ after)
    side = np.sign(turn)
    centre = p - before * radius * np.tan(abs(turn) / 2) + left(before) * radius * side
    count = max(2, int(np.ceil(np.degrees(abs(turn)) / step)))
    # An even number, so that one sample always lies on the middle of the corner.
    count += count % 2
    angle = np.linspace(0, turn, count + 1)
    start = -left(before) * side
    spoke = np.stack([start[0] * np.cos(angle) - start[1] * np.sin(angle), start[0] * np.sin(angle) + start[1] * np.cos(angle)], -1)
    return centre + spoke * radius, -spoke * side


def rounded(corners, step=8.0, line=3.0, stops=()):
    """A closed outline from (x, y, radius) corners. `stops` are places on its lines that must get a sample of their own."""
    points = np.array([c[:2] for c in corners], float)
    ahead = unit(np.roll(points, -1, 0) - points)
    arcs = [corner(points[i], ahead[i - 1], ahead[i], corners[i][2], step) for i in range(len(corners))]
    places, inward, names = [], [], []
    for i, (at, normal) in enumerate(arcs):
        places.append(at)
        inward.append(normal)
        names += [i] * len(at)
        a, b = at[-1], arcs[(i + 1) % len(arcs)][0][0]
        length = np.linalg.norm(b - a)
        shares = set(np.linspace(0, 1, int(np.ceil(length / line)) + 1)[1:-1])
        for stop in stops:
            share = (np.asarray(stop) - a) @ (b - a) / length ** 2
            off = np.linalg.norm(a + (b - a) * share - stop)
            if 1e-4 < share < 1 - 1e-4 and off < 1e-6:
                shares = {s for s in shares if abs(s - share) * length > 0.35} | {share}
        for share in sorted(shares):
            places.append((a + (b - a) * share)[None])
            inward.append(normal[-1][None])
            names.append(i + 0.5)
    return np.concatenate(places), np.concatenate(inward), np.array(names)


def lengths(places):
    """How far along the outline each sample lies. One more entry than samples: the last one is the whole way round."""
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(places, -1, 0) - places, axis=1))])


def bow(centre, radius, start, end, count=9):
    """Samples of a circle between two directions, the short way round."""
    a, b = np.arctan2(start[1], start[0]), np.arctan2(end[1], end[0])
    turn = (b - a + np.pi) % (2 * np.pi) - np.pi
    ways = a + turn * np.linspace(0, 1, count)
    return centre + radius * np.stack([np.cos(ways), np.sin(ways)], -1)
