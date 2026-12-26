"""What makes the speech bubble a padlock: the brass plate with its keyhole, the dots, the bushings and the shackle."""
import numpy as np
from edge import broken, sweep
from fill import facing, flat, ring, revolve
from letters import engrave
from shape import rounded, unit

PLATE = np.array([0.0, 38.0])
FLOOR, RIM = 10.9, 11.25  # heights of the plate's sunk middle and of its raised rim above the middle of the body
LEGS, BAR = 13.5, 3.5  # where the shackle's legs stand, and half their thickness
TOE = 60.7  # lower end of the short leg when the lock is shut
SCREWS, HEAD = (-4.9, 4.9), 1.2  # where the screws of the plate sit, beside its middle, and how big their heads are
DOT = 1.8  # radius of a dot


# Which way a turned surface looks, as an angle up from "away from the axis".
UP, SUNK, IN = np.pi / 2, np.pi * 3 / 4, np.pi


def rim(radius, top, size):
    """The polished chamfer around a turned part, as rows for `revolve`."""
    return [(radius - inset, top + height, tilt, 0) for inset, height, tilt in broken(size)]


def shade(radius, count, steps):
    """Samples around something that stands on a face, close together where its shade changes quickly."""
    return np.concatenate([ring(radius + step, count) for step in steps])


def keyhole():
    """A round hole and a slot that widens downwards. The brass is on the left, so the line runs clockwise."""
    radius, narrow, wide, deep = 2.1, 1.0, 1.55, 4.7
    top = np.array([0, 1.3])
    start = np.pi + np.arccos(narrow / radius) + np.radians(-3)
    whole = 2 * (start - np.pi / 2)
    ways = start - whole * (np.arange(4) + 0.5) / 4
    arcs = [(*(top + radius / np.cos(whole / 8) * np.array([np.cos(a), np.sin(a)])), radius) for a in ways]
    knee = top[1] - np.sqrt(radius ** 2 - narrow ** 2)
    foot = top[1] - deep
    corners = [(-wide, foot, 0.2), (-narrow, knee, 0.05), *arcs, (narrow, knee, 0.05), (wide, foot, 0.2)]
    return rounded([(x + PLATE[0], y + PLATE[1], r) for x, y, r in corners], step=12)


def radial(spots):
    """Tool marks of a face that was turned: across them is away from the middle."""
    off = spots - PLATE
    far = np.linalg.norm(off, axis=1)
    lines = np.stack([far, far * np.abs(np.arctan2(off[:, 0], -off[:, 1]))], -1)
    return np.c_[off / np.maximum(far, 1e-6)[:, None], 0 * far], lines


def plate(brass, dark):
    sunk = 7.1 - (RIM - FLOOR)
    # The polished rim is a little round on top.
    crest = [(8.1, RIM, UP - 0.12, 0), (7.1, RIM, UP + 0.12, 0)]
    step = [(7.1, RIM, SUNK, 0), (sunk, FLOOR, SUNK, 0), (sunk, FLOOR, UP, 1), (6.6, FLOOR, UP, 1)]
    revolve(brass, [(8.5, 9.2, 0, 0.6), *rim(8.5, RIM, 0.4), *crest, *step], (*PLATE, 0), True, 72)

    places, inward, _ = keyhole()
    lip = broken(0.22)
    sweep(brass, places, inward, lip, lift=FLOOR)
    sweep(brass, places, inward, np.array([[0, FLOOR - 1.6, 0], [0, lip[0, 1] + FLOOR, 0]]), finish=0.7, over=True)
    sweep(dark, places, inward, np.array([[0, 2.5, 0], [0, 6.0, 0], [0, FLOOR - 1.6, 0]]), finish=1.0, over=True)
    facing(dark, [places[::-1]], 2.5, 1.0)

    turns = [PLATE + ring(r, n) for r, n in ((3.6, 36), (4.6, 48), (5.6, 60))]
    heads = [PLATE + [x, 0] for x in SCREWS]
    clear = [p for loop in turns for p in loop if np.linalg.norm(places - p, axis=1).min() > 0.7 and min(np.linalg.norm(p - at) for at in heads) > 2.6]
    clear += [p for at in heads for p in at + shade(HEAD, 24, (0.06, 0.3, 0.8)) if np.linalg.norm(p - PLATE) < 6.4]
    spots, faces = flat([ring(6.6, 72) + PLATE, places + inward * lip[-1, 0]], clear)
    across, lines = radial(spots)
    brass.add(np.c_[spots, np.full(len(spots), FLOOR)], np.tile([0, 0, 1.0], (len(spots), 1)), across, 1.0, lines, faces)


def screw(steel, x, y):
    """A flat head with a slot, sitting on the plate."""
    head, slot, deep = HEAD, 0.22, 0.3
    top = FLOOR + 0.42
    edge = rim(head, top, 0.13)
    revolve(steel, [(head, FLOOR - 0.1, 0, 0), *edge], (x, y, 0), True, 32)
    rest = edge[-1][0]
    half = np.arccos(slot / rest)
    bow = np.linspace(-half, half, 13)
    side = np.stack([rest * np.cos(bow), rest * np.sin(bow)], -1)
    for turn in (1, -1):
        facing(steel, [side * turn + [x, y]], top, dome=(x, y, 6))
        ends = np.array([side[0], side[-1]]) * turn + [x, y]
        grid = np.stack([np.c_[ends, [level] * 2] for level in (top - deep, top)])
        steel.strip(grid, [-turn, 0, 0], [0, 1.0, 0], 1.0, np.zeros((2, 2, 2)))
    floor = np.array([[-slot, -rest], [slot, -rest], [slot, rest], [-slot, rest]]) + [x, y]
    facing(steel, [floor], top - deep, 1.0)


