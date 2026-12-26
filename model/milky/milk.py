"""milk.py FOLDER : the milk she stands in. It brims over the sharp edge of the steel foot, as water does on a coin, and climbs a little up her shoes."""
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from pieces import AXIS, COLOURS, SCALE

# all in millimetres
WIDE = 14.6              # just inside the edge of the foot
HIGH, BRIM = 1.3, 3.4    # how high it stands, and how far from the edge the rings of points come closer
CLIMB, SOON = .3, .7     # how far it climbs, and how soon it is level again
NEXT, AROUND = .25, 384  # from one ring of points to the next, and points on a ring


def shore(folder):
    """points all along the line where her shoes come out of the milk"""
    ends = []
    for n in ('legL', 'legR'):
        d = np.load(folder / f'{n}.npz')
        corner = ((d['P'] - [0, 0, AXIS]) * SCALE)[d['F']]
        corner = corner[(corner[..., 1].min(1) < HIGH) & (corner[..., 1].max(1) > HIGH)]
        after = np.roll(corner, -1, 1)
        cut = (corner[..., 1] < HIGH) != (after[..., 1] < HIGH)  # two sides of each triangle
        a, b = corner[cut], after[cut]
        ends.append((a + (b - a) * ((HIGH - a[:, 1]) / (b[:, 1] - a[:, 1]))[:, None]).reshape(-1, 2, 3))
    ends = np.concatenate(ends)[..., [0, 2]]
    return np.concatenate([ends[:, 0] + (ends[:, 1] - ends[:, 0]) * t for t in np.linspace(0, 1, 5)])


def surface(line):
    """rings of points around one in the middle"""
    radius = np.r_[np.arange(NEXT, WIDE - BRIM, NEXT), WIDE - BRIM * np.linspace(1, 0, 15) ** 1.6]
    angle = np.linspace(0, 2 * np.pi, AROUND, endpoint=False)
    at = np.r_[(radius[:, None, None] * np.c_[np.cos(angle), np.sin(angle)]).reshape(-1, 2), [[0, 0]]]
    edge = np.maximum(0, WIDE - np.hypot(*at.T))
    climb = CLIMB * np.exp(-cKDTree(line).query(at)[0] / SOON) * np.minimum(edge, 1)
    # figures/milky-spill.ts lets drops run out of this very shape
    high = HIGH * np.sqrt(1 - np.exp(-edge)) + climb
    return np.c_[at[:, 0], high, at[:, 1]]


def faces(points):
    here = np.arange(points - 1).reshape(-1, AROUND)
    on = np.roll(here, -1, 1)
    corners = [(here[:-1], on[:-1], here[1:]), (on[:-1], on[1:], here[1:]), (np.full(AROUND, points - 1), on[0], here[0])]
    return np.concatenate([np.stack([c.ravel() for c in three], 1) for three in corners])


folder = Path(sys.argv[1])
P = surface(shore(folder))
np.savez(folder / 'milk.npz', P=P / SCALE + [0, 0, AXIS], F=faces(len(P)), U=np.eye(len(COLOURS))[[COLOURS.index('milk')] * len(P)], M=np.eye(4))
print('milk', len(P), 'points, up to', P[:, 1].max().round(2), 'mm')
