"""Builds the Smoked King from the distance fields: light meshes, UVs, painted pictures, skin weights. python tools/king/build.py [texture size]   -> build/king/king.pkl and *.png"""
import sys, time, pickle; sys.path.insert(0, 'tools/king')
from field import *; import shapes as sh
from shapes import V, nrm
from PIL import Image
OUT = 'build/king/'; TS = int(sys.argv[1]) if len(sys.argv) > 1 else 2048; T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:4.0f}s]', *a, flush=True); rg = np.random.default_rng(4)
BN = [b[0] for b in sh.BONES]; BI = {n: i for i, n in enumerate(BN)}; HEAD = V([b[2] for b in sh.BONES]); parts = []; mirror = V([-1, 1, 1.]); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mixc = lambda a, b, t: a + (np.asarray(b) - a) * t[:, None]
def part(name, mat, v, f, uv=None, col=None, W=None, bone=None, of=None, n=None, flat=False):
    if flat: v = v[f].reshape(-1, 3); col = None if col is None else col[f].reshape(-1, 3); W = None if W is None else W[f].reshape(-1, W.shape[1]); f = np.arange(len(v)).reshape(-1, 3)
    parts.append(dict(name=name, mat=mat, v=v, n=vnormals(v, f) if n is None else n, f=np.asarray(f, 'i4'), uv=uv, col=col, W=W, bone=bone, of=of)); return parts[-1]
def merge(L):  # [(v, f, col, W)] -> one
    o = 0; F_ = []
    for l in L: F_.append(np.asarray(l[1]) + o); o += len(l[0])
    return np.concatenate([l[0] for l in L]), np.concatenate(F_), np.concatenate([l[2] for l in L]), (np.concatenate([l[3] for l in L]) if len(L[0]) > 3 and L[0][3] is not None else None)

# ---------- body ----------
@njit(parallel=True, fastmath=True)
def body_facts(P):
    o = np.empty((len(P), 9))
    for i in prange(len(P)):
        x, y, z = P[i]; a, dep, lip = sh.gash(x, y, z); w1, w2, r = worley(x * 22., y * 22., z * 22.); b, _ = sh.pinched(x, y, z); k1, k2, kr = worley(x * 13. + 2 * vn(x * 9., y * 9., z * 9.), y * 13., z * 13.)
        o[i] = (a, lip, sh.grill(x, y, z), sh.cavity(x, y, z) if y > 2.95 and z > .1 else 1., fbm(x * 1.7, y * 1.7, z * 1.7, 4), fbm(x * 6.5, y * 6.5, z * 6.5, 4), max(0., 1. - w1 / .30) if r > .80 else 0., b, math.exp(-((k2 - k1) / .09) ** 2))
    return o
def paint_body(P, N, ao):
    a, lip, gr, cav, n1, n2, fat, pin, crk = body_facts(P).T; y = P[:, 1]; c = np.tile(V([.76, .270, .165]), (len(P), 1)); c = mixc(c, [.56, .150, .100], ss(.46, .70, n1)); c = mixc(c, [.88, .44, .24], ss(.52, .30, n1) * .7 * ss(.35, .6, n2)); c = mixc(c, [.92, .64, .46], np.clip(fat * 1.6, 0, 1) * .55)
    c = mixc(c, [.34, .070, .050], ss(.62, .30, ao) * .65); mouthin = ss(.025, -.035, cav); char = np.clip(gr * 1.0 + pin * .42 + ss(.60, .74, n2) * ss(.40, .55, n1) * .65 + ss(.012, .03, lip) * .55, 0, 1) * (1 - mouthin); c = mixc(c, [.075, .042, .036], char * .93)
    c = mixc(c, [.30, .060, .030], ss(.05, .5, a)); c = mixc(c, [.07, .025, .020], ss(.5, .95, a) * crk); c = mixc(c, [.16, .035, .025], mouthin); ember = np.clip(ss(.45, .95, a) * (.35 + .75 * n2) * (1 - crk * .65), 0, 1); deep = ss(.72, .36, P[:, 2]); ember = np.maximum(ember, mouthin * (.10 + deep * (.55 + .6 * n2) * (1 - crk * .55)))
    ember = np.maximum(ember, gr * crk * ss(.55, .7, n2) * .5); c *= (.93 + .14 * n2)[:, None] * (.80 + .20 * ao)[:, None]; return c, np.stack([ao, np.clip(.27 + .22 * n2 + char * .42 + a * .4 - fat * .05, .16, .95), np.clip(ember, 0, 1)], 1)
