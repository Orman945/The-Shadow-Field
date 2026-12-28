"""Reads and writes the small part of glTF that the castle's models need."""
import json, struct
import numpy as np
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); raw = b[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); w = WIDE[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or t.itemsize * w
        q = np.lib.stride_tricks.as_strided(np.frombuffer(raw, t, offset=o, count=(s * (a['count'] - 1)) // t.itemsize + w), (a['count'], w), (s, t.itemsize)).copy()
        if a.get('normalized'): q = q / float(np.iinfo(t).max)
        return q
    return j, acc

def write(path, parts):
    """parts: name -> dict(v, f, n, c (rgba, 0..1)). Places are kept to 16 bits, directions to 8."""
    J = dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[]); B = bytearray()
    def add(a, kind, typ, norm=False, target=34962, stride=None, **k):
        while len(B) % 4: B.append(0)
        v = dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target); 
        if stride: v['byteStride'] = stride
        J['bufferViews'].append(v); B.extend(a.tobytes()); d = dict(bufferView=len(J['bufferViews']) - 1, componentType=kind, count=len(a), type=typ, **k)
        if norm: d['normalized'] = True
        J['accessors'].append(d); return len(J['accessors']) - 1
    for name, p in parts.items():
        v, f = p['v'].astype(float), p['f']; lo, hi = v.min(0), v.max(0); mid, s = (lo + hi) / 2, float((hi - lo).max() / 2); q = np.round((v - mid) / s * 32767).astype('<i2'); q4 = np.c_[q, np.zeros(len(q), '<i2')].astype('<i2'); n = np.round(p['n'] * 127).astype('i1'); n4 = np.c_[n, np.zeros(len(n), 'i1')].astype('i1')
        at = dict(POSITION=add(q4, 5122, 'VEC3', True, stride=8, min=q.min(0).tolist(), max=q.max(0).tolist()), NORMAL=add(n4, 5120, 'VEC3', True, stride=4))
        if 'c' in p: at['COLOR_0'] = add(np.round(np.clip(p['c'], 0, 1) * 255).astype('u1'), 5121, 'VEC4', True, stride=4)
        if 'uv' in p: at['TEXCOORD_0'] = add(np.round(np.clip(p['uv'], 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', True, stride=4)
        big = len(v) > 65535; i = add(f.reshape(-1).astype('<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', target=34963)
        J['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=i)])); J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1, translation=mid.tolist(), scale=[s] * 3)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; h = json.dumps(J, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(B)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B))
