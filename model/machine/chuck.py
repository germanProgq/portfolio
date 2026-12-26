"""A three-jaw scroll chuck, 165 mm, with two-piece hard jaws. The axis is Z, the front face lies at z = 0 and looks along +Z."""
import math

from mathutils import Matrix

from forge import DRILLED, TAU, box, carve, check, join, lathe, move, prism, shift, soften, spin
from shade import shade

RIM = 82.5
BORE = 31.0
"""The body ends here and the flange behind it begins. They meet in a groove."""
BACK, REAR = -58.0, -76.0
SEG = 144
FIRST = math.pi / 2
"""Slot in the body: half the width of the neck and of the wings, and the depths where the wings begin and end."""
NECK, WING, LIP, FLOOR = 10.5, 15.0, -7.6, -15.8
SCREW = {'at': 67.5, 'turn': math.radians(36), 'hole': 8.8, 'deep': -11.6}
PINION = {'z': -36.0, 'turn': math.radians(60), 'hole': 9.7}


def slot(play=0.0, low=0.0, high=RIM + 6, top=6.0, look='slot'):
    neck, wing, lip, floor = NECK - play, WING - play, LIP - play, FLOOR + 2 * play
    outline = [(-neck, top), (-neck, lip), (-wing, lip), (-wing, floor), (wing, floor), (wing, lip), (neck, lip), (neck, top)]
    return prism('slot', outline, low, high, look, 'X')


def cap_screw(name, r, tall, key, deep, turn=0.0, rim=0.7, seg=32):
    """A socket head cap screw standing on z = 0, seen from above."""
    head = lathe(name, [(0, 0), (r, 0), (r, tall - rim), (r - rim, tall), (0, tall)], 'screw', seg)
    reach = key / math.sqrt(3)
    hexagon = [(reach * math.cos(TAU * i / 6), reach * math.sin(TAU * i / 6)) for i in range(6)]
    carve(head, prism('hex', hexagon, tall - deep, tall + 1, 'screw'))
    lead = lathe('lead', [(0, tall - 0.5), (reach - 0.3, tall - 0.5), (reach + 0.75, tall + 0.55), (0, tall + 0.55)], 'screw', seg)
    carve(head, lead)
    soften(head, 0.22 * min(1, r / 4), 2, keep=lambda e: min(v.co.z for v in e.verts) < 0.1)
    return move(head, spin(turn))


def body():
    solid = lathe('body', [
        (BORE, REAR), (66, REAR), (RIM - 1.8, REAR), (RIM - 0.3, REAR + 1.5), (RIM - 0.3, BACK - 1.3), (RIM - 1.1, BACK - 0.5), (RIM - 2.6, BACK - 0.5),
        (RIM - 2.6, BACK), (RIM - 0.9, BACK), (RIM, BACK + 0.9), (RIM, -3), (RIM - 3, 0), (57.7, 0), (57.2, -1.3), (55.6, -1.3),
        (55.1, 0), (BORE + 1.4, 0), (BORE, -1.4)
    ], 'body', SEG, loop=True)
    cuts = []
    for k in range(3):
        jaw = FIRST + k * TAU / 3
        cuts.append(move(slot(), spin(jaw)))
        cuts.append(move(lathe('hole', [(0, SCREW['deep']), (SCREW['hole'], SCREW['deep']), (SCREW['hole'], 3), (0, 3)], DRILLED, 48),
                         shift(SCREW['at']), spin(jaw + SCREW['turn'])))
        cuts.append(move(lathe('key', [(0, 58), (PINION['hole'], 58), (PINION['hole'], 90), (0, 90)], DRILLED, 48),
                         spin(math.pi / 2, 'Y'), shift(z=PINION['z']), spin(jaw + PINION['turn'])))
    carve(solid, *cuts)
    soften(solid, 0.5, 2, keep=lambda e: not e.is_convex or max(math.hypot(*v.co.xy) for v in e.verts) < BORE + 1.6)
    return solid


def pinion():
    """The end of a pinion as it shows in the rim: a steel bush with a square socket. Its face lies at z = 0."""
    bush = lathe('pinion', [(0, -20), (9.4, -20), (9.4, -0.9), (8.5, 0), (0, 0)], 'pinion', 48)
    half, corner = 5.0, 0.9
    square = []
    for i in range(4):
        middle = TAU * i / 4 + TAU / 8
        for j in range(5):
            a = middle - TAU / 8 + TAU / 4 * j / 4
            square.append(((half - corner) * math.sqrt(2) * math.cos(middle) + corner * math.cos(a), (half - corner) * math.sqrt(2) * math.sin(middle) + corner * math.sin(a)))
    carve(bush, prism('square', square, -13, 2, 'slot'))
    carve(bush, lathe('lead', [(0, -0.9), (half + 0.2, -0.9), (half + 1.6, 0.4), (0, 0.4)], 'pinion', 48))
    carve(bush, lathe('drill', [(0, -17.5), (4.7, -14.6), (4.7, -12), (0, -12)], 'slot', 32))
    return soften(bush, 0.22, 2, keep=lambda e: not e.is_convex or min(v.co.z for v in e.verts) < -2)


