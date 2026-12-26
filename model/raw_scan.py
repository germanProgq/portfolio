"""Reads the flat scans of mill scale and tells what is what in them: scale, bare steel, rust."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = Path(__file__).parent / 'raw'
WIDE, TALL = 1532, 1024

#: What the metal reflects, as linear light: thin blue-grey oxide, matt steel under it, and the first bloom of rust.
SCALE = np.array([0.114, 0.132, 0.154], np.float32)
BARE = np.array([0.138, 0.149, 0.163], np.float32)
RUST = np.array([0.080, 0.047, 0.035], np.float32)


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def screen(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def ramp(x, low, high):
    t = np.clip((x - low) / (high - low), 0, 1)
    return (t * t * (3 - 2 * t)).astype(np.float32)


def smooth(a, size, wrap=False):
    sigma = (size, size) + (0,) * (a.ndim - 2)
    return nd.gaussian_filter(a, sigma, mode='wrap' if wrap else 'nearest')


def unweave(a, reach=3, keep=0.05):
    """Bilateral filter: takes out the scanner's faint pixel pattern and leaves every edge where it is."""
    total = np.zeros_like(a)
    weight = np.zeros(a.shape[:2], np.float32)
    guide = smooth(a, 0.7)
    for dy in range(-reach, reach + 1):
        for dx in range(-reach, reach + 1):
            near = np.roll(guide, (dy, dx), (0, 1))
            w = np.exp(-(dx * dx + dy * dy) / (2 * (reach / 1.7) ** 2) - ((near - guide) ** 2).sum(-1) / (2 * keep**2))
            total += near * w[..., None]
            weight += w
    return total / weight[..., None]


def base(channel, share=35):
    """The level of the scale itself around each pixel. A low percentile, so that bright flakes do not pull it up."""
    few = nd.percentile_filter(channel[::8, ::8], share, size=61, mode='nearest')
    few = nd.gaussian_filter(few, 12, mode='nearest')
    return nd.zoom(few, 8, order=1, mode='nearest', grid_mode=True)[: channel.shape[0], : channel.shape[1]]


def filled(bare, hole=260):
    """Rust and dirt inside a bare patch are still bare steel, islands of scale are larger than that."""
    spots, count = nd.label(bare < 0.5)
    size = np.bincount(spots.ravel(), minlength=count + 1)
    small = (size < hole)[spots] & (spots > 0) & (nd.gaussian_filter(bare, 9) > 0.55)
    return np.maximum(bare, nd.gaussian_filter(nd.binary_dilation(small, iterations=2).astype(np.float32), 0.6))


def classes(a, share, least):
    """How bare, how rusty and how scratched each pixel is, from 0 to 1, judged against the scale around it."""
    light = a @ np.array([0.3, 0.55, 0.15], np.float32) * 255
    warm = (a[..., 0] - a[..., 2]) * 255
    lighter, warmer = light - base(light, share), warm - base(warm, share)
    bare = filled(ramp(lighter / 26 + warmer / 14, least, least + 0.65))
    rust = ramp(warmer - 0.3 * np.maximum(lighter, 0), 11, 34)
    # Only what is wider than half a millimetre has flaked off. Anything thinner scratched the scale without breaking it.
    wide = nd.binary_opening(bare > 0.5, np.hypot(*np.mgrid[-3:4, -3:4]) < 3.3)
    flaked = bare * ramp(nd.gaussian_filter(nd.binary_dilation(wide, iterations=3).astype(np.float32), 1), 0.2, 0.7)
    marks = ramp(lighter, 8, 75) * (1 - flaked)
    return flaked, rust, marks


def heal(a, spots):
    """Covers each (x, y, radius) with a piece of the skin beside it, the piece whose rim fits best."""
    a = a.copy()
    for x, y, r in spots:
        grid = np.mgrid[-r * 2 : r * 2 + 1, -r * 2 : r * 2 + 1]
        far = np.hypot(*grid)
        rim = (far > r) & (far < r * 1.6)
        ys, xs = grid[0] + y, grid[1] + x
        here = a[ys.clip(0, TALL - 1), xs.clip(0, WIDE - 1)]
        fits = []
        for turn in np.linspace(0, 2 * np.pi, 24, endpoint=False):
            dx, dy = round(np.cos(turn) * r * 4.5), round(np.sin(turn) * r * 3.2)
            near = a[(ys + dy).clip(0, TALL - 1), (xs + dx).clip(0, WIDE - 1)]
            near = near + (here[rim].mean(0) - near[rim].mean(0))
            fits.append((((near - here)[rim] ** 2).mean(), near))
        best = min(fits, key=lambda fit: fit[0])[1]
        cover = ramp(r * 1.5 - far, 0, r * 0.5)[..., None]
        a[ys.clip(0, TALL - 1), xs.clip(0, WIDE - 1)] = here + (best - here) * cover
    return a


