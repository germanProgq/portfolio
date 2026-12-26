"""A bow compass at work: steel legs on a real hinge, a brass centre wheel on a spindle with a left and a right thread,
the needle in the middle of the plate and the lead on the line it draws. It is built with the lead towards +x.
Run: python -I promdesign.py WORKFOLDER"""
import math, os, sys
from dataclasses import replace
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from atlas import save
from kit import Piece, about, block, brick, cap, fillet, join, move, moulding, quad, ring, sheet, skin, tone, turned, unit

PLATE, TOP, LINE, LEAD = 10.6, 89.5, 22.0, 1.0  # top of the plate, top of the handle, radius of the circle, radius of the lead
HALF = 11.51  # half the way from foot to foot: the lead draws with its inner edge, so its leg stands LEAD / cos(LEAN) outside the circle
HINGE = np.array([HALF, 66.0, 0]); SPINDLE = 34.0
LONG = float(np.linalg.norm(HINGE - [0, PLATE, 0])); LEAN = math.degrees(math.atan2(HALF, HINGE[1] - PLATE))
assert abs(2 * HALF - LEAD / math.cos(math.radians(LEAN)) - LINE) < 0.01, 'the lead misses the circle'
SATIN = tone((0.56, 0.553, 0.535), 0.21)
BRIGHT = tone((0.66, 0.655, 0.64), 0.13)
BRASS = tone((0.95, 0.655, 0.3), 0.17)
GRAPHITE = tone((0.085, 0.085, 0.09), 0.4)
BLUED = tone((0.2, 0.3, 0.56), 0.2)
SHADE = tone((0.05, 0.05, 0.05), 0.6)
AROUND = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # lays something that stands down towards the viewer
ALONG = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1]], float)  # ... or to the right


def spin(points, look, seg=36, radius=0.08, steps=1, dens=1.0):
    return turned(points, look, radius=radius, steps=steps, seg=seg, dens=dens)


def knurl(r, y0, y1, count, tall, deep, look, flat=0.5):
    """Diamond knurling: two crossing threads of grooves leave diamonds with a flat top. Its faces are lit flat, so corners can be shared."""
    rows = max(2, round((y1 - y0) / tall * 2)); pitch = (y1 - y0) / rows; step = math.pi / count; wide = 2 * count + 1
    i, j = np.array([(i, j) for j in range(rows + 1) for i in range(wide - 1) if (i + j) % 2 == 0]).T; around = ((-1, 0), (0, -1), (1, 0), (0, 1))
    low = [np.array([(a % wide) + np.clip(b, 0, rows) * wide for a, b in zip((i + di) % (wide - 1), j + dj)]) for di, dj in around]
    grid = np.stack(np.meshgrid(np.arange(wide), np.arange(rows + 1)), 2).reshape(-1, 2); top = [np.stack([i + di * flat, np.clip(j + dj * flat, 0, rows)], 1) for di, dj in around]
    at = np.concatenate([grid, *top]); far = np.where(np.arange(len(at)) < len(grid), r - deep, r); a = at[:, 0] * step
    n = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); p = n * far[:, None] + np.outer(y0 + at[:, 1] * pitch, [0, 1, 0]); tops = [len(grid) + k * len(i) + np.arange(len(i)) for k in range(4)]
    f = [(tops[0], tops[1], tops[2]), (tops[0], tops[2], tops[3])] + [t for k in range(4) for t in ((low[k], low[(k + 1) % 4], tops[(k + 1) % 4]), (low[k], tops[(k + 1) % 4], tops[k]))]
    f = np.concatenate([np.stack(t, 1) for t in f]); f = f[np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) > 1e-6]
    used, f = np.unique(f, return_inverse=True); looks = np.where((far < r)[:, None], look * [0.22, 0.22, 0.22, 1.8], look)
    return Piece(p[used], n[used], np.stack([a * r, p[:, 1]], 1)[used], np.zeros((len(used), 2)), np.zeros(len(used), int), looks[used], f.reshape(-1, 3), (0.4,))


