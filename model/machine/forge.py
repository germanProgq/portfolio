"""Helpers for machine parts in Blender: turned and extruded solids, cuts, broken edges and exact normals. Millimetres."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

TAU = 2 * math.pi
EDGE = 'edge'
"""Holes beside the axis: two of their facets happen to look along the radius, but they are not turned faces."""
DRILLED = 'drilled'


def look(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def solid(name, bm, material):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Blender judges by the outermost face, which is wrong for the flutes of the cutter.
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    data.materials.append(look(material))
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def lathe(name, points, material, seg=96, loop=False, start=0.0):
    """Turns (radius, z) points around Z."""
    bm = bmesh.new()
    rings = []
    for r, z in points:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        rings.append([bm.verts.new((r * math.cos(start + TAU * i / seg), r * math.sin(start + TAU * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:] + rings[:1] if loop else rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            corners = []
            for v in (a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]):
                if v not in corners:
                    corners.append(v)
            if len(corners) > 2:
                bm.faces.new(corners)
    return solid(name, bm, material)


def prism(name, outline, low, high, material, axis='Z'):
    """Pushes a closed outline from low to high. The outline is (y, z) for X, (x, z) for Y and (x, y) for Z."""
    place = {'X': lambda a, b, c: (c, a, b), 'Y': lambda a, b, c: (a, c, b), 'Z': lambda a, b, c: (a, b, c)}[axis]
    bm = bmesh.new()
    lows = [bm.verts.new(place(a, b, low)) for a, b in outline]
    highs = [bm.verts.new(place(a, b, high)) for a, b in outline]
    bm.faces.new(lows)
    bm.faces.new(highs)
    n = len(outline)
    for i in range(n):
        bm.faces.new((lows[i], lows[(i + 1) % n], highs[(i + 1) % n], highs[i]))
    return solid(name, bm, material)


def box(name, low, high, material):
    (x0, y0, z0), (x1, y1, z1) = low, high
    return prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, material)


def move(ob, *steps):
    """Applies matrices one after the other to the shape itself."""
    for step in steps:
        ob.data.transform(step)
    return ob


def spin(angle, axis='Z'):
    return Matrix.Rotation(angle, 4, axis)


def shift(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def freeze(ob):
    """Bakes the modifiers into the shape."""
    data = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    old, ob.data = ob.data, data
    bpy.data.meshes.remove(old)
    return ob


def drop(ob):
    data = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.meshes.remove(data)


def carve(ob, *cutters, how='DIFFERENCE'):
    """Cuts with other solids. Cut faces take the material of the cutter."""
    for cutter in cutters:
        m = ob.modifiers.new('cut', 'BOOLEAN')
        m.operation, m.object, m.solver, m.material_mode = how, cutter, 'EXACT', 'TRANSFER'
    bpy.context.view_layer.update()
    freeze(ob)
    for cutter in cutters:
        drop(cutter)
    return tidy(ob)


def tidy(ob, reach=0.004):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=reach)
    bmesh.ops.dissolve_degenerate(bm, dist=reach, edges=bm.edges)
    # Points in the middle of a straight edge only make thin triangles later.
    idle = [v for v in bm.verts if len(v.link_edges) == 2 and straight(v)]
    bmesh.ops.dissolve_verts(bm, verts=idle)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def straight(v):
    a, b = (e.other_vert(v).co - v.co for e in v.link_edges)
    return a.length > 1e-6 and b.length > 1e-6 and a.angle(b) > math.pi - 1e-3


def on_curve(v, limit):
    """A point in the middle of a smooth line of sharp edges, so it can slide along that line."""
    sharp = [e for e in v.link_edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > limit]
    if len(sharp) != 2:
        return False
    a, b = (e.other_vert(v).co - v.co for e in sharp)
    return a.length > 1e-6 and b.length > 1e-6 and a.angle(b) > math.radians(150)


def even_out(bm, reach, limit):
    """Cuts leave slivers of a hundredth of a millimetre in the curves, and one of them is enough to keep every edge of the part sharp."""
    while True:
        moves, busy = {}, set()
        for e in sorted((e for e in bm.edges if e.calc_length() < reach), key=lambda e: e.calc_length()):
            a, b = e.verts if on_curve(e.verts[0], limit) else reversed(e.verts)
            if on_curve(a, limit) and a not in busy and b not in busy:
                moves[a] = b
                busy.update((a, b))
        if not moves:
            return
        bmesh.ops.weld_verts(bm, targetmap=moves)


def soften(ob, width, segments=2, angle=28, keep=None):
    """Breaks the sharp edges that are not broken yet. `keep(edge)` names edges that stay sharp. The new faces are marked with the material EDGE."""
    names = [m.name for m in ob.data.materials]
    if EDGE not in names:
        ob.data.materials.append(look(EDGE))
        names.append(EDGE)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    limit = math.radians(angle)
    even_out(bm, width * 0.9, limit)
    done = {f for f in bm.faces if f.material_index == names.index(EDGE)}
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > limit and not done.intersection(e.link_faces) and not (keep and keep(e))]
    bmesh.ops.bevel(
        bm, geom=edges, offset=width, offset_type='OFFSET', segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True,
        material=names.index(EDGE), loop_slide=True, miter_outer='ARC', miter_inner='SHARP', spread=0.1
    )
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.dissolve_degenerate(bm, dist=0.0005, edges=bm.edges)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def check(ob):
    """Says what is wrong with a solid: holes, stray points."""
    count = {}
    for p in ob.data.polygons:
        for key in p.edge_keys:
            count[key] = count.get(key, 0) + 1
    loose = sum(1 for n in count.values() if n != 2)
    bad = sum(1 for v in ob.data.vertices if not all(map(math.isfinite, v.co)))
    tiny = sum(1 for p in ob.data.polygons if p.area < 1e-5)
    print('CHECK', ob.name, 'faces', len(ob.data.polygons), 'open edges', loose, 'nan', bad, 'tiny', tiny, 'fixed', ob.data.validate())
    return ob
