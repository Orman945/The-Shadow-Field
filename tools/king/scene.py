"""Puts the Smoked King together in Blender, in his own scene: meshes, materials, skeleton, lights, camera. Works in an open Blender (build(folder)) and in the bpy module.
Needs king.pkl and the pictures beside it. Nothing in the other scenes is touched."""
import bpy, numpy as np, pickle, os, math
from mathutils import Vector, Matrix, Quaternion
NAME = 'Bratwrath'
g2b = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); vec = lambda p: Vector((p[0], -p[2], p[1]))
def node_mat(name): m = bpy.data.materials.new(NAME + '_' + name); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); return m, t, b
def pic(t, folder, f, data=False): n = t.nodes.new('ShaderNodeTexImage'); f = f if os.path.exists(os.path.join(folder, f)) else f[:-4] + '.jpg'; n.image = bpy.data.images.load(os.path.join(folder, f), check_existing=True); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; n.image.alpha_mode = 'CHANNEL_PACKED'; return n
def math_(t, op, a, b=None, c=None):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: t.links.new(v, n.inputs[i])
    return n.outputs[0]
def materials(folder):
    M = {}
    def painted(name, base, metal=0., ember=0., coat=0., spec=.5):
        m, t, b = node_mat(name); c = pic(t, folder, base + '_color.png'); k = pic(t, folder, base + '_mask.png', True); n = pic(t, folder, base + '_normal.png', True); s = t.nodes.new('ShaderNodeSeparateColor'); q = t.nodes.new('ShaderNodeNormalMap'); L = t.links.new; L(k.outputs[0], s.inputs[0]); L(n.outputs[0], q.inputs['Color']); L(q.outputs[0], b.inputs['Normal']); L(c.outputs[0], b.inputs['Base Color']); L(s.outputs[1], b.inputs['Roughness']); b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .22; b.inputs['Specular IOR Level'].default_value = spec
        if ember: r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .05; e[0].color = (0, 0, 0, 1); e[1].position = 1; e[1].color = (1, .42, .06, 1); x = e.new(.45); x.color = (.75, .07, .004, 1); L(s.outputs[2], r.inputs[0]); L(r.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = ember
        M[name] = m; return m, t, b
    painted('sausage', 'body', ember=7., coat=.35); M['sausage'].node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = .06; painted('bun', 'bun', spec=.35); painted('gold', 'metal', metal=.80); painted('iron', 'metal', metal=.55, ember=5.)
    def tinted(name, rough, metal=0., emit=0., spec=.5):
        m, t, b = node_mat(name); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = spec
        if emit: t.links.new(a.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit
        M[name] = m
    tinted('twine', .95); tinted('teeth', .35); tinted('eye', .2, emit=1.1); tinted('gem', .06, spec=1.); tinted('chain', .5, .8); tinted('wingbone', .55)
    m, t, b = node_mat('cloth'); c = pic(t, folder, 'cloth_color.png'); t.links.new(c.outputs[0], b.inputs['Base Color']); t.links.new(math_(t, 'GREATER_THAN', c.outputs[1], .5), b.inputs['Alpha']); b.inputs['Roughness'].default_value = .95; M['cloth'] = m
    m, t, b = node_mat('wing'); c = pic(t, folder, 'wing_pack.png', True); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(c.outputs[0], s.inputs[0]); b.inputs['Base Color'].default_value = (.012, .010, .011, 1); b.inputs['Roughness'].default_value = .7; t.links.new(c.outputs[1], b.inputs['Alpha']); b.inputs['Emission Color'].default_value = (1, .13, .012, 1); t.links.new(math_(t, 'MULTIPLY', s.outputs[0], 1.5), b.inputs['Emission Strength']); M['wing'] = m; return M
def load(folder): # king.pkl as build.py wrote it, or the small king_model.txt that travels (packed: weights in hundredths, normals in 127ths)
    p = os.path.join(folder, 'king.pkl')
    if os.path.exists(p): return pickle.load(open(p, 'rb'))
    import base64, lzma; D = pickle.loads(lzma.decompress(base64.b64decode(open(os.path.join(folder, 'king_model.txt')).read())))
    for q in D['parts']:
        q['n'] = q['n'].astype('f4') / 127
        if q['W'] is not None: q['W'] = q['W'].astype('f4') / 100
    return D
def build(folder, scene=None):
    D = load(folder); S = scene or bpy.data.scenes.new(NAME); C = bpy.data.collections.new(NAME); S.collection.children.link(C); M = materials(folder); BONES = D['bones']; head = {n: np.array(h) for n, _, h in BONES}; kids = {}
    for n, p, _ in BONES: kids.setdefault(p, []).append(n)
    prev = bpy.context.window.scene if bpy.context.window else None
    if bpy.context.window: bpy.context.window.scene = S
    a = bpy.data.armatures.new(NAME + '_rig'); R = bpy.data.objects.new(NAME + '_rig', a); C.objects.link(R); R.show_in_front = True; bpy.context.view_layer.objects.active = R; bpy.ops.object.mode_set(mode='EDIT')
    for n, p, h in BONES:
        b = a.edit_bones.new(n); b.head = vec(h); k = [x for x in kids.get(n, []) if x[0] != 't' or n[0] == 't']; main = {'hips': 'spine', 'chest': 'head', 'head': None, 'hand': None}.get(n if n in ('hips', 'chest', 'head') else n[:-1], k[0] if k else None)
        if main: b.tail = vec(head[main])
        elif p: d = vec(h) - vec(head[p]); b.tail = vec(h) + (Vector((0, 0, .9)) if n == 'head' else Vector((0, -.4, -.1)) if n == 'jaw' or n.startswith('foot') else d.normalized() * max(.18, d.length * .8))
        if p: b.parent = a.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT'); objs = {}
    for q in D['parts']:
        v, f = q['v'], q['f']; me = bpy.data.meshes.new(NAME + '_' + q['name']); me.vertices.add(len(v)); me.vertices.foreach_set('co', g2b(v).astype('f4').ravel()); me.loops.add(len(f) * 3); me.loops.foreach_set('vertex_index', f.astype('i4').ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, 'i4')); me.update(calc_edges=True)
        if q['uv'] is not None: u = q['uv'][f.ravel()]; l = me.uv_layers.new(name='UV'); l.uv.foreach_set('vector', np.stack([u[:, 0], 1 - u[:, 1]], 1).astype('f4').ravel())
        if q['col'] is not None: c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[q['col'], np.ones(len(v))].astype('f4').ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(f)); me.normals_split_custom_set_from_vertices(g2b(q['n']).astype('f4').tolist()); me.materials.append(M[q['mat']]); o = bpy.data.objects.new(me.name, me); C.objects.link(o); objs[q['name']] = o; o.parent = R
        W = q['W']
        if W is None: W = np.zeros((len(v), len(BONES))); W[:, [b[0] for b in BONES].index(q['bone'])] = 1
        for i, (n, _, _) in enumerate(BONES):
            w = W[:, i]; ix = np.nonzero(w > .004)[0]
            if len(ix):
                g = o.vertex_groups.new(name=n); k = np.round(w[ix] * 100).astype(int)
                for z in np.unique(k): g.add(ix[k == z].tolist(), z / 100, 'REPLACE')
        x = o.modifiers.new('Rig', 'ARMATURE'); x.object = R; x.use_deform_preserve_volume = False
    fork = next(q for q in D['parts'] if q['name'] == 'fork')                               # the fork was modelled at the origin: put it into his right hand
    c, X, Y, Z = D['fork']; B = Matrix((vec(X), vec(Y), vec(Z))).transposed(); A = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))); objs['fork'].matrix_local = Matrix.Translation(vec(c)) @ (B @ A.inverted()).to_4x4(); return S, R, objs
