"""The best armor and the best sword: dragon heads, scales, horns, fins and claws, one part for every joint of the knight.
Run: python3 tools/castle/forged.py   (writes assets/forged.glb; colours: glow, shade, horn, bright metal)"""
import os, sys
import numpy as np
import fast_simplification as fs
import glb, statue, peek
from statue import rot
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'assets', 'forged.glb'); parts = {}
def normals(v, f): a, b, c = (v[f[:, k]] for k in range(3)); fn = np.cross(b - a, c - a); n = np.zeros_like(v); [np.add.at(n, f[:, k], fn) for k in range(3)]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def add(node, v, f, c, R=np.eye(3), t=(0, 0, 0), k=1.0, both=False):
    v = (v * np.asarray(k)) @ np.asarray(R).T + np.asarray(t); parts.setdefault(node, []).append((v, f, c))
    if both: m = node[:-1] + 'R' if node.endswith('L') else node; parts.setdefault(m, []).append((v * [-1, 1, 1], f[:, ::-1], c))
def flat(v, glow=0, ao=1, horn=0, metal=0): c = np.zeros((len(v), 4)); c[:, 0] = glow; c[:, 1] = ao; c[:, 2] = horn; c[:, 3] = metal; return c

# ---------- a dragon's head with its mouth open, looking along z ----------
def head(jaw, faces):
    j, acc = glb.read(os.path.join(HERE, '..', '..', 'assets', 'dragon.glb')); N = j['nodes']; J = [N[k]['name'] for k in j['skins'][0]['joints']]; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; at = lambda i: np.array(N[i].get('translation', [0, 0, 0]), float) + (at(par[i]) if i in par else 0); idx = {n['name']: i for i, n in enumerate(N) if 'name' in n}; H, W = at(idx['head']), at(idx['jaw']); V, F, C, n = [], [], [], 0; ia, ib = J.index('head'), J.index('jaw')
    for m in j['meshes']:
        for p in m['primitives']:
            kind = j['materials'][p['material']]['name']
            if not kind.startswith('dragon') or 'mem' in kind: continue
            a = p['attributes']; v = acc(a['POSITION']).astype(float); ji, w = acc(a['JOINTS_0']).astype(int), acc(a['WEIGHTS_0']).astype(float); w /= w.sum(1, keepdims=True); wh, wj = (w * (ji == ia)).sum(1), (w * (ji == ib)).sum(1); keep = wh + wj > .5; f = acc(p['indices']).reshape(-1, 3).astype(int); f = f[keep[f].all(1)]
            if not len(f): continue
            q = np.where((wj > .5)[:, None], (v - W) @ rot(jaw, 0, 0).T + W, v) - H; c = flat(q, glow=1 if 'eye' in kind else .9 if 'tongue' in kind else 0, horn=1 if 'horn' in kind else 0); u = np.unique(f); r = np.full(len(q), -1); r[u] = np.arange(len(u)); q, c, f = q[u], c[u], r[f]
            tgt = max(200, int(faces * (.55 if 'skin' in kind else .37 if 'horn' in kind else .04))); q, i = np.unique(np.round(q, 4), axis=0, return_inverse=True); f = i.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
            if len(f) > tgt: q, f = fs.simplify(q.astype('f4'), f.astype('i4'), target_count=tgt, agg=5); q = q.astype(float)
            V.append(q); F.append(f + n); C.append(np.repeat(c[:1], len(q), 0)); n += len(q)
    v, f, c = np.concatenate(V), np.concatenate(F), np.concatenate(C); m = c[:, 0] == 0; inner = np.exp(-(((v - [0, -.12, .30]) / [.10, .12, .30]) ** 2).sum(1)); c[m, 0] = np.where(normals(v, f)[m, 1] * np.sign(v[m, 1] + .1) < -.55, np.clip(inner[m] * 1.5, 0, 1), 0) * (1 - c[m, 2]); return v, f, c

