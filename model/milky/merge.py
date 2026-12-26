"""merge.py FOLDER : one skin of all light pieces in millimetres on their foot, the milk under it, and the plate that carries the printed face. Raw little files for pack.mjs."""
import json
import sys
from pathlib import Path
import numpy as np

from pieces import AXIS, SCALE, SCULPTED

FOOT = 10.0      # the turned steel foot under her
PLATE = (-.28, .80, .56)  # left, bottom and side of the printed face on the sculpture at rest
LIFT = .0009     # the print lies on the skin, not in it: both are rounded on their own

folder = Path(sys.argv[1])
out = folder / 'out'
out.mkdir(exist_ok=True)
place = lambda p: (p - [0, 0, AXIS]) * SCALE + [0, FOOT, 0]


def light(name):
    """points, normals, places in the atlas and triangles of a light piece"""
    get = lambda end, kind, k: np.fromfile(folder / f'mesh/{name}.{end}', kind).reshape(-1, k)
    ref = get('ar', 'u4', 1)[:, 0]
    return get('lp', 'f4', 3)[ref].astype(float), get('ln', 'f4', 3)[ref], get('au', 'f4', 2), get('ai', 'u4', 3)


def put(name, P, N, F, **uv):
    for end, a, kind in (('p', place(P), 'f4'), ('n', N, 'f4'), ('f', F, 'u4'), *((k, v, 'f4') for k, v in uv.items())):
        np.ascontiguousarray(a).astype(kind).tofile(out / f'{name}.{end}')
    return len(F)


def skin():
    pieces = [light(n) for n in SCULPTED]
    first = np.cumsum([0] + [len(p[0]) for p in pieces])
    P, N, uv = (np.concatenate([p[k] for p in pieces]) for k in range(3))
    return P, put('skin', P, N, np.concatenate([p[3] + f for p, f in zip(pieces, first)]), uv=uv)


def plate(M):
    P, N, uv, F = light('face')
    back = np.linalg.inv(M)
    home, facing = P @ back[:3, :3].T + back[:3, 3], N @ back[:3, :3].T
    at = (home[:, :2] - PLATE[:2]) / PLATE[2]
    F = F[((at[F] > -.02) & (at[F] < 1.02)).all((1, 2)) & (facing[F][:, :, 2] > .12).all(1)]
    used, F = np.unique(F, return_inverse=True)
    return put('face', P[used] + N[used] * LIFT, N[used], F.reshape(-1, 3), uv=np.clip(at[used], 0, 1), uv1=uv[used])


P, N, uv, F = light('milk')
M = np.load(folder / 'face.npz')['M']
everything, count = skin()
count += put('milk', P, N, F, uv=uv) + plate(M)
q = place(everything)
print(json.dumps(dict(bottom=round(q[:, 1].min(), 2), top=round(q[:, 1].max(), 2), reach=round(np.hypot(q[:, 0], q[:, 2]).max(), 2), triangles=count, face=place((M @ [0, 1.08, .29, 1])[:3]).round(2).tolist(),
                      shoes=round(float(np.hypot(*q[q[:, 1] < FOOT + 6][:, [0, 2]].T).max()), 2))))