def master():
    foot = slot(0.22, 31.4, 78.8, 3.2, 'master')
    ends = [prism('end', [(79.4, s * 6.5), (79.4, s * 16), (77.2, s * 16), (77.2, s * 14.9)], -30, 10, 'master') for s in (1, -1)]
    carve(foot, *ends)
    return soften(foot, 0.45, 2, keep=lambda e: not e.is_convex)


STEPS = [(42.5, 26.5), (59.5, 16.0)]
TOP, UNDER, END = 37.0, 3.4, 78.2
JAW_SCREWS = [(51.3, 17.5), (69.2, 7.0)]


def comb(pitch=2.05, land=0.75, deep=0.62):
    """Everything inside the bite: a bar with teeth, to be cut out of the jaw."""
    points = [(0, UNDER - 4), (30.02, UNDER - 4)]
    z = UNDER + 1.4
    while z < TOP - 2.4:
        points += [(30.02, z), (30.02 + deep, z + 0.45), (30.02 + deep, z + pitch - land - 0.45), (30.02, z + pitch - land)]
        z += pitch
    return points + [(30.02, TOP - 1.5), (32.4, TOP + 1), (0, TOP + 1)]


def top_jaw():
    side, nose = 11.5, 6.1
    outline = [(28.5, -nose), (31.6, -side), (END - 2, -side), (END, 2 - side), (END, side - 2), (END - 2, side), (31.6, side), (28.5, nose)]
    jaw = prism('jaw', outline, UNDER, TOP, 'jaw')
    carve(jaw, *[lathe('step', [(r, z), (120, z), (120, 60), (r, 60)], 'jaw', 192, loop=True) for r, z in STEPS])
    soften(jaw, 0.55, 2, keep=lambda e: not e.is_convex)
    # Whatever is cut later keeps its sharp edge, as on the real thing.
    cuts = [lathe('relief', [(r + 0.6 * math.cos(TAU * i / 8), z + 0.6 * math.sin(TAU * i / 8)) for i in range(8)], 'pocket', 192, loop=True) for r, z in STEPS]
    for (r, z), (_, face) in zip(JAW_SCREWS, STEPS):
        cuts.append(move(lathe('sink', [(0, z), (6.8, z), (6.8, face - 0.35), (7.5, face + 0.35), (7.5, 50), (0, 50)], DRILLED, 48), shift(r)))
    carve(jaw, *cuts)
    carve(jaw, lathe('bite', comb(), 'bite', 144))
    return carve(jaw, box('relief', (20, -1.3, UNDER - 5), (31.3, 1.3, TOP + 5), 'bite'))


def bolt():
    """The one screw of the whole machine: M10, 16 mm across. Smaller ones are the same, scaled."""
    return shade(cap_screw('bolt', 8, 10, 8, 5.4))


def build():
    """Every part once, around its own origin. `places` says where the copies go."""
    return {
        'body': check(shade(body())),
        'jaw': check(join('jaw', [shade(top_jaw()), shade(master(), turned=False)])),
        'pinion': check(join('pinion', [shade(pinion())])),
        'bolt': check(join('bolt', [bolt()]))
    }


def places():
    """(name, parent, matrix): jaws and pinions with the bar of 60 mm held, screws where they sit."""
    spots = []
    for k in range(3):
        turn = FIRST + k * TAU / 3
        jaw = f'jaw_{k + 1}'
        spots.append((jaw, 'chuck', spin(turn)))
        for i, (r, z) in enumerate(JAW_SCREWS):
            size = 6.5 / 8
            spots.append((f'bolt_{k + 1}_{i + 1}', jaw, shift(r, 0, z) @ spin(0.4 + 1.1 * k + 0.7 * i) @ Matrix.Scale(size, 4)))
        spots.append((f'bolt_{k + 1}_3', 'chuck', spin(turn + SCREW['turn']) @ shift(SCREW['at'], 0, SCREW['deep']) @ spin(0.3 + 0.9 * k)))
        spots.append((f'pinion_{k + 1}', 'chuck', spin(turn + PINION['turn']) @ shift(RIM - 0.9, 0, PINION['z']) @ spin(math.pi / 2, 'Y') @ spin(0.2 + 0.5 * k)))
    return spots
