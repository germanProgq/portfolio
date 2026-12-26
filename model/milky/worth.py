"""blender -b --factory-startup --python worth.py -- FOLDER : how much of every light point the visitor sees from the front, 0 to 1. The atlas gives room by it."""
import sys
from pathlib import Path
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pieces import NAMES

mesh = Path(sys.argv[sys.argv.index('--') + 1]) / 'mesh'
get = lambda f, kind: np.fromfile(mesh / f, kind).reshape(-1, 3)
P, N, F = ([get(f'{n}.{end}', kind) for n in NAMES] for end, kind in (('lp', 'f4'), ('ln', 'f4'), ('lf', 'u4')))
first = np.cumsum([0] + [len(p) for p in P])
tree = BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate([f + first[i] for i, f in enumerate(F)]).tolist(), all_triangles=True)
eyes = [(np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)) for a in np.radians([-38, -19, 0, 19, 38]) for b in np.radians([0, 14, 28])]
for n, p, m in zip(NAMES, P, N):
    seen = np.zeros(len(p))
    for e in eyes:
        facing = m @ e
        for i in np.flatnonzero(facing > .08):
            if tree.ray_cast((p[i] + m[i] * .005).tolist(), e)[0] is None:
                seen[i] += 1
    seen = np.clip(seen / len(eyes) * 2, 0, 1)
    seen.astype('f4').tofile(mesh / f'{n}.lw')
    print(n, 'seen from the front', seen.mean().round(2))
