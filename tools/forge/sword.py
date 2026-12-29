"""The best sword as one distance field: y runs along the blade, x across it, z through it. The dragon's head is the same from both sides: its brow faces whoever looks at it, and the blade comes out of its mouth."""
from kit import *
from armor import J, crack, put, tell, ss, mix, PLATE, BONE, FLESH, HOT
from numba import njit
import dragon as D
GRIP, EYE, BLADE, WEB = 6., 7., 8., 9.; S, Y0 = .205, .038
EDGE = ((.030, .002), (.070, .012), (.115, .034), (.160, .020), (.215, -.018), (.268, -.080), (.226, -.052), (.196, -.052), (.176, -.092), (.156, -.062), (.130, -.056), (.104, -.080), (.090, -.052), (.066, -.044), (.030, -.040))
@njit(**J)
def poly(x, y):
    d = 9.; s = 1.; n = len(EDGE); ax, ay = EDGE[n - 1]
    for i in range(n):
        bx, by = EDGE[i]; ex = ax - bx; ey = ay - by; wx = x - bx; wy = y - by; t = min(1., max(0., (wx * ex + wy * ey) / (ex * ex + ey * ey))); u = wx - ex * t; v = wy - ey * t; d = min(d, u * u + v * v); a = y >= by; b = y < ay; c = ex * wy > ey * wx
        if (a and b and c) or (not a and not b and not c): s = -s
        ax = bx; ay = by
    return s * math.sqrt(d)
@njit(**J)
def sword(x, y, z, fine):
    q = abs(x); w = abs(z)
    # the blade: a leaf with a groove, chipped along its edges
    t = min(1., max(0., (y - .12) / .785)); W = .034 + .013 * math.exp(-((t - .03) / .035) ** 2) + .010 * math.sin(3.1416 * min(1., t / .95) ** 1.5); W *= math.sqrt(max(0., 1. - sst(.66, 1., t) ** 1.4)) if t < 1. else 0.; W = W * (.35 + .65 * sst(.098, .135, y)) + .0008
    chip = .004 * sst(.62, .74, fbm(3. + (1. if x > 0 else 7.), y * 38., .5, 3)) * sst(.02, .1, t) * sst(1., .9, t); T = .0125 * (1. - .45 * t); a = max(0., q - .30 * W) / (.70 * W + 1e-6)
    d = max((w - T * max(0., 1. - .92 * a) - .0010) * .86, (q - W + chip) * .8); d = max(d, max(.10 - y, y - .906) * .8); k = BLADE; hot = 0.
    mid = .016 * (fbm(y * 17., 2.2, .3, 3) - .5) * 2.; rim = .0020 + .0085 * fbm(y * 27., 5.1, .7, 3) * sst(1., .75, t); river = sst(rim + .0025, rim - .002, abs(x - mid)) * sst(1., .93, t); d += .0042 * river
    if fine and d < .01:
        g = crack(x, y, .2 if z > 0 else .7, 19., .30) * sst(.030, .006, abs(x - mid)); hot = max(river * (.70 + .5 * fbm(x * 70., y * 34., 1., 3)), .9 * g); d += .0014 * g * (1. - river); d += .0007 * (fbm(x * 60., y * 60., z * 60., 3) - .5)
    # wings for a guard, bones and skin
    if y < .14 and y > -.13 and q > .02:
        zz = z - .22 * max(0., q - .05) ** 2; ww = abs(zz); p = poly(q, y); e = max(p * .9, ww - .0024 - .0012 * sst(.0, -.01, p)); b = min(bez(q, y, zz, (.030, -.010, 0.), (.070, .012, 0.), (.115, .034, 0.))[0] - .0082, bez(q, y, zz, (.115, .034, 0.), (.200, .018, 0.), (.274, -.088, 0.))[0] - .0068 * (1.05 - sst(.115, .278, q) * .9))
        b = min(b, bez(q, y, zz, (.113, .032, 0.), (.160, -.010, 0.), (.180, -.099, 0.))[0] - .0052 * (1.08 - sst(.02, -.10, y) * .85)); b = min(b, bez(q, y, zz, (.110, .030, 0.), (.122, -.015, 0.), (.105, -.088, 0.))[0] - .0048 * (1.08 - sst(.02, -.09, y) * .85)); b = min(b, math.sqrt((q - .115) ** 2 + (y - .034) ** 2 + zz * zz) - .0105); b -= .0008 * math.sin(q * 300.) * (1. if fine else 0.)
        c = horn(q, y, zz, (.115, .040, 0.), (.128, .055, 0.), (.118, .078, 0.), .0078, 14.); h = 0.
        if fine and e < .006: n = fbm(q * 40., y * 40., 1.3, 3); w1, w2, r = worley(q * 34. + n * 1.2, y * 34. + n * 1.2, .4); h = sst(.10, .02, w2 - w1) * sst(.262, .10, q + .5 * abs(y + .01)) * sst(-.001, -.008, p); e += .0010 * h + .0006 * math.sin((q * .6 + y) * 420. + n * 9.)
        if e < d: d = e; k = WEB; hot = h
        if b < d + .0015: k = FLESH if b < d else k; hot = 0. if b < d else hot; d = smin(d, b, .003)
        d, k = put(d, k, c, BONE); hot = 0. if k == BONE else hot
    # the head
    X = q / S; Yh = w / S + .015; Z = (y - Y0) / S
    if y < .24 and y > -.12 and q < .12:
        e = max(D.flesh(X, Yh, Z, fine), -.34 - Z) * S * .9; g = min(D.eye(X, Yh, Z), ell(X, Yh, Z, .112, .158, .215, .026, .022, .052)) * S; b = D.spikes(X, Yh, Z); b = min(b, horn(X, Yh, Z, (.115, .165, -.15), (.300, .300, -.12), (.44, .10, -.58), .062, 40.)); b = min(b, horn(X, Yh, Z, (.17, .10, -.16), (.36, .16, -.16), (.40, .02, -.44), .042, 28.)); b = max(b * S * .9, .0 - .1)
        if b < d: d = b; k = BONE; hot = 0.
        if e < d: d = e; k = FLESH; hot = 0.; hot = .9 * sst(.62, .72, Z) * sst(.012, .0, w) if fine else 0.
        if g < d: d = g; k = HOT; hot = 1. - .95 * sst(.010, .004, abs(X - .118))
    # the grip in red scales, two collars, claws that hold an eye
    if y < .05:
        r = math.sqrt(x * x + z * z * 1.25); an = math.atan2(x, z); e = max(r - .0150 - .0022 * math.sin((y + .19) / .15 * 3.1416), max(y - .02, -.190 - y))
        if fine and e < .006: u = an / 6.2832 * 8.; v = y * 62.; i = math.floor(v); f = v - i; u += .5 * (i % 2.); c = u - math.floor(u) - .5; e -= .0022 * (1. - sst(.25, .62, math.sqrt(c * c * 1.6 + (f - .15) ** 2 * .8))) - .0008
        d, k = put(d, k, e, GRIP); e = min(max(abs(y + .030) - .008, r - .0215), max(abs(y + .186) - .007, r - .0205)) - .0012; e = min(e, max(abs(y + .197) - .004, r - .0165)); d, k = put(d, k, e, PLATE)
        e = math.sqrt(x * x + (y + .224) ** 2 + z * z) - .0205; d, k = put(d, k, e, EYE); e = 9.
        for i in range(4): v = (i + .5) * 1.5708; s = math.sin(v); c = math.cos(v); e = min(e, bez(x, y, z, (s * .012, -.196, c * .012), (s * .034, -.212, c * .034), (s * .0205, -.250, c * .0205))[0] - .0078 * (1.05 - sst(-.205, -.25, y) * .8))
        d, k = put(d, k, e, BONE)
        if k == GRIP or k == PLATE: hot = 0.
        if k == EYE: a = math.sqrt(x * x + (y + .224) ** 2); hot = sst(.0195, .010, a) * (1. - sst(.0032, .0018, abs(x) + .10 * abs(y + .224)) * sst(.0135, .010, abs(y + .224)))
        if k == BONE and y < -.19: hot = 0.
    return d, k, hot
