"""Makes the skin of the raw bar: src/lib/files/machine/raw-*.webp, from flat scans of hot-rolled steel in model/raw/.

The skin is 377 mm along the bar and 188.5 mm around it, and closes both ways. `raw-skin` is the colour, `raw-form` the height.
Rust, bare steel and roughness follow from those two, so src/lib/lathe/raw.ts works them out when the page opens.

    python3 model/raw.py        (needs numpy, scipy and Pillow)
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from raw_scan import BARE, RUST, SCALE, ramp, scan, screen
from raw_seams import torus

OUT = Path(__file__).parent.parent / 'src/lib/files/machine'
ALONG, AROUND = 4096, 2048

#: The side it lay on first, then the clean sides. The last three lie upside down.
ROWS = [
    [('rack-1', False), ('rack-2', False), ('rack-3', False)],
    [('tight-1', False), ('clean-2', False), ('tight-3', False)],
    [('tight-4', True), ('tight-2', True), ('clean-3', True)],
]


def blur(a, size):
    return nd.gaussian_filter(a, size, mode='wrap')


def clean(colour, bare):
    """Takes out most of the dark lines the scanner's lamp drew along the flakes: in the page the light moves."""
    tone = colour.mean(-1)
    own = [blur(tone * share, 5) / (blur(share, 5) + 1e-3) for share in (1 - bare, bare)]
    level = own[0] + (own[1] - own[0]) * bare
    edge = ramp(blur(np.abs(bare - blur(bare, 2)), 2), 0.02, 0.1)
    dark = np.minimum(tone / level, 1)
    return colour * (dark ** (-0.65 * edge))[..., None]


def dried(skin):
    """Takes most of the water stains back that ran around the bar: dark, narrow and long. On a bar standing upright they
    would lie across it like the marks on birch bark."""
    tone = nd.gaussian_filter(np.log(skin.mean(-1)), (6, 1.5), mode='wrap')
    dark = nd.grey_closing(tone, (1, 45), mode='wrap') - tone
    long = nd.grey_opening(dark, (55, 1), mode='wrap')
    return skin * np.exp(0.8 * blur(long, 1.5))[..., None]


def milder(skin):
    """Brings pale plates of scale closer to the skin around them: under a lamp they would look like patches of white paint."""
    tone = skin.mean(-1)
    return skin / np.maximum(blur(tone, 2) / (1.06 * blur(tone, 250)), 1)[..., None] ** 0.8


def height(colour, bare, rust, marks):
    """0 to 1 for 0.06 millimetres. Scale stands on the steel, thicker where it is darker. Scratches and pits go in."""
    tone = np.log(colour.mean(-1) / SCALE.mean())
    scale = tone * (1 - bare)
    layers = np.clip(-blur(scale, 1.2) + blur(scale, 40), -0.5, 0.5)
    pits = np.clip(blur(scale, 3) - blur(scale, 0.6), 0, 0.6)
    crust = rust * bare * np.clip(blur(tone, 4) - blur(tone, 0.8), -0.5, 0.5)
    # The wider a flake, the thicker the scale that came off. A small one only has a faint edge, or it would look outlined.
    deep = 0.2 + 0.13 * ramp(blur(bare, 14), 0.1, 0.7)
    return 0.7 - deep * bare - 0.06 * marks + 0.14 * layers * (1 - bare) - 0.16 * pits + 0.12 * crust


