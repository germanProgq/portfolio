"""Exact normals for turned and flat faces, soft ones for broken edges, and a mask that says where an edge is."""
import math

import bmesh
import bpy
import numpy as np
from forge import DRILLED, EDGE


def triangles(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
    bm.to_mesh(ob.data)
    bm.free()


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def read(data):
    """Where the vertices are, the three corners of every face, and its material."""
    def get(things, name, size, kind):
        values = np.empty(len(things) * size, dtype=kind)
        things.foreach_get(name, values)
        return values
    return get(data.vertices, 'co', 3, float).reshape(-1, 3), get(data.loops, 'vertex_index', 1, np.int64).reshape(-1, 3), get(data.polygons, 'material_index', 1, np.int64)


def write(data, normals, mask):
    data.polygons.foreach_set('use_smooth', np.ones(len(normals), bool))
    data.normals_split_custom_set([tuple(x) for x in normals.reshape(-1, 3)])
    layer = data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    paint = np.zeros((mask.size, 4))
    paint[:, 0] = mask.reshape(-1)
    paint[:, 3] = 1
    layer.data.foreach_set('color', paint.reshape(-1))
    data.color_attributes.active_color = layer
    data.color_attributes.render_color_index = 0


def at(corners, v):
    """Which corner of a face this vertex is."""
    return int(np.where(corners == v)[0][0])


def shade(ob, turned=True, axis=(0.0, 0.0), sharp=30):
    """`turned`: faces around the Z axis through `axis` get the normal of the true round surface. Others are smooth up to `sharp` degrees."""
    triangles(ob)
    data = ob.data
    spots, corners, kind = read(data)
    names = [m.name for m in data.materials]
    broken = kind == names.index(EDGE) if EDGE in names else np.zeros(len(kind), bool)
    drilled = kind == names.index(DRILLED) if DRILLED in names else np.zeros(len(kind), bool)

    a, b, c = (spots[corners[:, k]] for k in range(3))
    faces = unit(np.cross(b - a, c - a))
    round_, normals = on_the_lathe(faces, [p[:, :2] - np.array(axis) for p in (a, b, c)], (a + b + c)[:, :2] / 3 - np.array(axis), ~broken)
    around = turned & round_ & ~drilled
    normals[~around] = faces[~around][:, None, :]

    near = [[] for _ in range(len(spots))]
    for face in range(len(faces)):
        for v in corners[face]:
            near[v].append(face)
    mask = soften(spots, corners, faces, near, broken, around, normals, math.cos(math.radians(sharp)))
    hand_over(data, corners, kind, broken, near)
    write(data, normals, mask)
    return ob


def on_the_lathe(faces, aside, middle, whole):
    """Which faces belong to a round surface, and the true normals of the `whole` ones. `aside` and `middle`: from the axis to the corners and to the middle of every face."""
    far = np.linalg.norm(middle, axis=1)
    out = middle / np.maximum(far, 1e-9)[:, None]
    ways = [unit(p) for p in aside]
    lean = np.max([np.abs(faces[:, 1] * way[:, 0] - faces[:, 0] * way[:, 1]) for way in ways], axis=0)

    normals = np.repeat(faces[:, None, :], 3, axis=1)
    rise = faces[:, 2]
    flat = np.sqrt(np.maximum(0, 1 - rise**2)) * np.sign((faces[:, :2] * out).sum(1))
    for k in range(3):
        lies = whole & (np.linalg.norm(aside[k], axis=1) > 1e-6)
        normals[lies, k] = np.column_stack([ways[k] * flat[:, None], rise])[lies]
    return (lean < 0.07) & (far > 1e-6), normals


def soften(spots, corners, faces, near, broken, around, normals, limit):
    """Fills in the normals of everything that is not round. Returns the crests of the broken edges, where no whole face meets: metal wears there first."""
    mask = np.zeros(corners.shape)
    for v, ring in enumerate(near):
        main = [f for f in ring if not broken[f]]
        for f in main:
            if not around[f]:
                normals[f, at(corners[f], v)] = smooth(faces, [g for g in main if not around[g]], faces[f], limit)
        for f in ring:
            if not broken[f]:
                continue
            k = at(corners[f], v)
            if main:
                choice = max(main, key=lambda g: float(faces[g] @ faces[f]))
                normals[f, k] = normals[choice, at(corners[choice], v)]
            else:
                normals[f, k] = weighted(spots, corners, faces, [g for g in ring if faces[g] @ faces[f] > 0.2], v)
                mask[f, k] = 1
    return mask


def smooth(faces, ring, own, limit):
    """The average of the different faces that meet here and belong to one smooth surface."""
    kinds = []
    for g in ring:
        if faces[g] @ own > limit and all(faces[g] @ other < 0.99999 for other in kinds):
            kinds.append(faces[g])
    total = np.sum(kinds, axis=0) if kinds else own
    size = np.linalg.norm(total)
    return total / size if size > 1e-6 else np.array([0.0, 0.0, 1.0])


def weighted(spots, corners, faces, ring, v):
    total = np.zeros(3)
    for g in ring:
        i = at(corners[g], v)
        one, two = spots[corners[g][(i + 1) % 3]] - spots[v], spots[corners[g][(i + 2) % 3]] - spots[v]
        size = np.linalg.norm(one) * np.linalg.norm(two)
        total += faces[g] * (math.acos(max(-1.0, min(1.0, float(one @ two) / size))) if size > 1e-12 else 0)
    return total / max(np.linalg.norm(total), 1e-12)


def hand_over(data, corners, kind, broken, near):
    """Broken edges take the material of the face they belong to: the one that was listed first."""
    kind = kind.copy()
    open_faces = set(np.where(broken)[0].tolist())
    while open_faces:
        done = {}
        for f in open_faces:
            around = [kind[g] for v in corners[f] for g in near[v] if g not in open_faces]
            if around:
                done[f] = min(around)
        if not done:
            break
        for f, value in done.items():
            kind[f] = value
        open_faces -= set(done)
    data.polygons.foreach_set('material_index', kind)
