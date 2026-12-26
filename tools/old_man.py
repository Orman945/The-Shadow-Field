"""The old knight under his armour, for the moment most of it is gone: face, hands, padded coat, hose and shoes.
   python3 tools/old_man.py <folder of the MakeHuman CC0 data (mpfb2)> assets/oldman.glb
   Shape: MakeHuman base mesh and targets, CC0. Every part is fitted to the joints of assets/knight.glb."""
import numpy as np, gzip, json, struct, sys
D, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]
v = []; F = []; g = ''; G = []
for l in open(D + '3dobjs/base.obj'):
    if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g = l.split()[1]
    elif l.startswith('f '): q = [int(p.split('/')[0]) - 1 for p in l.split()[1:]]; F.append(q if len(q) == 4 else q + q[2:]); G.append(g)
v = np.array(v); F = np.array(F); G = np.array(G); x = v.copy()
def target(p, w):
    for l in gzip.open(D + 'targets/' + p + '.target.gz', 'rt'):
        if l[0] != '#' and l.strip(): i, *d = l.split(); x[int(i)] += w * np.array([float(t) for t in d])
for p, w in [('macrodetails/caucasian-male-old', 1), ('macrodetails/universal-male-old-averagemuscle-averageweight', 1), ('head/head-age-incr', .35), ('head/head-fat-decr', .35), ('nose/nose-hump-incr', .4), ('nose/nose-scale-vert-incr', .25)]:
    target(p, w)
for s in 'lr': target(f'cheek/{s}-cheek-bones-incr', .5)
x *= .1
W0 = json.load(open(D + 'rigs/standard/weights.default.json'))['weights']; R = json.load(open(D + 'rigs/standard/rig.default.json')); R = R.get('bones', R); cube = json.load(open(D + 'mesh_metadata/basemesh_vertex_groups.json'))
def pt(s): return np.mean([x[a:b + 1].mean(0) for a, b in cube[s['cube_name']]], 0) if s.get('strategy') == 'CUBE' else x[s['vertex_indices']].mean(0) if s.get('vertex_indices') else x[s['vertex_index']]
H = lambda n: pt(R[n]['head']); T = lambda n: pt(R[n]['tail']); nrm = lambda a: a / np.linalg.norm(a)

# ---------- where every joint of the knight is when he stands straight ----------
K = dict(hips=(0, .98, 0), spine=(0, 1.10, 0), chest=(0, 1.26, 0), neck=(0, 1.53, -.01), head=(0, 1.62, 0))
for s, e in (('L', 1), ('R', -1)): K.update({'arm' + s: (e * .195, 1.46, -.01), 'fore' + s: (e * .205, 1.17, -.015), 'hand' + s: (e * .205, .90, 0), 'thigh' + s: (e * .105, .95, 0), 'shin' + s: (e * .11, .52, .01), 'foot' + s: (e * .115, .09, -.01)})
BN = list(K); K = {k: np.array(p, float) for k, p in K.items()}
def bone(n):
    s = n[-1] if n[-2:] in ('.L', '.R') else ''; b = n.split('.')[0]
    for a, k in (('upperarm', 'arm'), ('lowerarm', 'fore'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'foot')):
        if b.startswith(a): return k + s
    if b in ('root', 'pelvis', 'spine05'): return 'hips'
    if b in ('spine04', 'spine03'): return 'spine'
    if b[:5] == 'spine' or b[:5] in ('breas', 'clavi', 'shoul'): return 'chest'
    return 'neck' if b.startswith('neck') else 'head'
W = np.zeros((len(x), len(BN)))
for n in W0:
    for a, b in W0[n]: W[int(a), BN.index(bone(n))] += b
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

# ---------- fists: the fingers close, one joint after the other ----------
def rot(a, t): a = nrm(a); c, s = np.cos(t), np.sin(t); C = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + s * C + (1 - c) * C @ C
hand = {}; x0 = x.copy()
for s in 'LR':
    w = H('wrist.' + s); kn = [H(f'finger{i}-1.{s}') for i in range(2, 6)]; d = nrm(np.mean(kn, 0) - w); k = kn[0] - kn[3]; k = nrm(k - d * (k @ d)); n = np.cross(d, k); n *= -np.sign(n[1]); hand[s] = (w, d, k, n); ax = np.cross(d, n); new = np.zeros_like(x); tot = np.zeros(len(x))
    for f in range(1, 6):
        M, t = np.eye(3), np.zeros(3)
        for j, a in enumerate((70, 88, 52) if f > 1 else (18, 34, 38)):
            b = f'finger{f}-{j + 1}.{s}'; h = H(b); r = rot(ax if f > 1 else nrm(ax * .75 + d * (.65 if s == 'L' else .65)), np.radians(a)); t = M @ (h - r @ h) + t; M = M @ r
            for i, q in W0[b]: new[int(i)] += q * (M @ x0[int(i)] + t); tot[int(i)] += q
    m = tot > 0; x[m] = new[m] + (1 - tot[m])[:, None] * x0[m]

