"""pose.py FOLDER : the dense pieces, posed, one npz each. She tilts her head and waves with her left hand."""
import sys
from pathlib import Path
import numpy as np
from pieces import SCULPTED, apply, turn
from touch import touched

EARS = (0, 1.17, .02)  # the head turns around the middle of the ears: so they stay over the axis, and she can be as big as the bar allows
SHOULDER = (.115, .765, .03)
WRIST = (.385, .577, .040)
RIGHT = np.array([-1, 1, 1])  # the right arm is the left one in a mirror


def around(pivot, rotation):
    """4x4: turn around a point"""
    m = np.eye(4)
    m[:3, :3] = rotation
    m[:3, 3] = pivot - rotation @ pivot
    return m


def arm(up, front, hand, mirror=1):
    """the shoulder raises and swings forward, the wrist only raises"""
    side = np.where(mirror > 0, 1, RIGHT)
    sleeve = around(np.array(SHOULDER) * side, turn('y', -front * mirror) @ turn('z', up * mirror))
    return sleeve, sleeve @ around(np.array(WRIST) * side, turn('z', hand * mirror))


HEAD = around(np.array(EARS), turn('z', 5) @ turn('x', -9))
POSE = dict(zip(('sleeveL', 'handL'), arm(48, 22, 26))) | dict(zip(('sleeveR', 'handR'), arm(-4, 0, 0, -1))) | {n: HEAD for n in ('hood', 'hair', 'face')}

if __name__ == '__main__':
    folder = Path(sys.argv[1])
    for n in SCULPTED:
        d, m = touched(n), POSE.get(n, np.eye(4))
        np.savez(folder / f'{n}.npz', P=apply(m, d['P']), F=d['F'], U=d['U'], M=m)
