"""The turned feet from parts.ts, for the bake: they are not baked themselves, but they shade and mirror. Run: python -I feet.py WORKFOLDER"""
import json, os, re, sys

# How the page's camera stands to each piece (degrees), how far its lid is up, how much paler than on the page its metal is
# while light goes back and forth in it, and whether it turns by itself: then it can only keep its corners dark.
PIECES = {'auctions': dict(color=(0.93, 0.44, 0.3), pitch=-6, lift=5.4, pale=0.35), 'residents': dict(color=(0.9, 0.71, 0.36), pitch=7, pale=0.35), 'promdesign': dict(color=(0.17, 0.25, 0.47), pitch=-6, turns=True)}
# `...curve([s, r], [s, r], bulge, steps)` or one point `[s, r]`
STEP = re.compile(r'\.\.\.curve\(\[(.+?)\], \[(.+?)\], ([-\d.]+)(?:, (\d+))?\)|\[([\d.]+, [\d.]+)\]')


def curve(a, b, bulge, steps):
    """The same as in parts.ts."""
    return [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + bulge * 4 * t * (1 - t)) for t in (i / steps for i in range(steps + 1))]


def foot(text, name):
    """Outline as (radius, height above the bottom of the piece), from the axis outwards and down."""
    part = text[text.index(f"part('{name}'"):]; part = part[part.index('...foot('):part.index('\n\t])')]; pair = lambda two: tuple(float(x) for x in two.split(','))
    points = [p for a, b, bulge, steps, one in STEP.findall(part) for p in ([pair(one)] if one else curve(pair(a), pair(b), float(bulge), int(steps or 18)))]
    long = points[-1][0]
    return [[0, round(long - points[0][0], 3)]] + [[round(r, 3), round(long - s, 3)] for s, r in points]


if __name__ == '__main__':
    text = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/lib/lathe/parts.ts')).read()
    json.dump({name: dict(look, points=foot(text, name)) for name, look in PIECES.items()}, open(f'{sys.argv[1]}/foot.json', 'w'))
