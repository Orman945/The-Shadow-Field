"""Turns the game's own dragon into the stone dragon that guards the bridge: bent into a sitting pose, then thinned out.
Also draws the dragon on the banners from its outline."""
import numpy as np, os, sys
import fast_simplification as fs
import glb, peek
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(HERE, '..', '..', 'assets')
def rot(x=0, y=0, z=0):
    x, y, z = np.radians([x, y, z]); cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z); return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
def posed(pose, skip=('saddle_leather', 'saddle_metal')):
    j, acc = glb.read(f'{A}/dragon.glb'); N = j['nodes']; J = j['skins'][0]['joints']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; W, G = {}, {}
    def bind(i): return np.array(N[i].get('translation', [0, 0, 0]), float) + (bind(par[i]) if i in par else 0)
    def world(i):
        if i not in G: R, t = world(par[i]) if i in par else (np.eye(3), np.zeros(3)); r = pose.get(N[i]['name']); G[i] = (R @ (rot(*r) if r else np.eye(3)), R @ np.array(N[i].get('translation', [0, 0, 0]), float) + t)
        return G[i]
    V, F, n = [], [], 0
    for m in j['meshes']:
        for p in m['primitives']:
            if j['materials'][p['material']]['name'] in skip: continue
            a = p['attributes']; v = acc(a['POSITION']).astype(float); ji, w = acc(a['JOINTS_0']).astype(int), acc(a['WEIGHTS_0']).astype(float); w /= w.sum(1, keepdims=True); o = np.zeros_like(v)
            for q, i in enumerate(J): R, t = world(i); m_ = (np.where(ji == q, w, 0)).sum(1); k = m_ > 0; o[k] += m_[k, None] * ((v[k] - bind(i)) @ R.T + t)
            V.append(o); F.append(acc(p['indices']).reshape(-1, 3).astype(int) + n); n += len(v)
    return np.concatenate(V), np.concatenate(F)
def weld(v, f): q, i = np.unique(np.round(v, 4), axis=0, return_inverse=True); f = i.reshape(-1)[f]; return q, f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
SIT = dict(root=(-26, 0, 0), spine=(-14, 0, 0), chest=(-8, 0, 0), neck1=(4, 0, 0), neck2=(14, 0, 0), neck3=(10, 0, 0), neck4=(10, 0, 0), neck5=(8, 0, 0), head=(12, 0, 0), jaw=(26, 0, 0),
    huL=(-28, 14, 0), hlL=(62, 0, 0), hfL=(0, 0, 0), htL=(2, 0, 0), huR=(-28, -14, 0), hlR=(62, 0, 0), hfR=(0, 0, 0), htR=(2, 0, 0),
    fuL=(24, 0, 0), flL=(12, 0, 0), ffL=(4, 0, 0), ftL=(2, 0, 0), fuR=(24, 0, 0), flR=(12, 0, 0), ffR=(4, 0, 0), ftR=(2, 0, 0),
    tail1=(14, 14, 0), tail2=(8, 28, 0), tail3=(4, 32, 0), tail4=(-6, 32, 0), tail5=(-6, 32, 0), tail6=(-6, 32, 0), tail7=(0, 30, 0), tail8=(0, 24, 0),
    waL=(10, 24, 66), wbL=(6, 30, 26), wcL=(0, -76, -10), waR=(10, -24, -66), wbR=(6, -30, -26), wcR=(0, 76, 10))
if __name__ == '__main__':
    v, f = weld(*posed(SIT)); print(len(v), len(f), v.min(0), v.max(0)); print({k: np.round(np.quantile(v[(np.abs(v[:, 0]) < 1.1) & (v[:, 2] > a) & (v[:, 2] < b)][:, 1], .002), 2) for k, a, b in (('front', .1, .9), ('hind', -1.3, -.4), ('tail', -4, -1.6))}, 'mouth', v[(np.abs(v[:, 0]) < .1)][np.argmax(v[np.abs(v[:, 0]) < .1][:, 2])]); peek.sheet('/tmp/st.png', [peek.shot(v, f, y, 8, 480) for y in (0, 90, 35, 180)])
    if 'write' in sys.argv:
        v[:, 1] -= np.quantile(v[:, 1], .003); d, e = fs.simplify(v.astype('f4'), f.astype('i4'), target_count=9000, agg=5); a, b, c = (d[e[:, k]] for k in range(3)); fn = np.cross(b - a, c - a); n = np.zeros_like(d); [np.add.at(n, e[:, k], fn) for k in range(3)]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; print(len(d), len(e)); glb.write(f'{A}/statue.glb', dict(statue=dict(v=d, f=e, n=n))); peek.sheet('/tmp/st.png', [peek.shot(d, e, y, 8, 480) for y in (0, 90, 35, 180)])
