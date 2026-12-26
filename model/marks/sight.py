"""What each vertex can see: the middle of its free view and how much of its half of the world is free. Runs inside Blender."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def spread(count):
    """Directions over the upper half, denser towards the pole, the way light counts."""
    i = np.arange(count) + 0.5
    r, turn = np.sqrt(i / count), i * 2.399963
    return np.stack([r * np.cos(turn), r * np.sin(turn), np.sqrt(1 - r * r)], -1)


def frame(normals):
    helper = np.where(np.abs(normals[:, 2:3]) < 0.9, [[0.0, 0.0, 1.0]], [[1.0, 0.0, 0.0]])
    a = np.cross(helper, normals)
    a /= np.linalg.norm(a, axis=1, keepdims=True)
    return a, np.cross(normals, a)


def starts(rows, faces):
    """Just off the surface, and a little towards the middle of the triangles around, so that no ray begins inside a corner."""
    middles = rows[faces, :3].mean(1)
    total, count = np.zeros((len(rows), 3)), np.zeros(len(rows))
    for k in range(3):
        np.add.at(total, faces[:, k], middles)
        np.add.at(count, faces[:, k], 1)
    aside = total / count[:, None] - rows[:, :3]
    far = np.linalg.norm(aside, axis=1, keepdims=True)
    return rows[:, :3] + aside * np.minimum(0.25, 0.12 / np.maximum(far, 1e-6)) + rows[:, 3:6] * 0.03


def sight(parts, blockers=(), rays=220):
    """parts: {name: (rows, faces)}. Adds four columns to the rows: the free direction and the free share."""
    points, triangles, base = [], [], 0
    for rows, faces in [*parts.values(), *blockers]:
        points += rows[:, :3].tolist()
        triangles += (faces + base).tolist()
        base += len(rows)
    tree = BVHTree.FromPolygons(points, triangles, epsilon=0.0)
    rose = spread(rays)
    made = {}
    for name, (rows, faces) in parts.items():
        a, b = frame(rows[:, 3:6])
        origin = starts(rows, faces)
        extra = np.empty((len(rows), 4))
        for i in range(len(rows)):
            ways = rose[:, :1] * a[i] + rose[:, 1:2] * b[i] + rose[:, 2:3] * rows[i, 3:6]
            at = Vector(origin[i])
            free = np.array([tree.ray_cast(at, Vector(w), 400)[0] is None for w in ways])
            middle = ways[free].sum(0) if free.any() else rows[i, 3:6]
            extra[i, :3] = middle / max(np.linalg.norm(middle), 1e-6)
            extra[i, 3] = free.mean()
        made[name] = (np.concatenate([rows, extra], 1), faces)
    return made
