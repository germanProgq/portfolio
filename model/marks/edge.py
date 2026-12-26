"""Carries the cross-section of an edge along an outline."""
import numpy as np
from shape import lengths


def broken(size, round=7.0):
    """Cross-section of a polished 45 degree chamfer: (inset, height, tilt of the normal). Its two edges are sharp.
    By as many degrees as `round` says it is rounder than flat, like everything that was polished by hand."""
    low, high = np.radians([45 - round, 45 + round])
    return np.array([(0, -size, 0), (0, -size, low), (size, 0, high), (size, 0, np.pi / 2)])


def chain(*arcs):
    """The same made of arcs that run into each other: (radius, from, to, steps), in degrees from the wall over to the face."""
    rows, spot = [], np.zeros(2)
    for radius, start, end, steps in arcs:
        a = np.radians(np.linspace(start, end, steps + 1))
        rows.append(np.stack([spot[0] + radius * (np.cos(a[0]) - np.cos(a)), spot[1] + radius * (np.sin(a) - np.sin(a[0])), a], -1)[1 if rows else 0:])
        spot = rows[-1][-1, :2]
    rows = np.concatenate(rows)
    return rows - [0, spot[1], 0]


def mirrored(rows):
    """The same edge at the back of the block."""
    return rows[::-1] * [1, -1, -1]


def sweep(block, places, inward, rows, limit=np.inf, lift=0.0, finish=0.0, over=False):
    """One strip of a cross-section, its rows listed from the back of the block to the front.
    `limit`: how far in this edge gets before it meets another one. `lift`: added to the heights, one for each place.
    `over`: tool marks run across the block instead of along the edge."""
    k, n = len(rows), len(places)
    order = np.lexsort((np.abs(rows[:, 2]), rows[:, 0]))
    limit = np.broadcast_to(limit, n)
    past = rows[:, :1] > limit
    column = lambda c: np.where(past, np.interp(limit, rows[order, 0], rows[order, c])[None], rows[:, c:c + 1])
    height, tilt = column(1) + lift, column(2)[..., None]
    out = np.concatenate([-inward, np.zeros((n, 1))], 1)[None]
    up = np.array([0, 0, 1.0])
    closed = lambda v: np.concatenate([v, v[:, :1]], 1)
    inset = np.minimum(rows[:, :1], limit)
    spots = np.concatenate([places[None] + inset[..., None] * inward[None], height[..., None]], -1)
    along = np.broadcast_to(np.stack([inward[:, 1], -inward[:, 0], np.zeros(n)], -1)[None], (k, n, 3))
    slope = -np.sin(tilt) * out + np.cos(tilt) * up
    around = np.broadcast_to(lengths(places)[None], (k, n + 1))
    rise = np.concatenate([np.zeros((1, n)), np.cumsum(np.hypot(np.diff(inset, axis=0), np.diff(height, axis=0)), axis=0)])
    lines = np.stack([around, closed(height)] if over else [closed(rise), around], -1)
    block.strip(closed(spots), closed(np.cos(tilt) * out + np.sin(tilt) * up), closed(along if over else slope), finish, lines)


def runs(whole, more=0):
    """The columns of each stretch in which the edge finds its full width, and `more` of the narrow ones at either end."""
    n = len(whole)
    if all(whole):
        yield np.arange(n)
        return
    for start in (i for i in range(n) if whole[i] and not whole[i - 1]):
        end = next(k for k in range(n) if not whole[(start + k) % n])
        yield (start - more + np.arange(end + 2 * more)) % n
