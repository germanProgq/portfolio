"""Small modelling kit. Everything is in figure space: x right, y up, z towards the viewer, millimetres."""
import bpy, bmesh, math
from mathutils import Matrix, Vector

# Grey, roughness, metalness, powder: travels with every corner as its vertex colour.
# Powder below one half is none at all; from there to 1 its edges wear off more and more. On bare metal it says how far the marks smear.
LOOKS = {
    'coat': (0.026, 0.40, 0.0, 1.0),
    'calm': (0.026, 0.40, 0.0, 0.6),
    'matt': (0.018, 0.62, 0.0, 0.8),
    'sheet': (0.022, 0.75, 0.0, 1.0),
    'foil': (0.560, 0.42, 0.0, 0.0),
    'hem': (0.560, 0.75, 0.0, 1.0),  # sheet right beside the foil: it keeps the foil's grey, and the shader paints it black
    'steel': (0.430, 0.17, 1.0, 0.0),
    'faced': (0.450, 0.20, 1.0, 0.3),
    'dark': (0.130, 0.36, 1.0, 0.0),
    'rubber': (0.016, 0.58, 0.0, 0.0),
}
made = []
# Second UV set: where on the material a spot lies, as a share of this many millimetres. The grain of the paint follows it.
CLOTH = 160


def rrect(hx, hy, r, corner=5, side=0):
    """Rounded rectangle, counter-clockwise from the lower end of the upper right corner."""
    spots = []
    ends = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for q, (sx, sy) in enumerate(ends):
        for i in range(corner + 1):
            a = math.pi / 2 * (q + i / corner)
            spots.append((sx * (hx - r) + r * math.cos(a), sy * (hy - r) + r * math.sin(a)))
        a, b = spots[-1], None
        nx, ny = ends[(q + 1) % 4]
        first = math.pi / 2 * (q + 1)
        b = (nx * (hx - r) + r * math.cos(first), ny * (hy - r) + r * math.sin(first))
        spots += [(a[0] + (b[0] - a[0]) * (j + 1) / (side + 1), a[1] + (b[1] - a[1]) * (j + 1) / (side + 1)) for j in range(side)]
    return spots


def circle(r, n, start=0.0):
    return [(r * math.cos(math.tau * i / n + start), r * math.sin(math.tau * i / n + start)) for i in range(n)]


def onto(ring, r):
    """The same directions, on a circle."""
    return [(x * r / math.hypot(x, y), y * r / math.hypot(x, y)) for x, y in ring]


