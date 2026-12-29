"""Carves the king's mountain (outside, mouth, tunnel, hall, pillars, all in one piece) and the cliffs of the castle's island.
Run: python3 tools/castle/rocks.py [mountain] [island]   (needs numpy, scipy, scikit-image, fast-simplification)
Places follow js/layout.js. Axes: x is l (to the right when you walk in), y is up, z is s (toward the field)."""
import sys, os
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification as fs
import glb
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'assets')
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return mix(b, a, h) + k * h * (1 - h)

def broken(P, size, seed, up=.55, tilt=.55, box=130):
    """Flat faces in every direction, like split rock: metres to push the surface out"""
    g = np.random.default_rng(seed); n = int((box / size) ** 2 * (60 * up / size) * 1.1) + 8; s = np.array([1, up, 1]); C = g.uniform([-box / 2, -8, -box / 2], [box / 2, 54, box / 2], (n, 3)); _, i = cKDTree(C * s).query(P * s, workers=-1); T = g.normal(0, tilt, (n, 3)); T[:, 1] *= .35
    return ((P - C[i]) * T[i]).sum(1) + g.uniform(-.28, .28, n)[i] * size
def soft(P, size, seed):
    g = np.random.default_rng(seed); G = nd.zoom(g.standard_normal((24, 24, 24)), 1, mode='grid-wrap'); return nd.map_coordinates(G, (P / size).T % 24, order=1, mode='grid-wrap')

