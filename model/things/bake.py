"""Blender: what each place of a model sees of the room, and the light its neighbours throw at it.
Run: blender -b --factory-startup -P bake.py -- WORKFOLDER name [samples]"""
import json, math, os, sys
import bpy
import numpy as np

folder, name, *rest = sys.argv[sys.argv.index('--') + 1:]
samples = int(rest[0]) if rest else 96
SIDE = 1024
read = lambda tag, kind, wide: np.fromfile(f'{folder}/{name}.{tag}', kind).reshape(-1, wide)
to_blender = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def studio(d):
    """The softboxes of studio.ts, for directions in the site's own space (the bar lies along x)."""
    step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    mix = lambda a, b, t: a + (b - a) * t[..., None]
    low, mid, high = np.array([0.020, 0.026, 0.018]), np.array([0.085, 0.104, 0.074]), np.array([0.040, 0.048, 0.040])
    c = mix(mix(low, mid, step(-0.55, 0.12, d[..., 1])), high, step(0.1, 0.8, d[..., 1]))
    c = c + np.array([0.30, 0.33, 0.27]) * np.maximum(0, -d[..., :1]) ** 5 + np.array([0.62, 0.55, 0.42]) * np.maximum(0, d[..., :1]) ** 7
    warm, cool, enamel, straw = (1, 0.955, 0.87), (0.78, 0.89, 1), (0.5, 0.6, 0.44), (1, 0.72, 0.32)
    for angle, wide, tall, color, power, soft in [(66, 26, 3.6, warm, 13, 0.42), (108, 22, 0.9, warm, 9, 0.3), (150, 30, 2.4, cool, 11, 0.45), (22, 16, 1.5, enamel, 0.9, 0.6), (-38, 24, 1.1, cool, 2.1, 0.5), (-98, 26, 5, enamel, 0.75, 0.6), (-152, 26, 1.6, straw, 1.5, 0.5)]:
        a = math.radians(angle); out, up = np.array([0, math.sin(a), math.cos(a)]), np.array([0, math.cos(a), -math.sin(a)])
        ahead = d @ out; hit = 9 / np.where(ahead > 1e-4, ahead, np.inf)
        e = [0.5 - np.abs(d[..., 0] * hit / wide), 0.5 - np.abs(d @ up * hit / tall)]
        cover = np.where(ahead > 1e-4, step(0, soft * 0.35, e[0]) * step(0, soft, e[1]), 0)
        c = mix(c, np.array(color) * power, cover)
    return c


def world(plain):
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; nodes, links = w.node_tree.nodes, w.node_tree.links
    back = next(n for n in nodes if n.type == 'BACKGROUND')
    if plain: back.inputs[0].default_value = (1, 1, 1, 1); return
    wide, tall = 1024, 512; u, v = np.meshgrid((np.arange(wide) + 0.5) / wide, (np.arange(tall) + 0.5) / tall)
    a, b = (0.5 - u) * 2 * math.pi, (v - 0.5) * math.pi; x, y, z = np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)
    c = np.ones((tall, wide, 4), 'f4'); c[..., :3] = studio(np.stack([z, -x, -y], 2))
    img = bpy.data.images.new('studio', wide, tall, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.pixels.foreach_set(c.ravel()); img.update()
    tex = nodes.new('ShaderNodeTexEnvironment'); tex.image = img; links.new(tex.outputs[0], back.inputs[0])


def dark():
    """Night in the workshop: only what shines by itself is left."""
    w = bpy.data.worlds.new('night'); scene.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0, 0, 0, 1)
    bpy.data.objects['key'].hide_render = True
    for m in shining: m.node_tree.nodes['shine'].inputs[1].default_value = 1


def sun():
    light = bpy.data.lights.new('key', 'SUN'); light.energy = 2.6; light.color = (1, 0.95, 0.86); light.angle = 0.03
    ob = bpy.data.objects.new('key', light); scene.collection.objects.link(ob)
    from mathutils import Vector
    ob.rotation_euler = Vector((-420, -190, 140)).to_track_quat('Z', 'Y').to_euler(); return ob


def look(mat, image):
    """Metal takes its colour and roughness from the corners. Satin counts as cloth. Whatever shines is left dark: it is switched on later."""
    m = bpy.data.materials.new(mat); m.use_nodes = True; nodes, links = m.node_tree.nodes, m.node_tree.links; nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial'); at = nodes.new('ShaderNodeVertexColor'); at.layer_name = 'tone'
    if turns or mat in ('satin', 'paper'): b = nodes.new('ShaderNodeBsdfDiffuse'); links.new(at.outputs[0], b.inputs[0])
    elif mat in ('light', 'glass'):
        b = nodes.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value = (0.02, 0.02, 0.02, 1); shine = nodes.new('ShaderNodeEmission'); shine.name = 'shine'; shine.inputs[1].default_value = 0
        if mat == 'light': links.new(at.outputs[0], shine.inputs[0])
        both = nodes.new('ShaderNodeAddShader'); links.new(b.outputs[0], both.inputs[0]); links.new(shine.outputs[0], both.inputs[1]); b = both
    else:
        b = nodes.new('ShaderNodeBsdfAnisotropic'); links.new(at.outputs[0], b.inputs['Color']); links.new(at.outputs[1], b.inputs['Roughness'])
    links.new(b.outputs[0], out.inputs[0]); t = nodes.new('ShaderNodeTexImage'); t.image = image; nodes.active = t
    return m