def dot(brass, x, y, height):
    """A turned pin with a round head."""
    radius, high = DOT, 1.0
    ball = (radius ** 2 + high ** 2) / (2 * high)
    ways = np.linspace(np.arccos(radius / ball), np.pi / 2, 6)
    cap = [(ball * np.cos(a), height + 0.3 + ball * (np.sin(a) - np.sin(ways[0])), a, 0) for a in ways]
    revolve(brass, [(radius, height - 0.6, 0, 0), (radius, height + 0.22, 0, 0), *cap], (x, y, 0), True, 24)


def bushing(brass, x, top):
    """A pressed-in ring that guides one leg of the shackle."""
    outside, bore, high = 5.2, BAR + 0.35, top + 1.3
    lip = [(2 * bore - r, y, IN - tilt, 0) for r, y, tilt, _ in rim(bore, high, 0.2)[::-1]]
    floor = [(bore, top + 0.06, IN, 0.7), (bore, top + 0.05, UP, 1), (0, top + 0.05, UP, 1)]
    revolve(brass, [(outside, top - 1.6, 0, 0.7), *rim(outside, high, 0.4), *lip, *floor], (x, 0, 0), False, 36)


# The notch that the bolt slides into: its two shoulders above the end of the short leg, and how far its floor lies from the leg's middle.
NOTCH, SEAT = (1.1, 4.3), 1.9
# Rows at a shoulder share one place: the round bar, the shoulder's outer and inner line, the floor.
STAGES = [0, 1, 2, 3, 3, 2, 1, 0]


def path(top):
    """The middle line of the shackle from the long leg over the bow to the end of the short one: places, directions, stage of the notch."""
    centre = top - BAR - LEGS
    right = np.array([56, 60.2, 60.5, 61.5, 64, 69, centre - 1.5])
    bow = np.linspace(0, np.pi, 57)
    left = np.concatenate([np.linspace(centre, TOE + 5.2, 5)[1:], np.repeat(TOE + np.array(NOTCH[::-1]), 4), [TOE + 0.8]])
    spots = np.concatenate([np.c_[np.full(len(right), LEGS), right], np.c_[LEGS * np.cos(bow), centre + LEGS * np.sin(bow)], np.c_[np.full(len(left), -LEGS), left]])
    ways = np.concatenate([np.tile([0, 1.0], (len(right), 1)), np.c_[-np.sin(bow), np.cos(bow)], np.tile([0, -1.0], (len(left), 1))])
    return spots, ways, np.array([0] * (len(right) + len(bow) + 4) + STAGES + [0])


def shackle(steel, top, count=32):
    """A bent round bar. Its short leg ends in a chamfer and has a notch on the inner side."""
    spots, ways, stages = path(top)
    end = broken(0.8)
    down = np.array([0, -1.0])
    rows = [(p, d, BAR, 0.0) for p, d in zip(spots, ways)]
    rows += [(np.array([-LEGS, TOE - height]), down, BAR - inset, tilt) for inset, height, tilt in end]
    rows += [(np.array([-LEGS, TOE]), down, 0.0, np.pi / 2)]
    side = np.arcsin(SEAT / BAR)
    turn = np.sort(np.concatenate([np.arange(count + 1) * 2 * np.pi / count, [np.pi + side] * 2, [2 * np.pi - side] * 2]))
    far = np.concatenate([[0], np.cumsum([np.linalg.norm(b[0] - a[0]) for a, b in zip(rows, rows[1:])])])
    front = np.array([0, 0, 1.0])
    grid, normals, across = (np.empty((len(rows), len(turn), 3)) for _ in range(3))
    for i, (p, d, radius, tilt) in enumerate(rows):
        way = np.array([*d, 0])
        out = np.cos(turn)[:, None] * front + np.sin(turn)[:, None] * np.cross(way, front)
        grid[i] = [*p, 0] + radius * out
        normals[i] = np.cos(tilt) * out + np.sin(tilt) * way
        across[i] = np.cos(tilt) * way - np.sin(tilt) * out
    edges = np.flatnonzero(np.diff(turn) < 1e-9)
    notch(grid, normals, stages, slice(edges[0] + 1, edges[1] + 1))
    lines = np.stack(np.broadcast_arrays(far[:, None], BAR * turn[None]), -1)
    steel.strip(grid, normals, across, 0.15, lines)


def notch(grid, normals, stages, columns):
    """Mills a flat with two square shoulders into the inner side of the short leg."""
    middle = TOE + sum(NOTCH) / 2
    for i in np.flatnonzero(stages):
        if stages[i] > 1:
            grid[i, columns, 0] = SEAT - LEGS
        normals[i, columns] = [1.0, 0, 0] if stages[i] == 3 else [0, np.sign(middle - grid[i, 0, 1]), 0]


def stamp(steel, top):
    """The word every good padlock carries on its bow, along the front of it."""
    centre = top - BAR - LEGS

    def wrap(flat):
        turn, tilt = np.pi / 2 - flat[..., 0] / LEGS, flat[..., 1] / BAR
        zero = np.zeros_like(turn)
        out, front = np.stack([np.cos(turn), np.sin(turn), zero], -1), np.array([0, 0, 1.0])
        s, c = np.sin(tilt)[..., None], np.cos(tilt)[..., None]
        normals = s * out + c * front
        return LEGS * out + [0, centre, 0] + (BAR + 0.012) * normals, normals, np.stack([np.sin(turn), -np.cos(turn), zero], -1), c * out - s * front

    engrave(steel, 'HARDENED', 2.1, wrap)
