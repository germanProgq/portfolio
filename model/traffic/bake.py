"""Bakes what the shader needs to know about every spot: how open it is, how close to an edge, where dust settles, and what each lamp throws on it."""
import math, os
import bpy
import numpy as np

SIZE, LIGHT = 1024, 512
CAMERA = (-13, 6)  # degrees to the left and above: where the page looks from


def ready():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.world = bpy.data.worlds.new('dark')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    cycles = bpy.context.preferences.addons['cycles'].preferences
    try:
        cycles.compute_device_type = 'METAL'
        cycles.get_devices()
        for device in cycles.devices:
            device.use = device.type == 'METAL'
        scene.cycles.device = 'GPU'
    except TypeError:
        scene.cycles.device = 'CPU'
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True


def nodes(thing):
    material = thing.data.materials[0]
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    return tree, tree.nodes.new('ShaderNodeOutputMaterial')


def bake(thing, size, kind, samples, build, **options):
    """Bakes one float picture. `build` makes the material and gives back its shader."""
    tree, end = nodes(thing)
    tree.links.new(build(tree), end.inputs['Surface'])
    picture = bpy.data.images.new('target', size, size, float_buffer=True, is_data=True)
    spot = tree.nodes.new('ShaderNodeTexImage')
    spot.image = picture
    tree.nodes.active = spot
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.select_all(action='DESELECT')
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.bake(type=kind, uv_layer='UVMap', **options)
    pixels = np.empty(size * size * 4, dtype=np.float32)
    picture.pixels.foreach_get(pixels)
    bpy.data.images.remove(picture)
    print('BAKE', kind, size, flush=True)
    return pixels.reshape(size, size, 4)[..., :3].copy()


def glow(tree, value):
    light = tree.nodes.new('ShaderNodeEmission')
    tree.links.new(value, light.inputs['Color'])
    return light.outputs[0]


def normals(tree):
    return glow(tree, tree.nodes.new('ShaderNodeNewGeometry').outputs['Normal'])


def spots(tree):
    return glow(tree, tree.nodes.new('ShaderNodeNewGeometry').outputs['Position'])


def bent(tree):
    """How far the surface turns within a third of a millimetre: 0 on a plane, more towards an edge."""
    soft = tree.nodes.new('ShaderNodeBevel')
    soft.samples = 12
    soft.inputs['Radius'].default_value = 0.42
    dot = tree.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    tree.links.new(soft.outputs[0], dot.inputs[0])
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['True Normal'], dot.inputs[1])
    return glow(tree, dot.outputs['Value'])


def near(distance):
    def shader(tree):
        ao = tree.nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples, ao.inputs['Distance'].default_value = 16, distance
        return glow(tree, ao.outputs['AO'])
    return shader


def painted(tree):
    """The coat as it is, for light that bounces between hood, door and board."""
    look = tree.nodes.new('ShaderNodeVertexColor')
    look.layer_name = 'Color'
    parts = tree.nodes.new('ShaderNodeSeparateColor')
    body = tree.nodes.new('ShaderNodeBsdfPrincipled')
    grey = tree.nodes.new('ShaderNodeCombineColor')
    link = tree.links.new
    link(look.outputs['Color'], parts.inputs[0])
    for i in range(3):
        link(parts.outputs[0], grey.inputs[i])
    link(grey.outputs[0], body.inputs['Base Color'])
    link(parts.outputs[1], body.inputs['Roughness'])
    link(parts.outputs[2], body.inputs['Metallic'])
    return body.outputs[0]


def look_from_page():
    left, above = (math.radians(a) for a in CAMERA)
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    bpy.context.scene.collection.objects.link(eye)
    x, y, z = -math.sin(left) * math.cos(above), math.sin(above), math.cos(left) * math.cos(above)
    eye.location = (x * 550, -z * 550, 58 + y * 550)
    eye.rotation_euler = (math.pi / 2 - above, 0, -left)
    bpy.context.scene.camera = eye
    bpy.context.scene.render.bake.view_from = 'ACTIVE_CAMERA'


def switch(lens, on):
    """Three lamps share one mesh, so what tells them apart belongs to the object."""
    material = bpy.data.materials.new('lamp')
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    light = tree.nodes.new('ShaderNodeEmission')
    # Only forwards: nothing may shine through the gaps of the housing from within.
    front = tree.nodes.new('ShaderNodeMath')
    front.operation = 'SUBTRACT'
    front.inputs[0].default_value = 1 if on else 0
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'], front.inputs[1])
    tree.links.new(front.outputs[0], light.inputs['Strength'])
    tree.links.new(light.outputs[0], tree.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    slot = lens.material_slots[0]
    slot.link = 'OBJECT'
    slot.material = material


def mirrored(coat):
    """What every spot mirrors in a bright room, seen from the page."""
    room = bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength']
    room.default_value = 1
    picture = bake(coat, SIZE, 'COMBINED', 400, painted, pass_filter={'DIRECT', 'INDIRECT', 'GLOSSY'})
    room.default_value = 0
    return picture


def lamp_light(coat, lenses):
    """What each lamp throws on the coat, seen from the page: red, amber and green one after the other."""
    layers = []
    for lit in reversed(lenses):
        for lens in lenses:
            switch(lens, lens is lit)
        picture = bake(coat, LIGHT, 'COMBINED', 700, painted, pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'GLOSSY'})
        layers.append(picture.mean(axis=2))
    for lens in lenses:
        lens.material_slots[0].link = 'DATA'
    return np.stack(layers, axis=2)


def everything(coat, lenses, out):
    ready()
    found = {
        'open': bake(coat, SIZE, 'EMIT', 256, near(16.0)),
        'corner': bake(coat, SIZE, 'EMIT', 128, near(1.5)),
        'bent': bake(coat, SIZE, 'EMIT', 96, bent),
        'normal': bake(coat, SIZE, 'EMIT', 4, normals),
        'spot': bake(coat, SIZE, 'EMIT', 4, spots),
    }
    look_from_page()
    found |= {'mirror': mirrored(coat), 'light': lamp_light(coat, lenses)}
    np.savez_compressed(os.path.join(out, 'baked.npz'), **{name: picture.astype(np.float32) for name, picture in found.items()})