def body_weights(P):
    W = np.full((len(P), len(BN)), 0.); side = np.where(P[:, 0] >= 0, 'L', 'R'); Q = np.abs(P * [1, 0, 0]) + P * [0, 1, 1]; y = P[:, 1]
    def capd(a, b, ra, rb): u = b - a; t = np.clip((Q - a) @ u / (u @ u), 0, 1); return np.linalg.norm(Q - a - t[:, None] * u, axis=1) - ra - (rb - ra) * t
    tor = np.minimum(capd(V([0, 1.9, 0.]), V([0, 3.93, 0.]), .80, .72), capd(V([0, 1.70, 0.]), V([.30, 1.72, 0.]), .40, .34)); g = np.exp(-np.maximum(tor, -.03) / .035); h, s, c, k = [ss(a, b, y) for a, b in ((1.75, 2.30), (2.30, 2.85), (2.80, 3.25), (9, 10))]
    W[:, BI['hips']] += g * (1 - h); W[:, BI['spine']] += g * h * (1 - s); W[:, BI['chest']] += g * s * (1 - c); hd = g * s * c; ax = Q[:, 0]; my = y - 3.27 + .30 * ax * ax; j = ss(.03, -.05, my) * ss(2.84, 2.98, y) * ss(.10, .42, P[:, 2]) * ss(.66, .44, ax); W[:, BI['jaw']] += hd * j; W[:, BI['head']] += hd * (1 - j)
    for (a, b, r0, r1, bn) in sh.LK:
        w = np.exp(-np.maximum(capd(a, b, r0, r1), -.03) / (.016 if bn[1:2].isdigit() else .035))
        for q in 'LR': W[:, BI[bn if bn == 'chest' else bn + q]] += w * (side == q)
    W /= W.sum(1, keepdims=True); d2 = lambda c, r: (((Q - c) / r) ** 2).sum(1); fr = ss(.0, .35, P[:, 2])  # soft parts that swell, scowl and shake take their share from the bones they sit on
    def share(b, w): nonlocal W; w = np.clip(w, 0, 1) * fr; W *= (1 - w)[:, None]; W[:, BI[b]] += w
    limb = W[:, [i for i, n in enumerate(BN) if n[-1] in 'LR']].sum(1); share('belly', .85 * np.exp(-d2(V([0, 2.28, .80]), V([.52, .42, .55]))) * (1 - limb)); lipw = .75 * ss(.02, .10, my) * ss(.30, .17, my) * ss(.46, .30, ax) * (y > 3.1); share('lip', lipw)
    for q in 'LR':
        m = side == q; share('cheek' + q, .85 * np.exp(-d2(V([.42, 3.40, .55]), V([.19, .17, .22]))) * m); a, b = V([.10, 3.80, .74]), V([.46, 3.95, .58]); u = b - a; t = np.clip((Q - a) @ u / (u @ u), 0, 1); share('brow' + q, .95 * np.exp(-(np.linalg.norm(Q - a - t[:, None] * u, axis=1) / .125) ** 2) * m)
    return W
def soften(W, f, it):
    import scipy.sparse as sp
    n = len(W); a = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); a = np.concatenate([a, a[:, ::-1]]); M = sp.csr_matrix((np.ones(len(a)), (a[:, 0], a[:, 1])), (n, n)); M = sp.diags(1 / np.maximum(np.asarray(M.sum(1)).ravel(), 1)) @ M
    for _ in range(it): W = .5 * W + .5 * (M @ W)
    return W
TB = field_tools(sh.body_mid); TF = field_tools(sh.body_fine); v, f = mesh(TB, (-3.0, -.05, -.95), (3.0, 4.72, 1.25), .0135); say('body', len(f)); face = ss(2.75, 3.0, v[:, 1]) * ss(.1, .4, v[:, 2]) * (np.abs(v[:, 0]) < .8); hand = ss(1.9, 2.05, np.abs(v[:, 0]) + (2.0 - v[:, 1]) * .5); v, f = decimate(v, f, 30000, np.clip(.30 + face * .45 + hand * .15, 0, 1)); v = pull(TB, v, None, .02, 2); n = vnormals(v, f); W = soften(body_weights(v), f, 2); say('light', len(f))
vm, fi, uv = unwrap(v, f, n, res=TS); im = bake(v[vm], fi, n[vm], uv, TF, paint_body, TS); [Image.fromarray(a).save(OUT + f'body_{k}.png') for a, k in zip(im, ('color', 'normal', 'mask'))]; part('body', 'sausage', v[vm], fi, uv, W=W[vm], n=n[vm]); say('body painted')

# ---------- bun: eight pieces on one picture ----------
@njit(parallel=True, fastmath=True)
def bun_facts(P):
    o = np.empty((len(P), 6))
    for i in prange(len(P)): x, y, z = P[i]; a, b = sh.bun_whole(x, y, z); q1, q2, r2 = worley(x * 3.1 + .3 * vn(x * 7., y * 7., z * 7.), y * 3.1, z * 3.1); s1, s2, sr = worley(x * 24., y * 24., z * 24.); o[i] = (-a, fbm(x * 1.5, y * 1.5, z * 1.5, 4), fbm(x * 8., y * 8., z * 8., 4), math.exp(-((q2 - q1) / .035) ** 2), max(0., 1. - s1 / .33) if sr > .62 else 0., vn(x * 40., y * 40., z * 40.))
    return o
