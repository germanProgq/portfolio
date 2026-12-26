"""The traffic light, 1:10. Figure space: x right, y up, z towards the viewer, millimetres; the pole stands on the axis of the bar.
One lamp segment is modelled and used three times, one nut four times; everything else is there once."""
import math
from bisect import bisect_left
from itertools import accumulate
from mathutils import Matrix, Vector
from kit import Shell, at, block, circle, facing, hexagon, lathe, onto, prism, rrect, screw, tube

LOW, PITCH = 24.2, 22.7
MIDDLE = LOW + PITCH / 2  # of the lowest segment, green; amber and red stand on it
SEAT = 13.3      # front of the doors
LENS = (8.7, 13.55, 2.25)  # radius, rim, height of the dome
HOOD = {'in': 9.45, 'out': 10.05, 'base': 14.4, 'tip': 28.8, 'flare': 0.018, 'drop': math.tan(math.radians(3))}
POLE = 3.9
FLANGE = 5.6     # top of the turned foot's flange
UP = Matrix.Rotation(-math.pi / 2, 4, 'X')  # what was modelled along z now points up


def smooth(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def reach(c):
    """How far forward the hood comes, for the cosine of the angle from its top."""
    front = HOOD['tip'] - 1.9 * (max(0, 1 - c) / 0.75) ** 1.6
    low = HOOD['base'] + 1.1
    return low + (min(front, HOOD['tip']) - low) * smooth((c + 0.72) / 0.97)


def turns(n):
    """Angles of the hood's edges. They crowd together where its outline bends, so that it looks round from every side."""
    fine = [math.radians(136 - 0.2 * i) for i in range(1361)]
    line = [Vector((9.8 * math.sin(a), 9.8 * math.cos(a), reach(math.cos(a)))) for a in fine]
    steps = [b - a for a, b in zip(line, line[1:])]
    bends = [a.angle(b) + 0.005 for a, b in zip(steps, steps[1:])]
    way = [0, 0, *accumulate(bends)]
    return [fine[bisect_left(way, way[-1] * i / (n - 1))] for i in range(n - 1)] + [fine[-1]]


def tub(y):
    shell = Shell('tub', 'coat')
    rows = []
    for a in (90, 70, 50, 30, 12, 0):
        s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
        rows.append((10.3 + 2.7 * c, 11.21 - 0.3 * s ** 6, 0.9, 7.4 - 2.5 * s))
    rows += [(13, 11.21, 0.9, 10.02), (12.94, 11.15, 0.85, 10.19), (12.8, 11.01, 0.8, 10.25), (12.1, 10.3, 0.6, 10.25), (12.0, 10.2, 0.6, 9.2)]
    ids = [shell.ring([(px, py + y, z) for px, py in rrect(hx, hy, r)]) for hx, hy, r, z in rows]
    shell.fill(list(reversed(ids[0])), lambda p: (-p[0], p[1]), 'sheet')
    shell.wrap(ids, cuts=(0, 5, 6, 12, 17, 18))
    # The back is seen only while it turns, the underside never.
    shell.shrink(lambda i: 0.45 if i == 0 else 0.3 if (i - 1) % 24 == 17 else 1)
    shell.build()
    # The lamp of the site throws its shadows from a little way off. Without a second wall inside, light would get in under the first.
    block('core', 'sheet', (-11.4, y - 10.1, 5.7), (11.4, y + 10.1, 10.2), 0, density=0.05)


def door(y):
    shell = Shell('door', 'coat')
    inset = lambda d, z: [(px, py + y, z) for px, py in rrect(12.75 - d, 11.0 - d, max(0.6, 2.1 - d), 5, 2)]
    ids = [shell.ring(p) for p in (inset(1.0, 10.6), inset(0.2, 10.6), inset(0, 10.8), inset(0, 12.45))]
    ids += [shell.ring(inset(0.85 * (1 - math.cos(a)), 12.45 + 0.85 * math.sin(a))) for a in (0.4, 0.8, 1.2, math.pi / 2)]
    shell.wrap(ids, cuts=(0, 8, 16, 24))
    hole = shell.ring([(px, py + y, SEAT) for px, py in onto(rrect(11.9, 10.15, 1.25, 5, 2), 9.6)])
    shell.flat(ids[-1], hole, lambda p: (p[0], p[1]))
    return shell.build()


def hood(y):
    shell = Shell('hood', 'coat')
    angles = turns(56)
    h = HOOD
    t = h['out'] - h['in']

    def line(r, short, base=False):
        points = []
        for a in angles:
            z = h['base'] if base else reach(math.cos(a)) - short
            wide = r + h['flare'] * (z - h['base'])
            points.append((wide * math.sin(a), y + wide * math.cos(a) - h['drop'] * (z - h['base']), z))
        return shell.ring(points)

    lip = [(t / 2 * math.sin(a), t / 2 * (1 - math.cos(a))) for a in (math.pi / 2, 0.9, 0.3, -0.3, -0.9, -math.pi / 2)]
    mid = (h['in'] + h['out']) / 2
    ids = [line(h['out'], 0, True)] + [line(mid + dr, dz) for dr, dz in lip] + [line(h['in'], 0, True)]
    around = lambda sign: lambda p: (sign * 9.8 * math.atan2(p[0], p[1] - y + h['drop'] * (p[2] - h['base'])), p[2])
    shell.flat(ids[0], ids[1], around(1), closed=False)
    shell.wrap(ids[1:-1], closed=False, cuts=(0, 18, 37))
    shell.flat(ids[-2], ids[-1], around(-1), 'matt', closed=False)
    shell.fill([ring[0] for ring in ids], lambda p: (p[2], p[0]))
    shell.fill([ring[-1] for ring in reversed(ids)], lambda p: (p[2], p[0]))
    return shell.build()


def lamp(y):
    """Everything round: collar, seal, and the glass."""
    here = Matrix.Translation((0, y, 0))
    lathe('collar', 'calm', [(10.75, 13.2), (10.42, 13.38), (10.3, 13.7), (10.3, 14.28), (10.22, 14.48), (10.02, 14.56), (9.36, 14.56), (9.2, 14.48), (9.12, 14.3), (9.12, 13.5)], 52, here, cuts=(0, 13, 26, 39))
    lathe('seal', 'rubber', [(9.2, 13.75), (9.1, 14.02), (8.92, 14.12), (8.7, 14.02), (8.54, 13.6)], 45, here, cuts=(0, 15, 30), density=0.7)
    r, rim, high = LENS
    ball = (r * r + high * high) / (2 * high)
    shell = Shell('lens', 'coat')
    spots = lambda p: (0.5 + 0.48 * p[0] / r, 0.5 + 0.48 * (p[1] - y) / r)
    ids = []
    for part in (1, 0.82, 0.62, 0.4, 0.18):
        z = rim + high - ball + math.sqrt(ball * ball - (part * r) ** 2)
        ids.append(shell.ring([(px, py + y, z) for px, py in circle(part * r, 40)]))
    for a, b in zip(ids, ids[1:]):
        shell.flat(a, b, spots)
    shell.fill(ids[-1], spots)
    return shell.build(89)


def fittings(y):
    """Screws in the corners of the door, hinges on the left, latches on the right."""
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        spot = (10.75 * sx, y + 9.05 * sy, SEAT)
        lathe(f'boss{i}', 'calm', [(1.25, -0.05), (1.08, 0.2), (0.5, 0.22)], 14, Matrix.Translation(spot))
        screw(f'pin{i}', (spot[0], spot[1], SEAT + 0.2), (0, 0, 1), 0.66, 0.45, roll=17 + 71 * i)
    for i, dy in enumerate((-5.3, 5.3)):
        block(f'latch{i}', 'coat', (12.3, y + dy - 1.4, 11.0), (14.15, y + dy + 1.4, 13.05), 0.3)
        block(f'keep{i}', 'coat', (12.5, y + dy - 1.4, 8.5), (13.95, y + dy + 1.4, 10.55), 0.25)
        screw(f'twist{i}', (13.32, y + dy, 13.05), (0, 0, 1), 0.66, 0.4, 'slot', roll=8 - 21 * i)
    for i, dy in enumerate((-5.6, 5.6)):
        hinge(i, y + dy)


def hinge(tag, y):
    x, z = -13.5, 10.45
    for j, (lo, hi) in enumerate(((-2.0, -0.72), (-0.62, 0.62), (0.72, 2.0))):
        edge = 0.14
        profile = [(0.3, 0), (0.72 - edge, 0), (0.72, edge), (0.72, hi - lo - edge), (0.72 - edge, hi - lo), (0.3, hi - lo)]
        lathe(f'knuckle{tag}{j}', 'calm', profile, 12, Matrix.Translation((x, y + lo, z)) @ UP)
        leaf = (10.5, 12.3) if j == 1 else (8.7, 10.4)
        block(f'leaf{tag}{j}', 'coat', (x + 0.1, y + lo + 0.06, leaf[0]), (-12.6, y + hi - 0.06, leaf[1]), 0.12, 1)
    lathe(f'rod{tag}', 'steel', [(0.34, -2.2), (0.34, 2.12), (0.24, 2.22)], 10, Matrix.Translation((x, y, z)) @ UP, cap=True)


def board():
    y = 20.5 + 75.5 / 2
    shell = Shell('board', 'sheet', 0.8)
    rows = [(11.5, 33.2, 1, 5.3), (19.3, 37.05, 4.3, 5.3), (19.36, 37.11, 4.36, 4.45), (19.5, 37.25, 4.5, 4.3), (19.86, 37.61, 4.86, 4.3), (20, 37.75, 5, 4.45),
            (20, 37.75, 5, 5.7), (19.91, 37.66, 4.91, 5.91), (19.7, 37.45, 4.7, 6.0), (19.4, 37.15, 4.4, 6.0), (18.6, 36.35, 3.6, 6.0), (18.1, 35.85, 3.1, 6.0), (11.5, 33.2, 1, 6.0)]
    ids = [shell.ring([(px, py + y, z) for px, py in rrect(hx, hy, r, 10)]) for hx, hy, r, z in rows]
    front = lambda p: (p[0], p[1])
    shell.flat(ids[0], ids[1], lambda p: (-p[0], p[1]))
    shell.wrap(ids[1:9], cuts=(0, 11, 22, 33))
    # Paint fades into foil here. The shader sharpens that to one pixel: a plain edge between two faces would show steps.
    fade = ('hem', 'hem', 'foil', 'foil')
    for a, b, look in zip(ids[8:], ids[9:], (fade, 'foil', fade[::-1], 'sheet')):
        shell.flat(a, b, front, look)
    # One island for each side: a whole frame would keep its middle empty.
    shell.uvs = [[(u + 60 * (i % 44 // 11), v) for u, v in spots] for i, spots in enumerate(shell.uvs)]
    shell.shrink(lambda i: 0.5 if i < 44 else 1)
    shell.build()
    for i in (1, 2):
        block(f'gasket{i}', 'rubber', (-12.2, LOW + i * PITCH - 0.5, 6.2), (12.2, LOW + i * PITCH + 0.5, 12.3), 0.2, 1, density=0.3)
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        screw(f'fix{i}', (15.7 * sx, y + 22.7 * sy, 6.0), (0, 0, 1), 0.62, 0.4, look='dark', roll=31 * i)


def mount():
    """What carries the head: a clamp on the pole, an arm to the underside, a second hold at the back."""
    lathe('pole', 'steel', [(POLE, 17.6), (POLE, 89.2)], 30, UP, 0.25)
    lathe('lid', 'rubber', [(4.2, 88.4), (4.25, 89.6), (3.9, 90.2), (2.4, 90.7)], 24, UP, 0.4, cap=True)
    ring = [(POLE + 0.03, 0), (5.35, 0), (5.6, 0.25), (5.6, 2.95), (5.35, 3.2), (POLE + 0.03, 3.2)]
    lathe('clamp', 'coat', ring, 36, Matrix.Translation((0, 16.9, 0)) @ UP, cuts=(0, 12, 24))
    block('jaw0', 'coat', (4.5, 17.12, 0.35), (9.0, 19.88, 2.8), 0.4, density=0.8)
    block('jaw1', 'coat', (4.5, 17.12, -2.8), (9.0, 19.88, -0.35), 0.4, density=0.6)
    screw('bolt', (7.2, 18.5, 2.8), (0, 0, 1), 1.1, 1.2, roll=11, n=24)
    screw('bolt1', (7.3, 18.5, -2.8), (0, 0, -1), 1.35, 1.0)
    bend = [(9.0 + 2.0 * math.sin(a), 19.3 - 2.0 * math.cos(a)) for a in [math.radians(d) for d in (0, 22, 45, 68, 90)]]
    prism('arm', 'coat', [(4.7, 17.3)] + bend + [(11.0, 23.0), (7.4, 23.0), (7.4, 20.3), (6.7, 19.6), (4.7, 19.6)], -1.7, 1.7, 0.5, 3, density=0.8)
    screw('hold', (0, 21.2, 11.0), (0, 0, 1), 0.7, 0.55, roll=5, n=18)
    down = Matrix.Translation((0, LOW, 9.2)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    lathe('plate', 'coat', [(3.5, -0.2), (3.5, 0.45), (3.3, 0.62), (2.6, 0.62)], 28, down)
    lathe('teeth', 'steel', [(2.95, 0.5), (2.95, 0.95)], 28, down)
    lathe('saddle', 'coat', [(2.6, 0.85), (3.05, 0.85), (3.2, 1.0), (3.2, 1.6), (3.0, 1.8), (1.0, 1.8)], 28, down)
    block('back', 'coat', (-4.8, 75.6, 1.2), (4.8, 81.4, 5.4), 0.6, density=0.5)
    lathe('band', 'steel', [(4.0, 0), (4.18, 0.06), (4.18, 1.7), (4.0, 1.76)], 30, Matrix.Translation((0, 77.6, 0)) @ UP, 0.4)
    block('buckle', 'steel', (-1.3, 77.3, -5.0), (1.3, 79.6, -4.0), 0.25, 1, density=0.5)
    screw('plug', (0, LOW + 3 * PITCH - 0.14, 8.1), (0, 1, 0), 1.7, 0.6, 'slot', 'coat', roll=24, n=20)


def cable():
    back = Matrix.Translation((-8.3, 30, 4.95)) @ Matrix.Rotation(math.pi, 4, 'Y')
    lathe('gland', 'rubber', [(1.95, 0), (1.95, 1.1), (1.7, 1.3), (1.6, 1.3)], 6, back, 0.4)
    lathe('nut', 'rubber', [(1.6, 1.2), (1.6, 2.0), (1.35, 2.6), (0.8, 2.8)], 20, back, 0.4)
    tube('cable', 'rubber', [(-8.3, 30, 2.4), (-8.35, 29.0, 0.3), (-8.2, 25, -0.5), (-7.8, 20, -0.2), (-7.1, 16.2, 0.3), (-5.6, 13.4, 0.7), (-3.2, 12.5, 0.8)], 0.78, 8, 4)
    lathe('grommet', 'rubber', [(1.5, -0.4), (1.5, 0.2), (1.3, 0.45), (1.0, 0.5), (0.8, 0.3)], 16, facing((-3.75, 12.6, 0.8), (-1, 0.12, 0.2)), 0.7)


def seat():
    """The faced ring the nuts stand on. It covers the flat of the turned foot, which has no room for shadows and rings of its own."""
    shell = Shell('seat', 'faced', 0.7)
    outline = [(18.45, FLANGE - 0.35), (18.4, FLANGE - 0.25), (18.15, FLANGE), (11.2, FLANGE)]
    # Unrolled, so that the marks of the tool run around it, and cut where the nuts hide it.
    shell.wrap([shell.ring([(x, y, z) for z, x in circle(r, 96, math.pi / 4)]) for r, y in outline], cuts=range(0, 96, 24))
    shell.build(20)


def foot():
    """Stands in for the turned foot, which the site draws."""
    lathe('foot', 'steel', [(22.4, 0), (22.4, 3.4), (19, 5), (18.4, 5.2), (11.8, 5.4), (11.6, 6.1), (10.9, 6.6), (7.4, 7.7), (5.3, 8.8), (POLE, 9.6), (POLE, 18)], 48, UP)


def nut():
    """Washer, nut and the end of an anchor bolt with a real thread, standing on y = 0."""
    lathe('washer', 'steel', [(3.1, -0.1), (3.1, 0.4), (3.0, 0.5), (1.5, 0.5)], 26, UP)
    flat, n = 2.35, 24
    corner = flat / math.cos(math.pi / 6)
    shell = Shell('nut', 'steel')
    hexa = hexagon(corner, n)
    lift = lambda p: 0.42 * (math.hypot(*p) - flat) / (corner - flat)
    ids = [shell.ring(at([(px * 0.9, py * 0.9) for px, py in onto(hexa, flat)], 0.5)), shell.ring([(*p, 0.52 + lift(p)) for p in hexa]),
           shell.ring([(*p, 2.68 - lift(p)) for p in hexa]), shell.ring(at(onto(hexa, flat * 0.97), 2.7)), shell.ring(at(onto(hexa, 1.55), 2.7)), shell.ring(at(onto(hexa, 1.25), 2.45))]
    shell.wrap(ids[:2])
    # A nut comes off a drawn hexagon bar, so the marks on its sides run along its axis: u goes up here.
    for i in range(n):
        quad = [ids[1][i], ids[1][(i + 1) % n], ids[2][(i + 1) % n], ids[2][i]]
        shell.face(quad, [(shell.verts[k][2], corner * (i + d) * 6 / n) for d, k in zip((0, 1, 1, 0), quad)])
    shell.wrap(ids[2:4])
    shell.flat(ids[3], ids[4], lambda p: (p[0], p[1]))
    shell.flat(ids[4], ids[5], lambda p: (p[0], p[1]))
    shell.place(UP).build(28)
    thread()


def thread(top=3.95, pitch=0.5, n=20):
    shell = Shell('stud', 'steel', 0.8)
    columns = []
    for i in range(n + 1):
        a = math.tau * i / n
        column = []
        for j in range(8):
            z = min(top - 0.05, 2.1 + pitch * (j / 2 + i / n))
            r = min(1.3 if j % 2 else 1.04, 0.95 + (top - z))
            column.append((r * math.cos(a), r * math.sin(a), z))
        columns.append(shell.ring(column))
    for i, (a, b) in enumerate(zip(columns, columns[1:])):
        for j in range(7):
            quad = [a[j], b[j], b[j + 1], a[j + 1]]
            shell.face(quad, [(1.2 * math.tau * (i + d) / n, 0.4 * (j + e)) for d, e in ((0, 0), (1, 0), (1, 1), (0, 1))])
    end = shell.ring(at(circle(0.97, n), top))
    shell.fill(end, lambda p: (p[0], p[1]))
    shell.place(UP).build(30)


def segment():
    for part in (tub, door, lamp, hood, fittings):
        part(MIDDLE)


def rest():
    board()
    mount()
    cable()
    seat()


def nuts():
    """Where the four of them stand on the flange, and how far each has been turned."""
    for i in range(4):
        a = math.radians(45 + 90 * i)
        yield 15 * math.sin(a), 15 * math.cos(a), math.radians(13 + 37 * i)