# ---------- plates like big scales, horns, claws ----------
def plate(w, h, bulge=.35, tip=1.6, thick=.006, ridge=.10, lift=0., nu=8, nv=7):
    """hangs down from its top edge (y 0 to -h), bulging toward +z; the lower rim glows a little underneath"""
    U, T = np.meshgrid(np.linspace(-1, 1, nu + 1), np.linspace(0, 1, nv + 1)); half = w / 2 * np.where(T < .45, .86 + .14 * np.sin(T / .45 * 1.57), np.maximum(.03, 1 - (np.maximum(0, T - .45) / .55) ** tip) ** .8); x = U * half; y = -T * h; z = bulge * w * (1 - U ** 2) * .5 + ridge * w * np.exp(-np.abs(U) * 7) + lift * h * T ** 1.6; top = np.stack([x, y, z], -1).reshape(-1, 3); low = top - [0, 0, thick]; n = len(top); k = nu + 1
    q = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(nv) for i in range(nu)]; f = [t for a, b, c, d in q for t in ((a, d, c), (a, c, b))]; f += [(b + n, c + n, a + n) for a, c, b in f]; rim = [i for i in range(k)] + [j * k + nu for j in range(1, nv + 1)] + [nv * k + i for i in range(nu - 1, -1, -1)] + [j * k for j in range(nv - 1, 0, -1)]; m = 2 * n; edge = np.concatenate([top[rim], low[rim]]); r = len(rim); f += [t for i in range(r) for t in ((m + i, m + (i + 1) % r, m + r + (i + 1) % r), (m + i, m + r + (i + 1) % r, m + r + i))]
    v = np.concatenate([top, low, edge]); c = flat(v); c[:n, 1] = np.clip(.35 + T.reshape(-1) * 1.1, 0, 1); c[n:2 * n, 0] = .30 * (1 - T.reshape(-1)); c[m:, 0] = .10; return v, np.array(f), c
def horn(P, r, n=9, glow=0., horn_=1.):
    """a tapering tube along the points P"""
    P = np.array(P, float); t = np.linspace(0, 1, 12); s = np.linspace(0, 1, len(P)); K = np.stack([np.interp(t, s, P[:, k]) for k in range(3)], 1)
    for _ in range(2): K[1:-1] = (K[:-2] + K[1:-1] * 2 + K[2:]) / 4
    D = np.gradient(K, axis=0); D /= np.linalg.norm(D, axis=1, keepdims=True); a = np.cross(D, [.31, .1, .95]); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(D, a); q = np.linspace(0, 2 * np.pi, n, endpoint=False); R = r * (1 - t ** 1.5) ** .9 * (1 + .10 * np.sin(t * 38)) + .0008; v = (K[:, None] + R[:, None, None] * (np.cos(q)[None, :, None] * a[:, None] + np.sin(q)[None, :, None] * b[:, None])).reshape(-1, 3); f = np.array([t_ for j in range(11) for i in range(n) for t_ in ((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n), (j * n + i, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))])
    c = flat(v, horn=horn_); u = np.repeat(t, n); c[:, 0] = glow * (1 - u) ** 2; c[:, 1] = .5 + .5 * u; vol = (v[f[:, 0]] * np.cross(v[f[:, 1]], v[f[:, 2]])).sum(); 
    if (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * (v[f].mean(1) - np.repeat(K[:-1], 2 * n, 0))).sum() < 0: f = f[:, ::-1]
    return v, f, c
def around(node, y, r, angles, w, h, tilt=-10, both=True, z0=0., x0=0., **k): # a row of plates round an axis; angle 0 looks forward, 90 to the left hand's outside
    for a in angles: A = np.radians(a); R = rot(0, a, 0) @ rot(tilt, 0, 0); add(node, *plate(w, h, **k), R, (x0 + np.sin(A) * r, y, z0 + np.cos(A) * r), both=both)