def paint_bun(P, N, ao):
    dep, n1, n2, crk, dot, fine = bun_facts(P).T; crumb = ss(.008, .045, dep + (n2 - .5) * .03); c = np.tile(V([.80, .47, .175]), (len(P), 1)); c = mixc(c, [.56, .260, .080], ss(.45, .68, n1)); c = mixc(c, [.92, .67, .33], ss(.48, .30, n1) * .8); c = mixc(c, [.20, .090, .040], ss(.62, .76, n2) * .75); c = mixc(c, [.80, .60, .34], crk * .7 * (1 - crumb)); c = mixc(c, [.90, .80, .62], np.clip(dot * 2.4, 0, 1) * .75 * (1 - crumb) * ss(-.3, .5, N[:, 1] + .35))
    k = np.tile(V([.95, .80, .52]), (len(P), 1)); k = mixc(k, [.78, .52, .25], ss(.45, .75, n2)); k = mixc(k, [.99, .92, .72], ss(.45, .25, n2) * .6); k = mixc(k, [.46, .24, .10], ss(.55, .72, n1) * .6); c = c + (k - c) * crumb[:, None]; c *= (.94 + .12 * fine)[:, None] * (.66 + .34 * ao)[:, None]; return c, np.stack([ao, np.clip(.46 + .3 * n2 + crumb * .5, .3, .96), np.zeros(len(P))], 1)
BV, BF, BT = [], [], []; o = 0
for i in range(len(sh.CH)):
    a, b = sh.bun_piece(i); ta, tb = field_tools(a), field_tools(b); v, f = mesh(ta, (-1.95, .6, -1.45), (1.95, 4.5, 1.05), .019); v, f = decimate(v, f, 1900); BV.append(v); BF.append(f + o); BT.append(tb); o += len(v); say('bun piece', i, len(f), v.min(0).round(2), v.max(0).round(2))
v, f = np.concatenate(BV), np.concatenate(BF); n = vnormals(v, f); vm, fi, uv = unwrap(v, f, n, res=TS); im = None; cut = np.cumsum([0] + [len(x) for x in BV]); own = np.searchsorted(cut, vm[fi[:, 0]], 'right') - 1
from field import _raster
I = _raster(uv, fi, TS)
for i, t in enumerate(BT):
    q = bake(v[vm], fi[own == i], n[vm], uv, t, paint_bun, TS, .04); im = im or [np.array(a) for a in q]; m = (I >= 0) & (own[I] == i)
    for a, b in zip(im, q): a[m] = b[m]
from scipy.ndimage import distance_transform_edt
idx = distance_transform_edt(I < 0, return_distances=False, return_indices=True); [Image.fromarray(a[idx[0], idx[1]]).save(OUT + f'bun_{k}.png') for a, k in zip(im, ('color', 'normal', 'mask'))]; CARRY = ['chest', 'chest', 'spine', 'chest', 'chest', 'spine', 'chest', 'spine']
for i in range(len(BT)): g = fi[own == i]; u, inv = np.unique(g, return_inverse=True); part(f'bun{i}', 'bun', v[vm][u], inv.reshape(-1, 3), uv[u], bone=CARRY[i], n=n[vm][u])
say('bun painted')

# ---------- crown and fork on one picture ----------
@njit(parallel=True, fastmath=True)
def metal_facts(P):
    o = np.empty((len(P), 3))
    for i in prange(len(P)): x, y, z = P[i]; o[i] = (fbm(x * 3., y * 3., z * 3., 4), fbm(x * 15., y * 15., z * 15., 4), fbm(x * 24., y * 2.5, z * 24., 3))
    return o
def paint_crown(P, N, ao):
    a, b, _ = metal_facts(P).T; c = np.tile(V([.98, .76, .33]), (len(P), 1)); c = mixc(c, [.86, .58, .20], ss(.45, .7, a)); c = mixc(c, [.16, .090, .035], np.clip(ss(.62, .25, ao) * .8 + ss(.64, .78, b) * .5, 0, 1)); c = mixc(c, [1., .88, .52], ss(.5, .3, b) * ss(.75, 1, ao) * .6); return c, np.stack([ao, np.clip(.24 + .38 * b + ss(.8, .4, ao) * .35, .15, .9), np.zeros(len(P))], 1)
def paint_fork(P, N, ao):
    a, b, w = metal_facts(P).T; y = P[:, 1]; iron = np.maximum(ss(.90, .96, y), np.maximum(ss(.075, .055, np.abs(y - .62)), ss(-1.86, -1.90, y))); c = np.tile(V([.205, .125, .075]), (len(P), 1)); c = mixc(c, [.075, .045, .030], ss(.40, .62, w)); k = np.tile(V([.23, .215, .21]), (len(P), 1)); k = mixc(k, [.30, .150, .080], ss(.52, .68, b)); k = mixc(k, [.08, .070, .068], ss(.5, .7, a)); c = c + (k - c) * iron[:, None]; hot = ss(1.75, 2.55, y + (b - .5) * .5); c = mixc(c, [.32, .07, .03], hot * .8); c *= (.5 + .5 * ao)[:, None]; return c, np.stack([ao, np.clip(.80 - iron * .38 + (b - .5) * .4, .2, .95), hot * (.45 + .55 * b)], 1)