# ---------- carry every part over to the knight's joints ----------
S0 = 1.08; eye0 = x[np.unique(F[G == 'helper-l-eye'])].mean(0); HEAD = np.array([0, 1.62 + .078, .073]) - (np.array([0, eye0[1], eye0[2]]) - H('head')) * S0; print('head joint moves by', HEAD - K['head'])  # his eyes under the brim of the helmet
src = {'hips': (H('spine05'), H('spine04')), 'spine': (H('spine04'), H('spine02')), 'chest': (H('spine02'), H('neck01')), 'neck': (H('neck01'), H('head')), 'head': None}
for s in 'LR': src.update({'arm' + s: (H('upperarm01.' + s), H('lowerarm01.' + s)), 'fore' + s: (H('lowerarm01.' + s), H('wrist.' + s)), 'hand' + s: None, 'thigh' + s: (H('upperleg01.' + s), H('lowerleg01.' + s)), 'shin' + s: (H('lowerleg01.' + s), H('foot.' + s)), 'foot' + s: None})
nxt = dict(hips='spine', spine='chest', chest='neck', neck='head')
for s in 'LR': nxt.update({'arm' + s: 'fore' + s, 'fore' + s: 'hand' + s, 'thigh' + s: 'shin' + s, 'shin' + s: 'foot' + s})
THICK = dict(hips=.98, spine=.98, chest=.95, neck=.98, arm=1.0, fore=1.0, thigh=1.0, shin=1.0)
def frame(a, b): a = nrm(a); b = nrm(b - a * (a @ b)); return np.stack([a, b, np.cross(a, b)], 1)
out = np.zeros_like(x)
for i, b in enumerate(BN):
    s = b[-1] if b[-1] in 'LR' else ''; e = 1 if s == 'L' else -1
    if b == 'head': h, M = H('head'), np.eye(3) * S0; out += W[:, i:i + 1] * (HEAD - K['head'])
    elif b.startswith('foot'): h = H('foot.' + s); d = T('foot.' + s) - h; d[1] = 0; M = frame(np.array([e * .10, 0, 1.]), np.array([0, 1., 0])) @ frame(d, np.array([0, 1., 0])).T * S0 * .98
    elif b.startswith('hand'): h, d, k, n = hand[s]; A = np.stack([d, k, n], 1); B = np.stack([[0, -1, 0], [0, 0, 1], [-e, 0, 0]], 1).astype(float); assert np.linalg.det(A) * np.linalg.det(B) > 0; M = B @ A.T * S0
    else:
        h, t = src[b]; d, D1 = t - h, K[nxt[b]] - K[b]; side = np.array([0, 0, 1.])
        if b.startswith('fore'): w, dd, k, n = hand[s]; P = frame(d, nrm(k + side)); Q = frame(D1, side)
        elif b[:3] in ('arm',): P = frame(d, side); Q = frame(D1, side)
        else: P, Q = frame(d, side), frame(D1, side)
        L = np.linalg.norm(D1) / np.linalg.norm(d); c = S0 * THICK[b.rstrip('LR') if s else b]; M = Q @ np.diag([L, c, c]) @ P.T
    out += W[:, i:i + 1] * (K[b] + (x - h) @ M.T)
