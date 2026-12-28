"""The outside of the king's mountain: long slabs of split rock that lean on each other up to the summit, and over the mouth a heavy brow of blocks. Used by tools/castle/rocks.py; x is l, y up, z is s (toward the field)."""
from kit import *
from field import _raster
J = dict(fastmath=True, cache=True); G = np.random.default_rng(17); FOOT = 52
def peak(s, l):
    r = np.hypot(s, l); t = max(0, 1 - r / FOOT); return 47 * t ** .82 - 1.2
def slabs():
    o = []
    for rad, n, dp in ((46, 40, 5.6), (38.5, 33, 6), (30.5, 26, 6), (22, 19, 6), (14, 12, 6), (7.5, 7, 6)):
        for i in range(n):
            a = (i + G.uniform(-.25, .25)) / n * 2 * np.pi + rad; a = (a + np.pi) % (2 * np.pi) - np.pi
            if rad > 40 and abs(a) < .13: continue
            r = rad + G.uniform(-1.6, 1.6); w = np.pi * rad / n * G.uniform(.75, 1.35) + (.5 if rad > 10 else 2); h = peak(np.cos(a) * r * .84, np.sin(a) * r * .84) * (G.uniform(.74, 1.18) if rad > 10 else G.uniform(.80, 1.02)) + G.uniform(1, 6)
            o.append((a, r, w, dp * G.uniform(.85, 1.2), h, G.uniform(.20, .42), G.uniform(-.16, .16), G.uniform(-2.1, -.8), G.uniform(-1.1, 1.1), G.uniform(-.35, .35)))
    return np.array(o)
S = slabs(); S = np.c_[S, np.sin(S[:, 0]), np.cos(S[:, 0]), np.cos(S[:, 9]), np.sin(S[:, 9])]
# the brow: blocks beside and above each other: middle, half sizes, turned
B = np.array([(-6.6, 17.6, 47.6, 3.5, 3.9, 7.4, .22, .10), (-.6, 19.0, 48.6, 3.6, 3.7, 7.6, -.06, -.05), (5.9, 18.0, 48.0, 3.7, 4.1, 7.6, -.20, -.12), (-10.6, 10.5, 46.6, 3.1, 11.5, 7.0, .16, .13), (10.8, 10.8, 46.8, 3.2, 12.0, 7.2, -.14, -.14), (-4.2, 24.5, 42.5, 4.6, 4.2, 7.0, .30, .06), (4.6, 25.4, 42.0, 4.8, 4.6, 7.0, -.26, -.10), (.5, 30.0, 36.0, 5.2, 5.6, 7.0, .1, .08), (-15.6, 7.0, 46.0, 3.4, 8.2, 6.4, .34, .16), (15.9, 7.4, 46.0, 3.5, 8.8, 6.4, -.32, -.18)])
B = np.c_[B, np.cos(B[:, 6]), np.sin(B[:, 6]), np.cos(B[:, 7]), np.sin(B[:, 7])]
@njit(**J)
def h1(i, j, k, s): n = (i * 374761393 + j * 668265263 + k * 1274126177 + s * 977) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
@njit(**J)
def split(x, y, z, f, s, up=.6):  # flat faces in every direction, like split rock: -1..1
    x *= f; y *= f * up; z *= f; i = math.floor(x); j = math.floor(y); k = math.floor(z); b = 9.; v = 0.
    for p in range(-1, 2):
        for q in range(-1, 2):
            for r in range(-1, 2):
                u = int(i) + p; w = int(j) + q; t = int(k) + r; dx = x - u - h1(u, w, t, s); dy = y - w - h1(u, w, t, s + 1); dz = z - t - h1(u, w, t, s + 2); d = dx * dx + dy * dy + dz * dz
                if d < b: b = d; v = dx * (h1(u, w, t, s + 3) - .5) * 1.7 + dy * (h1(u, w, t, s + 4) - .5) * 1.1 + dz * (h1(u, w, t, s + 5) - .5) * 1.7 + (h1(u, w, t, s + 6) - .5) * .9
    return v
@njit(**J)
def rock(x, y, z):  # above zero is rock
    r = math.sqrt(x * x + z * z); d = (r - FOOT * .93) * .7 ; t = max(0., 1. - r / (FOOT * .97)); d = max(d, (y - 46. * t ** .86 + 2.) * .62)
    for i in range(len(S)):
        s = S[i]; p = z * s[11] + x * s[10] - s[1] + (y * s[5]); u = x * s[11] - z * s[10] + y * s[6]; p, u = p * s[12] - u * s[13], p * s[13] + u * s[12]; e = max(max(abs(p) - s[3], abs(u) - s[2]) * .92, (y - s[4] - s[7] * p * .75 - s[8] * u) * .62)
        e = max(e, (abs(p) - s[3] + abs(u) - s[2] + 1.5) * .66)
        if e < d: d = e
    for i in range(len(B)):
        b = B[i]; px = x - b[0]; py = y - b[1]; pz = z - b[2]; px, pz = px * b[8] - pz * b[9], px * b[9] + pz * b[8]; px, py = px * b[10] + py * b[11], -px * b[11] + py * b[10]; pz += .16 * py; e = max(max(abs(px) - b[3], abs(py) - b[4]), abs(pz) - b[5]); e = max(e, (abs(px) - b[3] + abs(pz) - b[5] + 1.3) * .7, (abs(py) - b[4] + abs(pz) - b[5] + 1.5) * .7, (py - b[4] * .75 + .50 * pz + (.45 if i % 2 else -.45) * px) * .75)
        if e < d: d = e
    d = max(d, (r - FOOT - 5.2) * .9)
    if abs(d) < 4.: d += .95 * split(x, y, z, .17, 3, .22) + .55 * split(x, y, z, .40, 5, .30) + .16 * split(x, y, z, 1.05, 7)
    return -d