def model(image):
    p, n, uv, c, f = to_blender(read('p', 'f4', 3)), to_blender(read('n', 'f4', 3)), read('uv', 'f4', 2), read('c', 'f4', 4), read('f', 'u4', 3)
    c = np.where(read('l', 'u2', 1) >= 256, c * [0.3, 0.3, 0.3, 1.7], c).astype('f4')  # joints between plates, as in worked.ts
    note = json.load(open(f'{folder}/{name}.json')); f = np.concatenate([f[s['tris'][0]:s['tris'][0] + s['tris'][1]] + s['verts'][0] for s in note])
    for s in note:
        own = slice(s['verts'][0], sum(s['verts'])); p[own, 2] += 0 if s['node'] == 'body' else stance.get('lift', 0)
        if s['mat'] == 'metal': c[own, :3] += (c[own, :3].max(1, keepdims=True) - c[own, :3]) * stance.get('pale', 0)
    a = math.radians(note[0]['turn']); m = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]], 'f4'); p, n = p @ m.T, n @ m.T
    me = bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co', p.ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype('i4').ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, 'i4'))
    mats = sorted({s['mat'] for s in note}); [me.materials.append(look(m, image)) for m in mats]
    me.polygons.foreach_set('material_index', np.concatenate([np.full(s['tris'][1], mats.index(s['mat']), 'i4') for s in note]))
    layer = me.uv_layers.new(name='uv'); flat = uv[f.ravel()].copy(); flat[:, 1] = 1 - flat[:, 1]; layer.uv.foreach_set('vector', flat.ravel())
    tone = me.attributes.new('tone', 'FLOAT_COLOR', 'POINT'); tone.data.foreach_set('color', c.ravel())
    me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.normals_split_custom_set_from_vertices(n.tolist())
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob


def stand():
    """The turned foot, the end of the raw bar and the chuck: not baked, but they shade and mirror."""
    for tag, pts, color, rough in [('foot', stance['points'], stance['color'], 0.2), ('bar', [(0, -0.05), (29.4, -0.05), (30, -0.7), (30, -50)], (0.1, 0.1, 0.1), 0.6), ('chuck', [(30, -50), (76, -50), (82, -56), (82, -90)], (0.5, 0.5, 0.5), 0.3)]:
        seg = 96; a = np.linspace(0, 2 * math.pi, seg, endpoint=False); verts = [(r * math.cos(t), r * math.sin(t), y) for r, y in pts for t in a]
        faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(pts) - 1) for j in range(seg)]
        me = bpy.data.meshes.new(tag); me.from_pydata(verts, [], faces); m = bpy.data.materials.new(tag); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = rough; me.materials.append(m)
        scene.collection.objects.link(bpy.data.objects.new(tag, me))


def camera():
    cam = bpy.data.cameras.new('eye'); cam.lens = 70; ob = bpy.data.objects.new('eye', cam); scene.collection.objects.link(ob); scene.camera = ob
    from mathutils import Vector
    a, b = math.radians(15), math.radians(stance['pitch'])
    way = Vector((-math.cos(a) * math.sin(b), -math.cos(a) * math.cos(b), math.sin(a))); ob.location = way * 550 + Vector((0, 0, 46)); ob.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()


def bake(ob, image, kind, passes, count):
    scene.cycles.samples = count; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type=kind, pass_filter=passes, margin=3, margin_type='EXTEND', use_clear=True)
    out = np.empty(SIDE * SIDE * 4, 'f4'); image.pixels.foreach_get(out); return out.reshape(SIDE, SIDE, 4)[::-1, :, :3].copy()


stance = json.load(open(f'{folder}/foot.json'))[name]; turns = stance.get('turns', False)  # what turns under the lamps can only keep its corners dark
scene.render.engine = 'CYCLES'; scene.render.bake.view_from = 'ACTIVE_CAMERA'; scene.cycles.device = 'CPU'; scene.render.threads_mode = 'FIXED'; scene.render.threads = 8
scene.cycles.max_bounces = 5; scene.cycles.caustics_reflective = True; scene.cycles.sample_clamp_indirect = 6; scene.cycles.blur_glossy = 0.3
picture = bpy.data.images.new('bake', SIDE, SIDE, float_buffer=True); picture.colorspace_settings.name = 'Non-Color'
whole = model(picture); stand(); camera(); world(True)
seen, more = bake(whole, picture, 'DIFFUSE', {'DIRECT'}, samples), {}
if not turns:
    seen += bake(whole, picture, 'GLOSSY', {'DIRECT'}, samples); world(False); sun()
    more['near'] = (bake(whole, picture, 'GLOSSY', {'INDIRECT', 'COLOR'}, samples * 2) + bake(whole, picture, 'DIFFUSE', {'INDIRECT', 'COLOR'}, samples * 2)).astype('f2')
shining = [m for m in bpy.data.materials if m.node_tree and 'shine' in m.node_tree.nodes]
if shining:
    dark(); more['glow'] = bake(whole, picture, 'GLOSSY', {'DIRECT', 'INDIRECT'}, samples * 2).astype('f2')
    if 'satin' in bpy.data.materials: more['glow'] += bake(whole, picture, 'DIFFUSE', {'DIRECT', 'INDIRECT'}, samples * 2).astype('f2')
np.savez_compressed(f'{folder}/{name}-bake.npz', seen=seen.astype('f2'), **more)
print('BAKED', name, {tag: (float(x.mean()), float(x.max())) for tag, x in dict(seen=seen, **more).items()})
