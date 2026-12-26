"""blender -b --factory-startup --python seen.py -- FOLDER : which dense points can be seen from anywhere around her. Light alone does not tell: a lining behind the hair is nearly black, and still there."""
import sys
from pathlib import Path
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pieces import NAMES

EVERY = 3  # shortcut: only every third dark point is asked, split.py widens what was found by a few rings
folder = Path(sys.argv[sys.argv.index('--') + 1])
data = {n: np.load(folder / f'{n}.npz') for n in NAMES}
first = np.cumsum([0] + [len(d['P']) for d in data.values()])
tree = BVHTree.FromPolygons(np.concatenate([d['P'] for d in data.values()]).tolist(), np.concatenate([d['F'] + first[i] for i, d in enumerate(data.values())]).tolist(), all_triangles=True)
eyes = np.array([(np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)) for b in np.radians([-15, 0, 8, 15, 22, 35]) for a in np.radians(np.arange(0, 360, 10))])
front = eyes[:, 2] > .8  # what the visitor looks at longest is asked first
eyes = np.concatenate([eyes[front], eyes[~front]])
for n, d in data.items():
    light = np.load(folder / 'light' / f'{n}.npz')
    P, N = d['P'], light['N']
    found = light['ao'] > .02
    for i in np.flatnonzero(~found)[::EVERY]:
        start = P[i] + N[i] * .002
        for e in eyes[eyes @ N[i] > .02]:
            if tree.ray_cast(start.tolist(), e.tolist())[0] is None:
                found[i] = True
                break
    np.save(folder / 'light' / f'{n}-seen.npy', found)
    print(n, 'lit', (light['ao'] > .02).mean().round(3), 'seen', found.mean().round(3), flush=True)