def save(name, colour, form, width, quality):
    """WebP keeps brightness sharp and colour coarse, so the height has a grey picture to itself."""
    size = (width, width // 2)
    skin = Image.fromarray((screen(colour) * 255 + 0.5).astype(np.uint8))
    shape = Image.fromarray((np.clip(form, 0, 1) * 255 + 0.5).astype(np.uint8))
    for kind, image, q in (('skin', skin, quality[0]), ('form', shape, quality[1])):
        path = OUT / f'raw-{kind}{name}.webp'
        image.resize(size, Image.LANCZOS).convert('RGB').save(path, quality=q, method=6)
        print(path.name, path.stat().st_size // 1024, 'KB')


def coast(seed, slope=1.75, along=2.2):
    """Noise with detail of every size, like a coastline, closed on all sides. Its bays are longer along the bar than around it."""
    spots = np.random.default_rng(seed).standard_normal((AROUND, ALONG))
    size = np.hypot(np.fft.fftfreq(AROUND)[:, None], np.fft.rfftfreq(ALONG)[None] * along) + 1 / 260
    wave = np.fft.irfft2(np.fft.rfft2(spots) * size**-slope, spots.shape)
    return (wave / wave.std()).astype(np.float32)


def sparse(bare, least=160):
    """Leaves a third of the flakes, and no crumbs: a bar fresh from the rack has only begun to lose its scale."""
    kept = np.minimum(bare, ramp(coast(5), 0.45, 0.55))
    spots, _ = nd.label(kept > 0.5)
    size = np.bincount(spots.ravel())
    size[np.concatenate([spots[0], spots[-1], spots[:, 0], spots[:, -1]])] = least
    crumbs = nd.binary_dilation((size < least)[spots], iterations=2) & (nd.binary_dilation(size[spots] >= least, iterations=2) == 0)
    return kept * (1 - blur(crumbs.astype(np.float32), 0.8)) * ramp(blur((spots > 0).astype(np.float32), 1.5), 0.05, 0.3)


def plates():
    """Lighter and darker layers of scale with sharp borders, laid over all scans alike: they hide where one gives way to the next."""
    light, dark = (ramp(coast(seed, 1.9, 2.8), 0.7, 0.8) for seed in (11, 12))
    return 1 + 0.13 * light - 0.11 * dark * (1 - light)


def finish(whole):
    """Puts the layers together. Returns the colour of the skin and its height."""
    # At a cut the layers of two scans can sum up to a little less than nothing.
    skin, metal = whole[..., :3].clip(1e-3), whole[..., 3:6].clip(1e-3)
    bare, rust, marks = (whole[..., i].clip(0, 1) for i in (6, 7, 8))
    kept = sparse(bare)
    # Where a flake is taken back, the scale takes over the grain of the steel that was there.
    skin = skin * (1 + (bare - kept) * (0.9 * (metal.mean(-1) / BARE.mean()) ** 0.6 - 1))[..., None]
    bare = kept
    # Damp creeps under the edge of the scale. There the steel begins to rust, and the scale around it turns brown as well.
    damp = ramp(coast(21, 1.7, 1.6), -0.3, 1.2)
    edge = damp * ramp(blur(1 - bare, 7), 0.05, 0.6)
    metal = metal + (RUST * 0.9 - metal) * 0.7 * edge[..., None]
    warm = ramp(blur(bare, 45), 0.02, 0.3) * damp
    skin = milder(dried(skin) * plates()[..., None]) * (1 + warm[..., None] * np.array([0.04, -0.17, -0.3], np.float32))
    skin = skin + (BARE * 0.8 - skin) * 0.6 * marks[..., None]
    colour = clean((skin + (metal - skin) * bare[..., None]).clip(2e-3), bare)
    return colour, height(colour, bare, rust, marks)


def check(picture):
    """A broken number, or a jump where the skin closes, would show on every turn of the bar."""
    assert np.isfinite(picture).all()
    for axis in (0, 1):
        jumps = np.abs(picture - np.roll(picture, 1, axis)).mean(1 - axis)
        assert jumps[0] < 2 * jumps.mean(), f'the skin does not close: {jumps[0]:.4f} against {jumps.mean():.4f}'


def main():
    colour, form = finish(torus([[scan(*piece) for piece in row] for row in ROWS], ALONG, AROUND))
    check(colour.mean(-1))
    check(form)
    save('', colour, form, ALONG, (74, 80))
    save('-small', colour, form, ALONG // 2, (72, 78))


if __name__ == '__main__':
    main()