CT, FT = field_tools(sh.crown_mid), field_tools(sh.fork_mid); CB, FB = field_tools(sh.crown_fine), field_tools(sh.fork_fine)
v1, f1 = mesh(CT, (-1.05, 3.8, -1.05), (1.05, 5.25, 1.05), .0085); v1, f1 = decimate(v1, f1, 6500); v2, f2 = mesh(FT, (-.36, -2.1, -.16), (.36, 2.78, .26), .0085); v2, f2 = decimate(v2, f2, 3200); say('metal', len(f1), len(f2)); n1, n2 = vnormals(v1, f1), vnormals(v2, f2)
off = V([0, 20, 0]); v, f, n = np.concatenate([v1, v2 + off]), np.concatenate([f1, f2 + len(v1)]), np.concatenate([n1, n2]); vm, fi, uv = unwrap(v, f, n, res=1024); isf = vm[fi[:, 0]] >= len(v1); I = _raster(uv, fi, 1024); vv = v[vm] - off * (vm >= len(v1))[:, None]
q1 = bake(vv, fi[~isf], n[vm], uv, CB, paint_crown, 1024, .035); q2 = bake(vv, fi[isf], n[vm], uv, FB, paint_fork, 1024, .03); m = isf[distance_transform_edt(I < 0, return_distances=False, return_indices=True)[0], 0] if False else None
idx = distance_transform_edt(I < 0, return_distances=False, return_indices=True); w = isf[I[idx[0], idx[1]]][..., None]; [Image.fromarray(np.where(w, b, a)).save(OUT + f'metal_{k}.png') for a, b, k in zip(q1, q2, ('color', 'normal', 'mask'))]
for nm, s, mt, bn in (('crown', ~isf, 'gold', 'head'), ('fork', isf, 'iron', 'handR')): u, inv = np.unique(fi[s], return_inverse=True); part(nm, mt, vv[u], inv.reshape(-1, 3), uv[u], bone=bn, n=n[vm][u])
say('metal painted')

# ---------- small things made of tubes and balls, coloured by vertex ----------
def tube(P, r, seg=6, col=(.5, .5, .5), stripe=None, close=False, squash=None):
    P = np.asarray(P, float); m = len(P); r = np.broadcast_to(r, (m,)); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if close else np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; u = np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; vs, cs = [], []
    for i in range(m):
        u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u) + 1e-9; w = np.cross(T[i], u); a = np.arange(seg) / seg * 2 * np.pi; vs.append(P[i] + r[i] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w)); k = 1 if stripe is None else .72 + .42 * np.sin(L[i] * stripe + a); cs.append(np.clip(np.asarray(col) * np.reshape(k, (-1, 1)) * np.ones((seg, 1)), 0, 1))
    F_ = [];
    for i in range(m if close else m - 1):
        for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; c, d = ((i + 1) % m) * seg + (j + 1) % seg, ((i + 1) % m) * seg + j; F_ += [(a, b, c), (a, c, d)]
    if not close: F_ += [(0, j + 1, j) for j in range(1, seg - 1)] + [((m - 1) * seg, (m - 1) * seg + j, (m - 1) * seg + j + 1) for j in range(1, seg - 1)]
    v = np.concatenate(vs); f = np.array(F_); nn = vnormals(v, f); g = (nn * (v - np.repeat(P, seg, 0))).sum(); return v, (f if g > 0 else f[:, ::-1]), np.concatenate(cs)
