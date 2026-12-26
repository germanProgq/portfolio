"""The closed dense pieces of the figure. Every piece is rigid, like the parts of a real vinyl toy. Works in Blender and in plain Python."""
from pathlib import Path
import numpy as np

SCULPTED = ['hood', 'hair', 'face', 'body', 'stringL', 'stringR', 'sleeveL', 'sleeveR', 'handL', 'handR', 'legL', 'legR', 'tail']
NAMES = [*SCULPTED, 'milk']
COLOURS = ['white', 'plum', 'hair', 'deep', 'grape', 'skin', 'pink', 'horn', 'inside', 'milk']
SCALE = 45.2   # millimetres for one unit of the sculpture, as many as the bar allows: nothing may be further than 29.5 mm from its axis
AXIS = .0175   # the axis goes through her here, a little in front of the middle of her head, so that she can be that big
FINE = 2 ** 16  # steps in one unit


def turn(axis, degrees):
    """Rotation matrix around x, y or z."""
    a = np.radians(degrees)
    c, s = np.cos(a), np.sin(a)
    i = 'xyz'.index(axis)
    m = np.eye(3)
    j, k = (i + 1) % 3, (i + 2) % 3
    m[j, j], m[j, k], m[k, j], m[k, k] = c, -s, s, c
    return m


def apply(m, points):
    return points @ m[:3, :3].T + m[:3, 3]


def load(name):
    """points, triangles, which points the sculptor saw, and how much of each colour is on them.
    The files are small because every column only says how far it is to the next point, and the corners of a square how far they are from its first."""
    d = np.load(Path(__file__).parent / 'pieces' / f'{name}.npz')
    P, U = np.cumsum(d['P'], 1).T / FINE, np.cumsum(d['U'], 1, dtype=np.uint8).T / 255
    first = np.cumsum(d['F'][0])
    square = np.stack([first, *(first + d['F'][1:])], 1)
    faces = np.concatenate([square[:, [0, 1, 2]], square[:, [0, 2, 3]]])
    return dict(P=P, F=faces, seen=np.unpackbits(d['seen'], count=len(P)).astype(bool), U=np.c_[U, np.zeros((len(U), len(COLOURS) - U.shape[1]))])


def smooth(F, v, rounds, P=None):
    """every point moves halfway towards the mean of its neighbours, some times over. Knowing their places P it keeps a straight border straight, though the rows of the mesh are staggered."""
    from scipy.sparse import coo_matrix, diags
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    w = np.ones(len(e)) if P is None else wedge(P[e[:, 0]], P[e[:, 1]], P[F[:, [2, 0, 1]].T.ravel()])
    A = coo_matrix((w, e.T), (len(v),) * 2).tocsr()
    A = A + A.T
    M = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1e-9)) @ A
    for _ in range(rounds):
        v = .5 * v + .5 * (M @ v)
    return v


def wedge(a, b, c):
    """cotangent of the angle at c between a and b, never below a small share"""
    u, v = a - c, b - c
    return np.clip((u * v).sum(1) / (np.linalg.norm(np.cross(u, v), axis=1) + 1e-12), .02, 20)


def normals(name, F, N):
    """the dense mesh is a little rough, and the groove over the hem has teeth"""
    return smooth(F, N.astype(float), 16 if name == 'body' else 4)
