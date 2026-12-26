"""The outline of the Veltos mark in millimetres, measured from its lower edge and the middle of its width."""
import numpy as np
from shape import unit

# As measured in the logo, in its pixels: one slope, five slanted lines, five levels, three radii.
SLOPE = 0.33678
LINES = {'a': (-21.95, 1), 'b': (504.44, 1), 'c': (1559.45, -1), 'd': (2085.85, -1), 'e': (2612.04, -1)}
LEVELS = {'top': 3.5, 'high': 524.5, 'mid': 1045.33, 'low': 1566.33, 'end': 2347.5}
SMALL, WIDE, INNER = 52.5, 78.8, 263.4
MM = 59.0 / (LEVELS['end'] - LEVELS['top'])
MIDDLE = 1119.5
CUTTER = 0.5  # millimetres: what the end mill leaves where two cells touch


def at(line, level):
    a, side = LINES[line]
    y = LEVELS[level]
    return np.array([(a + side * SLOPE * y - MIDDLE) * MM, (LEVELS['end'] - y) * MM])


KNOTS = [at('c', 'mid'), at('d', 'low')]  # where two cells touch


def outlines():
    """Two closed outlines: the V with the cell it touches, and the other two cells."""
    small, wide, inner = SMALL * MM, WIDE * MM, INNER * MM
    first = [(*at('a', 'top'), small), (*at('a', 'low'), small), (*at('c', 'low'), wide), (*KNOTS[0], CUTTER), (*at('d', 'mid'), wide),
             (*at('d', 'high'), small), (*at('c', 'high'), small), (*KNOTS[0], CUTTER), (*at('b', 'mid'), inner), (*at('b', 'top'), small)]
    second = [(*at('d', 'mid'), wide), (*KNOTS[1], CUTTER), (*at('c', 'low'), wide), (*at('c', 'end'), small), (*at('d', 'end'), small),
              (*KNOTS[1], CUTTER), (*at('e', 'low'), small), (*at('e', 'mid'), small)]
    return first, second


LEAN = unit(np.array([SLOPE, 1.0]))
RIDGE = unit(LEAN + [1.0, 0.0])


def limits(places, inward, furthest):
    """How far in from the outline the chamfers of two touching cells meet each other. Endless everywhere else."""
    limit = np.full(len(places), np.inf)
    for knot in KNOTS:
        off = places - knot
        with np.errstate(divide='ignore', invalid='ignore'):
            t = -(off[:, 0] * RIDGE[1] - off[:, 1] * RIDGE[0]) / (inward[:, 0] * RIDGE[1] - inward[:, 1] * RIDGE[0])
        near = (np.linalg.norm(off, axis=1) < 3) & (t > 0) & (t < furthest - 1e-6)
        limit[near] = t[near]
    return limit


def stops(size):
    """Places on the outline where the chamfers of two touching cells begin to run into each other."""
    reach = size / np.tan(np.arccos(LEAN[0]) / 2)
    ways = [LEAN, -LEAN, np.array([1.0, 0]), np.array([-1.0, 0])]
    return [knot + way * r for knot in KNOTS for r in (reach, reach * 0.6) for way in ways]