def hexagon(r, n):
    """n points (a multiple of six) on a hexagon whose corners lie at r."""
    k = n // 6
    corners = circle(r, 6)
    return [tuple(corners[i // k][c] + (corners[(i // k + 1) % 6][c] - corners[i // k][c]) * (i % k) / k for c in (0, 1)) for i in range(n)]


def at(ring, z):
    return [(x, y, z) for x, y in ring]


def grain(name, spots):
    """Millimetres to the second UV set, kept between 0 and 1. Each part starts somewhere else in the pattern."""
    start = 24 + sum(map(ord, name)) * 1.7 % 6
    return [((u + start) / CLOTH, (v + start) / CLOTH) for u, v in spots]


class Shell:
    """Quads between rings, with flat unwrapped UVs in millimetres. `density` says how much room they get in the maps."""

    def __init__(self, name, look, density=1.0):
        self.name, self.look, self.density = name, look, density
        self.verts, self.faces, self.uvs, self.grains, self.looks = [], [], [], [], []

    def ring(self, points):
        self.verts += points
        return list(range(len(self.verts) - len(points), len(self.verts)))

    def face(self, corners, uvs, look=None):
        """`look` may name one look for every corner."""
        self.faces.append(corners)
        self.uvs.append([(u * self.density, v * self.density) for u, v in uvs])
        self.grains.append(grain(self.name, uvs))
        self.looks.append(look if isinstance(look, tuple) else (look or self.look,) * len(corners))

    def flat(self, a, b, spots, look=None, closed=True):
        """One band between two rings, unwrapped by looking straight at it: `spots` turns a point into its UV."""
        for i in range(len(a) if closed else len(a) - 1):
            quad = [a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]]
            self.face(quad, [spots(self.verts[k]) for k in quad], look)

    def wrap(self, rings, look=None, closed=True, cuts=(0,)):
        """A tube through many rings, unwrapped as one sheet as wide as its widest ring. It starts anew at every one of `cuts`."""
        n = len(rings[0])
        points = [[Vector(self.verts[i]) for i in ring] for ring in rings]
        sides = range(n if closed else n - 1)
        length = lambda ring: sum((ring[(i + 1) % n] - ring[i]).length for i in sides)
        widest = max(points, key=length)
        spans, u = [], 0.0
        for i in sides:
            u = 0.0 if i in cuts else u
            wide = (widest[(i + 1) % n] - widest[i]).length
            spans.append((u, u + wide))
            u += wide
        v = 0.0
        for k, (a, b) in enumerate(zip(rings, rings[1:])):
            high = v + sum((p - q).length for p, q in zip(points[k], points[k + 1])) / n
            for i, (u0, u1) in zip(sides, spans):
                j = (i + 1) % n
                self.face([a[i], a[j], b[j], b[i]], [(u0, v), (u1, v), (u1, high), (u0, high)], look)
            v = high

    def fill(self, ids, flat, look=None):
        self.face(list(ids), [flat(self.verts[i]) for i in ids], look)

    def shrink(self, share):
        """Gives some faces less room in the maps: `share` says how much, by the number of the face."""
        self.uvs = [[(u * share(i), v * share(i)) for u, v in spots] for i, spots in enumerate(self.uvs)]

    def place(self, matrix):
        self.verts = [tuple(matrix @ Vector(p)) for p in self.verts]
        return self

    def build(self, sharp=62.0):
        """Turns it into a Blender mesh (z up there) with weighted normals, UVs and looks."""
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([(x, -z, y) for x, y, z in self.verts], [], self.faces)
        for layer in ('UVMap', 'Grain'):
            mesh.uv_layers.new(name=layer)
        mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        # Looked up only now: a new layer may move the ones before it.
        room, cloth, colour = mesh.uv_layers['UVMap'], mesh.uv_layers['Grain'], mesh.color_attributes['Color']
        for poly, *corners in zip(mesh.polygons, self.uvs, self.grains, self.looks):
            for loop, spot, fine, look in zip(poly.loop_indices, *corners):
                room.data[loop].uv, cloth.data[loop].uv = spot, fine
                colour.data[loop].color = LOOKS[look]
        return finish(self.name, mesh, sharp)


def finish(name, mesh, sharp=62.0):
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    use(thing)
    soft = thing.modifiers.new('soft', 'WEIGHTED_NORMAL')
    soft.keep_sharp, soft.weight = True, 100
    bpy.ops.object.modifier_apply(modifier=soft.name)
    made.append(thing)
    return thing


def use(thing):
    bpy.ops.object.select_all(action='DESELECT')
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing


def lathe(name, look, profile, n, matrix=None, density=1.0, sharp=62.0, cap=False, cuts=(0,)):
    """Revolves (radius, z) points around z, from the outside bottom to the inside top."""
    shell = Shell(name, look, density)
    ids = [shell.ring(at(circle(r, n), z)) for r, z in profile]
    broad = [abs(z1 - z0) < 0.3 * abs(r1 - r0) and min(r0, r1) < 0.7 * max(r0, r1) for (r0, z0), (r1, z1) in zip(profile, profile[1:])]
    first = 0
    for k, wide in enumerate(broad + [True]):
        if not wide:
            continue
        if k > first:
            shell.wrap(ids[first:k + 1], cuts=cuts)
        if k < len(broad):
            shell.flat(ids[k], ids[k + 1], lambda p: (p[0], p[1]))
        first = k + 1
    if cap:
        shell.fill(ids[-1], lambda p: (p[0], p[1]))
    return shell.place(matrix or Matrix()).build(sharp)


def facing(spot, towards, roll=0.0):
    """Moves something modelled along +z so that it sits at `spot` and points `towards`."""
    return Matrix.Translation(spot) @ Vector((0, 0, 1)).rotation_difference(Vector(towards)).to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, 'Z')


def screw(name, spot, towards, r, h, key='hex', look='steel', roll=0.0, n=12):
    """Socket head or slotted head. It is all rings, so there is nothing to carve."""
    edge = min(0.28 * r, 0.22)
    inner = hexagon(r * 0.52, n) if key == 'hex' else [(x * r * 0.74, max(-1, min(1, y * 4)) * r * 0.13) for x, y in circle(1, n)]
    outer = onto(inner, r) if key == 'hex' else circle(r, n)
    shell = Shell(name, look)
    soft = [(1 - (1 - math.cos(a)) * edge / r, h - edge + edge * math.sin(a)) for a in (0, math.pi / 4, math.pi / 2)]
    ids = [shell.ring(at(outer, 0))] + [shell.ring([(x * s, y * s, z) for x, y in outer]) for s, z in soft]
    shell.wrap(ids)
    rim, foot = shell.ring(at(inner, h)), shell.ring(at(inner, h * (0.38 if key == 'hex' else 0.5)))
    shell.flat(ids[-1], rim, lambda p: (p[0], p[1]))
    shell.wrap([rim, foot], 'dark')
    shell.fill(foot, lambda p: (p[0], p[1]), 'dark')
    return shell.place(facing(spot, towards, roll)).build(50)


def block(name, look, lo, hi, bevel, steps=2, density=1.0):
    """A box with rounded edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector([lo[i] + (v.co[i] + 0.5) * (hi[i] - lo[i]) for i in range(3)])
    return solid(name, look, bm, bevel, steps, density)


def prism(name, look, outline, lo, hi, bevel, steps=2, density=1.0):
    """Extrudes an outline given as (z, y) along x."""
    bm = bmesh.new()
    low, high = ([bm.verts.new((x, y, z)) for z, y in outline] for x in (lo, hi))
    bm.faces.new(low)
    bm.faces.new(high)
    n = len(outline)
    for i in range(n):
        bm.faces.new((low[i], low[(i + 1) % n], high[(i + 1) % n], high[i]))
    return solid(name, look, bm, bevel, steps, density)


def solid(name, look, bm, bevel, steps, density):
    """Breaks the edges of a closed body and unwraps it from its six sides."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        edges = [e for e in bm.edges if e.calc_face_angle(0) > math.radians(24)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=steps, profile=0.5, affect='EDGES', clamp_overlap=True)
    for layer in ('UVMap', 'Grain'):
        bm.loops.layers.uv.new(layer)
    bm.loops.layers.float_color.new('Color')
    room, cloth, colour = bm.loops.layers.uv['UVMap'], bm.loops.layers.uv['Grain'], bm.loops.layers.float_color['Color']
    bm.normal_update()
    for face in bm.faces:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        side = 1 if face.normal[axis] > 0 else -1
        a, b = [i for i in range(3) if i != axis]
        for loop in face.loops:
            spot = (loop.vert.co[a] * side + (96 if side < 0 else 0), loop.vert.co[b])
            # Shifted by side, so that front and back never look like one island.
            loop[room].uv = ((spot[0] + 100 * axis + 40 * side) * density, spot[1] * density)
            loop[cloth].uv = grain(name, [spot])[0]
            loop[colour] = LOOKS[look]
    bm.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return finish(name, mesh)


def tube(name, look, path, r, n=10, steps=6, density=0.7):
    """A cable along a smooth curve through the given points."""
    knots = [Vector(p) for p in path]
    knots = [2 * knots[0] - knots[1]] + knots + [2 * knots[-1] - knots[-2]]
    line = []
    for a, b, c, d in zip(knots, knots[1:], knots[2:], knots[3:]):
        for i in range(steps):
            t = i / steps
            line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    line.append(knots[-2])
    shell = Shell(name, look, density)
    side = Vector((0, 0, 1))
    rings = []
    for i, p in enumerate(line):
        ahead = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        side = (side - ahead * side.dot(ahead)).normalized()
        up = ahead.cross(side)
        rings.append([tuple(p + side * x + up * y) for x, y in circle(r, n)])
    shell.wrap([shell.ring(points) for points in rings])
    return shell.build()
