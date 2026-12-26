"""Joins scans into one skin that closes around the bar and along it, cutting where two scans look most alike."""
import numpy as np
from scipy import ndimage as nd

#: Pixels a cut keeps away from the border of an overlap.
MARGIN = 40


def way(cost, closed):
    """The cheapest way down through `cost`, at most one pixel to the side for each row."""
    rows = len(cost)
    total = np.concatenate([cost] * 3) if closed else cost.copy()
    for y in range(1, len(total)):
        before = np.pad(total[y - 1], 1, constant_values=np.inf)
        total[y] += np.minimum(np.minimum(before[:-2], before[1:-1]), before[2:])
    path = np.empty(len(total), int)
    path[-1] = total[-1].argmin()
    for y in range(len(total) - 2, -1, -1):
        low = max(0, path[y + 1] - 1)
        path[y] = low + total[y, low : path[y + 1] + 2].argmin()
    # A way that runs three times around has settled in the middle, so its ends meet.
    return path[rows : 2 * rows] if closed else path


def unlike(a, b):
    """How much two overlapping pieces differ: tone first, but never a flake cut in two."""
    tone = (np.sqrt(a[..., :6].clip(0)) - np.sqrt(b[..., :6].clip(0))) ** 2
    kind = (a[..., 6:] - b[..., 6:]) ** 2
    cost = nd.gaussian_filter(tone.sum(-1) * 30 + kind.sum(-1) * 2, 1.5) + 1e-3
    cost[:, :MARGIN] = cost[:, -MARGIN:] = 1e3
    return cost


def rise(x, soft):
    return (np.clip(x / (2 * soft) + 0.5, 0, 1)).astype(np.float32)


def ring(parts, around, closed=False):
    """Lays the parts side by side into a ring `around` pixels long."""
    count, size = len(parts), parts[0].shape[1]
    starts = [round(i * around / count) for i in range(count + 1)]
    laps = [starts[i] + size - starts[i + 1] for i in range(count)]
    cuts = [way(unlike(parts[i][:, size - laps[i] :], parts[(i + 1) % count][:, : laps[i]]), closed) for i in range(count)]
    whole = np.zeros((parts[0].shape[0], around, parts[0].shape[2]), np.float32)
    x = np.arange(size)
    for i, part in enumerate(parts):
        broad, soft = (nd.gaussian_filter(part, (blur, blur, 0), mode='nearest') for blur in (26, 6))
        # What is bare and what is rusty changes over at once, or it would ghost.
        broad[..., 6:] = soft[..., 6:] = 0
        # Broad tones fade into each other over a finger's width, fine detail changes over within three pixels.
        for layer, width in ((broad, 60), (soft - broad, 14), (part - soft, 1.5)):
            left = rise(x - cuts[i - 1][:, None], width)
            right = rise(x - (size - laps[i] + cuts[i][:, None]), width)
            np.add.at(whole, (slice(None), (starts[i] + x) % around), layer * (left * (1 - right))[..., None])
    return whole


def torus(rows, along, around):
    """`rows` is a list of rows of scans. Every second row is shifted, so that no cuts line up."""
    bands = [np.roll(ring(row, along), i * along // 7, 1) for i, row in enumerate(rows)]
    return ring([band.transpose(1, 0, 2) for band in bands], around, closed=True).transpose(1, 0, 2)
