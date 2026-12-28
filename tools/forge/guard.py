"""The stone dragon that guards the bridge, sitting like a cat: y up, looking along z, feet on y 0. The head is the one of dragon.py. Weathered stone with moss, a glow deep in its throat."""
from kit import *
from armor import J, crack, tell, ss, mix
import dragon as D
STONE, TOOTH = 0., 2.; S = 1.02; HP = (0., 3.12, .50); C, N_ = math.cos(.12), math.sin(.12)
RT, WR = (.34, 1.95, -.35), (1.12, 3.50, -.78); T1, T2, T3, IN = (2.12, 2.35, -1.75), (1.72, 1.42, -2.15), (1.12, 1.02, -2.02), (.42, 1.05, -1.35)
def _m(a, b, k=.24): return tuple(WR[i] * k + (a[i] + b[i]) * .5 * (1 - k) for i in range(3))
M1, M2, M3 = _m(T1, T2), _m(T2, T3), _m(T3, IN, .16)
@njit(**J)
def tri(x, y, z, a, b, c):  # distance to a flat triangle
    ax = b[0] - a[0]; ay = b[1] - a[1]; az = b[2] - a[2]; bx = c[0] - a[0]; by = c[1] - a[1]; bz = c[2] - a[2]; px = x - a[0]; py = y - a[1]; pz = z - a[2]; aa = ax * ax + ay * ay + az * az; bb = bx * bx + by * by + bz * bz; ab = ax * bx + ay * by + az * bz; pa = px * ax + py * ay + pz * az; pb = px * bx + py * by + pz * bz; den = aa * bb - ab * ab; u = (pa * bb - pb * ab) / den; v = (pb * aa - pa * ab) / den
    if u >= 0 and v >= 0 and u + v <= 1: dx = px - u * ax - v * bx; dy = py - u * ay - v * by; dz = pz - u * az - v * bz; return math.sqrt(dx * dx + dy * dy + dz * dz)
    return min(seg(x, y, z, a, b)[0], seg(x, y, z, b, c)[0], seg(x, y, z, a, c)[0])
@njit(**J)
def paw(q, y, z, cx, cz, turn, k):  # four toes with claws
    d = 9.; c = math.cos(turn); n = math.sin(turn); u = (q - cx) * c - (z - cz) * n; w = (q - cx) * n + (z - cz) * c
    for i in range(4):
        a = (i - 1.5) * .36; sx = math.sin(a); sz = math.cos(a); d = min(d, cap(u, y, w, (sx * .10, .13, sz * .08), (sx * .30 * k, .075, sz * .32 * k), .085, .062)); e, t = bez(u, y, w, (sx * .30 * k, .10, sz * .32 * k), (sx * .40 * k, .13, sz * .43 * k), (sx * .46 * k, .0, sz * .50 * k)); d = smin(d, e - .046 * (1.05 - .85 * t), .012)
    return d
