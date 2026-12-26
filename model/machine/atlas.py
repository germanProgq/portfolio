"""One picture for the whole machine: how open a spot is, how much it has been rubbed, how much oil and dust lies there."""
import math

import bpy
import numpy as np

"""Pixels per millimetre that a part deserves, by how close the camera comes. Only the proportions matter."""
SHARPNESS = {
    'body': 5, 'jaw': 9, 'pinion': 7, 'bolt': 7, 'crumb': 3, 'tool': 5, 'cutter': 5, 'spindle': 2, 'point': 5, 'centre': 2.4, 'housing': 0.8
}
"""What stands in front of this plane is close to the chuck: so many times finer than the casting behind it."""
NEAR, FINER = -104.3, 4


"""A strip along the lower edge of the sheet. Its left half stands for everything that lies in a crack: closed, not rubbed, dirty.
Its right half stands for the far end of the headstock, which is open, plain and never in focus."""
STRIP, CRACK, PLAIN = 0.008, (0.05, 0.0, 0.65), (0.95, 0.0, 0.1)
"""For faces so small that they do not meet the middle of any pixel. Left black they would be holes."""
SPLINTER = (0.7, 0.0, 0.2)
FAR = -330.0


def edit(parts, *steps):
    """Runs the steps on the faces that get a place of their own."""
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
        part.data.polygons.foreach_set('select', ~(cracks(part.data) | far(part.data)))
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    for step in steps:
        step()
    bpy.ops.object.mode_set(mode='OBJECT')


def corner_uv(data):
    uv = np.empty(len(data.loops) * 2)
    data.uv_layers[0].data.foreach_get('uv', uv)
    return uv.reshape(-1, 3, 2)


def unwrap(parts):
    """Lays all parts out flat on one sheet, each at its own scale."""
    for part in parts:
        while part.data.uv_layers:
            part.data.uv_layers.remove(part.data.uv_layers[0])
        part.data.uv_layers.new(name='atlas')
        edit([part], lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, scale_to_bounds=False))
        rescale(part, SHARPNESS[part.name])
        uv, (place, known) = corner_uv(part.data), strips(part.data)
        uv[known] = place[known] * SHARPNESS[part.name] / 1024
        part.data.uv_layers[0].data.foreach_set('uv', uv.reshape(-1))
    edit(parts, lambda: bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.003, shape_method='CONCAVE'))
    for part in parts:
        uv = corner_uv(part.data)
        uv[..., 1] = STRIP + uv[..., 1] * (1 - STRIP)
        uv[cracks(part.data)], uv[far(part.data)] = (0.25, STRIP / 4), (0.75, STRIP / 4)
        part.data.uv_layers[0].data.foreach_set('uv', uv.reshape(-1))


def strips(data):
    """The places of the faces that know their own, in millimetres, and which ones those are."""
    place = np.zeros(len(data.loops) * 3)
    if 'strip' in data.attributes:
        data.attributes['strip'].data.foreach_get('vector', place)
    place = place.reshape(-1, 3, 3)
    return place[..., :2], place[..., 2].min(1) > 0


def cracks(data):
    return np.array([mark.value for mark in data.attributes['crack'].data]) & ~strips(data)[1]


def heights(data):
    middles = np.empty(len(data.polygons) * 3)
    data.polygons.foreach_get('center', middles)
    return middles[2::3]


def far(data):
    return heights(data) < FAR


def rescale(part, wanted):
    """The unwrapping leaves the scale to chance: brings it to `wanted` pixels per millimetre."""
    data = part.data
    uv, shown = corner_uv(data), ~(cracks(data) | far(data))
    uv[heights(data) > NEAR] *= FINER
    area = np.empty(len(data.polygons))
    data.polygons.foreach_get('area', area)
    one, two = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    flat = np.abs(one[:, 0] * two[:, 1] - one[:, 1] * two[:, 0])[shown].sum() / 2
    data.uv_layers[0].data.foreach_set('uv', (uv * wanted / 1024 / math.sqrt(flat / area[shown].sum())).reshape(-1))


def grain(tree, scale, detail, at):
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = scale, detail
    tree.links.new(at, noise.inputs['Vector'])
    return noise.outputs['Fac']


def sums(tree, how, a, b, clamp=False):
    node = tree.nodes.new('ShaderNodeMath')
    node.operation, node.use_clamp = how, clamp
    for i, value in enumerate((a, b)):
        if isinstance(value, (int, float)):
            node.inputs[i].default_value = value
        else:
            tree.links.new(value, node.inputs[i])
    return node.outputs[0]


def ramp(tree, value, low, high):
    node = tree.nodes.new('ShaderNodeMapRange')
    node.interpolation_type = 'SMOOTHSTEP'
    tree.links.new(value, node.inputs['Value'])
    node.inputs['From Min'].default_value, node.inputs['From Max'].default_value = low, high
    return node.outputs['Result']


