"""Makes the best armor: python tools/forge/build.py [armor|sword]. Carves each part, thins it in Blender, unwraps it, bakes colour, relief and glow, and writes assets/<name>.glb plus build/forge/<name>.blend."""
import sys, os, time, json, struct, io
from kit import *
from PIL import Image
from field import _raster
from scipy.ndimage import distance_transform_edt
NAME = sys.argv[1] if len(sys.argv) > 1 else 'armor'; QUICK = 'quick' in sys.argv
if NAME == 'armor': import armor as M; N = 2048; H = .0036
elif NAME == 'statue': import guard as M; N = 2048; H = .021
else: import sword as M; N = 2048; H = .0021
N = N // 2 if QUICK else N; os.makedirs('build/forge', exist_ok=True); t0 = time.time(); L = []; off = 0
for i, (n, (fn, lo, hi, at)) in enumerate(M.PARTS.items()):
    v, f = mesh(field_tools(M.only(fn, False)), lo, hi, H); w = M.weight(n, v) if hasattr(M, 'weight') else None; v, f = decimate(v, f, M.COUNT[n], w); v = pull(field_tools(M.only(fn, False)), v, None, .01, 2); L.append((n, fn, v, f)); print(n, len(f), round(time.time() - t0), 's', flush=True)
V = np.concatenate([v + V3(3. * i, 0, 0) for i, (_, _, v, _) in enumerate(L)]); st = np.cumsum([0] + [len(l[2]) for l in L]); F_ = np.concatenate([l[3] + st[i] for i, l in enumerate(L)]); nn = np.concatenate([vnormals(l[2], l[3]) for l in L]); vm, fi, uv = unwrap(V, F_, nn, 3, N); own = np.searchsorted(st, vm, 'right') - 1; print('unwrapped', round(time.time() - t0), 's', flush=True)
best = np.full((N, N), 1e9); img = [np.zeros((N, N, 3), 'u1') for _ in range(3)]; out = []
for i, (n, fn, v, f) in enumerate(L):
    ids = np.nonzero(own == i)[0]; re = np.full(len(vm), -1); re[ids] = np.arange(len(ids)); ff = re[fi[(own[fi] == i).all(1)]]; vv = V[vm[ids]] - V3(3. * i, 0, 0); nv = nn[vm[ids]]; u = uv[ids]; tools = field_tools(M.only(fn, True))
    a = bake(vv, ff, nv, u, tools, M.painter(fn, tools), N, getattr(M, 'REACH', .012)); d = distance_transform_edt(_raster(u, ff, N) < 0); near = d < best; best[near] = d[near]
    for o, q in zip(img, a): o[near] = q[near]
    out.append((n, vv, nv, u, ff)); print('baked', n, round(time.time() - t0), 's', flush=True)
for k, o in zip(('color', 'normal', 'mask'), img): Image.fromarray(o).save(f'build/forge/{NAME}_{k}.png')
# ---- the file for the game
buf = bytearray(); J = dict(asset=dict(version='2.0', generator='The Shadow Field'), extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired=['KHR_mesh_quantization', 'EXT_texture_webp'], scene=0, scenes=[dict(nodes=list(range(len(out))))], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987)])
def view(b, target=None, stride=None):
    while len(buf) % 4: buf.append(0)
    v = dict(buffer=0, byteOffset=len(buf), byteLength=len(b)); target and v.update(target=target); stride and v.update(byteStride=stride); buf.extend(b); J['bufferViews'].append(v); return len(J['bufferViews']) - 1
