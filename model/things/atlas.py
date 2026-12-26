"""Lays all islands of a model into one square picture and writes everything down for Blender and for press.mjs."""
import json, os
import numpy as np
from kit import join


def skyline(sizes, side):
    """Bottom-left packing. Gives the places, or None if something does not fit."""
    line, at = [(0, 0, side)], [None] * len(sizes)
    for k in sorted(range(len(sizes)), key=lambda k: (-sizes[k][1], -sizes[k][0])):
        w, h = sizes[k]; best = None
        for j, (x, _, _) in enumerate(line):
            if x + w > side: break
            y, left, m = 0, w, j
            while left > 0: y = max(y, line[m][1]); left -= line[m][2]; m += 1
            if y + h <= side and (best is None or (y + h, x) < best[0]): best = ((y + h, x), x, y)
        if best is None: return None
        _, x, y = best; at[k] = (x, y); fresh = []
        for (a, b, c) in line:
            if a + c <= x or a >= x + w: fresh.append((a, b, c)); continue
            if a < x: fresh.append((a, b, x - a))
            if a + c > x + w: fresh.append((x + w, b, a + c - x - w))
        fresh = sorted(fresh + [(x, y + h, w)]); line = []
        for s in fresh:
            if line and line[-1][1] == s[1]: line[-1] = (line[-1][0], s[1], line[-1][2] + s[2])
            else: line.append(s)
    return at


def spread(piece, side=1024, gap=3):
    """Finds the largest scale at which all islands fit. Gives coordinates from 0 to 1 and pixels per millimetre."""
    count = len(piece.dens); dens = np.array(piece.dens)[:, None]
    low = np.full((count, 2), np.inf); high = -low
    np.minimum.at(low, piece.i, piece.uv); np.maximum.at(high, piece.i, piece.uv)
    size = (high - low) * dens; tall = size[:, 1] > size[:, 0]; size[tall] = size[tall][:, ::-1]
    few, many, found = 0.2, 60.0, None
    for _ in range(18):
        middle = (few + many) / 2
        at = skyline([tuple(s) for s in np.ceil(size * middle).astype(int) + 1 + gap], side)
        if at is None: many = middle
        else: few, found = middle, (middle, np.array(at))
    scale, at = found
    flat = (piece.uv - low[piece.i]) * dens[piece.i]
    flat = np.where(tall[piece.i][:, None], flat[:, ::-1], flat)
    return (at[piece.i] + gap / 2 + 0.5 + flat * scale) / side, scale


def centred(piece):
    """Marks are counted from the middle of an island where its own numbers would run too high."""
    count = len(piece.dens); low = np.full((count, 2), np.inf); high = -low
    np.minimum.at(low, piece.i, piece.g); np.maximum.at(high, piece.i, piece.g)
    far = np.maximum(np.abs(low), np.abs(high)).max(axis=1) > 124
    return piece.g - np.where(far[:, None], (low + high) / 2, 0)[piece.i]


def save(name, model, folder, side=1024, turn=0):
    """`model`: {node: {material: [pieces]}}. `turn`: degrees by which the finished thing is turned: straight things pack smaller."""
    spots = [(node, mat, join(pieces)) for node, mats in model.items() for mat, pieces in mats.items()]
    whole = join([piece for _, _, piece in spots]); uv, scale = spread(whole, side)
    os.makedirs(folder, exist_ok=True); note, v, t = [], 0, 0
    for node, mat, piece in spots:
        note.append(dict(node=node, mat=mat, turn=turn, verts=[v, len(piece.p)], tris=[t, len(piece.f)])); v += len(piece.p); t += len(piece.f)
    for tag, data, kind in (('p', whole.p, 'f4'), ('n', whole.n, 'f4'), ('uv', uv, 'f4'), ('g', centred(whole), 'f4'), ('c', whole.c, 'f4')): data.astype(kind).tofile(f'{folder}/{name}.{tag}')
    whole.l.astype('u2').tofile(f'{folder}/{name}.l')
    np.concatenate([piece.f for _, _, piece in spots]).astype('u4').tofile(f'{folder}/{name}.f')
    json.dump(note, open(f'{folder}/{name}.json', 'w'))
    reach = np.linalg.norm(whole.p[:, [0, 2]], axis=1).max()
    print(f'{name}: {len(whole.f)} triangles, {len(whole.p)} corners, {len(whole.dens)} islands, {scale:.1f} px/mm, reach {reach:.2f}, y {whole.p[:, 1].min():.2f} to {whole.p[:, 1].max():.2f}')
    for spot in note: print('  ', spot['node'], spot['mat'], spot['tris'][1])
    assert reach <= 29.5 and len(whole.f) <= 30000 and np.isfinite(whole.p).all() and np.isfinite(whole.n).all(), 'breaks the contract'