def armor():
    big, small = head(38, 5200), head(14, 3600)
    # chest: the head pushed flat into the breast plate, so that it does not stand in the way
    add('chest', *big, rot(-24, 0, 0), (0, .150, .062), (.92, .80, .46)); around('chest', .02, .150, (-62, -31, 31, 62), .115, .155, -8, both=False, z0=.012, bulge=.3); around('chest', -.045, .152, (-48, -16, 16, 48), .115, .13, -10, both=False, z0=.012, bulge=.3); around('chest', .235, .125, (-140, 140, -110, 110), .10, .16, -14, both=False, bulge=.3)
    # shoulders: a skull on each, over layers of scales
    add('pauldL', *small, rot(0, 42, 0) @ rot(-20, 0, 16), (.030, .085, -.020), (.62, .62, .42), both=True)
    for y, r, h in ((.03, .118, .15), (-.045, .112, .14), (-.115, .098, .13)): around('pauldL', y, r, (22, 62, 102, 142), .115, h, -24, bulge=.35, lift=.10)
    # helmet: two great horns, a crown of spikes, plates over the brow and the neck
    add('head', *horn([(.075, .165, .02), (.150, .215, -.015), (.205, .290, -.075), (.195, .385, -.150), (.150, .455, -.185)], .034), both=True); add('head', *horn([(.092, .105, -.015), (.165, .115, -.06), (.205, .16, -.125), (.205, .225, -.175)], .022), both=True); add('head', *horn([(.10, .03, .02), (.150, .02, -.03), (.175, .05, -.09)], .015), both=True)
    for x, z, h in ((0, .125, .15), (.042, .112, .115), (.078, .075, .085)): add('head', *horn([(x, .195 - x * .5, z), (x * 1.2, .235 - x * .3 + h * .3, z + .012), (x * 1.5, .235 + h - x * .3, z - .035)], .014, 7), both=x > 0)
    for i in range(4): add('head', *horn([(0, .245 - i * .035, .02 - i * .055), (0, .285 - i * .035, -.02 - i * .06), (0, .30 - i * .045, -.075 - i * .065)], .016, 7))
    around('head', .185, .112, (-42, 0, 42), .10, .10, -30, both=False, z0=.012, bulge=.4); around('head', .06, .108, (120, 160, 200, 240), .10, .13, -20, both=False, bulge=.35, lift=.15)
    around('neck', .075, .118, (100, 130, 160, 200, 230, 260), .085, .13, 194, both=False, bulge=.35, lift=.25); around('neck', .02, .125, (-40, 0, 40), .10, .10, -30, both=False)
    # forearms: scales, and fins that sweep back
    for y in (.02, -.045, -.11): around('foreL', y, .058, (-60, 0, 60, 120, 180), .072, .105, -14, bulge=.4, lift=.10)
    for y, l in ((-.02, .15), (-.075, .125), (-.13, .095)): add('foreL', *horn([(.050, y, -.03), (.085, y + .02, -.065), (.105, y + l * .6, -.085 - l * .35)], .015, 7), both=True)
    for x in (-.03, 0, .03): add('handL', *horn([(.045, -.03, x), (.075, -.055, x * 1.2), (.075, -.10, x * 1.35)], .010, 6), both=True)
    # belt and thighs: layers that follow the legs
    around('hips', .075, .178, (-105, -75, -45, -15, 15, 45, 75, 105), .105, .15, -12, both=False, bulge=.3, lift=.12); add('hips', *small, rot(12, 0, 0), (0, .055, .135), (.30, .30, .16))
    for y, h in ((.045, .16), (-.045, .16), (-.135, .17)): around('thighL', y, .098, (-12, 32, 76, 120), .115, h, -13, z0=.012, x0=.012, bulge=.32, lift=.10)
    # knees, shins, feet with claws
    add('shinL', *horn([(0, .045, .075), (.004, .075, .125), (.008, .145, .150)], .026, 8), both=True); around('shinL', .06, .078, (-45, 0, 45), .085, .12, -16, z0=.008); 
    for y in (-.05, -.13, -.21): around('shinL', y, .070, (-40, 0, 40, 90), .085, .13, -9, bulge=.35, lift=.08)
    for x in (-.034, .002, .038): add('footL', *horn([(x, -.055, .185), (x * 1.15, -.045, .245), (x * 1.25, -.092, .300)], .017, 7), both=True)
    for z, y in ((.03, .005), (.09, -.018), (.15, -.04)): add('footL', *plate(.11, .085, bulge=.55, lift=.05), rot(-62, 0, 0), (.004, y + .012, z), both=True)
    add('footL', *horn([(0, .0, -.05), (0, .015, -.095), (0, .07, -.135)], .014, 7), both=True)