def teeth(r, y0, y1, count, deep, look, edge=0.25):
    """Straight knurling: a row of V-grooves along a rim, with broken ends."""
    a = np.arange(2 * count + 1) * math.pi / count; crest = np.arange(2 * count + 1) % 2 == 0
    p = np.zeros((4, 2 * count + 1, 3))
    for j, (y, less) in enumerate(((y0, deep), (y0 + edge, 0), (y1 - edge, 0), (y1, deep))):
        far = np.where(crest, r - less, r - deep); p[j] = np.stack([np.sin(a) * far, np.full(len(a), y), np.cos(a) * far], 1)
    flat = np.stack(np.broadcast_arrays(a[None] * r, np.array([y0, y0 + edge, y1 - edge, y1])[:, None]), 2)
    return sheet(p, unit(p * [1, 0, 1]), flat, look=look, dens=0.5)


def thread(r, pitch, long, hand, look, seg=16):
    """A screw thread as a lathe leaves it: two flanks running round as a helix. `hand`: 1 right, -1 left."""
    turns = long / pitch - 1; a = np.linspace(0, 2 * math.pi * turns, math.ceil(turns * seg) + 1); deep = pitch * 0.55; out = []
    ray = np.stack([np.sin(a * -hand), np.zeros_like(a), np.cos(a * -hand)], 1); climb = a / (2 * math.pi) * pitch
    for first, r0, r1, lean in ((0, r - deep, r, -1), (0.5, r, r - deep, 1)):
        p = np.stack([ray * r0 + np.outer(climb + first * pitch, [0, 1, 0]), ray * r1 + np.outer(climb + (first + 0.5) * pitch, [0, 1, 0])], 1)
        n = unit(ray * 0.5 * pitch + np.array([0, lean * deep, 0])); out.append(sheet(p, np.repeat(n[:, None], 2, 1), np.stack(np.broadcast_arrays(a[:, None] * r % 40, np.array([0, pitch])[None]), 2), look=look, dens=0.2))
    return join(out)


def disc(points, look, seg=40, **more):
    """A turned part that faces the viewer: `points` are (radius, distance towards the viewer)."""
    return move(spin(points, look, seg, **more), turn=AROUND)


def screw(at, r, high, look, slot=0.46, angle=30):
    """The head of a screw, facing the viewer, with its slot."""
    half, deep, bevel = slot / 2, 0.55, 0.14; out = [spin([(r, 0), (r, high - bevel), (r - bevel, high)], look, seg=32, radius=0.05, steps=1)]
    end = math.asin(half / (r - bevel)); a = np.linspace(end, math.pi - end, 15)
    for s in (1, -1):
        rim = np.stack([(r - bevel) * np.sin(a) * s, (r - bevel) * np.cos(a)], 1) if s > 0 else np.stack([-(r - bevel) * np.sin(a), (r - bevel) * np.cos(a)], 1)
        edge = np.stack([np.full(15, half * s), np.linspace(rim[0, 1], rim[-1, 1], 15)], 1)
        p = np.stack([np.insert(rim, 1, high, 1), np.insert(edge, 1, high, 1)], 1); out.append(sheet(p, np.broadcast_to([0.0, 1, 0], p.shape).copy(), p[..., [0, 2]], look=look))
        y = rim[0, 1]; out.append(quad([(half * s, high, -y), (half * s, high, y), (half * s, high - deep, y), (half * s, high - deep, -y)], (-s, 0, 0), look))
    out.append(quad([(-half, high - deep, -r), (half, high - deep, -r), (half, high - deep, r), (-half, high - deep, r)], (0, 1, 0), look * [0.5, 0.5, 0.5, 1.5]))
    return move(join(out), at, about((0, 0, 1), angle) @ AROUND)