def ball(c, r, seg=12, col=(.5, .5, .5)):
    a = np.linspace(0, np.pi, seg // 2 + 1); b = np.arange(seg) / seg * 2 * np.pi; v = V([[np.sin(p) * np.cos(q), np.cos(p), np.sin(p) * np.sin(q)] for p in a for q in b]); F_ = []
    for i in range(seg // 2):
        for j in range(seg): p, q = i * seg + j, i * seg + (j + 1) % seg; F_ += ([(p, q + seg, q)[::1]] if False else []) + ([(p, q, q + seg)] if i else []) + ([(p, q + seg, p + seg)] if i < seg // 2 - 1 else [])
    F_ = np.array(F_); vv = v * r + c; return vv, F_, np.tile(np.asarray(col, float), (len(vv), 1))
def out_to(tools, C, D, r0):  # from far out along D, back to the surface
    t = np.full(len(D), r0)
    for _ in range(60): t -= np.clip(tools[1](C + D * t[:, None]), -.05, .08) * .8
    return t
TWN = V([.40, .29, .17]); bits = []
def wrap(C, A, R0, r, turns=2, col=TWN):
    X = nrm(np.cross(A, [.2, .3, 1.])); Y = np.cross(A, X); m = 26 * turns; a = np.linspace(.3, .3 + turns * 2 * np.pi, m); t = np.linspace(-.022, .022, m) + .010 * np.sin(a * 2.3); D = np.cos(a)[:, None] * X + np.sin(a)[:, None] * Y; B = C + A * t[:, None]; d = out_to(TB, B, D, R0); P = B + D * (d + r * .35)[:, None]; L = [tube(P, r, 5, col, 260)]
    k = P[0] + D[0] * .012; L.append(ball(k, V([1, 1, 1]) * r * 1.9, 8, col * .9))
    for s in (1, -1): e = np.linspace(0, 1, 6)[:, None]; L.append(tube(k + D[0] * e * .10 + A * s * e * .13 + V([0, -.16, 0]) * e ** 2, r * np.linspace(1, .55, 6), 5, col, 260))
    return L
for s in (V([1, 1, 1.]), mirror):
    for c, a, w in sh.PINCH: bits += wrap(c * s, nrm(a * s), w * 1.7, .017)
v, f, c, _ = merge(bits); part('twine', 'twine', v, f, col=c, W=body_weights(v))
a = np.linspace(0, 2 * np.pi, 160, endpoint=False); D = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); B = np.stack([0 * a, 1.80 + .05 * np.cos(a) + .015 * np.sin(a * 3), 0 * a], 1); R = out_to(TB, B, D, 1.3); R = np.convolve(np.r_[R[-6:], R, R[:6]], np.ones(13) / 13, 'valid') + .02; bits = []
for k in (0, np.pi): h = a * 34 + k; bits.append(tube(B + D * (R + .022 * np.cos(h))[:, None] + V([0, 1, 0]) * (.022 * np.sin(h))[:, None], .030, 5, TWN * 1.12, 120, True))
kn = B[0] + D[0] * (R[0] + .03); bits += [ball(kn, V([.085, .060, .055]), 10, TWN), ball(kn + [.05, -.03, .01], V([.05, .05, .05]), 8, TWN)]
for s, l in ((1, .52), (-1, .40)): e = np.linspace(0, 1, 9)[:, None]; bits.append(tube(kn + V([s * .07, 0, .03]) * np.sin(e * 2.4) + V([0, -l, .02]) * e, np.r_[np.full(7, .026), .034, .018], 6, TWN * 1.1, 120)); 
v, f, c, _ = merge(bits); w = np.zeros((len(v), len(BN))); q = ss(1.72, 1.40, v[:, 1]); w[:, BI['clothF1']] = q; w[:, BI['hips']] = 1 - q; part('belt', 'twine', v, f, col=c, W=w)
bits = []; 
for low in (0, 1):
    for i, x in enumerate(np.linspace(-.315, .315, 10 - low)):
        my = .150 * math.sqrt(max(.05, 1 - (x / .40) ** 2)) + .012; l = rg.uniform(.085, .15) * (1.15 if i in (2, 7) else 1) * (.75 if abs(x) > .27 else 1); s = 1 if low else -1; p = V([x + rg.normal() * .008, 3.27 - .30 * x * x - s * my, .735 - .42 * x * x]); e = np.linspace(0, 1, 6)[:, None]; P = p + V([rg.normal() * .012, s * l, -.012]) * e + V([0, 0, .02]) * np.sin(e * 3.14); r = np.array([.030, .033, .029, .022, .013, .003]) * rg.uniform(.9, 1.3); v, f, c = tube(P, r, 7, (1, 1, 1)); h = np.repeat(e[:, 0], 7)[:, None]; c = V([.30, .17, .07]) * (1 - h) ** 2 + V([.80, .69, .48]) * (1 - (1 - h) ** 2); w = np.zeros((len(v), len(BN))); w[:, BI['jaw' if low else 'head']] = 1; bits.append((v, f, c, w))
v, f, c, w = merge(bits); part('teeth', 'teeth', v, f, col=c, W=w)
bits = []
for s in (1, -1):
    ce = V([s * .265, 3.672, .640]); v, f, _ = ball(ce, V([.110] * 3), 24); g = nrm([-s * .06, -.10, 1.]); u = np.arccos(np.clip((v - ce) / .110 @ g, -1, 1)); c = np.tile(V([.30, .03, .006]), (len(v), 1)); c = mixc(c, [1., .22, .015], ss(.95, .62, u)); c = mixc(c, [1., .62, .10], ss(.60, .34, u)); c = mixc(c, [1., .93, .50], ss(.32, .10, u)); w = np.zeros((len(v), len(BN))); w[:, BI['head']] = 1; bits.append((v, f, c, w))
v, f, c, w = merge(bits); part('eyes', 'eye', v, f, col=c, W=w)
bits = []; P_ = 2 * np.pi / 8  # stones
for k in range(8): a = k * P_; h = .125; d = V([np.sin(a), 0, np.cos(a)]); t = V([np.cos(a), 0, -np.sin(a)]); r = sh.CROWN_R + .016 * h + .012 * math.sin(a * 3) + .030; c0 = d * r; c0[1] = sh.CROWN_Y + h - .12 * c0[2] - .02 * c0[0]; ring = [c0 + t * .058 * np.cos(q) + V([0, .062, 0]) * np.sin(q) for q in np.arange(8) / 8 * 2 * np.pi]; mid = [c0 + d * .030 + t * .030 * np.cos(q) + V([0, .032, 0]) * np.sin(q) for q in np.arange(8) / 8 * 2 * np.pi]; v = V(ring + mid + [c0 + d * .036]); f = [t_ for j in range(8) for t_ in ((j, (j + 1) % 8, 8 + (j + 1) % 8), (j, 8 + (j + 1) % 8, 8 + j), (8 + j, 8 + (j + 1) % 8, 16))]; f = np.array(f); f = f if (vnormals(v, f)[16] @ d) > 0 else f[:, ::-1]; bits.append((v, f, np.tile(V([.42, .012, .020]) * rg.uniform(.8, 1.2), (17, 1))))
v, f, c, _ = merge(bits); part('gems', 'gem', v, f, col=c, bone='head', of='crown', flat=True)
@njit(fastmath=True)
def _bun(x, y, z): a, b = sh.bun_whole(x, y, z); return smax(a, b, .035)
@njit(fastmath=True)
def _crust(x, y, z): return sh.bun_whole(x, y, z)[0]
TU = field_tools(_crust); IRN = V([.17, .155, .15])
for s, pc in ((1, 'bun1'), (-1, 'bun4')):
    bits = []; ce = lambda y: V([s * 1.02, y, .0]); a = np.linspace(-.62, 2.75, 44); D = np.stack([s * np.sin(a), 0 * a, np.cos(a)], 1); C = np.tile(ce(2.64), (len(a), 1)); r = out_to(TU, C, D, 1.3); r = np.convolve(np.r_[r[0], r[0], r, r[-1], r[-1]], np.ones(5) / 5, 'valid') + .004; pr = [(-.085, -.02), (-.085, .020), (-.06, .028), (.06, .028), (.085, .020), (.085, -.02)]; v = np.concatenate([C + D * (r + o_)[:, None] + V([0, h, 0]) for h, o_ in pr]); m = len(a); f = np.array([t for k in range(5) for i in range(m - 1) for t in ((k * m + i, k * m + i + 1, (k + 1) * m + i + 1), (k * m + i, (k + 1) * m + i + 1, (k + 1) * m + i))]); g = (vnormals(v, f)[2 * m:4 * m] * np.tile(D, (2, 1))).sum(); f = f if g > 0 else f[:, ::-1]; c = np.tile(IRN, (len(v), 1)) * rg.uniform(.75, 1.2, (len(v), 1)); bits.append((v, f, c))
    for i in range(2, m, 5): bits.append(ball(C[i] + D[i] * (r[i] + .03), V([.026] * 3), 8, IRN * 1.25))
    yy = 2.27 + .10 * np.sin(np.linspace(0, 3.1, 200)); a = np.linspace(-.95, 2.6, 200); D = np.stack([s * np.sin(a), 0 * a, np.cos(a)], 1); C = np.stack([np.full(200, s * 1.02), yy, 0 * a], 1); r = out_to(TU, C, D, 1.3) + .035; P = C + D * r[:, None]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = np.arange(.06, L[-1], .118)
    for j, l in enumerate(at):
        i = min(198, int(np.searchsorted(L, l))); T = nrm(P[min(199, i + 3)] - P[max(0, i - 3)]); N_ = D[i] if j % 2 else np.cross(T, D[i]); N_ = nrm(N_ - T * (N_ @ T) + .25 * np.cross(T, N_)); q = np.arange(10) / 10 * 2 * np.pi; bits.append(tube(P[i] + T * (np.cos(q) * .088)[:, None] + N_ * (np.sin(q) * .050)[:, None], .0185, 5, IRN * rg.uniform(.8, 1.3), None, True))
    v, f, c, _ = merge(bits); part('chain' + ('L' if s > 0 else 'R'), 'chain', v, f, col=c, bone='chest', of=pc)
say('bits')

# ---------- wings ----------
BLK = V([.030, .026, .028]); bone_w = lambda n, seq: (lambda w: w)(None)
def rib(K, bones, u):  # a point on a curve through the joints K at u (0..1), and the weights of the bones between them
    K = np.asarray(K); m = len(K) - 1; x = np.clip(u, 0, 1) * m; i = np.minimum(x.astype(int), m - 1); t = x - i; p = K[i] * (1 - t)[:, None] + K[i + 1] * t[:, None]; bow = np.zeros_like(p); w = np.zeros((len(u), len(BN)))
    if m == 2: b = 2 * u * (1 - u); q = K[0] * ((1 - u) ** 2)[:, None] + (K[1] * 2 - (K[0] + K[2]) / 2) * b[:, None] + K[2] * (u ** 2)[:, None]; p = q
    for k in range(m):  # soft change at each joint
        c = np.clip(1 - np.abs(x - k - .5) - 0, 0, 1); g = np.where(np.abs(x - k - .5) < .38, 1, np.clip((.62 - np.abs(x - k - .5)) / .24, 0, 1)); g = np.where((k == 0) & (x < .5), 1, g); g = np.where((k == m - 1) & (x > m - .5), 1, g); w[:, BI[bones[k]]] += g
    return p, w / w.sum(1, keepdims=True)
for s, m in (('L', V([1, 1, 1.])), ('R', mirror)):
    B = []; K = [sh.W0, sh.W1, sh.W2]; u = np.linspace(0, 1, 15); knob = lambda u, at, a, w: a * np.exp(-((u - at) / w) ** 2)
    def add(P, r, w, seg=7): v, f, c = tube(P, r, seg, BLK); v = v * m; f = f if s == 'L' else f[:, ::-1]; B.append((v, f, c * rg.uniform(.6, 1.5, (len(v), 1)), np.repeat(w, seg, 0)))
    for k in (0, 1): P = K[k] * (1 - u)[:, None] + K[k + 1] * u[:, None] + V([0, .05, 0]) * np.sin(u * np.pi)[:, None] * (-1 if k else 1); w = np.zeros((15, len(BN))); w[:, BI[('wa', 'wb')[k] + s]] = 1; add(P, (.115 - .02 * k) - .035 * np.sin(u * np.pi) + knob(u, 1, .03, .12) + knob(u, 0, .02, .12), w, 8)
    for i, q in enumerate(sh.WF): u2 = np.linspace(0, 1, 20); P, w = rib(q, (f'w{i + 1}a{s}', f'w{i + 1}b{s}'), u2); e = q[2] - q[1]; hook = nrm(e); P = P + (V([0, -.10, .02]) + hook * .10) * (np.clip((u2 - .93) / .07, 0, 1) ** 1.5)[:, None]; add(P, .066 * (1 - u2) ** .7 + .006 + knob(u2, .5, .022, .045) + knob(u2, 0, .02, .06) + knob(u2, .93, .010, .03) + .012 * (1 - u2), w)
    u3 = np.linspace(0, 1, 9); P = sh.W2 + V([.16, .50, .0]) * u3[:, None] + V([-.20, 0, .10]) * (np.sin(u3 * np.pi) * .7 + 0)[:, None] + V([.16, 0, .06]) * (u3 ** 3)[:, None]; w = np.zeros((9, len(BN))); w[:, BI['wb' + s]] = 1; add(P, .085 * (1 - u3) ** .8 + .004, w)
    v, f, c, w = merge(B); part('wingbone' + s, 'wingbone', v, f, col=c, W=w)
    nu, nv = 17, 9; VS, UV, WW, FF = [], [], [], []; o = 0; uu = np.linspace(0, 1, nu); ribs = [rib(q, (f'w{i + 1}a{s}', f'w{i + 1}b{s}'), uu) for i, q in enumerate(sh.WF)]; body = V([.50, 2.20, -.80]); K = [sh.W2, sh.W1, sh.W0, body]; ribs.append(rib(K, ('wb' + s, 'wa' + s, 'chest'), uu))
    for p in range(3):
        (A, wa), (Bq, wb) = ribs[p], ribs[p + 1]
        for j in range(nv): t = j / (nv - 1); P = A * (1 - t) + Bq * t; P = P + V([0, 0, -1.]) * (.16 * np.sin(t * np.pi) * np.sin(uu * 1.9) * (1 + .5 * (p == 2)))[:, None]; VS.append(P * m); WW.append(wa * (1 - t) + wb * t); UV.append(np.stack([np.full(nu, (p + .006 + .988 * t) / 3), .004 + uu * .992], 1))
        for j in range(nv - 1):
            for i in range(nu - 1): a = o + j * nu + i; b = a + nu; FF += [(a, b, b + 1), (a, b + 1, a + 1)] if s == 'L' else [(a, b + 1, b), (a, a + 1, b + 1)]
        o += nu * nv
    part('wing' + s, 'wing', np.concatenate(VS), np.array(FF), np.concatenate(UV), W=np.concatenate(WW))
@njit(parallel=True, fastmath=True)
def paint_wing(N):
    o = np.zeros((N, N, 4))
    for j in prange(N):
        for i in range(N):
            U = (i + .5) / N * 3.; p = math.floor(U); t = U - p; u = (j + .5) / N; sx = t * (1.0 + u * 2.6) * 1.1; sy = u * 4.2; q = p * 7.; e = 1.02 - .30 * 4 * t * (1 - t) + .13 * (fbm(t * 6. + q, u * 3., 1., 4) - .5) * 2; n = fbm(sx * 2.4 + q, sy * 1.7, 4., 5); hole = (n - (.775 - .17 * sst(.35, 1., u))) * 9.; edge = (e - u) * 14. + (n - .5) * 5.; al = min(1., max(0., min(edge, .9 - hole)))
            if t < .03 or t > .97: al = max(al, 1. if u < .97 else al)
            wx = sx * 1.7 + .5 * fbm(sx * 3. + q, sy * 3., 2., 3); wy = sy * .9 + .5 * fbm(sx * 3., sy * 3. + q, 6., 3); k1, k2, r = worley(wx + q, wy, .5); vein = math.exp(-((k2 - k1) / .045) ** 2) * sst(.54, .72, fbm(sx * 1.2 + q, sy * .9, 9., 3)); g1, g2, _ = worley(wx * 3. + q, wy * 3., 1.5); vein = max(vein, .45 * math.exp(-((g2 - g1) / .05) ** 2) * sst(.58, .74, fbm(sx * 1.2 + q, sy * .9, 9., 3))); o[j, i, 0] = vein; o[j, i, 1] = n; o[j, i, 2] = .35 + .65 * fbm(sx * 5. + q, sy * 5., 3., 4) * (1 - .4 * u); o[j, i, 3] = al
    return o
Image.fromarray(np.clip(paint_wing(1024) * 255, 0, 255).astype('u1'), 'RGBA').save(OUT + 'wing_pack.png')

# ---------- loincloth ----------
for nm, sg, top, low in (('F', 1, .62, .60), ('B', -1, .85, .78)):
    nu, nv = 15, 13; VS, UV, WW = [], [], []
    for j in range(nv):
        t = j / (nv - 1); y = 1.80 - t * (1.80 - low)
        for i in range(nu):
            a = (i / (nu - 1) * 2 - 1); th = a * top; k = int((th * sg % (2 * np.pi)) / (2 * np.pi) * 160) % 160 if sg > 0 else int(((np.pi + th) % (2 * np.pi)) / (2 * np.pi) * 160) % 160; r = R[k] + .012; p = V([math.sin(th) * r * (1 - .22 * t), y, sg * (math.cos(th) * r * (1 - .10 * t) + (.035 + .05 * t) * math.sin(a * 9 + 1) * min(1, t * 3))]); p[0] *= 1 if sg > 0 else -1; VS.append(p); UV.append([(i / (nu - 1) * .96 + .02) / 2 + (0 if sg > 0 else .5), .01 + t * .98]); w = np.zeros(len(BN)); x = t * 2.2; w1 = np.clip(x / .8, 0, 1); w2 = np.clip((x - .9) / .9, 0, 1); w[BI['hips']] = 1 - w1; w[BI[f'cloth{nm}1']] = w1 * (1 - w2); w[BI[f'cloth{nm}2']] = w1 * w2; WW.append(w)
    f = np.array([t for j in range(nv - 1) for i in range(nu - 1) for a in [j * nu + i] for t in ((a, a + nu, a + nu + 1), (a, a + nu + 1, a + 1))]); v = V(VS); f = f if (vnormals(v, f)[:, 2] * sg).sum() > 0 else f[:, ::-1]; part('cloth' + nm, 'cloth', v, f, V(UV), W=V(WW))
@njit(parallel=True, fastmath=True)
def paint_cloth(N):
    o = np.zeros((N, N, 4))
    for j in prange(N):
        for i in range(N): u = (i + .5) / N * 2; t = (j + .5) / N; n = fbm(u * 5., t * 5., 1., 4); s = fbm(u * 26., t * 2.0, 5., 3); w = .5 + .25 * math.sin(i * 1.6) + .25 * math.sin(j * 1.6); d = .55 + .5 * n; b = sst(.6, .95, t + (n - .5) * .5); r_, g_, b_ = .300 * d, .050 * d, .070 * d; o[j, i, 0] = (r_ * (1 - b) + .05 * b) * (.8 + .4 * w); o[j, i, 1] = (g_ * (1 - b) + .028 * b) * (.8 + .4 * w); o[j, i, 2] = (b_ * (1 - b) + .025 * b) * (.8 + .4 * w); q = u - math.floor(u); o[j, i, 3] = min(1., max(0., (1.02 - .42 * s - t) * 12.)) * (1. if .03 + .05 * n < q < .97 - .05 * n or t < .1 else 0.) * (0. if n > .70 and t > .35 else 1.)
    return o
Image.fromarray(np.clip(paint_cloth(512) ** (1 / 1.35) * [255, 255, 255, 255], 0, 255).astype('u1'), 'RGBA').save(OUT + 'cloth_color.png')
GC = sh.at(.37, 0, .155) * mirror; GY = nrm(sh.HW * mirror); GX = nrm(sh.AD * mirror); GX = nrm(GX - GY * (GX @ GY)); GZ = np.cross(GX, GY)  # the fork lies across his palm, prongs on the thumb's side
pickle.dump(dict(parts=parts, fork=(GC, GX, GY, GZ), bones=[(n, p, h.tolist()) for n, p, h in sh.BONES]), open(OUT + 'king.pkl', 'wb')); say('done, triangles', sum(len(p['f']) for p in parts), {p['name']: len(p['f']) for p in parts})
