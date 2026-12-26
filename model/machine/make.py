"""Builds the machine in Blender: chuck, turning tool, milling spindle, live centre and spindle housing.

    mkdir -p work
    python3 model/machine/letters.py work    # the lettering, in a font that comes with macOS
    python3 model/machine/marks.py work      # grinding marks, scratches and the skin of the enamel. Needs numpy, scipy and Pillow
    blender -b --factory-startup -P model/machine/make.py -- work [bake samples]
    npx @gltf-transform/cli meshopt work/machine.glb src/lib/files/machine/machine.glb --level medium --quantize-normal 12
    cp work/{atlas,grind,hands,letters,peel}.webp src/lib/files/machine/
    cwebp -q 88 -m 6 -resize 768 768 work/atlas.webp -o src/lib/files/machine/atlas-small.webp    # for phones

Always copy atlas.webp together with the model: every build lays it out anew. How the metal looks is in src/lib/lathe/metal.ts."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import atlas  # noqa: E402
import centre  # noqa: E402
import chuck  # noqa: E402
import crumbs  # noqa: E402
import housing  # noqa: E402
import mill  # noqa: E402
import tool  # noqa: E402
from forge import lathe, look, shift  # noqa: E402
from inscribe import inscribe  # noqa: E402
from trim import trim  # noqa: E402

"""What a face was called while it was made: the material it gets, and how rough and dark it was left, 0 to 1. None keeps the part's own."""
FINISH = {
    'slot': (None, 1), 'pocket': (None, 1), 'drilled': (None, 1), 'bite': ('jaw', 0.25), 'master': ('jaw', 0.5), 'pinion': ('jaw', 0.2), 'screw': ('dark', 0), 'nut': ('nut', 0),
    'spindle': ('bright', 0), 'point': ('bright', 0), 'case': ('bright', 0), 'quill': ('bright', 0),
    'brass': ('insert', 0)
}
MAIN = {'body': 'body', 'jaw': 'jaw', 'pinion': 'jaw', 'bolt': 'dark', 'crumb': 'chip', 'tool': 'holder', 'cutter': 'bright', 'spindle': 'bright', 'point': 'bright', 'centre': 'bright', 'housing': 'paint'}
SIZE = 1536
"""Parts that do not stand next to the chuck: how many times 2 m away they wait."""
AWAY = {'tool': 1, 'cutter': 2, 'spindle': 2, 'point': 3, 'centre': 3}


def finish(part):
    """Few materials, so few draw calls: how rough a face was left goes into the colour of its corners instead."""
    data = part.data
    names = [m.name for m in data.materials]
    kinds = {name: (FINISH.get(name, (name, 0))[0] or MAIN[part.name], FINISH.get(name, (name, 0))[1]) for name in names}
    wanted = sorted({kinds[names[p.material_index]][0] for p in data.polygons})
    paint = data.color_attributes['Color'].data
    for p in data.polygons:
        name, rough = kinds[names[p.material_index]]
        p.material_index = wanted.index(name)
        for i in p.loop_indices:
            r, _, b, a = paint[i].color
            paint[i].color = (r, rough, b, a)
    order = [p.material_index for p in data.polygons]
    data.materials.clear()
    for name in wanted:
        data.materials.append(look(name))
    data.polygons.foreach_set('material_index', order)


def assemble(parts, spots, copies):
    """Empty nodes that say where the copies go. For the bake they are filled with real ones."""
    nodes = {}
    for name, parent, matrix in spots:
        if parent not in nodes:
            nodes[parent] = bpy.data.objects.new(parent, None)
            bpy.context.scene.collection.objects.link(nodes[parent])
        node = nodes[name] = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(node)
        node.parent, node.matrix_local = nodes[parent], matrix
    bpy.context.view_layer.update()
    for name, node in nodes.items():
        kind = name.split('_')[0]
        if kind in parts:
            copy = bpy.data.objects.new('copy', parts[kind].data)
            bpy.context.scene.collection.objects.link(copy)
            copy.matrix_world = node.matrix_world
            copies.append(copy)
    return nodes


def stands(parts, nodes, open_):
    """Every part and copy with its place, the jaws `open_` mm off the bar."""
    out = [(part, shift(2000 * AWAY.get(name, 0))) for name, part in parts.items() if not any(n.startswith(name + '_') for n in nodes)]
    for name, node in nodes.items():
        kind = name.split('_')[0]
        if kind in parts:
            jaw = node if kind == 'jaw' else node.parent if node.parent.name.startswith('jaw') else None
            along = jaw.matrix_world.to_3x3() @ Vector((open_, 0, 0)) if jaw else Vector()
            out.append((parts[kind], Matrix.Translation(along) @ node.matrix_world))
    return out


def shadows(parts, nodes, copies, folder, samples):
    """Bakes every part where it stands in the machine, with its neighbours around it."""
    first = {'jaw': 'jaw_1', 'pinion': 'pinion_1', 'bolt': 'bolt_1_1', 'crumb': 'crumb_1'}
    bpy.context.view_layer.update()
    for kind, name in first.items():
        parts[kind].matrix_world = nodes[name].matrix_world
        own = min(copies, key=lambda c: (c.data != parts[kind].data, (c.matrix_world.translation - nodes[name].matrix_world.translation).length))
        copies.remove(own)
        bpy.data.objects.remove(own)
    for name, far in AWAY.items():
        parts[name].matrix_world = shift(2000 * far)
    bar = lathe('bar', [(0, -200), (30, -200), (30, 300), (0, 300)], 'bar', 96)
    atlas.bake(list(parts.values()), folder / 'atlas.webp', SIZE, samples)
    for part in parts.values():
        part.matrix_world = Matrix.Identity(4)
    for ob in [bar] + copies:
        bpy.data.objects.remove(ob)


def main(folder, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = {}
    for module in (chuck, crumbs, tool, mill, centre, housing):
        parts |= module.build()
    for part in parts.values():
        finish(part)
    copies = []
    nodes = assemble(parts, chuck.places() + crumbs.places() + housing.places(), copies)
    trim(*(stands(parts, nodes, open_) for open_ in (0, 3)))
    atlas.unwrap(list(parts.values()))
    if samples:
        shadows(parts, nodes, copies, folder, samples)
    else:
        for copy in copies:
            bpy.data.objects.remove(copy)
    labels = inscribe(folder)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'machine.blend'))
    bpy.ops.export_scene.gltf(filepath=str(folder / 'machine.glb'), export_format='GLB', export_yup=True, export_image_format='NONE', export_animations=False,
                              export_vertex_color='ACTIVE', export_tangents=False)
    count = {name: sum(p.loop_total - 2 for p in part.data.polygons) for name, part in (parts | labels).items()}
    drawn = sum(count.values()) + 2 * count['jaw'] + 2 * count['pinion'] + 16 * count['bolt'] + 3 * count['crumb']
    print('TRIANGLES', count, 'stored', sum(count.values()), 'drawn', drawn)


if __name__ == '__main__':
    words = sys.argv[sys.argv.index('--') + 1:]
    main(Path(words[0]), int(words[1]) if len(words) > 1 else 128)