def corners(tree, reach, samples=16, inside=False):
    node = tree.nodes.new('ShaderNodeAmbientOcclusion')
    node.samples, node.inside = samples, inside
    node.inputs['Distance'].default_value = reach
    return node.outputs['AO']


def flung(tree, where):
    """Oil that the spin has drawn outwards over the face of the chuck: thin streaks along the radius, broken by a wiping hand."""
    apart = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(where, apart.inputs[0])
    x, y, z = apart.outputs
    along = tree.nodes.new('ShaderNodeCombineXYZ')
    tree.links.new(sums(tree, 'MULTIPLY', sums(tree, 'ARCTAN2', y, x), 17), along.inputs[0])
    tree.links.new(sums(tree, 'MULTIPLY', sums(tree, 'SQRT', sums(tree, 'ADD', sums(tree, 'MULTIPLY', x, x), sums(tree, 'MULTIPLY', y, y)), 0), 0.035), along.inputs[1])
    streaks = ramp(tree, grain(tree, 1.0, 3, along.outputs[0]), 0.52, 0.7)
    front = sums(tree, 'GREATER_THAN', z, -0.6)
    return sums(tree, 'MULTIPLY', sums(tree, 'MULTIPLY', streaks, ramp(tree, grain(tree, 0.05, 2, where), 0.4, 0.62)), front)


def bakery():
    """A material that shines with what has to go into the picture."""
    material = bpy.data.materials.new('bakery')
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    where = tree.nodes.new('ShaderNodeTexCoord').outputs['Object']
    # Shadows: wide ones between the parts, tight ones in the corners.
    wide, tight = corners(tree, 34), corners(tree, 5)
    shade = sums(tree, 'MULTIPLY', wide, sums(tree, 'POWER', tight, 0.6))
    # Rubbed: near outer edges, the wider the more the noise allows.
    edge = sums(tree, 'SUBTRACT', 1.0, corners(tree, 1.6, inside=True))
    patchy = grain(tree, 0.16, 5, where)
    rubbed = sums(tree, 'MULTIPLY', ramp(tree, edge, 0.06, 0.42), ramp(tree, patchy, 0.32, 0.66))
    # Grime gathers where fingers and rags do not reach.
    deep = sums(tree, 'SUBTRACT', 1.0, corners(tree, 9))
    grime = ramp(tree, sums(tree, 'ADD', deep, sums(tree, 'MULTIPLY', sums(tree, 'SUBTRACT', grain(tree, 0.3, 6, where), 0.5), 0.9)), 0.3, 0.86)
    grime = sums(tree, 'MAXIMUM', grime, sums(tree, 'MULTIPLY', flung(tree, where), 0.42))
    mix = tree.nodes.new('ShaderNodeCombineColor')
    for i, value in enumerate((shade, rubbed, grime)):
        tree.links.new(value, mix.inputs[i])
    shine = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(mix.outputs[0], shine.inputs['Color'])
    tree.links.new(shine.outputs[0], tree.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return material


def bake(parts, path, size, samples):
    """`parts` go into the picture. Everything else in the scene only throws shadows on them."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = samples, False
    metal = bpy.context.preferences.addons['cycles'].preferences
    metal.compute_device_type = 'METAL'
    metal.get_devices()
    for device in metal.devices:
        device.use = True
    scene.cycles.device = 'GPU'
    sheet = bpy.data.images.new('atlas', size, size, float_buffer=True, is_data=True)
    sheet.pixels.foreach_set(np.full(size * size * 4, -1, dtype=np.float32))
    paint = bakery()
    target = paint.node_tree.nodes.new('ShaderNodeTexImage')
    target.image = sheet
    paint.node_tree.nodes.active = target
    for part in parts:
        kept = [m for m in part.data.materials]
        for i in range(len(kept)):
            part.data.materials[i] = paint
        bpy.ops.object.select_all(action='DESELECT')
        part.select_set(True)
        bpy.context.view_layer.objects.active = part
        bpy.ops.object.bake(type='EMIT', margin=6, margin_type='EXTEND', use_clear=False)
        for i, m in enumerate(kept):
            part.data.materials[i] = m
    pixels = np.empty(size * size * 4, dtype=np.float32)
    sheet.pixels.foreach_get(pixels)
    picture, low = pixels.reshape(size, size, 4), round(size * STRIP / 2)
    picture[picture[..., 0] < 0, :3] = SPLINTER
    picture[:low, :size // 2, :3], picture[:low, size // 2:, :3], picture[..., 3] = CRACK, PLAIN, 1
    sheet.pixels.foreach_set(pixels)
    sheet.filepath_raw, sheet.file_format = str(path), 'WEBP'
    sheet.save(quality=90)