def calm(c, brown=0.07, blue=0.3):
    """Holds back strong browns and blues in the scale: a bar fresh from the rack is hardly orange anywhere."""
    grey = c.mean(-1, keepdims=True)
    warm = (c[..., :1] - c[..., 2:]) / grey
    return grey + (c - grey) / (1 + np.abs(warm) / np.where(warm > 0, brown, blue))


def fading(seed):
    """1 inside a scan and 0 at its left and right. Light streaks that run out of the picture end by themselves with
    this, or the next scan would cut them off square."""
    x = np.minimum(np.arange(WIDE), WIDE - 1 - np.arange(WIDE))
    frays = nd.gaussian_filter1d(np.random.default_rng(seed).normal(size=TALL), 1.2) * 90
    return ramp(x + frays[:, None], 110, 330)


def even(a, bare, rust, marks, fade):
    """Takes out what the lamp and the exposure added, and brings all scans to the same tone. Scale and steel come apart."""
    light = linear(a)
    flat = np.stack([base(light[..., i], 50) for i in range(3)], -1)
    # Nine tenths of the tone go, so that the wide clouds in the scale stay a little. What is brighter than scale is steel.
    tone = np.minimum(light / flat, 1.3 - 0.2 * np.maximum(bare, marks)[..., None])
    # A median keeps the borders of a plate sharp, so only its tone fades and all its grain stays.
    plates = nd.zoom(nd.median_filter(tone.mean(-1)[::2, ::2], 15), 2, order=1, mode='nearest', grid_mode=True)
    tone = (tone * (np.minimum(plates, 1.02 + 0.28 * fade) / plates)[..., None]) ** 1.35
    skin = SCALE * calm(tone * (flat / flat.mean((0, 1))) ** 0.25)
    inner = nd.binary_erosion(bare > 0.9, iterations=3)
    steel = np.median(light[inner], 0) if inner.sum() > 400 else flat.mean((0, 1)) * 3
    tone = (light / steel).mean(-1, keepdims=True)
    # Pits are lifted half way: as dark as the scanner saw them, they would lie on the pale steel like pepper.
    metal = BARE * np.where(inner[..., None], light / steel, tone).clip(0.3, 1.1) ** 0.55
    bloom = RUST * tone.clip(0.4, 1.4) ** 1.6
    return skin, metal + (bloom - metal) * 0.5 * rust[..., None]


#: Painted-in dents and chips that no steel ever had: x, y, radius.
FAKES = {
    'clean-2': [(1063, 125, 11), (336, 314, 12), (1345, 461, 11), (209, 663, 10), (1253, 771, 13), (1302, 167, 30), (402, 738, 20)],
    'clean-3': [(120, 254, 10), (602, 175, 10), (184, 431, 13), (866, 543, 11), (1407, 840, 12), (997, 304, 24), (465, 663, 18)],
}
#: Where the darker of two layers of scale is the usual one: which share of the pixels is scale, and how much lighter steel is.
LEVELS = {'rack-2': (35, 0.62), 'rack-3': (30, 0.8)}


def scan(name, turned=False):
    """One scan as nine layers: scale and steel in linear light, bare, rust, scratches. `turned` is upside down, as bars get stacked."""
    a = np.asarray(Image.open(HERE / f'{name}.webp').convert('RGB'), np.float32)[:TALL, :WIDE] / 255
    a = unweave(heal(a, FAKES.get(name, [])))
    if turned:
        a = np.ascontiguousarray(a[::-1, ::-1])
    bare, rust, marks = classes(a, *LEVELS.get(name, (35, 0.85)))
    fade = fading(ord(name[-1]))
    if not name.startswith('rack'):
        bare, marks = bare * fade, marks * fade
    return np.concatenate([*even(a, bare, rust, marks, fade), bare[..., None], rust[..., None], marks[..., None]], -1)
