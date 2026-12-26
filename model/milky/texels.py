"""blender -b --factory-startup --python texels.py -- FOLDER : for every texel of the atlas the place on the light skin and the nearest place on the dense piece."""
import sys
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pieces import NAMES

SIZE = 2048
folder = Path(sys.argv[sys.argv.index('--') + 1])


def light_skin(n):
    get = lambda end, kind, k: np.fromfile(folder / f'mesh/{n}.{end}', kind).reshape(-1, k)
    ref = get('ar', 'u4', 1)[:, 0]
    return get('lp', 'f4', 3)[ref].astype(float), get('ln', 'f4', 3)[ref].astype(float), get('ai', 'u4', 3), get('au', 'f4', 2).astype(float)


def raster(uv, F, taken):
    """texel, triangle and weights of the corners, for every texel whose middle lies in a triangle"""
    xy = uv * SIZE - .5
    where, which, weight = [], [], []
    for t, (a, b, c) in enumerate(xy[F]):
        x0, y0 = np.maximum(np.ceil(np.minimum(np.minimum(a, b), c) - 1e-6), 0).astype(int)
        x1, y1 = np.minimum(np.floor(np.maximum(np.maximum(a, b), c) + 1e-6), SIZE - 1).astype(int)
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if x1 < x0 or y1 < y0 or abs(area) < 1e-12:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        x, y = x.ravel(), y.ravel()
        v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area
        inside = (v >= -1e-9) & (w >= -1e-9) & (v + w <= 1 + 1e-9)
        k = y[inside] * SIZE + x[inside]
        new = ~taken[k]
        k, v, w = k[new], v[inside][new], w[inside][new]
        taken[k] = True
        where.append(k); which.append(np.full(len(k), t)); weight.append(np.stack([1 - v - w, v, w], 1))
    return np.concatenate(where), np.concatenate(which), np.concatenate(weight)


def frame(P, N, uv, F, tri):
    """the tangents three.js works out in the shader, from the corners of each triangle and the smooth normal, and how wide a texel is"""
    e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]
    d1, d2 = uv[F[:, 1]] - uv[F[:, 0]], uv[F[:, 2]] - uv[F[:, 0]]
    a, b = np.cross(e2[tri], N), np.cross(N, e1[tri])
    T = a * d1[tri, :1] + b * d2[tri, :1]
    B = a * d1[tri, 1:] + b * d2[tri, 1:]
    long = np.sqrt(np.maximum((T * T).sum(1), (B * B).sum(1)))[:, None] + 1e-30
    size = np.sqrt(np.linalg.norm(np.cross(e1, e2), axis=1) / (abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) + 1e-20)) / SIZE
    return T / long, B / long, size[tri]


def corners(p, A, B, C):
    """weights of the corners of a triangle at a point in it"""
    u, v, w = B - A, C - A, p - A
    uu, uv, vv, wu, wv = (np.einsum('ij,ij->i', i, j) for i, j in ((u, u), (u, v), (v, v), (w, u), (w, v)))
    d = uu * vv - uv * uv + 1e-30
    s, t = (vv * wu - uv * wv) / d, (uu * wv - uv * wu) / d
    k = np.clip(np.stack([1 - s - t, s, t], 1), 0, 1)
    return k / k.sum(1, keepdims=True)


def onto(tree, point, out, far=.008):
    """straight down onto the dense piece. The nearest place alone would jump from one wall of a groove to the other."""
    at = point + out * far
    for _ in range(4):
        place, normal, face, _ = tree.ray_cast(at, -out, 2 * far)
        if place is None or (place - point).length > far:
            break
        if normal.dot(out) > .2:
            return place, face
        at = place - out * 1e-5
    place, _, face, _ = tree.find_nearest(point)
    return place, face


(folder / 'texels').mkdir(exist_ok=True)
taken = np.zeros(SIZE * SIZE, bool)
for n in NAMES:
    P, N, F, uv = light_skin(n)
    at, tri, k = raster(uv, F, taken)
    p = np.einsum('ij,ijk->ik', k, P[F[tri]])
    m = np.einsum('ij,ijk->ik', k, N[F[tri]])
    m /= np.linalg.norm(m, axis=1, keepdims=True)
    T, B, size = frame(P, m, uv, F, tri)
    d = np.load(folder / f'{n}.npz')
    tree = BVHTree.FromPolygons(d['P'].tolist(), d['F'].tolist(), all_triangles=True)
    hit = np.zeros(len(p), int)
    q = np.zeros_like(p)
    for i, (point, out) in enumerate(zip(p.tolist(), m.tolist())):
        q[i], hit[i] = onto(tree, Vector(point), Vector(out))
    A = d['P'][d['F'][hit]]
    np.savez(folder / 'texels' / n, at=at, m=m.astype('f4'), T=T.astype('f4'), B=B.astype('f4'), hit=hit, size=size.astype('f4'), k=corners(q, A[:, 0], A[:, 1], A[:, 2]).astype('f4'))
    print(n, len(at), 'texels, furthest', np.linalg.norm(p - q, axis=1).max().round(4), flush=True)
print('filled', taken.mean().round(3))
