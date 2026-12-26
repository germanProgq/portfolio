"""blender -b --factory-startup -P model/traffic/make.py -- OUTFOLDER [bake] : builds the traffic light, bakes its light, writes raw.glb and baked.npz.
The three segments share one mesh. In the maps each has a quarter of its own, from the lower left: green, amber, red above green, then everything else.
The four nuts share one mesh too, and even their place in the maps."""
import os, sys
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
import build, kit

out, *wish = sys.argv[sys.argv.index('--') + 1:]


def join(things, name, look):
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    whole.name = whole.data.name = name
    whole.data.materials.clear()
    whole.data.materials.append(bpy.data.materials.get(look) or bpy.data.materials.new(look))
    cut = whole.modifiers.new('cut', 'TRIANGULATE')
    cut.keep_custom_normals = True
    bpy.ops.object.modifier_apply(modifier=cut.name)
    return whole


def uvs(thing, change=None):
    layer = thing.data.uv_layers[0].uv
    spots = np.empty(len(layer) * 2, dtype=np.float32)
    layer.foreach_get('vector', spots)
    if change:
        layer.foreach_set('vector', change(spots.reshape(-1, 2)).astype(np.float32).ravel())
    return spots.reshape(-1, 2)


def area(thing):
    spots, total = uvs(thing).tolist(), 0.0
    for face in thing.data.polygons:
        loop = [spots[i] for i in face.loop_indices]
        total += abs(sum(ax * by - bx * ay for (ax, ay), (bx, by) in zip(loop, loop[1:] + loop[:1]))) / 2
    return total


def pack(things, corner):
    """Fills a quarter of the maps with some meshes."""
    size = sum(map(area, things))
    bpy.ops.object.select_all(action='DESELECT')
    for thing in things:
        thing.select_set(True)
        thing.data.uv_layers.active_index = 0
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=0.006, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    used = sum(map(area, things))
    print('PACKED', things[0].name, round((size / used) ** 0.5, 1), 'mm wide, used', round(used, 3))
    for thing in things:
        uvs(thing, lambda spots: spots / 2 + np.array(corner))


def again(thing, k, own=False):
    """The same thing one or two segments higher."""
    copy = thing.copy()
    copy.name = thing.name.replace('0', str(k))
    if own:
        copy.data = thing.data.copy()
    copy.location.z += build.PITCH * k
    bpy.context.scene.collection.objects.link(copy)
    return copy


def spread(nut):
    """Stands the nuts on the flange."""
    for letter, (x, z, turn) in zip('abcd', build.nuts()):
        copy = nut if letter == 'a' else nut.copy()
        copy.name = f'nut-{letter}'
        copy.location, copy.rotation_euler = (x, -z, build.FLANGE), (0, 0, turn)
        if copy is not nut:
            bpy.context.scene.collection.objects.link(copy)
        yield copy


def whole(segment, rest, nuts):
    """Everything but the glass in one piece. Three of the nuts and the foot have no room in the maps and lie beside them: they only keep light away."""
    parts = [*(again(segment, k, True) for k in range(3)), *(again(part, 0, True) for part in (rest, *nuts)), *made(build.foot)]
    for part, corner in zip(parts, [(0, 0), (0.5, 0), (0, 0.5), (0, 0), (0, 0), *[(2, 0)] * 4], strict=True):
        uvs(part, lambda spots: spots + np.array(corner))
    return join(parts, 'whole', 'whole')


def made(model):
    kit.made.clear()
    model()
    return [*kit.made]


parts = made(build.segment)
glass = [t for t in parts if t.name == 'lens']
segment = join([t for t in parts if t not in glass], 'segment0', 'coat')
lens = join(glass, 'lens0', 'lens')
lens.data.color_attributes.remove(lens.data.color_attributes[0])
lens.data.uv_layers.remove(lens.data.uv_layers['Grain'])
rest = join(made(build.rest), 'rest', 'coat')
nut = join(made(build.nut), 'nut-a', 'coat')
pack([segment], (0, 0))
pack([rest, nut], (0.5, 0.5))

segments = [segment, again(segment, 1), again(segment, 2)]
lenses = [lens, again(lens, 1), again(lens, 2)]
nuts = [*spread(nut)]
everything = [*segments, rest, *nuts, *lenses]
bpy.context.view_layer.update()
print('TRIANGLES', sum(len(t.data.polygons) for t in everything), {t.name: len(t.data.polygons) for t in (segment, rest, nut, lens)})
spots = [t.matrix_world @ v.co for t in everything for v in t.data.vertices]
print('REACH', round(max((c.x ** 2 + c.y ** 2) ** 0.5 for c in spots), 2), 'HEIGHT', round(min(c.z for c in spots), 2), round(max(c.z for c in spots), 2))

if 'bake' in wish:
    import bake
    target = whole(segment, rest, nuts)
    for thing in everything:
        thing.hide_render = thing not in lenses
    bake.everything(target, lenses, out)
    bpy.data.objects.remove(target)

bpy.ops.object.select_all(action='DESELECT')
for thing in everything:
    thing.hide_render = False
    thing.data.materials[0].use_backface_culling = True
    thing.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'raw.glb'), export_format='GLB', export_yup=True, export_image_format='NONE', export_animations=False,
                          use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'traffic.blend'))
