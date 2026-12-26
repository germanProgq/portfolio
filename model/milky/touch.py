"""What had to be put right on the dense pieces before anything else is done with them. Lengths are those of the sculpture."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from pieces import COLOURS, SCALE, load, smooth

APART = .4 / SCALE  # the hair keeps this far off the lining of the hood
AROUND = 90         # directions around a leg


def ink(d, where, colour):
    d['U'][where] = np.eye(len(COLOURS))[COLOURS.index(colour)]
    return d


def inked(d, colour):
    return d['U'].argmax(1) == COLOURS.index(colour)


def facing(P, F):
    """which way every point looks"""
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, F[:, k], np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]))
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-30)


def hood(d, _):
    """in the hidden lining lay islands of white, and one looked out between two locks"""
    white = inked(d, 'white')
    e = np.concatenate([d['F'][:, [0, 1]], d['F'][:, [1, 2]]])
    e = e[white[e].all(1)]
    island = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(white),) * 2), directed=False)[1]
    outside = np.unique(island[white & d['seen']])
    return ink(d, white & ~np.isin(island, outside), 'inside')


def hair(d, _, deep=.03):
    """the dark of the hidden hair began right under the rim of the hood, with a ragged edge: push it further in.
    And where hair and lining lay in one plane, slivers of one showed in the other: pull them apart."""
    hidden = np.flatnonzero(~d['seen'] & inked(d, 'deep'))
    d = ink(d, hidden[cKDTree(d['P'][inked(d, 'hair')]).query(d['P'][hidden])[0] < deep], 'hair')
    over = hood(load('hood'), '')
    inner = inked(over, 'inside')
    place, look = over['P'][inner], facing(over['P'], over['F'])[inner]
    k = cKDTree(place).query(d['P'])[1]
    way = d['P'] - place[k]
    off = (way * look[k]).sum(1)
    push = np.clip(APART - off, 0, APART) * ((way ** 2).sum(1) < (2 * APART) ** 2) * (off > -APART)
    d['P'] = d['P'] + smooth(d['F'], push[:, None] * look[k], 12)
    return d


def sleeve(d, name):
    """the open end of a cuff was hidden in the sculpture and got the colour of the sleeve: paint it like the cuff"""
    along = np.array([.237, -.165, .01])
    along /= np.linalg.norm(along)
    t = (d['P'] * [1 if name[-1] == 'L' else -1, 1, 1] - [.115, .765, .03]) @ along
    return ink(d, ~d['seen'] & (t > .29), 'grape')


def leg(d, _):
    """the colour of the cuff ran down onto the shoe, ragged and with crumbs of skin in it: let it end where the wall of the cuff does, in a smooth line"""
    d = ink(d, inked(d, 'skin'), 'plum')
    cuff = inked(d, 'grape')
    out = (d['P'] - d['P'][cuff].mean(0))[:, [0, 2]]
    far = np.linalg.norm(out, axis=1)
    way = (np.arctan2(*out.T) / (2 * np.pi) % 1 * AROUND).astype(int) % AROUND
    wide, low = np.zeros(AROUND), np.full(AROUND, np.inf)
    np.maximum.at(wide, way[cuff], far[cuff])
    wall = cuff & (far > .8 * wide[way]) & ((facing(d['P'], d['F'])[:, [0, 2]] * out).sum(1) > .5 * far)
    np.minimum.at(low, way[wall], d['P'][wall, 1])
    return ink(d, cuff & (d['P'][:, 1] < gaussian_filter1d(low, 3, mode='wrap')[way]), 'plum')


def touched(name):
    how = {'hood': hood, 'hair': hair, 'sleeve': sleeve, 'leg': leg}.get(name.rstrip('LR'))
    d = load(name)
    return how(d, name) if how else d