def sword():
    n, m = 60, 14; T, U = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(-1, 1, m + 1), indexing='ij'); y = .09 + T * .815; g = np.random.default_rng(4); nick = np.interp(np.linspace(0, 1, n + 1), np.linspace(0, 1, 22), g.uniform(-.006, .003, 22))[:, None]
    half = (.050 + .012 * np.sin(T * 9.4) * (1 - T) + .012 * np.exp(-((T - .16) / .08) ** 2)) * np.where(T < .72, 1, np.maximum(0, 1 - (np.maximum(0, T - .72) / .28) ** 1.7)) + nick * (T < .9) + .0006; x = U * half; d = .0105 * (1 - T * .55) * (1 - np.abs(U) ** 1.3) - .0062 * np.exp(-(x / .010) ** 2) * (T < .93) + .0004; V, F, C = [], [], []; k = m + 1
    for s in (1, -1):
        v = np.stack([x, y, d * s], -1).reshape(-1, 3); f = np.array([t for j in range(n) for i in range(m) for t in ((j * k + i, j * k + i + 1, (j + 1) * k + i + 1), (j * k + i, (j + 1) * k + i + 1, (j + 1) * k + i))]); c = flat(v, metal=1); river = np.exp(-((x + .006 * np.sin(T * 23)) / (.013 + .006 * np.sin(T * 31))) ** 2) * (T < .96); c[:, 0] = np.clip(river + .35 * np.exp(-((1 - np.abs(U)) / .12) ** 2) * (T > .25), 0, 1).reshape(-1); add('sword', v, f if s > 0 else f[:, ::-1], c)
    v, f, c = head(36, 7000); add('sword', v, f, c, rot(0, 180, 0) @ rot(-90, 0, 0), (0, -.012, -.012), (.42, .30, .34)) # its brow toward the one who looks, the blade out of its mouth
    # wings for a guard, both ways
    W = np.array([(.02, .0), (.075, .045), (.150, .085), (.215, .075), (.190, .040), (.195, .0), (.150, .008), (.135, -.045), (.095, -.018), (.060, -.055), (.02, -.03)]); e = len(W); cen = np.array([[.09, .015]]); P = np.concatenate([W, cen]); top = np.c_[P, np.full(e + 1, .006)]; top[-1, 2] = .012; low = top * [1, 1, -1]; v = np.concatenate([top, low]); f = [t for i in range(e) for t in ((i, (i + 1) % e, e), (e + 1 + (i + 1) % e, e + 1 + i, 2 * e + 1))]; f += [t for i in range(e) for t in ((i, e + 1 + i, e + 1 + (i + 1) % e), (i, e + 1 + (i + 1) % e, (i + 1) % e))]; f = np.array(f); f = f if normals(v, f)[e, 2] > 0 else f[:, ::-1]; c = flat(v); c[e, 0] = c[-1, 0] = .22; add('sword', v, f, c, both=True)
    for tip in ((.215, .075), (.195, 0), (.135, -.045), (.060, -.055)):
        for s in (1, -1): add('sword', *horn([(.02, .0, .006 * s), (tip[0] * .5 + .02, tip[1] * .4 + .028, .011 * s), (tip[0] * 1.06, tip[1] * 1.06, .004 * s)], .0085, 6, horn_=.35), both=True)
    # the grip in scales, claws that hold an eye
    for j in range(9): 
        for i in range(5): a = i * 72 + j * 36; add('sword', *plate(.026, .034, bulge=.35, nu=4, nv=4, thick=.002), rot(0, a, 0) @ rot(-9, 0, 0), (np.sin(np.radians(a)) * .0145, -.028 - j * .0185, np.cos(np.radians(a)) * .0145))
    q = np.linspace(0, np.pi, 11); w = np.linspace(0, 2 * np.pi, 16, endpoint=False); v = np.array([(np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)) for a in q for b in w]); f = np.array([t for j in range(10) for i in range(16) for t in ((j * 16 + i, (j + 1) * 16 + (i + 1) % 16, (j + 1) * 16 + i), (j * 16 + i, j * 16 + (i + 1) % 16, (j + 1) * 16 + (i + 1) % 16))]); c = flat(v, glow=1); c[:, 0] = np.where(np.abs(v[:, 0]) < .16, 0, 1); f = f if (normals(v, f) * v).sum() > 0 else f[:, ::-1]; add('sword', v, f, c, t=(0, -.232, 0), k=.0225)
    for i in range(5): a = i * 1.2566 + .3; s, z = np.sin(a), np.cos(a); add('sword', *horn([(s * .012, -.196, z * .012), (s * .031, -.222, z * .031), (s * .024, -.262, z * .024)], .0075, 6))

