"""blender -b --factory-startup --python light.py -- FOLDER : how much of the room every dense point sees (ao), where from (bent), and how thick the vinyl is there (thick)."""
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pieces import NAMES

folder = Path(sys.argv[sys.argv.index('--') + 1])
SAMPLES = 192
UP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'
    s.cycles.samples = SAMPLES
    s.cycles.use_adaptive_sampling = False
    s.cycles.use_denoising = False
    s.world = bpy.data.worlds.new('room')
    s.world.use_nodes = True
    return s


def white():
    m = bpy.data.materials.new('white')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1, 1, 1, 1)
    return m


def add(name, P, F, look):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([], [], [])
    mesh.vertices.add(len(P))
    mesh.vertices.foreach_set('co', P.astype('f4').ravel())
    n = len(F)
    mesh.loops.add(n * 3)
    mesh.loops.foreach_set('vertex_index', F.astype('i4').ravel())
    mesh.polygons.add(n)
    mesh.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype='i4'))
    mesh.update(calc_edges=True)
    mesh.shade_smooth()
    mesh.materials.append(look)
    layer = mesh.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = layer
    o = bpy.data.objects.new(name, mesh)
    o.matrix_world = UP
    bpy.context.scene.collection.objects.link(o)
    return o


def directions(world):
    """light whose colour tells where it comes from, in the figure's own axes"""
    tree = world.node_tree
    at = tree.nodes.new('ShaderNodeTexCoord')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    join = tree.nodes.new('ShaderNodeCombineColor')
    tree.links.new(at.outputs['Generated'], split.inputs[0])
    for out, into, sign in (('X', 'Red', .5), ('Z', 'Green', .5), ('Y', 'Blue', -.5)):
        m = tree.nodes.new('ShaderNodeMath')
        m.operation = 'MULTIPLY_ADD'
        m.inputs[1].default_value, m.inputs[2].default_value = sign, .5
        tree.links.new(split.outputs[out], m.inputs[0])
        tree.links.new(m.outputs[0], join.inputs[into])
    tree.links.new(join.outputs[0], tree.nodes['Background'].inputs[0])


def bake(things, **how):
    bpy.ops.object.select_all(action='DESELECT')
    for o in things:
        o.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    bpy.ops.object.bake(target='VERTEX_COLORS', **how)
    found = {}
    for o in things:
        layer = o.data.color_attributes['light']
        c = np.zeros(len(layer.data) * 4, 'f4')
        layer.data.foreach_get('color', c)
        found[o.name] = c.reshape(-1, 4)[:, :3].copy()
    return found


def thickness(P, F, N, far=.2):
    """mean way through the piece, straight in and a little to the sides"""
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist(), all_triangles=True)
    side = np.cross(N, np.where(abs(N[:, [1]]) < .9, [[0, 1, 0]], [[1, 0, 0]]))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    other = np.cross(N, side)
    total = np.zeros(len(P))
    rays = [(0, 0), (.6, 0), (-.3, .52), (-.3, -.52)]
    for a, b in rays:
        D = -N + side * a + other * b
        D /= np.linalg.norm(D, axis=1, keepdims=True)
        start = P - N * .002
        for i in range(len(P)):
            hit = tree.ray_cast(start[i], D[i], far)
            total[i] += hit[3] if hit[0] is not None else far
    return total / len(rays)


(folder / 'light').mkdir(exist_ok=True)
s = scene()
look = white()
data = {n: np.load(folder / f'{n}.npz') for n in NAMES}
things = [add(n, d['P'], d['F'], look) for n, d in data.items()]
a = np.linspace(0, 2 * np.pi, 96, endpoint=False)
ring = np.c_[.42 * np.cos(a), np.full(96, -.002), .42 * np.sin(a)]
foot = add('foot', np.r_[ring, [[0, -.002, 0]]], np.array([[i, (i + 1) % 96, 96] for i in range(96)]), look)
ao = bake(things, type='AO')
directions(s.world)
bent = bake(things, type='DIFFUSE', pass_filter={'DIRECT'})
for n, o in zip(NAMES, things):
    N = np.zeros(len(data[n]['P']) * 3, 'f4')
    o.data.vertex_normals.foreach_get('vector', N)
    N = N.reshape(-1, 3).astype(float)
    thick = thickness(data[n]['P'], data[n]['F'], N) if n in ('hood', 'hair', 'handL', 'handR', 'sleeveL', 'sleeveR', 'tail') else np.full(len(N), .2)
    np.savez(folder / 'light' / n, ao=ao[n][:, 0], bent=bent[n] * 2 - ao[n][:, :1], N=N, thick=thick)
    print(n, 'ao', ao[n][:, 0].mean().round(3), 'hidden', (ao[n][:, 0] < .002).mean().round(3), 'thick', thick.mean().round(3), flush=True)
