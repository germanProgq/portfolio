"""python maps.py baked.npz OUTFOLDER : turns the bakes into the two pictures the page loads.
traffic-masks.webp: how open a spot is, how much its edge wears, how much dust it gathers. traffic-light.webp: what the red, amber and green lamp throw on it."""
import sys
import numpy as np
from PIL import Image

# The lamps' light on black paint is a few hundredths of the lamp itself: stored this many times brighter.
LIFT = 18
FLANGE = 5.6  # as in build.py


def step(low, high, x):
    """0 at `low`, 1 at `high`, smooth in between. Runs down when `low` is the higher one."""
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def fill(pixels, known):
    """Spreads the colours at the borders over the empty room between the islands, so that no edge is left to spend bytes on."""
    if known.all() or min(known.shape) < 2:
        return pixels
    half = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, -1).sum(axis=(1, 3))
    weight = half(known[..., None].astype(float))
    small = half(pixels * known[..., None]) / np.maximum(weight, 1)
    small = fill(small, weight[..., 0] > 0)
    return np.where(known[..., None], pixels, small.repeat(2, axis=0).repeat(2, axis=1))


def compose(found):
    open_, corner, up = found['open'][..., 0], found['corner'][..., 0], found['normal'][..., 2]
    known = np.linalg.norm(found['normal'], axis=2) > 0.5
    worn = np.clip((1 - found['bent'][..., 0]) * 9, 0, 1) * step(0.5, 0.92, corner)
    # Blender's z towards the viewer is minus y. Where the hoods leave their collars nothing ever rubs.
    front = -found['spot'][..., 1]
    worn *= 1 - step(13.6, 13.9, front) * step(16.4, 15.8, front)
    dust = 0.42 * step(0.25, 0.95, up) * step(0.05, 0.5, open_) + 0.9 * (1 - corner) * step(-0.55, 0.3, up)
    # The faced ring is a mirror: what counts there is what stands in the way of its light. Its ridges shade each other too.
    ring = (up > 0.99) & (abs(found['spot'][..., 2] - FLANGE) < 0.02)
    mirror = found['mirror'].mean(axis=2)
    open_ = np.where(ring, (0.12 + 0.5 * np.clip(mirror / np.quantile(mirror[ring], 0.9), 0, 1)) * corner, open_)
    masks = fill(np.stack([open_, worn, np.clip(dust, 0, 1)], axis=2), known)
    light = fill(np.clip(found['light'] * LIFT, 0, 1), known[::2, ::2])
    return masks, np.where(light < 0.0031308, light * 12.92, 1.055 * np.maximum(light, 1e-6) ** (1 / 2.4) - 0.055)


def save(pixels, file, quality):
    # Blender counts rows from below, pictures from above.
    Image.fromarray((np.clip(np.flipud(pixels), 0, 1) * 255 + 0.5).astype(np.uint8)).save(file, 'WEBP', quality=quality, method=6)


if __name__ == '__main__':
    baked, out = sys.argv[1:3]
    masks, light = compose(np.load(baked))
    save(masks, f'{out}/traffic-masks.webp', 62)
    save(light, f'{out}/traffic-light.webp', 80)