def thumb(at, out_way, look, reach=1.7):
    """A little knurled clamping screw. Gives the smooth part and the knurled one."""
    way = unit(np.asarray(out_way, float)); side = unit(np.cross(way, [0, 0, 1.0]) if abs(way[2]) < 0.9 else np.array([1.0, 0, 0])); m = np.stack([side, way, np.cross(side, way)], 1)
    smooth = spin([(0.7, -0.6), (0.7, reach), (1.25, reach + 0.12), (1.25, reach + 0.3)], look, seg=16), spin([(1.4, reach + 2.0), (1.2, reach + 2.2), (0.75, reach + 2.3), (0.0, reach + 2.36)], look, seg=20)
    return [move(p, at, m) for p in smooth], [move(teeth(1.62, reach + 0.25, reach + 2.05, 18, 0.2, look, 0.2), at, m)]


def arm(s0, s1, look, bow=0.9, half=1.5, soft=0.35, clear=0.3):
    """The flat of a leg, in the leg's own frame: up along it, x outwards. It swells a little outwards, as if under load.
    Front and back have a flute that the ball of the cutter left: it begins above the boss (`clear`) and runs out at both ends."""
    t = np.sort(np.concatenate([np.linspace(0, 1, 15), clear + 0.05 * np.linspace(0, 1, 5), 0.93 - 0.05 * np.linspace(0, 1, 5)])); s = s0 + (s1 - s0) * t; wide = 1.7 + 0.6 * t ** 1.5; out = bow * np.sin(math.pi * t)
    u = np.clip(np.minimum((t - clear) / 0.05, (0.93 - t) / 0.05), 0, 1); deep = 0.62 * u; flute = 0.5 * wide * np.sqrt(1 - (1 - u) ** 2); arc = np.radians(np.linspace(0, 90, 4))
    full = (0.16 * t - 0.08)[:, None, None] * [0, 1, 0]  # polishing never leaves a flat quite flat
    cut = np.flatnonzero(u); cut = slice(cut[0] - 1, cut[-1] + 2)  # the flute, with the points it runs out to
    place = lambda x, z: np.stack([x + out[:, None], np.broadcast_to(s[:, None], x.shape), np.broadcast_to(z, x.shape)], 2); w = wide[:, None]; made = []
    for front in (1, -1):
        for right in (1, -1):
            x = np.concatenate([(w - soft + soft * np.cos(arc)[None]) * right, flute[:, None] * right], 1); z = front * np.concatenate([half - soft + soft * np.sin(arc), [half]])
            n = np.stack([np.concatenate([np.cos(arc[:-1]), [0.13, -0.07]]) * right, 0 * z, front * np.concatenate([np.sin(arc), [1]])], 1); p = place(x, z)
            made.append(sheet(p, unit(n + full), look=look))
        c = np.cos(np.linspace(0, math.pi, 9)); p = place(flute[:, None] * c * front, front * (half - deep[:, None] * np.sqrt(np.maximum(1 - c ** 2, 0)))); hollow = skin(p[cut, ::-1], BRIGHT * [0.96, 0.96, 0.96, 1.25])
        made.append(replace(hollow, n=np.where(np.abs(hollow.n).sum(1, keepdims=True) > 0.5, hollow.n, [0, 0, front])))
    for right in (1, -1):
        p = place(np.repeat(w * right, 2, 1), np.array([-half + soft, half - soft])); lean = np.gradient(out, s) + right * np.gradient(wide, s)
        made.append(sheet(p, np.repeat(unit(np.stack([np.full(len(s), right), -lean * right, 0 * s], 1))[:, None], 2, 1), look=look))
    for k, up in ((0, -1), (-1, 1)): made.append(brick((out[k] - wide[k] + 0.12, s[k] - 0.02, -1.35), (out[k] + wide[k] - 0.12, s[k] + 0.02, 1.35), look, skip=('-x', '+x', '-z', '+z')))
    return made


def both(piece):
    """The same on the front and on the back."""
    return [piece, move(piece, turn=np.diag([-1.0, 1, -1]))]


