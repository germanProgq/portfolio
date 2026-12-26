"""What the figure is painted with. Places are those of the sculpture at rest, before the pose."""
import numpy as np
from pieces import COLOURS


def linear(code):
    c = np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


INKS = np.stack([linear(c) for c in ('#f3ecf0', '#4b3654', '#c298ef', '#9f72d8', '#b384ea', '#ffcdc0', '#f6a4b8', '#f8e2bd', '#4b3860', '#f3f0eb')])
ROUGH = np.array([.46, .36, .40, .44, .40, .47, .42, .36, .6, .12])
WHITE, PLUM, HAIR, DEEP, GRAPE, SKIN, PINK, HORN, INSIDE, MILK = range(len(COLOURS))
ease = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def airbrush(name, P, thick, ao):
    """the soft second colours a painter sprays on: tips of the hair, fingertips, horns, inside of the ears"""
    tips = np.maximum(ease(P[:, 1], 1.02, .74) * .75, ease(thick, .085, .03) * .8)
    more = {HAIR: ('#a474e6', tips * .85), SKIN: ('#f8b3a6', ease(thick, .062, .034) * .55 if name[:4] == 'hand' else np.zeros(len(P))),
            HORN: ('#e9c48f', ease(P[:, 1], 1.60, 1.40) * .8), PINK: ('#e78aa5', ease(ao, .75, .25) * .7)}

    def look(which):
        c = INKS[which].copy()
        for k, (second, amount) in more.items():
            m = which == k
            c[m] += (linear(second) - c[m]) * amount[m, None]
        return c
    return look


SEAMS = {'hood': -.015, 'body': .02, 'sleeveL': .032, 'sleeveR': .032, 'handL': .05, 'handR': .05, 'legL': .03, 'legR': .03}


def seam(name, P, N, texel, high=.00035, wide=.0011):
    """a thin raised line where the front and the back half of the mould met"""
    if name not in SEAMS:
        return np.zeros_like(P)
    side = np.array([0, 0, 1.]) - N * N[:, 2:]
    long = np.linalg.norm(side, axis=1) + 1e-6
    away = (P[:, 2] - SEAMS[name]) / long
    w = np.maximum(wide, texel)
    tilt = high * away / w ** 2 * np.exp(-.5 * (away / w) ** 2) * (long > .35)
    return side / long[:, None] * tilt[:, None]
