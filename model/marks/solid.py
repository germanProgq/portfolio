"""Collects triangles with everything the shader wants to know, and writes them as a GLB file."""
import json
import struct
import numpy as np

SPAN = 400
"""Millimetres in one unit of the texture coordinates: the same number as in src/lib/lathe/figures/milled.ts."""


class Solid:
    """One material's share of a figure. `across` points across the tool marks, `finish` is 0 for polished and 1 for satin."""

    def __init__(self):
        self.rows = []
        self.faces = []
        self.count = 0

    def add(self, places, normals, across, finish, lines, faces):
        n = len(places)
        row = np.empty((n, 12))
        row[:, 0:3], row[:, 3:6], row[:, 6:9] = places, normals, across
        row[:, 9] = finish
        row[:, 10:12] = lines
        self.rows.append(row)
        self.faces.append(np.asarray(faces, int) + self.count)
        self.count += n

    def strip(self, places, normals, across, finish, lines, closed=False):
        """A grid of (rows, columns) samples. Seen from outside, columns run to the right and rows upwards."""
        r, c = places.shape[:2]
        i = np.arange((r - 1) * c).reshape(r - 1, c)
        i = i if closed else i[:, :-1]
        right = np.where((i % c) + 1 == c, i - c + 1, i + 1)
        faces = np.concatenate([np.stack([i, right, right + c], -1).reshape(-1, 3), np.stack([i, right + c, i + c], -1).reshape(-1, 3)])
        flat = lambda v, w: np.broadcast_to(np.asarray(v, float), (r, c, w)).reshape(-1, w)
        finish = np.broadcast_to(np.asarray(finish, float), (r, c)).reshape(-1)
        self.add(flat(places, 3), flat(normals, 3), flat(across, 3), finish, flat(lines, 2), faces)

    def table(self):
        return np.concatenate(self.rows), np.concatenate(self.faces)


def tidy(rows, faces):
    """Welds equal samples and drops triangles without an area."""
    keys = np.round(rows * 2e4).astype(np.int64)
    _, first, back = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    rows, faces = rows[first], back.reshape(-1)[faces]
    a, b, c = (rows[faces[:, k], :3] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    faces = faces[area > 1e-7]
    used, back = np.unique(faces, return_inverse=True)
    return rows[used], back.reshape(faces.shape)


def deliver(path, nodes, top):
    """Writes the figure and makes sure that it fits into the bar it is milled from."""
    write(path, nodes)
    rows = np.concatenate([rows for parts in nodes.values() for rows, _ in parts.values()])
    far, high = np.hypot(rows[:, 0], rows[:, 2]).max(), rows[:, 1].max()
    print('triangles', {node: {name: len(faces) for name, (_, faces) in parts.items()} for node, parts in nodes.items()},
          'furthest from the axis %.2f' % far, 'height %.2f' % high)
    assert far <= 29.5 and high <= top + 1e-6, 'does not fit into the bar'


def write(path, nodes):
    """nodes: {node name: {material name: (rows with 16 numbers, faces)}}"""
    names = sorted({name for parts in nodes.values() for name in parts})
    data, views, accessors, meshes, scene = bytearray(), [], [], [], []

    def put(array, kind, target, bounds=False):
        while len(data) % 4:
            data.append(0)
        views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': array.nbytes, 'target': target})
        data.extend(array.tobytes())
        entry = {'bufferView': len(views) - 1, 'componentType': 5125 if array.dtype == np.uint32 else 5126, 'count': len(array) if kind != 'SCALAR' else array.size, 'type': kind}
        if bounds:
            entry |= {'min': array.min(0).tolist(), 'max': array.max(0).tolist()}
        accessors.append(entry)
        return len(accessors) - 1

    for node, parts in nodes.items():
        primitives = []
        for name, (rows, faces) in parts.items():
            f = rows.astype(np.float32)
            # The place across and along the tool marks, packed into 0 to 1 so that it compresses like a texture coordinate.
            f[:, 10:12] = f[:, 10:12] / SPAN + 0.5
            primitives.append({
                'attributes': {
                    'POSITION': put(np.ascontiguousarray(f[:, 0:3]), 'VEC3', 34962, True),
                    'NORMAL': put(np.ascontiguousarray(f[:, 3:6]), 'VEC3', 34962),
                    'TEXCOORD_0': put(np.ascontiguousarray(f[:, 10:12]), 'VEC2', 34962),
                    '_GRAIN': put(np.ascontiguousarray(f[:, 6:10]), 'VEC4', 34962),
                    '_SEES': put(np.ascontiguousarray(f[:, 12:16]), 'VEC4', 34962)
                },
                'indices': put(faces.astype(np.uint32).reshape(-1), 'SCALAR', 34963),
                'material': names.index(name)
            })
        meshes.append({'name': node, 'primitives': primitives})
        scene.append({'name': node, 'mesh': len(meshes) - 1})

    head = {
        'asset': {'version': '2.0', 'generator': 'model/marks'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(scene)))}], 'nodes': scene, 'meshes': meshes,
        'materials': [{'name': name, 'pbrMetallicRoughness': {'metallicFactor': 1, 'roughnessFactor': 0.3}} for name in names],
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(data)}]
    }
    text = json.dumps(head).encode()
    text += b' ' * (-len(text) % 4)
    data.extend(b'\0' * (-len(data) % 4))
    with open(path, 'wb') as file:
        file.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(data)))
        file.write(struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