@njit(**J)
def guard(x, y, z, fine):
    q = abs(x); k = STONE; hot = 0.
    d = ell(q, y, z, 0., .80, -1.02, .60, .66, .74); d = smin(d, cap(q, y, z, (0., 1.05, -.85), (0., 1.72, -.08), .54, .56), .25); d = smin(d, ell(q, y, z, 0., 1.72, .08, .54, .66, .50), .15); nk, nt = bez(q, y, z, (0., 1.95, .06), (0., 2.75, -.28), (0., 3.10, .30)); d = smin(d, nk - (.43 - .19 * nt), .22)
    d = smin(d, cap(q, y, z, (.42, 1.72, .06), (.56, 1.00, -.06), .27, .185), .12); d = smin(d, cap(q, y, z, (.56, 1.00, -.06), (.50, .24, .34), .175, .115), .07); d = smin(d, paw(q, y, z, .50, .42, .10, 1.), .07)                 # forelegs
    d = smin(d, cap(q, y, z, (.56, .98, -.10), (.60, 1.02, -.36), .07, .005), .05)
    d = smin(d, ell(q, y, z, .60, .78, -.78, .30, .60, .62), .10); d = smin(d, cap(q, y, z, (.72, .72, -.32), (.74, .24, -.70), .20, .12), .10); d = smin(d, cap(q, y, z, (.74, .20, -.70), (.76, .13, -.22), .12, .11), .08); d = smin(d, paw(q, y, z, .77, -.22, .16, .92), .06)   # hind legs
    t1, a1 = bez(x, y, z, (0., .50, -1.50), (.55, .16, -2.15), (1.12, .17, -1.40)); t2, a2 = bez(x, y, z, (1.12, .17, -1.40), (1.42, .15, -.70), (1.16, .12, .52)); d = smin(d, t1 - (.34 - .15 * a1), .12); d = smin(d, t2 - (.19 - .12 * a2), .03); d = smin(d, ell(x, y, z, 1.14, .13, .60, .13, .05, .20), .06)
    if fine and d < .14:  # broad plates down the throat and the belly, scales elsewhere
        ft = sst(.02, .16, z - (-.12 + .30 * sst(2.0, 3.0, y))) * sst(.30, .22, q) * sst(.75, .95, y) * sst(3.0, 2.8, y); s = y * 7.2 + .3 * q; f = s - math.floor(s); d -= ft * (.030 * f ** 1.5 * sst(1., .92, f)); w1, w2, r = worley(x * 8.5, y * 8.5, z * 8.5); d -= (1. - ft) * (.024 * (1. - w1 * 1.2) + .010 * (r - .5) - .022 * math.exp(-((w2 - w1) / .10) ** 2))
    # wings, half folded
    if q > .15:
        wt = min(tri(q, y, z, RT, WR, IN), tri(q, y, z, WR, T1, M1), tri(q, y, z, WR, M1, T2), tri(q, y, z, WR, T2, M2), tri(q, y, z, WR, M2, T3), tri(q, y, z, WR, T3, M3), tri(q, y, z, WR, M3, IN)) - .030
        if fine and wt < .1: wt += .0045 * math.sin((q * .5 + y + z * .3) * 26. + 5. * fbm(q * 2., y * 2., z * 2., 2)) * .8
        b = cap(q, y, z, RT, WR, .17, .085)
        for p in (T1, T2, T3): b = min(b, bez(q, y, z, WR, ((WR[0] + p[0]) * .5 + .10, (WR[1] + p[1]) * .5 + .12, (WR[2] + p[2]) * .5), p)[0] - .030 - .045 * sst(0., 1.6, y - p[1] + .3))
        b = min(b, bez(q, y, z, WR, (1.16, 3.72, -.70), (1.10, 3.86, -.48))[0] - .055 * (1. - .8 * sst(3.55, 3.88, y))); d = smin(d, smin(wt, b, .05), .06)
    for i in range(9):  # a crest from the neck to the tail
        t = i / 8.; cy = 3.02 - 1.0 * t - 1.05 * t * t; cz = -.12 - .30 * t - 1.02 * t * t - .16 * math.exp(-((t - .10) / .2) ** 2); d = smin(d, cap(q * 1.7, y, z, (0., cy, cz + .10), (0., cy + .16, cz - .26 + .06 * t), .085, .006), .03)
    # the head
    X = x / S; b = (y - HP[1]) / S; c = (z - HP[2]) / S; Y = b * C + c * N_; Z = c * C - b * N_; r = math.sqrt(X * X + Y * Y + Z * Z)
    if r < 1.35:
        a, sp, te, ey, to = D.parts(X, Y, Z, fine); a = max(a, -.36 - Z); sp = min(sp, D.horns(X, Y, Z)); a = min(smin(a, sp, .015), ey + .004, to) * S; d = smin(d, a, .05)
        if te * S < d: d = te * S; k = TOOTH
        jy, jz = D.jawed(Y, Z); hot = sst(.02, -.03, abs(X) - (.15 - .10 * max(0., Z))) * sst(.0, .02, -.055 - Y) * sst(0., .02, jy + .115) * sst(-.12, -.04, Z) * sst(.50, .0, Z) * (.8 if k == STONE else .15)
    if fine and d < .08:
        n = fbm(x * 2.6, y * 2.6, z * 2.6, 4); d += .020 * sst(.60, .72, n) + .010 * (fbm(x * 13., y * 13., z * 13., 4) - .5); g = crack(x, y, z, 2.4, .0); d += .018 * g
    return max(d, -y), k, hot
PARTS = dict(a_statue=(guard, (-2.35, -.06, -2.45), (2.35, 4.45, 1.45), (0, 0, 0))); COUNT = dict(a_statue=15000); FILE = 'statue'
def only(fn, fine):
    @njit(fastmath=True)
    def f(x, y, z): return fn(x, y, z, fine)[0]
    return f
def painter(fn, tools):
    T = tell(fn)
    def paint(P, N, ao):
        k, hot, _, _, _ = T(P).T; q = T(P * .22).T; n, f = q[2], T(P * .16).T[3]; big = T(P * .06).T[2]; e = .012; edge = sum(tools[1](P + v) + tools[1](P - v) for v in np.eye(3) * e) / 6; edge = np.clip(edge / e * 2., -1, 1); wear = ss(.08, .5, edge + (n - .5) * .4); c = np.tile(V3(.50, .485, .45), (len(P), 1)) * (.72 + .30 * n + .28 * f)[:, None]
        c = mix(c, (.36, .34, .30), ss(.5, .7, big) * .6); c = mix(c, (.70, .68, .62), wear * .7); damp = np.clip(1 - ao, 0, 1); c = mix(c, (.20, .19, .165), ss(.35, .85, damp) * .7); c = mix(c, (.27, .315, .155), ss(.50, .66, n + .35 * (N[:, 1] - .3) + .25 * (damp - .3)) * .75); c = mix(c, (.66, .66, .55), ss(.70, .76, f) * .4)
        c[k == TOOTH] *= 1.2; h = np.clip(hot, 0, 1); c = mix(c, (.10, .05, .03), h); return c * (.45 + .55 * np.clip(ao, 0, 1))[:, None], np.stack([h, np.clip(.86 + .16 * (f - .5), 0, 1), h * 0], 1)
    return paint
REACH = .06