if __name__ == '__main__':
    armor(); sword(); D = {}
    for k, L in parts.items():
        n = np.cumsum([0] + [len(v) for v, _, _ in L]); v = np.concatenate([a for a, _, _ in L]); f = np.concatenate([b + n[i] for i, (_, b, _) in enumerate(L)]); c = np.concatenate([a for _, _, a in L]); D['a_' + k] = dict(v=v, f=f, n=normals(v, f), c=c)
    print({k: len(p['f']) for k, p in D.items()}, sum(len(p['f']) for p in D.values())); glb.write(OUT, D); print(os.path.getsize(OUT) // 1024, 'KB')
    C = dict(hips=(0, .98, 0), handL=(.205, .9, 0), foreL=(.205, 1.17, -.015), pauldL=(.195, 1.46, -.01), chest=(0, 1.26, 0), neck=(0, 1.53, -.01), head=(0, 1.62, 0), thighL=(.105, .95, 0), shinL=(.11, .52, .01), footL=(.115, .09, -.01)); V, F, n = [], [], 0
    j, acc = glb.read(os.path.join(HERE, '..', '..', 'assets', 'knight.glb')); at = lambda k: np.array(C[k]) if k in C else np.array(C[k[:-1] + 'L']) * [-1, 1, 1]
    for k, p in D.items():
        if k != 'a_sword': V.append(p['v'] + at(k[2:])); F.append(p['f'] + n); n += len(p['v'])
    for q in j['nodes']:
        if 'mesh' in q and q['name'][2:] in C or q['name'][2:-1] + 'L' in C and 'mesh' in q:
            for p in j['meshes'][q['mesh']]['primitives']:
                if j['materials'][p['material']]['name'] in ('steel', 'mail', 'void'): V.append(acc(p['attributes']['POSITION']) + at(q['name'][2:])); F.append(acc(p['indices']).reshape(-1, 3).astype(int) + n); n += len(V[-1])
    v, f = np.concatenate(V), np.concatenate(F); s = D['a_sword']; peek.sheet('/tmp/f.png', [peek.shot(v, f, y, -4, 760) for y in (0, 40, 180)] + [peek.shot(s['v'], s['f'], 0, 0, 760, np.c_[s['c'][:, 0] * 2 + .3, s['c'][:, 0] + .3, np.full(len(s['v']), .3)])])