@njit(parallel=True, fastmath=True)
def field(X, Y, Z):
    o = np.empty(X.shape, np.float32)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            for k in range(X.shape[2]): o[i, j, k] = rock(X[i, j, k], Y[i, j, k], Z[i, j, k])
    return o

@njit(parallel=True, fastmath=True)
def normals(P, e=.12):
    o = np.empty(P.shape)
    for i in prange(len(P)):
        x, y, z = P[i]; a = rock(x - e, y, z) - rock(x + e, y, z); b = rock(x, y - e, z) - rock(x, y + e, z); c = rock(x, y, z - e) - rock(x, y, z + e); m = math.sqrt(a * a + b * b + c * c) + 1e-9; o[i, 0] = a / m; o[i, 1] = b / m; o[i, 2] = c / m
    return o
@njit(fastmath=True)
def finer(x, y, z): return -rock(x, y, z) + .10 * split(x, y, z, 2.3, 11, .5) + .05 * (fbm(x * 3., y * 3., z * 3., 3) - .5)
def skin(p, out, N=2048):
    """Unwraps what is seen from outside and paints it from the sculpted field: relief (which way the rock faces, in the mountain's own axes) and tint (128 is neutral). Alpha 0 in the colours marks these faces."""
    import os; from PIL import Image; from scipy.ndimage import distance_transform_edt
    v, f, n, c = p['v'].astype(float), p['f'], p['n'], p['c']; r = np.hypot(v[:, 0], v[:, 2]); open_ = (c[:, 1] > .9) & (r > 8) & (v[:, 1] > -.6); e = open_[f].all(1); used = np.unique(f[e]); re = np.full(len(v), -1); re[used] = np.arange(len(used)); vm, fi, uv = unwrap(v[used], re[f[e]], n[used], 2, N, 6.); src = used[vm]; I = _raster(uv, fi, N); yx = np.argwhere(I >= 0); t = I[yx[:, 0], yx[:, 1]]
    A, B, C = (uv[fi[t, k]] * N - .5 for k in range(3)); x, y = yx[:, 1].astype(float), yx[:, 0].astype(float); den = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0]); b1 = ((x - A[:, 0]) * (C[:, 1] - A[:, 1]) - (y - A[:, 1]) * (C[:, 0] - A[:, 0])) / den; b2 = ((B[:, 0] - A[:, 0]) * (y - A[:, 1]) - (B[:, 1] - A[:, 1]) * (x - A[:, 0])) / den; W = np.clip(np.stack([1 - b1 - b2, b1, b2], 1), 0, 1); W /= W.sum(1, keepdims=True)
    P = sum(v[src[fi[t, k]]] * W[:, k:k + 1] for k in range(3)); Ns = sum(n[src[fi[t, k]]] * W[:, k:k + 1] for k in range(3)); Ns /= np.linalg.norm(Ns, axis=1, keepdims=True) + 1e-9; T = field_tools(finer); Q = pull(T, P, Ns, .5, 3); Nf = T[2](Q, .05); off = np.linalg.norm(Q - P, axis=1); bad = np.clip((off - .5) / .5, 0, 1) + ((Nf * Ns).sum(1) < .1); bad = np.clip(bad, 0, 1)[:, None]; Nf = Nf * (1 - bad) + Ns * bad; Nf /= np.linalg.norm(Nf, axis=1, keepdims=True) + 1e-9
    cav = np.zeros(len(P))
    for d, w in ((.12, .5), (.35, .6), (1.1, .5)): cav += w * np.clip(1 - T[1](Q + Nf * d) / d, -.6, 1)
    edge = np.clip(1 - T[1](Q - Nf * .3) / -.3, 0, 1); cav *= 1 - bad[:, 0]; g = np.array([0.]) ; tone = np.clip(1.04 - .55 * np.clip(cav, 0, 1.3) + .45 * edge * (1 - bad[:, 0]), .25, 1.7); warm = (T[1](Q * .31 + 40.) * .13) % 1.; warm = np.abs(warm - .5) * 2; col = tone[:, None] * (1 + (warm - .5)[:, None] * np.array([.10, .02, -.09])); idx = distance_transform_edt(I < 0, return_distances=False, return_indices=True)
    for name, a, q in (('rock_relief', Nf * .5 + .5, 84), ('rock_tint', col * .5, 72)): im = np.zeros((N, N, 3), 'u1'); im[yx[:, 0], yx[:, 1]] = np.clip(a * 255 + .5, 0, 255).astype('u1'); to = os.path.join(out, 'castle', name + '.webp'); o = Image.fromarray(im[idx[0], idx[1]]); o = o.resize((N // 2, N // 2), Image.LANCZOS) if name == 'rock_tint' else o; o.save(to, quality=q); print(name, os.path.getsize(to) // 1024, 'KB')
    stay = np.unique(f[~e]); r2 = np.full(len(v), -1); r2[stay] = np.arange(len(stay)); c2 = c[src].copy(); c2[:, 3] = 0
    return dict(v=np.r_[v[stay], v[src]], n=np.r_[n[stay], n[src]], c=np.r_[c[stay], c2], uv=np.r_[np.zeros((len(stay), 2)), uv], f=np.r_[r2[f[~e]], fi + len(stay)])