def leg(kind):
    """One leg in its own frame: the point at 0, the hinge at LONG, x outwards. Gives smooth and knurled parts."""
    at = SPINDLE - PLATE; at /= math.cos(math.radians(LEAN)); side = -1 if kind == 'needle' else 1
    r = 1.95 if kind == 'needle' else 2.25
    bore = 0.62 if kind == 'needle' else LEAD + 0.05; nose = [(bore + 0.3, 6.3), (r - 0.35, 7.2), (r, 8.0), (r, 15.2)]
    smooth = [*arm(18.6, LONG - 4.7, SATIN),
              spin([(bore, 6.8), (bore, 6.3), *nose, (r - 0.3, 15.5), (r - 0.3, 16.1), (r + 0.1, 16.4), (r + 0.1, 18.4), (r - 0.4, 19.0), (0.8, 19.05)], SATIN * [1.04, 1.04, 1.04, 0.8], seg=40)]
    smooth += [move(p, (0.78, at, 0)) for p in [*both(disc([(3.3, 0), (3.3, 1.75), (2.4, 1.82), (2.4, 1.55), (0.0, 1.55)], SATIN, seg=44, radius=0.2)), *both(disc([(2.05, 1.5), (2.05, 2.05), (1.7, 2.3), (0.0, 2.34)], BRASS, seg=32, radius=0.12))]]
    clamp, rough = thumb((r - 0.1, 11.2, 0), (1, 0, 0), BRASS); smooth += clamp
    half = (0.04, 1.55)  # each leg is halved where they meet; the other one is turned round
    smooth += [disc([(4.1, half[0]), (4.1, half[1])], SATIN, seg=48), block((-2.1, LONG - 5.2, half[0]), (2.1, LONG - 2, half[1]), SATIN, r=0.1)]
    smooth[-2] = move(smooth[-2], (0, LONG, 0))
    if kind == 'needle': smooth.append(spin([(0.0, 0.0), (0.17, 0.9), (0.21, 1.5), (0.56, 1.75), (0.56, 6.5)], BRIGHT, seg=20, radius=0.05))
    else: smooth += lead() + [slit(nose, 1), slit(nose, -1)]
    return smooth, rough, side


def slit(line, side, half=0.17):
    """The saw cut that lets the holder close on its lead: a dark line down its side, through the nose."""
    line = np.array(line); way = np.gradient(line, axis=0); n = unit(np.stack([way[:, 1] * side, -way[:, 0], 0 * way[:, 0]], 1))
    p = np.stack([np.stack([side * line[:, 0], line[:, 1], np.full(len(line), z)], 1) + n * 0.02 for z in (-half, half)], 1)
    return sheet(p, np.repeat(n[:, None], 2, 1), look=SHADE)


def lead(r=LEAD, high=3.1, long=8.6):
    """The lead in the middle of its holder, ground flat on its outer side: its edge touches the plate on the inner one."""
    a = np.linspace(0, 2 * math.pi, 25); end = r * math.tan(math.radians(LEAN)) + (np.sin(a) + 1) / 2 * high; n = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    p = np.stack([n * r + np.outer(end, [0, 1, 0]), n * r + np.outer(np.full(25, long), [0, 1, 0])], 1); face = unit(np.array([high / 2 / r, -1.0, 0]))
    flat = np.stack([n * r + np.outer(end, [0, 1, 0]), np.repeat([[0, end.mean(), 0]], 25, 0)], 1)
    return [sheet(p, np.repeat(n[:, None], 2, 1), look=GRAPHITE), sheet(flat, np.broadcast_to(face, flat.shape).copy(), flat[..., [2, 1]], look=GRAPHITE * [1.5, 1.5, 1.5, 0.6])]


