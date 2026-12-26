"""split.py FOLDER : hand what can be seen of every dense piece to node, as raw little files in FOLDER/mesh, and say where its tips are."""
import sys
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix

from pieces import NAMES, SCALE, normals, smooth

TIP = 3.4 / SCALE  # rounder than this in every direction is the tip of something: a horn, a lock, a finger


def tips(P, F, N):
    """in an outline a corner shows most where it bends most, so the tips are to stay finer than the rest"""
    N = smooth(F, N, 8)
    N = N / np.linalg.norm(N, axis=1, keepdims=True)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    along = P[e[:, 1]] - P[e[:, 0]]
    bend = ((N[e[:, 1]] - N[e[:, 0]]) * along).sum(1) / (along ** 2).sum(1)
    least = np.full(len(P), 1e3)
    for side in (0, 1):
        np.minimum.at(least, e[:, side], bend)
    return smooth(F, np.clip(least, -200, 200), 12) > 1 / TIP


folder = Path(sys.argv[1])
out = folder / 'mesh'
out.mkdir(exist_ok=True)
total = 0
for n in NAMES:
    d, light = np.load(folder / f'{n}.npz'), np.load(folder / 'light' / f'{n}.npz')
    P, F = d['P'], d['F']
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    near = coo_matrix((np.ones(len(e)), e.T), (len(P),) * 2).tocsr()
    near = near + near.T
    seen = np.load(folder / 'light' / f'{n}-seen.npy')
    for _ in range(6):
        seen = seen | (near @ seen.astype(float) > 0)
    F = F[seen[F].any(1)]
    used, F = np.unique(F, return_inverse=True)
    F = F.reshape(-1, 3)
    P[used].astype('f4').tofile(out / f'{n}.p')
    N = normals(n, d['F'], light['N'])
    N[used].astype('f4').tofile(out / f'{n}.n')
    tip = tips(P, d['F'], N)[used]
    tip.astype('u1').tofile(out / f'{n}.t')
    F.astype('u4').tofile(out / f'{n}.f')
    total += len(F)
    print(n, 'faces', len(d['F']), 'seen', len(F), 'tips', tip.mean().round(3))
print('all', total)