PARTS = dict(a_sword=(sword, (-.29, -.262, -.075), (.29, .915, .075), (0, .4, .6))); COUNT = dict(a_sword=13000); FILE = 'firesword'
def only(fn, fine):
    @njit(fastmath=True)
    def f(x, y, z): return fn(x, y, z, fine)[0]
    return f
def painter(fn, tools):
    T = tell(fn)
    def paint(P, N, ao):
        k, hot, n, f, s = T(P).T; e = .0012; edge = sum(tools[1](P + v) + tools[1](P - v) for v in np.eye(3) * e) / 6; edge = np.clip(edge / e * 2.2, -1, 1); wear = ss(.10, .55, edge + (n - .5) * .5); m = np.full(len(P), .15); r = .58 + .2 * (f - .5); c = np.tile(V3(.25, .22, .21), (len(P), 1)) * (.7 + .7 * f)[:, None]; c = mix(c, (.55, .48, .42), wear * .8)
        q = k == BLADE; c[q] = V3(.60, .57, .55) * (.72 + .5 * f[q])[:, None]; near = np.clip(1 - np.abs(P[q, 0]) / .03, 0, 1); c[q] = mix(c[q], (.16, .13, .13), near * .8); c[q] = mix(c[q], (.85, .84, .83), wear[q] * .8); r[q] = .44 + .2 * near; m[q] = .72
        q = k == PLATE; c[q] = V3(.42, .40, .39) * (.7 + .6 * n[q])[:, None]; c[q] = mix(c[q], (.70, .67, .64), wear[q]); r[q] = .45; m[q] = .85
        q = k == BONE; c[q] = V3(.46, .37, .25) * (.55 + .8 * f[q])[:, None]; c[q] = mix(c[q], (.80, .70, .50), wear[q] * .8); r[q] = .48; m[q] = .05
        q = k == GRIP; c[q] = V3(.36, .07, .05) * (.6 + .8 * f[q])[:, None]; c[q] = mix(c[q], (.58, .18, .12), wear[q] * .6); r[q] = .42; m[q] = .1
        q = k == WEB; c[q] = V3(.30, .13, .10) * (.55 + .9 * n[q])[:, None]; r[q] = .6; m[q] = 0; h = np.clip(hot, 0, 1); c = mix(c, (.06, .02, .01), h); c *= (.35 + .65 * np.clip(ao, 0, 1))[:, None]; return c, np.stack([h, np.clip(r + h * .3, .12, .95), m * (1 - h)], 1)
    return paint