def pose(R, P):
    """P: bone -> (x, y, z) turn in degrees about the game's axes (x nose down, y left, z roll), applied on top of the rest pose."""
    for b in R.pose.bones:
        b.rotation_mode = 'QUATERNION'; r = P.get(b.name); q = Quaternion()
        if r: x, y, z = np.radians(r); e = Matrix.Rotation(y, 3, 'Z') @ Matrix.Rotation(x, 3, 'X') @ Matrix.Rotation(-z, 3, 'Y'); m = b.bone.matrix_local.to_3x3(); q = (m.inverted() @ e @ m).to_quaternion()
        b.rotation_quaternion = q
both = lambda P: {k2: v2 for k, (x, y, z) in P.items() for k2, v2 in (((k[:-1] + 'L', (x, y, z)), (k[:-1] + 'R', (x, -y, -z))) if k.endswith('*') else ((k, (x, y, z)),))}
def lights(S, sky=(.42, .56, .78), power=1.):
    w = bpy.data.worlds.new(NAME + '_sky'); S.world = w; w.use_nodes = True; t = w.node_tree; b = next(n for n in t.nodes if n.type == 'BACKGROUND'); c = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .46; e[0].color = (.16, .17, .09, 1); e[1].position = .8; e[1].color = (.22, .40, .75, 1); x = e.new(.505); x.color = (.80, .84, .88, 1); t.links.new(c.outputs['Generated'], s.inputs[0]); t.links.new(math_(t, 'MULTIPLY_ADD', s.outputs[2], .5, .5), r.inputs[0]); t.links.new(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = power
    l = bpy.data.lights.new(NAME + '_sun', 'SUN'); l.energy = 5.0; l.color = (1, .90, .76); l.angle = .02; o = bpy.data.objects.new(l.name, l); o.rotation_euler = (math.radians(52), math.radians(8), math.radians(30)); S.collection.objects.link(o)
    g = bpy.data.meshes.new(NAME + '_ground'); g.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); m, t, b = node_mat('ground'); b.inputs['Base Color'].default_value = (.11, .115, .045, 1); b.inputs['Roughness'].default_value = 1; g.materials.append(m); o = bpy.data.objects.new(g.name, g); S.collection.objects.link(o); return o
def shot(S, path, at, look, lens=50, size=(960, 720), samples=24):
    c = bpy.data.objects.get(NAME + '_camera')
    if not c: c = bpy.data.objects.new(NAME + '_camera', bpy.data.cameras.new(NAME + '_camera')); S.collection.objects.link(c)
    c.data.lens = lens; c.location = vec(at); c.rotation_euler = (vec(look) - vec(at)).to_track_quat('-Z', 'Y').to_euler(); S.camera = c; r = S.render; r.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = True; r.resolution_x, r.resolution_y = size; r.resolution_percentage = 100; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 90; r.filepath = path; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; bpy.ops.render.render(write_still=True, scene=S.name)
FIGHT = both({'jaw': (9, 0, 0), 'fore*': (0, 0, 0), 'thigh*': (-14, 0, 3), 'shin*': (26, 0, 0), 'foot*': (16, 0, 0), 'head': (3, 0, 0)}); FIGHT.update({'armR': (-34, 14, 6), 'foreR': (-44, 0, 0), 'armL': (-8, 0, -6), 'foreL': (-26, 0, 0), 'thighR': (-26, 0, -4), 'shinR': (42, 0, 0)}); FIGHT.update({f'f{i}{j}L': (0, 0, -22) for i in range(1, 6) for j in 'ab'}); FIGHT.update({f'f{i}{j}R': (0, 0, 62) for i in range(1, 6) for j in 'ab'}); FIGHT.update({'t1R': (0, 30, 10), 't2R': (0, 40, 0)})