def acc(a, ct, norm=False, target=34962, mm=False):
    n = 1 if a.ndim == 1 else a.shape[1]; w = a.itemsize * n; s = (w + 3) // 4 * 4; b = a
    if target == 34962 and s != w: b = np.zeros((len(a), s // a.itemsize), a.dtype); b[:, :n] = a
    d = dict(bufferView=view(b.tobytes(), target, s if target == 34962 else None), componentType=ct, count=len(a), type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3'}[n]); norm and d.update(normalized=True); mm and d.update(min=a.min(0).tolist(), max=a.max(0).tolist()); J['accessors'].append(d); return len(J['accessors']) - 1
SIZE = dict(armor=(2048, 2048, 1024), sword=(1024, 1024, 1024), statue=(1024, 2048, 512))[NAME]  # colour, relief, glow: no larger than it is seen
def tex(k, q): o = io.BytesIO(); s = SIZE[('color', 'normal', 'mask').index(k)]; Image.open(f'build/forge/{NAME}_{k}.png').resize((s, s), Image.LANCZOS).save(o, 'WEBP', quality=q); J['images'].append(dict(bufferView=view(o.getvalue()), mimeType='image/webp')); J['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(J['images']) - 1)))); print(k, len(o.getvalue()) // 1024, 'KB'); return dict(index=len(J['textures']) - 1)
J['materials'] = [dict(name='forged', pbrMetallicRoughness=dict(baseColorTexture=tex('color', 86), metallicRoughnessTexture=tex('mask', 84), metallicFactor=1, roughnessFactor=1), normalTexture=tex('normal', 86))]
for n, v, nv, u, f in out:
    s = float(np.abs(v).max()) * 1.0001; J['meshes'].append(dict(name=n, primitives=[dict(attributes=dict(POSITION=acc(np.round(v / s * 32767).astype('i2'), 5122, True, mm=True), NORMAL=acc(np.round(np.clip(nv, -1, 1) * 127).astype('i1'), 5120, True), TEXCOORD_0=acc(np.round(np.clip(u, 0, 1) * 65535).astype('u2'), 5123, True)), indices=acc(f.ravel().astype('u2'), 5123, target=34963), material=0)])); J['nodes'].append(dict(name=n, mesh=len(J['meshes']) - 1, scale=[s] * 3))
J['buffers'] = [dict(byteLength=len(buf))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4)); to = f'assets/{M.FILE}.glb'; open(to, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(buf), b'BIN\0') + buf); print(to, round(len(buf) / 1e6, 2), 'MB', sum(len(o[4]) for o in out), 'triangles')
# ---- the same as a Blender file, parts standing where they are worn
import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
mt = bpy.data.materials.new('forged'); mt.use_nodes = True; T = mt.node_tree; bs = next(n for n in T.nodes if n.type == 'BSDF_PRINCIPLED'); pic = {}
for k in ('color', 'normal', 'mask'): q = T.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(os.path.abspath(f'build/forge/{NAME}_{k}.png')); q.image.pack(); k != 'color' and setattr(q.image.colorspace_settings, 'name', 'Non-Color'); pic[k] = q.outputs['Color']
nm = T.nodes.new('ShaderNodeNormalMap'); sp = T.nodes.new('ShaderNodeSeparateColor'); T.links.new(pic['normal'], nm.inputs['Color']); T.links.new(nm.outputs[0], bs.inputs['Normal']); T.links.new(pic['mask'], sp.inputs[0]); T.links.new(pic['color'], bs.inputs['Base Color']); T.links.new(sp.outputs[1], bs.inputs['Roughness']); T.links.new(sp.outputs[2], bs.inputs['Metallic']); ml = T.nodes.new('ShaderNodeMath'); ml.operation = 'MULTIPLY'; ml.inputs[1].default_value = 6; T.links.new(sp.outputs[0], ml.inputs[0]); T.links.new(ml.outputs[0], bs.inputs['Emission Strength']); bs.inputs['Emission Color'].default_value = (1, .22, .02, 1)
for n, v, nv, u, f in out:
    for side in ((1, -1) if n.endswith('L') else (1,)):
        p = (v + np.array(M.PARTS[n][3])) * V3(side, 1, 1); g = f if side > 0 else f[:, ::-1]; me = bpy.data.meshes.new(n); me.from_pydata([(a, -c, b) for a, b, c in p.tolist()], [], g.tolist()); me.materials.append(mt); l = me.uv_layers.new(); l.data.foreach_set('uv', np.stack([u[g.ravel(), 0], 1 - u[g.ravel(), 1]], 1).ravel()); me.shade_smooth(); bpy.context.scene.collection.objects.link(bpy.data.objects.new(n if side > 0 else n[:-1] + 'R', me))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'build/forge/{NAME}.blend'), compress=True); print('done', round(time.time() - t0), 's')
