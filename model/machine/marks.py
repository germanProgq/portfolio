"""The fine marks on the machine's metal, as seamless tiles. Run with plain Python: marks.py OUT_FOLDER"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 1024
# How far around it a mark is compared with its neighbours, in pixels: only narrow ones are dull.
DULL = 4
rng = np.random.default_rng(165)


def save(name, picture, quality):
    Image.fromarray(np.clip(picture * 255 + 0.5, 0, 255).astype(np.uint8)).save(Path(sys.argv[1]) / f'{name}.webp', quality=quality, method=6)


def grind(count=26000):
    """Grinding: every grain leaves a groove, and what stays is the deepest of them all. The tile shows 40 mm, marks run along x. Red is their slope, blue how dull they are."""
    height = np.zeros((SIZE, SIZE))
    widths = np.clip(rng.lognormal(0.5, 0.55, count), 0.7, 8)
    # Wide grooves are long ones: a short wide one would look like a dent.
    lengths = np.clip(rng.lognormal(5.6, 0.7, count) * np.maximum(1, widths / 2), 90, SIZE - 2).astype(int)
    depths = widths ** 0.8 * rng.uniform(0.5, 1.15, count)
    angles = rng.normal(0, 0.004, count)
    for length, width, depth, angle, x0, y0 in zip(lengths, widths, depths, angles, rng.integers(0, SIZE, count), rng.uniform(0, SIZE, count)):
        run = np.arange(length)
        fade = np.minimum(1, np.minimum(run + 1, length - run) / (length * 0.3))
        middle = y0 + angle * run
        reach = int(np.ceil(width * 1.5)) + 1
        for dy in range(-reach, reach + 1):
            row = np.floor(middle).astype(int) + dy
            away = (row - middle) / width
            cut = -depth * fade * (1 - away**2)
            x, y = (x0 + run) % SIZE, row % SIZE
            height[y, x] = np.minimum(height[y, x], cut)
    height -= ndimage.gaussian_filter(height, (90, 260), mode='wrap')
    slope = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    # Deep marks are dull ones. Depth and slope of a wave never peak at the same place, so the two do not cancel out in the light.
    deep = ndimage.gaussian_filter(height, (DULL, 0), mode='wrap') - height
    slope, deep = (0.5 + 0.5 * np.tanh(wave / (wave.std() * 2.6)) for wave in (slope, deep))
    # WebP keeps colour at half the resolution. Blue hardly counts as brightness, so only the dull lines pay for that.
    save('grind', np.dstack([slope, slope, deep]), 62)


def cloud(size, sharp=1.0):
    """Seamless soft noise, `size` pixels from one hill to the next."""
    wave = ndimage.gaussian_filter(rng.standard_normal((SIZE, SIZE)), size / 2.5, mode='wrap')
    return np.tanh(wave / wave.std() * sharp)


def line(canvas, x, y, angle, length, bend, width, strength):
    steps = np.arange(0, length, 0.5)
    way = angle + bend * (steps / length - 0.5)
    xs, ys = x + np.cumsum(np.cos(way)) * 0.5, y + np.cumsum(np.sin(way)) * 0.5
    force = strength * np.minimum(1, np.minimum(steps, length - steps) / (length * 0.25) + 0.1)
    for dx in (0, 1):
        for dy in (0, 1):
            col, row = np.floor(xs).astype(int) + dx, np.floor(ys).astype(int) + dy
            weight = np.maximum(0, 1 - np.abs(xs - col)) * np.maximum(0, 1 - np.abs(ys - row))
            np.maximum.at(canvas, (row % SIZE, col % SIZE), force * np.minimum(1, weight * width))


def hands():
    """Years of use on 120 mm: wiped oil, dull patches, short scuffs mostly along the marks, nicks, a few long scratches, specks."""
    wiped = 0.5 + 0.5 * ndimage.gaussian_filter(rng.standard_normal((SIZE, SIZE)), (5, 60), mode='wrap') / 0.021
    soft = 0.36 + 0.09 * cloud(150) + 0.055 * cloud(48, 1.4) + 0.03 * cloud(14) + 0.02 * np.clip(wiped - 0.5, -2, 2)
    scratches = np.zeros((SIZE, SIZE))
    # Scuffs come in small groups that share a direction.
    for _ in range(110):
        x, y, way = rng.uniform(0, SIZE), rng.uniform(0, SIZE), rng.normal(0, 0.45) + np.pi * rng.integers(0, 2)
        for _ in range(rng.integers(1, 7)):
            line(scratches, x + rng.normal(0, 16), y + rng.normal(0, 9), way + rng.normal(0, 0.08), rng.lognormal(3.0, 0.6), rng.normal(0, 0.15), 0.9, rng.uniform(0.06, 0.32))
    for _ in range(14):
        line(scratches, *rng.uniform(0, SIZE, 2), rng.uniform(0, np.pi), rng.lognormal(4.5, 0.5), rng.normal(0, 0.2), 1.2, rng.uniform(0.2, 0.55))
    for _ in range(90):
        line(scratches, *rng.uniform(0, SIZE, 2), rng.uniform(0, np.pi), rng.uniform(1.5, 5), 0, 2.4, rng.uniform(0.3, 0.9))
    specks = np.zeros((SIZE, SIZE))
    specks[rng.integers(0, SIZE, 260), rng.integers(0, SIZE, 260)] = rng.uniform(1, 6, 260)
    specks = ndimage.gaussian_filter(specks, 0.9, mode='wrap')
    save('hands', soft + 0.6 * scratches - 0.25 * np.clip(specks, 0, 0.8), 74)


def peel(size=256):
    """Sprayed enamel: the slope of its orange peel, first across, then up, side by side."""
    def hills(wide):
        wave = ndimage.gaussian_filter(rng.standard_normal((size, size)), wide, mode='wrap')
        return wave / wave.std()
    height = hills(7) + 0.45 * hills(3.4)
    slopes = [(np.roll(height, -1, axis) - np.roll(height, 1, axis)) / 2 for axis in (1, 0)]
    red, green = (np.clip(0.5 + 0.5 * s / (np.abs(s).max()), 0, 1) for s in slopes)
    blue = np.ones_like(red)
    Image.fromarray((np.dstack([red, green, blue]) * 255).astype(np.uint8), 'RGB').save(Path(sys.argv[1]) / 'peel.webp', quality=82, method=6)


grind()
hands()
peel()
