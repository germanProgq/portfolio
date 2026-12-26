"""Sorts the faces by how well they can be seen: triangles and room on the sheet go to the ones that show."""
import math

import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

FAR = 500.0
HIDDEN, CRACK, OPEN = 0, 1, 2


def ways(count=56):
    """Directions spread evenly over a sphere, neighbours far apart in the list."""
    out = []
    for i in range(count):
        z = 1 - 2 * ((i * 23) % count + 0.5) / count
        a = math.pi * (3 - math.sqrt(5)) * ((i * 23) % count)
        out.append(Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z)))
    return out


def tree(stands):
    spots, faces = [], []
    for ob, matrix in stands:
        base = len(spots)
        spots += [matrix @ v.co for v in ob.data.vertices]
        faces += [[base + i for i in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(spots, faces)


def samples(corners, area):
    middle = sum(corners, Vector()) / len(corners)
    out = [middle] + [c.lerp(middle, 0.12) for c in corners]
    if area > 12:
        out += [corners[i].lerp(corners[i - 1], share).lerp(middle, 0.2) for i in range(len(corners)) for share in (0.25, 0.5, 0.75)]
    return out


def judge(room, corners, normal, area, directions):
    """HIDDEN, CRACK (only a sliver of the room gets there) or OPEN."""
    best = HIDDEN
    for spot in samples(corners, area):
        clear = 0
        for way in directions:
            rise = way.dot(normal)
            if rise > 0.03 and room.ray_cast(spot + normal * 0.02, way, FAR)[0] is None:
                best = CRACK
                clear += rise > 0.16
                if clear > 2:
                    return OPEN
    return best


def spread(ob, seen):
    """A smooth surface is open as a whole, or its closed half would end in a straight dark line.
    And next to what is seen nothing goes: a few looks do not find every narrow gap, and the room would shine through."""
    seen = list(seen)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    todo = [f for f in bm.faces if seen[f.index] == OPEN]
    while todo:
        face = todo.pop()
        for other in {g for e in face.edges for g in e.link_faces if seen[g.index] == CRACK and g.normal.dot(face.normal) > 0.95}:
            seen[other.index] = OPEN
            todo.append(other)
    for index in [f.index for f in bm.faces if seen[f.index] == HIDDEN and any(seen[g.index] for e in f.edges for g in e.link_faces)]:
        seen[index] = CRACK
    bm.free()
    return seen


def cut(ob, seen):
    """Deletes the hidden faces and marks the ones in cracks. The normals are written again: Blender keeps them relative to the neighbours."""
    data = ob.data
    kept = [p for p in data.polygons if seen[p.index] != HIDDEN]
    normals = [data.corner_normals[i].vector.copy() for p in kept for i in p.loop_indices]
    marks = [seen[p.index] == CRACK for p in kept]
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if seen[f.index] == HIDDEN], context='FACES')
    bm.to_mesh(data)
    bm.free()
    data.normals_split_custom_set(normals)
    data.attributes.new('crack', 'BOOLEAN', 'FACE').data.foreach_set('value', marks)
    print('TRIM', ob.name, len(seen), '->', len(kept), 'in cracks', sum(marks))


def trim(*scenes):
    """A scene is a list of (part, matrix) with everything where it stands, copies too. What counts is the best view of a face in any of them."""
    best = {}
    for stands in scenes:
        room = tree(stands)
        for ob, matrix in stands:
            turn, data = matrix.to_3x3(), ob.data
            seen = [judge(room, [matrix @ data.vertices[i].co for i in p.vertices], (turn @ p.normal).normalized(), p.area, ways()) for p in data.polygons]
            old = best.get(ob.name, (ob, seen))[1]
            best[ob.name] = (ob, [max(a, b) for a, b in zip(old, seen)])
    for ob, seen in best.values():
        cut(ob, spread(ob, seen))