def head():
    """Fork, hinge pin, neck and handle, standing over the hinge."""
    a = np.radians(np.linspace(-205, 25, 26)); round_ = [(4.5 * math.cos(t), 4.5 * math.sin(t)) for t in a]
    shape = fillet([*round_, (3.1, 5.6), (-3.1, 5.6)], 0.5, 3, closed=True); steel = SATIN * [1.02, 1.02, 1.02, 0.85]
    cheek = join([moulding(shape, fillet([(0, 0), (0, 1.35), (-0.45, 1.35, 0)], 0.45, 4), steel), cap(shape, -0.45, 1.35, steel, rings=3, dome=0.2)])
    smooth = [move(cheek, (0, 0, s * 1.6), np.array([[1, 0, 0], [0, 0, 1], [0, s, 0]], float)) for s in (1, -1)]  # the plan becomes the front view
    smooth += [screw((0, 0, 2.95), 2.35, 0.75, BRASS), move(screw((0, 0, 0), 2.35, 0.75, BRASS, angle=75), (0, 0, -2.95), about((0, 1, 0), 180))]
    smooth += [spin([(1.0, 5.0), (3.9, 5.3), (3.9, 6.9), (3.3, 7.4), (2.0, 7.7), (1.9, 8.9), (2.75, 9.1), (2.75, 9.9), (2.3, 10.1)], steel, seg=48, radius=0.18),
               spin([(2.35, 9.95), (2.9, 10.05), (2.9, 10.75), (2.6, 10.85)], BRASS, seg=44), spin([(2.6, 21.3), (2.9, 21.4), (2.9, 22.0), (2.5, 22.55), (1.3, 22.95), (0.0, TOP - HINGE[1] - 0.4)], BRASS, seg=44, radius=0.25)]
    return [move(p, HINGE) for p in smooth], [move(knurl(2.9, 10.8, 21.35, 22, 1.08, 0.26, BRIGHT), HINGE)]


def wheel():
    """The centre wheel on its spindle. Seen from the wheel, one half has a right thread and the other a left one: turning it moves both legs."""
    face = [(1.2, 1.9), (2.0, 1.95), (2.3, 1.75), (2.35, 1.05), (4.2, 1.05), (4.55, 1.5), (5.1, 1.6), (5.5, 1.3)]
    smooth = [spin([(r, -y) for r, y in face], BRASS, seg=56, radius=0.12), spin(face[::-1], BRASS, seg=56, radius=0.12)]
    rough = [teeth(5.72, -1.42, 1.42, 60, 0.24, BRASS, 0.22)]
    reach = 14.6; smooth += [move(thread(1.16, 0.52, reach - 1.6, hand, BRIGHT), (0, 1.7 if s > 0 else -1.7, 0), np.diag([1.0, s, s])) for s, hand in ((1, 1), (-1, -1))]
    smooth += [move(spin([(0.98, reach - 0.35), (0.92, reach + 0.1), (0.6, reach + 0.4), (0.0, reach + 0.42)], BRIGHT, seg=16), turn=np.diag([1.0, s, s])) for s in (1, -1)]
    at = (HALF, SPINDLE, 0)
    return [move(p, at, ALONG) for p in smooth], [move(p, at, ALONG) for p in rough]


def compass():
    smooth, rough = [], []
    for kind in ('needle', 'lead'):
        s, r, side = leg(kind); m = about((0, 0, 1), side * LEAN) @ np.diag([side, 1.0, side])
        foot = np.array([0 if side < 0 else 2 * HALF, PLATE, 0]); smooth += [move(p, foot, m) for p in s]; rough += [move(p, foot, m) for p in r]
    for s, r in (head(), wheel()): smooth += s; rough += r
    return smooth, rough


def plate():
    """The disc it draws on. The tool went round it in a fine cut, so the marks are counted around and outwards, and lie closer than those of a mill."""
    disc_ = moulding(ring(120), fillet([(27.2, 10), (27.2, PLATE), (0.02, PLATE)], 0.22, 2), BLUED, dens=0.12)
    return [replace(disc_, g=disc_.g * [0, 2.5])]  # no mark ends anywhere


if __name__ == '__main__':
    smooth, rough = compass()
    save('promdesign', {'compass': {'metal': smooth, 'knurl': rough}, 'plate': {'plate': plate()}}, sys.argv[1])
