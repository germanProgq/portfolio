"""Flat faces and turned faces for a Solid. Runs inside Blender, which knows how to fill an outline with triangles."""
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from shape import unit


def inside(spots, loop):
    """Which spots lie within a closed line: a ray to the right crosses it an odd number of times."""
    a, b = loop[None], np.roll(loop, -1, 0)[None]
    x, y = spots[:, None, 0], spots[:, None, 1]
    with np.errstate(divide='ignore', invalid='ignore'):
        cross = a[..., 0] + (y - a[..., 1]) / (b[..., 1] - a[..., 1]) * (b[..., 0] - a[..., 0])
    return (((a[..., 1] > y) != (b[..., 1] > y)) & (cross > x)).sum(1) % 2 == 1


def flat(loops, extra=()):
    """Fills the first loop. Further loops are holes in it, single points only have to be part of the mesh."""
    points, edges = [], []
    for loop in loops:
        base, n = len(points), len(loop)
        points += [Vector(p) for p in loop]
        edges += [(base + i, base + (i + 1) % n) for i in range(n)]
    points += [Vector(p) for p in extra]
    verts, _, faces, *_ = delaunay_2d_cdt(points, edges, [], 1, 1e-5)
    spots, faces = np.array([v[:] for v in verts]), np.array(faces)
    for hole in loops[1:]:
        faces = faces[~inside(spots[faces].mean(1), hole)]
    return spots, faces


def facing(block, loops, z, finish=0.0, dome=None):
    """A flat face square to z, looking away from the middle of the block. `dome`: it shines as if it were part of a ball,
    given as the x and y of its middle and its radius."""
    spots, faces = flat(loops)
    side, n = np.sign(z), len(spots)
    faces = faces if side > 0 else faces[:, ::-1]
    lean = (spots - dome[:2]) / dome[2] if dome else 0 * spots
    block.add(np.c_[spots, np.full(n, z)], unit(np.c_[lean, np.full(n, side)]), np.tile([1.0, 0, 0], (n, 1)), finish, spots, faces)


def ring(radius, count=72):
    turn = np.arange(count) * 2 * np.pi / count
    return radius * np.stack([np.sin(turn), np.cos(turn)], -1)


def revolve(block, profile, spot=(0, 0, 0), front=False, count=96):
    """Turns (radius, height, tilt, finish) rows around an upright axis, or around one that points to the front.
    Outer faces list their rows upwards, top faces inwards, bores downwards."""
    r, y, tilt, finish = np.asarray(profile, float).T[..., None]
    turn = (np.arange(count + 1) * 2 * np.pi / count)[None]
    out = np.stack([np.sin(turn), np.zeros_like(turn), np.cos(turn)], -1)
    up = np.array([0, 1.0, 0])
    normals = np.cos(tilt)[..., None] * out + np.sin(tilt)[..., None] * up
    slope = -np.sin(tilt)[..., None] * out + np.cos(tilt)[..., None] * up
    along = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r[:, 0]), np.diff(y[:, 0])))])[:, None]
    lines = np.stack(np.broadcast_arrays(along, r * turn), -1)
    face = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1) if front else v
    block.strip(face(r[..., None] * out + y[..., None] * up) + spot, face(normals), face(slope), finish, lines)
