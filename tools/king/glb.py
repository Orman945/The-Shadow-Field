"""Writes assets/king.glb from build/king: python tools/king/glb.py. Skinned parts share one skeleton whose joints are aligned with the world at rest; bun, crown, fork, stones and chains are rigid and hang on a joint, so that the game can break them off."""
import numpy as np, json, struct, pickle, io
from PIL import Image
B = 'build/king/'; D = pickle.load(open(B + 'king.pkl', 'rb')); BN = [b[0] for b in D['bones']]; par = [BN.index(b[1]) if b[1] else -1 for b in D['bones']]; head = np.array([b[2] for b in D['bones']]); buf = bytearray(); J = dict(asset=dict(version='2.0', generator='The Shadow Field'), extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired=['KHR_mesh_quantization', 'EXT_texture_webp'], scene=0, scenes=[dict(nodes=[0])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], textures=[], images=[], skins=[], buffers=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
def view(b, target=None, stride=None):
    while len(buf) % 4: buf.append(0)
    v = dict(buffer=0, byteOffset=len(buf), byteLength=len(b)); target and v.update(target=target); stride and v.update(byteStride=stride); buf.extend(b); J['bufferViews'].append(v); return len(J['bufferViews']) - 1
CT = {'f': 5126, 'H': 5123, 'h': 5122, 'B': 5121, 'b': 5120, 'I': 5125}
def acc(a, norm=False, target=34962, mm=False):
    a = np.asarray(a); n = 1 if a.ndim == 1 else a.shape[1]; w = a.itemsize * n; s = (w + 3) // 4 * 4; b = a
    if target == 34962 and s != w: b = np.zeros((len(a), s // a.itemsize), a.dtype); b[:, :n] = a
    d = dict(bufferView=view(b.tobytes(), target, s if target == 34962 else None), componentType=CT[a.dtype.char], count=len(a), type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[n])
    if norm: d['normalized'] = True
    if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    J['accessors'].append(d); return len(J['accessors']) - 1
def tex(f, size, q): im = Image.open(B + f); im = im.resize((size, size), Image.LANCZOS) if im.size[0] != size else im; o = io.BytesIO(); im.save(o, 'WEBP', quality=q, exact=True); J['images'].append(dict(bufferView=view(o.getvalue()), mimeType='image/webp')); J['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(J['images']) - 1)))); print(f, size, len(o.getvalue()) // 1024, 'KB'); return dict(index=len(J['textures']) - 1)
T = {b: [tex(f'{b}_{k}.png', s, q) for k, q in (('color', 86), ('normal', 86), ('mask', 82))] for b, s in (('body', 2048), ('bun', 1024), ('metal', 1024))}; pk, cl = tex('wing_pack.png', 1024, 82), tex('cloth_color.png', 512, 82)
pbr = lambda t, m, r=1: dict(pbrMetallicRoughness=dict(baseColorTexture=t[0], metallicRoughnessTexture=t[2], metallicFactor=0, roughnessFactor=r), normalTexture=t[1]); flat = lambda r, m=0: dict(pbrMetallicRoughness=dict(roughnessFactor=r, metallicFactor=m))
MAT = dict(sausage=pbr(T['body'], 0), bun=pbr(T['bun'], 0), gold=pbr(T['metal'], 1), iron=pbr(T['metal'], .5), twine=flat(.95), teeth=flat(.35), eye=flat(.2), gem=flat(.08), chain=flat(.5, .75), wingbone=flat(.6), wing=dict(pbrMetallicRoughness=dict(baseColorTexture=pk, metallicFactor=0, roughnessFactor=.7), alphaMode='MASK', doubleSided=True), cloth=dict(pbrMetallicRoughness=dict(baseColorTexture=cl, metallicFactor=0, roughnessFactor=.95), alphaMode='MASK', doubleSided=True)); ids = {}
for k, m in MAT.items(): ids[k] = len(J['materials']); J['materials'].append(dict(name=k, **m))
N = J['nodes']; S = 6.6; N.append(dict(name='King', children=[1 + par.index(-1)]))
for i, b in enumerate(BN): N.append(dict(name=b, translation=(head[i] - (head[par[i]] if par[i] >= 0 else 0)).round(5).tolist())); c = [1 + k for k in range(len(BN)) if par[k] == i]; c and N[-1].update(children=c)
def quat(X, Y, Z): m = np.stack([X, Y, Z], 1); w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; return ([(m[2, 1] - m[1, 2]) / 4 / w, (m[0, 2] - m[2, 0]) / 4 / w, (m[1, 0] - m[0, 1]) / 4 / w, w])
for p in D['parts']:
    v, n = p['v'].copy(), p['n']; A = {}; f = p['f']; rigid = p['bone']; node = dict(name='k_' + p['name'])
    if rigid: o = np.zeros(3) if p['name'] == 'fork' else (v.min(0) + v.max(0)) / 2; v -= o; node['translation'] = ((D['fork'][0] if p['name'] == 'fork' else o) - head[BN.index(rigid)]).round(5).tolist(); s = float(np.abs(v).max()) * 1.0001; node['scale'] = [s] * 3; node['extras'] = dict(of=p['of'] or '')
    else: s = S
    if p['name'] == 'fork': node['rotation'] = np.round(quat(*D['fork'][1:]), 6).tolist()
    A = dict(POSITION=acc(np.round(v / s * 32767).astype('i2'), True, mm=True), NORMAL=acc(np.round(np.clip(n, -1, 1) * 127).astype('i1'), True))
    if p['uv'] is not None: A['TEXCOORD_0'] = acc(np.round(np.clip(p['uv'], 0, 1) * 65535).astype('u2'), True)
    if p['col'] is not None: A['COLOR_0'] = acc(np.round(np.clip(p['col'], 0, 1) ** dict(twine=1.7, teeth=1.5, gem=1.25).get(p['mat'], 1) * 255).astype('u1'), True)
    if not rigid: W = p['W']; ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); ix[q == 0] = 0; A['JOINTS_0'] = acc(ix.astype('u1')); A['WEIGHTS_0'] = acc(q.astype('u1'), True)
    J['meshes'].append(dict(name=p['name'], primitives=[dict(attributes=A, indices=acc(f.ravel().astype('u2' if len(v) < 65536 else 'u4'), target=34963), material=ids[p['mat']])])); node['mesh'] = len(J['meshes']) - 1
    if rigid: N.append(node); N[1 + BN.index(rigid)].setdefault('children', []).append(len(N) - 1)
    else: node['skin'] = 0; N.append(node); J['scenes'][0]['nodes'].append(len(N) - 1)
ib = np.zeros((len(BN), 16), 'f'); ib[:, [0, 5, 10]] = S; ib[:, 15] = 1; ib[:, 12:15] = -head; J['skins'].append(dict(joints=[1 + i for i in range(len(BN))], inverseBindMatrices=acc(ib, target=None)))
J['buffers'] = [dict(byteLength=len(buf))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4)); open('assets/king.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(buf), b'BIN\0') + buf); print('king.glb', round((len(js) + len(buf)) / 1e6, 2), 'MB', sum(len(p['f']) for p in D['parts']), 'triangles')