def mesh(F, lo, step, n, colour):
    L, k = nd.label(F > 0); w = np.bincount(L.ravel()); F = np.where((L > 0) & (w[L] < 900), -.5, F); L, k = nd.label(F <= 0); w = np.bincount(L.ravel()); F = np.where((L > 0) & (w[L] < 900), .5, F) # no crumbs in the air, no bubbles in the rock
    v, f, _, _ = marching_cubes(F, 0.0)
    G = np.gradient(nd.gaussian_filter(F, .7)); N = -np.stack([nd.map_coordinates(g, v.T, order=1) for g in G], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    S = (F > 0).astype('f4'); ao = np.ones(len(v))
    for r, w in ((2, .30), (5, .42), (11, .42)): B = nd.uniform_filter(S, 2 * r + 1, mode='nearest'); ao -= w * np.clip((nd.map_coordinates(B, (v + N * r * .8).T, order=1, mode='nearest') - .14) * 2.0, 0, 1)
    dense = v * step + lo; tree = cKDTree(dense); v2, f2 = fs.simplify(dense.astype('f4'), f.astype('i4'), target_count=n, agg=7); _, i = tree.query(v2, k=6, workers=-1); N2 = N[i[:, :3]].sum(1); N2 /= np.linalg.norm(N2, axis=1, keepdims=True) + 1e-9; a = ao[i].mean(1)
    a0, b0, c0 = (v2[f2[:, k]] for k in range(3)); fn = np.cross(b0 - a0, c0 - a0); 
    if (fn * N2[f2[:, 0]]).sum() < 0: f2 = f2[:, ::-1]
    print(len(dense), '->', len(v2), 'corners', len(f2), 'faces', v2.min(0), v2.max(0)); return dict(v=v2, f=f2, n=N2, c=np.c_[np.clip(a, .12, 1), colour(v2)])
def grid(lo, hi, step): ax = [np.arange(a, b + step / 2, step) for a, b in zip(lo, hi)]; X, Y, Z = np.meshgrid(*ax, indexing='ij'); return X.astype('f4'), Y.astype('f4'), Z.astype('f4')
def pushed(F, X, Y, Z, band, *layers):
    """adds the broken faces only near the surface, where they count"""
    m = np.abs(F) < band; P = np.stack([X[m], Y[m], Z[m]], 1).astype(float); F = F.copy(); F[m] += sum(k * w(P) for k, w in layers); return F

# ---------- the mountain ----------
HALL, TUNNEL, FOOT = 25, 5.6, 52
PILLARS = [(np.cos(np.radians(a * e)) * 18.8, np.sin(np.radians(a * e)) * 18.8) for a in (38, 78, 116, 148) for e in (1, -1)]
def mountain(step=.5):
    lo = np.array([-61., -2.5, -61.]); X, Y, Z = grid(lo, (61, 56, 63), step); g = np.random.default_rng(3); r = np.hypot(X, Z)
    sys.path.insert(0, os.path.join(HERE, '..', 'forge')); import lair; out = lair.field(X, Y, Z)  # the slabs and the brow
    for k in range(20):  # fallen blocks at the foot
        a = g.uniform(.24, 6.04); d = FOOT + g.uniform(-2, 2.5); s = g.uniform(.9, 2.6); D = np.stack([X - np.sin(a) * d, (Y - s * .25) * 1.2, Z - np.cos(a) * d], -1); M = np.linalg.qr(g.normal(size=(3, 3)))[0]; b = np.abs(D @ M.astype('f4')); out = np.maximum(out, s * .8 - np.maximum(b.max(-1), b.sum(-1) * .62))
    # what is hollow
    k = r / (HALL + 1.0); hall = np.minimum((1 - k ** 4 - (np.maximum(Y, 0) / 25) ** 2) * 9, Y + .5); fl = sm(43, 55, Z); way = np.minimum((1 - (X / (6.6 + 1.9 * fl * sm(1.5, 5, Y))) ** 2 - (np.maximum(Y, 0) / (12.4 + 1.6 * fl)) ** 2) * 4.2, np.minimum(Z - 18, Y + .5)); shaft = np.minimum(4.0 + np.maximum(0, Y - 34) * .12 + .5 * np.sin(np.arctan2(X, Z) * 3) - r, Y - 15)
    k2 = r / (HALL + 4.6); out = np.maximum(out, np.minimum((1 - k2 ** 4 - (np.maximum(Y, 0) / 28.8) ** 2) * 9, Y + 2)); air = np.maximum(smax(hall, way, .8), shaft); air = pushed(air, X, Y, Z, 4, (1, lambda P: np.clip(broken(P, 5.5, 31), -.15, 1.9)), (.6, lambda P: np.clip(broken(P, 2.2, 32), -.3, 1.0)), (.10, lambda P: soft(P, .9, 33)))
    # pillars, hanging stones, rubble along the wall
    solid = np.full_like(air, -9.)
    for s, l in PILLARS: d = np.hypot(X - l + .25 * np.sin(Y * .5 + s), Z - s + .25 * np.sin(Y * .42 + l)); solid = np.maximum(solid, 1.12 + .9 * np.exp(-np.maximum(Y, 0) / 1.1) + .16 * np.maximum(0, Y - 6) + .012 * np.maximum(0, Y - 6) ** 2 - d)
    for i in range(46): a, d = g.uniform(0, 6.283), g.uniform(7, 23); x, z = np.sin(a) * d, np.cos(a) * d; roof = 25 * np.sqrt(max(0, 1 - (d / 26) ** 4)); h = g.uniform(1.6, 5.5); solid = np.maximum(solid, np.where(Y > 8, .16 + .20 * (Y - roof + h) - np.hypot(X - x, Z - z), -9))
    for i in range(44): a = g.uniform(.34, 5.94); d = g.uniform(24.6, 26); s = g.uniform(.6, 1.7); D = np.stack([X - np.sin(a) * d, Y, Z - np.cos(a) * d], -1); M = np.linalg.qr(g.normal(size=(3, 3)))[0]; b = np.abs(D @ M.astype('f4')); solid = np.maximum(solid, s - np.maximum(b.max(-1), b.sum(-1) * .62))
    solid = np.where(Y > 27, -9, solid); solid = pushed(solid, X, Y, Z, 2.5, (.42, lambda P: np.clip(broken(P, 2.4, 41), -.9, .9)), (.10, lambda P: soft(P, .8, 42)))
    F = np.maximum(np.minimum(out, -air), np.where(air > -1.2, np.minimum(solid, 9), -9)); F = np.maximum(F, np.where((air > -1.2) & (r < HALL + 2), -9, -9))
    F[:, 0] = -1; F[0] = F[-1] = -1; F[:, :, 0] = F[:, :, -1] = -1; F[:, -1] = -1
    def colour(v):
        r = np.hypot(v[:, 0], v[:, 2]); y = v[:, 1]; k = r / (HALL + 2.6); inside = (k ** 4 + (np.maximum(y, 0) / 27.2) ** 2 < 1.0) | (r < 6.5) & (y > 10) & (y < 41); way = (np.abs(v[:, 0]) < 8.4) & (y < 14.4) & (v[:, 2] > 15); day = np.where(inside, 0, 1.); day = np.where(way, sm(40, 53.5, v[:, 2]), day); day = np.where((r < 6.5) & (y > 22), sm(26, 41, y), day); return np.c_[day, sm(9, 1.5, y) * day, np.ones(len(v))]
    p = mesh(F, lo, step, 80000, colour); c = colour(p['v']); far = (c[:, 0] > .95) & (np.hypot(p['v'][:, 0], p['v'][:, 2]) > 8); q = lair.normals(p['v'][far].astype(float)); w = (q * p['n'][far]).sum(1) > .35; k = np.nonzero(far)[0][w]; n = p['n'][k] * .35 + q[w] * .65; p['n'][k] = n / np.linalg.norm(n, axis=1, keepdims=True);  keep = p['v'][p['f']][:, :, 1].max(1) > -.3; p['f'] = p['f'][keep]; return lair.skin(p, OUT)

# ---------- the island ----------
def island(step=.4):
    lo = np.array([-66., -11., -66.]); X, Y, Z = grid(lo, (66, 5.4, 66), step); r = np.hypot(X, Z); a = np.arctan2(X, Z); e = 53.5 + 2.6 * np.sin(a * 5) + 1.6 * np.sin(a * 9 + 1); g = np.random.default_rng(5)
    drop = e - r; F = np.minimum(drop * .85 + (1.5 - Y) * .30, (1.55 + .5 * np.sin(a * 13) - Y) * .9); F = pushed(F, X, Y, Z, 4, (1.15, lambda P: np.clip(broken(P, 6, 51, .8, .6, 140), -2.2, 2.4)), (.8, lambda P: np.clip(broken(P, 2.4, 52, .8, .6, 140), -1.1, 1.1)), (.14, lambda P: soft(P, 1.0, 53)))
    for i in range(34):
        q = g.uniform(.24, 6.04); d = g.uniform(56, 64); s = g.uniform(.8, 2.9) * (1.2 if d < 60 else .8); D = np.stack([X - np.sin(q) * d, (Y + 6.6) * 1.15, Z - np.cos(q) * d], -1); M = np.linalg.qr(g.normal(size=(3, 3)))[0]; b = np.abs(D @ M.astype('f4')); F = np.maximum(F, s - np.maximum(b.max(-1), b.sum(-1) * .62))
    F = np.where(r < 46, -1, F); F = np.minimum(F, np.where(Z > 0, np.maximum(np.abs(X) - 6.4, -.35 - Y + np.where(np.abs(X) < 6.6, 0, 9)), 9)); F[:, 0] = F[:, -1] = -1
    return mesh(F, lo, step, 30000, lambda v: np.c_[np.ones(len(v)), sm(-4.2, -6.4, v[:, 1]), np.ones(len(v))])

if __name__ == '__main__':
    for k in sys.argv[1:] or ['mountain', 'island']:
        glb.write(f'{OUT}/{k}.glb', {k: globals()[k]()}); print(k, os.path.getsize(f'{OUT}/{k}.glb') // 1024, 'KB')
        if k == 'mountain': # how far the rock reaches at knee height, every 6 degrees: goes into EDGE in js/layout.js
            j, acc = glb.read(f'{OUT}/{k}.glb'); N = j['nodes'][0]; p = j['meshes'][0]['primitives'][0]; v = acc(p['attributes']['POSITION']).astype(float) * N['scale'][0] + np.array(N['translation']); f = acc(p['indices']).reshape(-1, 3).astype(int); g = np.random.default_rng(0); i = np.repeat(np.arange(len(f)), 6); q = np.r_[v, (v[f[i]] * g.dirichlet([1, 1, 1], len(i))[:, :, None]).sum(1)]
            r, a = np.hypot(q[:, 0], q[:, 2]), np.degrees(np.arctan2(q[:, 0], q[:, 2])) % 360; m = (q[:, 1] > .5) & (q[:, 1] < 2.4); print([round(float(max([0, *r[m & (np.abs((a - i * 6 + 180) % 360 - 180) < 3.4)]])), 1) for i in range(60)])
