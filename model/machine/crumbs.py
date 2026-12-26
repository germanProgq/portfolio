"""Small chips that stay behind where no brush reaches: in the sockets of the screws and next to their heads."""
import math
import random

import bmesh
from chuck import FIRST, JAW_SCREWS, SCREW
from forge import TAU, check, join, move, shift, solid, spin
from mathutils import Matrix, Vector
from shade import shade

THICK = 0.16


def curl(radius, turns, wide, pitch, steps=16):
    """A ribbon wound around Z that opens towards its end."""
    bm = bmesh.new()
    rings = []
    for i in range(steps + 1):
        t = i / steps
        a, r = t * turns * TAU, radius * (0.72 + 0.4 * t)
        out, up = Vector((math.cos(a), math.sin(a), 0.2)).normalized(), Vector((0, 0, 1))
        at = Vector((math.cos(a) * r, math.sin(a) * r, t * turns * pitch))
        half = wide * (0.5 if 0 < i < steps else 0.3)
        rings.append([bm.verts.new(at + up * u * half + out * o * THICK / 2) for u, o in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for low, high in zip(rings, rings[1:]):
        for j in range(4):
            bm.faces.new((low[j], low[(j + 1) % 4], high[(j + 1) % 4], high[j]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return shade(solid('curl', bm, 'chip'), turned=False, sharp=50)


def build():
    """One handful around the origin, which is the middle of a screw head. It is used several times, turned."""
    dice = random.Random(20)
    parts = []
    for x, y, z, size in ((0.6, -0.8, -1.7, 1.25), (-1.3, 1.0, -2.3, 0.95), (1.2, 1.5, -2.6, 0.8), (-0.5, -1.6, -3.0, 1.0), (4.9, 2.6, 0.5, 0.8)):
        chip = curl(size, dice.uniform(0.55, 1.25), dice.uniform(0.7, 1.3), dice.uniform(0.7, 1.4))
        lie = Matrix.Rotation(dice.uniform(0.5, 1.5), 4, Vector((dice.uniform(-1, 1), dice.uniform(-1, 1), 0.2)).normalized())
        parts.append(move(chip, lie, spin(dice.uniform(0, TAU)), shift(x, y, z)))
    return {'crumb': check(join('crumb', parts))}


def places():
    """In four of the nine sockets of the chuck: heads of the jaw screws lie 8.1 mm above their seat, those in the face 10 mm."""
    spots = []
    for k, i, turn in ((0, 0, 0.3), (1, 1, 2.1), (2, 0, 4.0)):
        r, z = JAW_SCREWS[i]
        spots.append((f'crumb_{k + 1}', f'jaw_{k + 1}', shift(r, 0, z + 8.1) @ spin(turn)))
    spots.append(('crumb_4', 'chuck', spin(FIRST + TAU / 3 + SCREW['turn']) @ shift(SCREW['at'], 0, SCREW['deep'] + 10) @ spin(5.2) @ Matrix.Scale(1.2, 4)))
    return spots
