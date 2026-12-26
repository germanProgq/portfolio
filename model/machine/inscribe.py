"""Lays the labels of letters.webp on the finished parts, a hair above the metal."""
import json
import math
from pathlib import Path

import bmesh
import bpy
from chuck import FIRST, JAW_SCREWS, RIM
from forge import TAU, join, look, shift, spin
from mathutils import Matrix

LIFT = 0.03


class Labels:
    def __init__(self, folder):
        book = json.loads((Path(folder) / 'letters.json').read_text())
        self.sheet, self.spots, self.sizes = book['size'], book['spots'], book['mm']

    def patch(self, label, place, ink='ink', across=1):
        """`place` turns millimetres on the label (from its middle, right and up) into a point on the part."""
        (x, y, w, h), (wide, tall), (sheet_w, sheet_h) = self.spots[label], self.sizes[label], self.sheet
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('atlas')
        paint = bm.loops.layers.color.new('Color')
        grid = [[bm.verts.new(place(wide * (i / across - 0.5), tall * (j - 0.5))) for j in (0, 1)] for i in range(across + 1)]
        for i in range(across):
            face = bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][1], grid[i][1]))
            for loop, (a, b) in zip(face.loops, ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1))):
                loop[uv].uv = ((x + w * a / across) / sheet_w, 1 - (y + h * (1 - b)) / sheet_h)
                loop[paint] = (0, 0, 0, 1)
        data = bpy.data.meshes.new(label)
        bm.to_mesh(data)
        bm.free()
        for polygon in data.polygons:
            polygon.use_smooth = True
        data.materials.append(look(ink))
        ob = bpy.data.objects.new(label, data)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def flat(self, label, matrix, ink='ink'):
        return self.patch(label, lambda x, y: matrix @ Matrix.Translation((x, y, LIFT)).to_translation(), ink)

    def arc(self, label, radius, angle, ink='ink'):
        """On the face of the chuck, letters standing outwards."""
        return self.patch(label, lambda x, y: ((radius + y) * math.cos(angle - x / radius), (radius + y) * math.sin(angle - x / radius), LIFT), ink, 12)

    def band(self, label, radius, angle, z, ink='ink', along=False):
        """Around a cylinder, letters standing towards +Z. `along`: the label runs along the axis instead."""
        def place(x, y):
            a, high = (angle - y / radius, z + x) if along else (angle + x / radius, z + y)
            return ((radius + LIFT) * math.cos(a), (radius + LIFT) * math.sin(a), high)
        # As fine as the cylinder underneath, or the metal comes through the letters.
        return self.patch(label, place, ink, 1 if along else math.ceil(self.sizes[label][0] / radius / 0.05))


def inscribe(folder):
    labels = Labels(folder)
    third = TAU / 3
    middle = FIRST + math.radians(79)
    body = [
        labels.arc('maker', 68.4, middle), labels.arc('type', 68.6, middle + third),
        labels.arc('speed', 68.4, middle + 2 * third), labels.arc('number', 44, middle + 2 * third),
        labels.band('maker-rim', RIM, FIRST + 0.56, -20), labels.band('type-rim', RIM, FIRST + third + 0.56, -20),
        labels.band('arrow', RIM, FIRST + math.radians(60), -22.4)
    ]
    body += [labels.arc(name, 68.4, FIRST + k * third + 0.25) for k, name in enumerate(('one', 'two', 'three'))]
    out = {'ink_body': body}
    for k, name in enumerate(('one', 'two', 'three')):
        # On the lowest step, readable for the person who stands in front of the machine, and on the side of the jaw.
        side = Matrix.Translation((66.5, 11.5, 9.7)) @ spin(math.pi) @ spin(math.pi / 2, 'X')
        out[f'ink_jaw_{k + 1}'] = [labels.flat(name, side, 'stamp')]
    viewer = spin(math.pi / 2, 'X')
    out['ink_tool'] = [labels.flat('holder', shift(4.0, -4.4, 62.6) @ viewer @ Matrix.Scale(0.8, 4), 'laser'), labels.flat('post', shift(4, -13, 95.5) @ viewer, 'laser')]
    out['ink_cutter'] = [labels.flat('nut', spin(k * math.pi) @ shift(10.7, 0, 58) @ spin(math.pi / 2, 'Y') @ spin(math.pi / 2), 'laser') for k in (0, 1)]
    out['ink_spindle'] = [labels.band('spindle', 21, -math.pi / 2, 126)]
    out['ink_centre'] = [labels.band('centre', 28, math.pi, 60.5), labels.band('ruler', 32, math.pi, 152, along=True)]
    return {name: join(name, parts) for name, parts in out.items()}
