"""Engraved words: letters of single strokes, the way a machine cuts them with a pointed tool."""
import numpy as np
from shape import unit


def bow(x, y, w, h, start, end, count=7):
    a = np.radians(np.linspace(start, end, count))
    return [(x + w * np.cos(t), y + h * np.sin(t)) for t in a]


# Strokes on a field one unit high. Each letter knows how wide it is.
LETTERS = {
    'H': (0.62, [[(0, 0), (0, 1)], [(0.62, 0), (0.62, 1)], [(0, 0.5), (0.62, 0.5)]]),
    'A': (0.7, [[(0, 0), (0.35, 1), (0.7, 0)], [(0.12, 0.33), (0.58, 0.33)]]),
    'R': (0.6, [[(0, 0), (0, 1), (0.34, 1), *bow(0.34, 0.75, 0.25, 0.25, 90, -90), (0.34, 0.5), (0, 0.5)], [(0.3, 0.5), (0.6, 0)]]),
    'D': (0.64, [[(0, 0), (0, 1), (0.24, 1), *bow(0.24, 0.5, 0.4, 0.5, 90, -90, 11), (0.24, 0), (0, 0)]]),
    'E': (0.54, [[(0.54, 0), (0, 0), (0, 1), (0.54, 1)], [(0, 0.5), (0.46, 0.5)]]),
    'N': (0.64, [[(0, 0), (0, 1), (0.64, 0), (0.64, 1)]])
}


def strokes(word, high, gap=0.32):
    """All strokes of a word in millimetres, centred on the origin."""
    made, at = [], 0.0
    for letter in word:
        wide, lines = LETTERS[letter]
        made += [np.array(line, float) + [at, -0.5] for line in lines]
        at += wide + gap
    return [(line - [(at - gap) / 2, 0]) * high for line in made]


def dense(line, step):
    """The same stroke with a sample every `step` at the latest."""
    spots = [line[:1]]
    for a, b in zip(line, line[1:]):
        count = max(1, int(np.ceil(np.linalg.norm(b - a) / step)))
        spots.append(a + (b - a) * (np.arange(1, count + 1) / count)[:, None])
    spots = np.concatenate(spots)
    return spots[np.concatenate([[True], np.linalg.norm(np.diff(spots, axis=0), axis=1) > 1e-6])]


def engrave(block, word, high, wrap, width=0.34, step=0.45, lean=0.75):
    """A groove with two flanks along every stroke. `wrap` lays flat places onto the metal: places, normals, two directions along it."""
    for line in strokes(word, high):
        spots = dense(line, step)
        ways = unit(np.diff(spots, axis=0))
        before, after = np.concatenate([ways[:1], ways]), np.concatenate([ways, ways[-1:]])
        side = unit(np.stack([-(before + after)[:, 1], (before + after)[:, 0]], -1))
        side = side / np.maximum(0.5, (side * np.stack([-after[:, 1], after[:, 0]], -1)).sum(-1))[:, None]
        for turn in (1, -1):
            rim, middle = spots + side * turn * width / 2, spots
            grid = np.stack([middle, rim] if turn > 0 else [rim, middle])
            places, normals, right, up = wrap(grid)
            flank = -side[None] * turn
            tilted = unit(normals + lean * (flank[..., :1] * right + flank[..., 1:] * up))
            along = np.broadcast_to(after[None], grid.shape)
            block.strip(places, tilted, along[..., :1] * right + along[..., 1:] * up, 0.4, grid)
