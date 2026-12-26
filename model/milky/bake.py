"""bake.py FOLDER : the textures of the figure, flat paint without light in it.
tex/color.png, tex/normal.png (glTF way up), tex/ways.png: how rough, how open to the room, how thin.
Openness is kept as its root and in green, or the small numbers in the dark folds would drown in the noise of the packing."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom

from pieces import NAMES, normals, smooth
from paint import INKS, ROUGH, airbrush, seam

SIZE = 2048
GAIN = 2.0  # the normals are stored stronger than they are, to lose less in eight bits
PAINT = dict(high=.0005, wide=.0014)  # thickness of the paint and width of its edge


def slope(corner, value):
    """gradient of values given at the corners of triangles"""
    a, b = corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]
    aa, ab, bb = ((i * j).sum(1) for i, j in ((a, a), (a, b), (b, b)))
    u, v = value[:, 1] - value[:, 0], value[:, 2] - value[:, 0]
    d = aa * bb - ab * ab + 1e-30
    return ((bb * u - ab * v) / d)[:, None] * a + ((aa * v - ab * u) / d)[:, None] * b


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-20)


def piece(folder, n):
    d, light, t = np.load(folder / f'{n}.npz'), np.load(folder / f'light/{n}.npz'), np.load(folder / f'texels/{n}.npz')
    F = d['F'][t['hit']]
    at = lambda v: np.einsum('ij,ij...->i...', t['k'], v[F])
    even = lambda v, rounds: smooth(d['F'], v.astype(float), rounds, d['P'])
    fields = even(d['U'], 40)[F]  # so that no border shows the steps of the dense mesh
    now = np.einsum('ij,ijk->ik', t['k'], fields)
    order = np.argsort(-now, axis=1)
    first, second = order[:, 0], order[:, 1]
    row = np.arange(len(F))
    lead = fields[row, :, first] - fields[row, :, second]
    across = slope(d['P'][F], lead)
    steep = np.linalg.norm(across, axis=1) + 1e-9
    away = (now[row, first] - now[row, second]) / steep  # how far it is to the border of this colour
    share = np.clip(.5 + away / t['size'], .5, 1)[:, None]

    back = np.linalg.inv(d['M'])
    P = at(d['P'])
    home = P @ back[:3, :3].T + back[:3, 3]
    N = unit(at(normals(n, d['F'], light['N'])))
    ao = np.clip(at(even(light['ao'], 16)), 0, 1)
    thick = at(even(light['thick'], 10))
    look = airbrush(n, home, thick, ao)
    colour = look(first) * share + look(second) * (1 - share)
    rough = ROUGH[first] * share[:, 0] + ROUGH[second] * (1 - share[:, 0])

    # the edge of the paint, higher on the painted side, then the line where the halves of the mould met
    wide = np.maximum(PAINT['wide'], t['size'] * 1.1)
    painted = np.isin(first, [1, 6]) ^ np.isin(second, [1, 6])
    fall = np.where(np.isin(first, [1, 6]), -1, 1) * PAINT['high'] / (wide * 1.77) * np.exp(-(away / wide) ** 2) * painted
    N = unit(N + (across / steep[:, None]) * fall[:, None])
    N = unit(N + seam(n, home, unit(N @ back[:3, :3].T), t['size']) @ d['M'][:3, :3].T)

    frame = np.stack([t['T'], t['B'], t['m']], 2).astype(float)
    flat = np.linalg.solve(frame, N[:, :, None])[:, :, 0]
    flat = flat / np.maximum(flat[:, 2:], .2)
    thin = np.clip((.1 - thick) / .075, 0, 1)
    return t['at'], colour, flat[:, :2], np.stack([rough, np.sqrt(ao), thin], 1)


def spread(image, taken):
    """fills the holes from ever coarser pictures of what is there: soft, so the file stays small and its noise low"""
    if taken.all() or len(image) == 1:
        return image
    pool = lambda a: a.reshape(len(a) // 2, 2, len(a) // 2, 2, -1).sum((1, 3))
    count = pool(taken.astype(float))
    small = spread(pool(image * taken[..., None]) / np.maximum(count, 1), count[..., 0] > 0)
    big = np.stack([zoom(small[..., k], 2, order=1, mode='nearest', grid_mode=True) for k in range(image.shape[2])], 2)
    return np.where(taken[..., None], image, big)


def fill(image, taken, near):
    """every empty texel beside a painted one takes its colour, so nothing bleeds in from outside, and the rest is filled softly"""
    far, (y, x) = distance_transform_edt(~taken, return_indices=True)
    return spread(image[y, x], far <= near)


def soften(image, taken, width=.7):
    """takes the steps of the texels out of steep places, without mixing in what lies beside"""
    blur = lambda a: gaussian_filter(a, width, mode='nearest')
    share = np.maximum(blur(taken.astype(float)), 1e-6)
    return np.stack([blur(image[..., k] * taken) / share for k in range(image.shape[2])], 2)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def save(path, a, half=False):
    im = Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8))
    (im.resize((SIZE // 2, SIZE // 2), Image.BOX) if half else im).save(path)


def main():
    folder = Path(sys.argv[1])
    (folder / 'tex').mkdir(exist_ok=True)
    colour, flat, ways = np.zeros((SIZE * SIZE, 3)), np.zeros((SIZE * SIZE, 2)), np.zeros((SIZE * SIZE, 3))
    taken = np.zeros(SIZE * SIZE, bool)
    for n in NAMES:
        at, c, f, w = piece(folder, n)
        colour[at], flat[at], ways[at], taken[at] = c, f, w, True
        print(n, 'normal off by', np.degrees(np.arctan(np.percentile(np.linalg.norm(f, axis=1), [50, 95, 99.5]))).round(1), flush=True)
    taken = taken.reshape(SIZE, SIZE)
    colour, flat, ways = (a.reshape(SIZE, SIZE, -1) for a in (colour, flat, ways))
    colour, flat, ways = (fill(a, taken, near) for a, near in ((colour, 4), (soften(flat, taken), 2), (ways, 2)))
    save(folder / 'tex/color.png', srgb(colour))
    n = unit(np.concatenate([flat * [GAIN, -GAIN], np.ones((SIZE, SIZE, 1))], 2))
    save(folder / 'tex/normal.png', n * .5 + .5)
    save(folder / 'tex/ways.png', ways, half=True)


main()
