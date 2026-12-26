"""The tailstock's live centre: a 60 degree point at the origin that looks along -Z, its body and the quill behind it on +Z."""
import math

from forge import DRILLED, TAU, carve, check, join, lathe, move, shift, soften, spin
from shade import shade


def convex(e):
    return not e.is_convex


def build():
    slope = math.tan(math.radians(30))
    point = lathe('point', [(0, 0), (0.35, 0.35), (11.6, 11.6 / slope), (11.6, 27), (10.7, 27.6), (10.7, 29.4), (15.4, 30), (15.4, 36), (0, 36)], 'point', 84)
    seal = lathe('seal', [(14.6, 33.4), (16.2, 33.0), (18.1, 33.9), (18.1, 37), (14.6, 37)], 'seal', 72, loop=True)
    cap = lathe('cap', [(17.8, 34.4), (21.6, 34.4), (27.2, 40.4), (27.2, 45.6), (17.8, 45.6)], 'case', 96, loop=True)
    holes = [move(lathe('pin', [(0, -3.4), (2.1, -2.2), (2.1, 4), (0, 4)], DRILLED, 24), spin(math.radians(133), 'Y'), shift(24.4, 0, 37.4), spin(TAU * k / 3 + 0.4)) for k in range(3)]
    carve(cap, *holes)
    case = lathe('case', [(0, 46.2), (26.6, 46.2), (28, 47.4), (28, 74), (27, 75), (27, 76.4), (28, 77.4), (28, 84), (25, 87), (17.6, 87), (17.6, 92), (0, 92)], 'case', 96)
    quill = lathe('quill', [(0, 91), (29.6, 91), (32, 93.4), (32, 320), (0, 320)], 'quill', 96)
    turning = [shade(soften(point, 0.3, 2, keep=lambda e: convex(e) or max(v.co.z for v in e.verts) < 1))]
    still = [shade(soften(part, 0.4, 2, keep=convex)) for part in (seal, cap, case, quill)]
    return {'point': check(join('point', turning)), 'centre': check(join('centre', still))}
