"""Turns the raw bake into the pictures that lie next to the GLB. Run: python -I develop.py WORKFOLDER name"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import median_filter, gaussian_filter

folder, name = sys.argv[1:]; d = np.load(f'{folder}/{name}-bake.npz')


def calm(x, soft):
    """Takes the grain off, but not across the borders between islands: there the pictures jump and the median keeps them."""
    return np.stack([gaussian_filter(median_filter(x[..., k], 3), soft) for k in range(x.shape[2])], 2)


seen = np.clip(calm(d['seen'].astype('f4')[..., :1], 0.6)[..., 0], 0, 1)
Image.fromarray((seen * 255 + 0.5).astype('u1')).save(f'{folder}/{name}-open.png')
if 'near' in d.files:
    near = calm(d['near'].astype('f4'), 0.7); top = np.maximum(near.max(axis=2, keepdims=True), 1e-6); near = near * np.where(top > 0.4, 0.4 + 0.9 * (1 - np.exp((0.4 - top) / 0.9)), top) / top  # hot spots grow paler slowly, but keep their colour
    near = np.clip(near / 2, 0, 1)
    near = np.where(near <= 0.0031308, near * 12.92, 1.055 * np.maximum(near, 1e-9) ** (1 / 2.4) - 0.055)
    Image.fromarray((near * 255 + 0.5).astype('u1')).save(f'{folder}/{name}-near.png')
if 'glow' in d.files:
    glow = np.clip(calm(d['glow'].astype('f4')[..., :1], 0.6)[..., 0], 0, 1) ** 0.5  # as a square root: most of it is faint
    Image.fromarray((glow * 255 + 0.5).astype('u1')).save(f'{folder}/{name}-glow.png')
print(name, 'open', seen.mean().round(3))