x = out
# nothing of him may come through what is left of the armour: the helmet, the breastplate, the greaves and the bracer
def ss0(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def within(m, cx, cz, rx, rz):  # pull points back inside an oval, softly
    q = np.hypot((x[:, 0] - cx) / rx, (x[:, 2] - cz) / rz); s = np.where(q > .9, (.9 + .1 * np.tanh((q - .9) / .1)) / np.maximum(q, 1e-6), 1); s = 1 + (s - 1) * m; x[:, 0] = cx + (x[:, 0] - cx) * s; x[:, 2] = cz + (x[:, 2] - cz) * s
hm = W[:, BN.index('head')]; ly = x[:, 1] - 1.62; within(hm * ss0(.100, .125, ly), 0, .004, .094, .116); up = np.maximum(0, ly - .20); x[:, 1] -= hm * (up - .035 * np.tanh(up / .035)); within(hm * ss0(.17, .235, ly), 0, .0, .070, .09)
tr = W[:, [BN.index(b) for b in ('hips', 'spine', 'chest')]].sum(1); within(tr * ss0(1.50, 1.44, x[:, 1]) * ss0(.88, .93, x[:, 1]), 0, .005, .158, .122)
for s, e in (('L', 1), ('R', -1)): within(W[:, BN.index('shin' + s)] * ss0(.50, .46, x[:, 1]), e * .112, -.004, .048, .058); within(W[:, BN.index('fore' + s)] * ss0(1.13, 1.10, x[:, 1]), e * .205, -.008, .044, .046)

# ---------- the pieces ----------
def normals(p, f):
    n = np.zeros_like(p); a = np.cross(p[f[:, 2]] - p[f[:, 0]], p[f[:, 3]] - p[f[:, 1]])
    for i in range(4): np.add.at(n, f[:, i], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def smooth(p, f, k, lock=None):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); e = e[e[:, 0] != e[:, 1]]; c = np.bincount(np.r_[e[:, 0], e[:, 1]], minlength=len(p)).astype(float)
    for _ in range(k):
        s = np.stack([np.bincount(e[:, 0], p[e[:, 1], j], len(p)) + np.bincount(e[:, 1], p[e[:, 0], j], len(p)) for j in range(p.shape[1])], 1); p = np.where(c[:, None] > 0, .5 * p + .5 * s / np.maximum(c, 1)[:, None], p)
    return p
def ss(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
rg = np.random.default_rng(4); parts = []
def part(name, p, f, col, w):
    u = np.unique(f); r = np.full(len(p), -1); r[u] = np.arange(len(u)); f = r[f]; t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]; parts.append((name, p[u], normals(p[u], f), np.clip(col[u], 0, 1), w[u], t)); print(name, len(u), 'points', len(t), 'triangles', p[u].min(0).round(3), p[u].max(0).round(3))
hw = W[:, [BN.index('head'), BN.index('neck')]].sum(1); hd = W[:, [BN.index('handL'), BN.index('handR')]].sum(1); ft = W[:, [BN.index('footL'), BN.index('footR')]].sum(1); sh = W[:, [BN.index('shinL'), BN.index('shinR')]].sum(1)
body = F[G == 'body']; keep = (hw[body].max(1) > .02) | (hd[body].max(1) > .3); fb = body[keep]; n = normals(x, body)
cav = ((smooth(x, body, 6) - x) * n).sum(1); cav = np.clip(cav / .004, -1, 1)                   # hollow is positive
sk = np.tile([.200, .098, .062], (len(x), 1)); sk *= (1 - .55 * np.clip(cav, 0, 1) + .12 * np.clip(-cav, 0, 1))[:, None]
hx, hy, hz = x[:, 0], x[:, 1] - 1.62, x[:, 2]; head = W[:, BN.index('head')] > .5; red = np.exp(-((np.abs(hx) - .045)**2 + (hy - .06)**2) / .0009) * (hz > .05) + np.exp(-(hx**2 + (hy - .055)**2) / .0004) * (hz > .09)
sk = sk * (1 - .35 * red[:, None] * np.array([0, .7, .8])); sk *= rg.uniform(.92, 1.08, (len(x), 1))
E0 = {s: np.mean(x[np.unique(F[G == f'helper-{s.lower()}-eye'])], 0) for s in 'LR'}; print('eyes', E0)
for s in 'LR': ex, ey, ez = E0[s]; q = (x[:, 0] - ex)**2 / .021**2 + (x[:, 1] - ey)**2 / .014**2; sk *= (1 - .42 * np.exp(-q) * (hz > .04) * head)[:, None]; b = np.exp(-((x[:, 0] - ex * 1.05)**2 / .024**2 + (x[:, 1] - ey - .021 + 6 * (x[:, 0] - ex)**2)**2 / .0062**2)) * (hz > .05) * head; sk = sk * (1 - b[:, None]) + b[:, None] * .26
white = np.array([.27, .26, .24]) * rg.uniform(.7, 1.15, (len(x), 1)); back = head * np.clip(ss(.015, -.035, hz) * ss(-.03, .02, hy) + ss(.12, .15, hy), 0, 1); jaw = head * ss(.030, .010, hy) * ss(-.02, .02, hz) * (hz > -.01); hair = np.clip(back + jaw * .85, 0, 1)[:, None]; sk = sk * (1 - hair) + white * hair
part('flesh', x, fb, sk, W)
for s in 'LR':
    f = F[G == f'helper-{s.lower()}-eye']; u = np.unique(f); c = np.full((len(x), 3), .24); z = x[u, 2].max(); r = np.hypot(x[u, 0] - x[u][x[u, 2] > z - 1e-3][:, 0].mean(), x[u, 1] - E0[s][1]); c[u] = np.where((r < .0075)[:, None], [.025, .04, .06], [.24, .21, .19]); c[u[r < .0032]] = .004; part('eye', x, f, c, W)
cloth = F[G == 'helper-tights']; y = smooth(x, cloth, 3); n = normals(y, cloth); trunk = W[:, [BN.index(b) for b in ('hips', 'spine', 'chest')]].sum(1)
shoe = ss(.19, .17, y[:, 1]); y = y + n * (.004 + .006 * trunk + .004 * shoe)[:, None]; ns = rg.uniform(.9, 1.1, (len(x), 1)); c = np.stack([np.full(len(x), .4), .85 * (1 - .35 * np.exp(-((y[:, 1] - 1.12) / .05)**2) * trunk), ss(.90, .86, y[:, 1])], 1); c[:, :2] *= ns  # blue: 1 on the hose, 0 on the padded coat
arms = W[:, [BN.index(b + s) for b in ('arm', 'fore', 'hand') for s in 'LR']].sum(1); c[arms > .5, 2] = 0
low = y[cloth].mean(1)[:, 1] < .18; hands = hd[cloth].max(1) > .75; part('cloth', y, cloth[~low & ~hands], c, W); c[:, 0] = .08; c[:, 1] *= .7; part('boot', y, cloth[low], c, W)

# ---------- write ----------
buf = bytearray(); J = dict(asset=dict(version='2.0', generator='The Shadow Field'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='oldman', mesh=0)], meshes=[dict(primitives=[])], materials=[], accessors=[], bufferViews=[], buffers=[])
def acc(a, typ, ct, norm=False, tgt=34962, mm=False):
    while len(buf) % 4: buf.append(0)
    if tgt == 34962 and a.itemsize * a.shape[1] % 4: a = np.c_[a, np.zeros((len(a), 4 // a.itemsize - a.shape[1] % (4 // a.itemsize)), a.dtype)]
    J['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=tgt, **({'byteStride': a.itemsize * a.shape[1]} if tgt == 34962 else {}))); buf.extend(a.tobytes()); d = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=typ)
    if norm: d['normalized'] = True
    if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    J['accessors'].append(d); return len(J['accessors']) - 1
for name, p, n, c, w, t in parts:
    i = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, i, 1); q = np.round(q / q.sum(1, keepdims=True) * 255).astype(int); q[:, 0] += 255 - q.sum(1); i[q == 0] = 0
    if not any(m['name'] == name for m in J['materials']): J['materials'].append(dict(name=name))
    J['meshes'][0]['primitives'].append(dict(material=[m['name'] for m in J['materials']].index(name), indices=acc(t.astype('<u2').reshape(-1, 1), 'SCALAR', 5123, tgt=34963), attributes=dict(POSITION=acc(p.astype('<f4'), 'VEC3', 5126, mm=True), NORMAL=acc(np.round(n * 127).astype('i1'), 'VEC3', 5120, True), COLOR_0=acc(np.round(c * 65535).astype('<u2'), 'VEC3', 5123, True), JOINTS_0=acc(i.astype('u1'), 'VEC4', 5121), WEIGHTS_0=acc(q.astype('u1'), 'VEC4', 5121, True))))
J['nodes'][0]['extras'] = dict(bones=BN, at=[K[b].tolist() for b in BN]); J['buffers'] = [dict(byteLength=len(buf))]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); buf += b'\0' * (-len(buf) % 4)
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + buf); print(28 + len(j) + len(buf), 'bytes')
