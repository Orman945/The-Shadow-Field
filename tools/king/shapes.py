"""The Smoked King's solid parts as distance fields: sausage body, bun, crown, fork. y up, z forward, x to his left; metres, feet at 0."""
import numpy as np, math
from numba import njit
from field import vn, fbm, worley, smin, smax, sst, cap, seg, ell, F
V = np.array; nrm = lambda a: np.asarray(a, float) / np.linalg.norm(a)

# ---------- skeleton, left side; the right side is mirrored ----------
S = V([1.00, 3.30, .02]); AD = nrm([.72, -.69, .06]); E_ = S + AD * 1.24; W_ = S + AD * 1.92           # shoulder, elbow, wrist
HN = nrm(np.cross([0, 0, 1.], AD)); HN = HN if HN[0] < 0 else -HN; HW = nrm(np.cross(HN, AD)); HW = HW if HW[2] > 0 else -HW  # palm looks at the body, thumb side forward
HS = 1.22; at = lambda d, w, n: W_ + (AD * d + HW * w + HN * n) * HS  # big hands
FING = [[at(.36, w, .02), at(.36 + a, w * 1.10, .055), at(.36 + a + b, w * 1.14, .13)] for w, a, b in ((.185, .21, .19), (.062, .235, .21), (-.062, .225, .20), (-.180, .185, .17))]
THUMB = [at(.12, .16, .05), at(.25, .30, .10), at(.42, .335, .15)]
H_ = V([.50, 1.66, 0]); K_ = V([.57, 1.00, .07]); A_ = V([.60, .42, .0]); T_ = V([.66, .19, .36])
W0, W1, W2 = V([.42, 3.28, -.72]), V([1.45, 4.22, -1.12]), V([2.60, 5.18, -1.20])                    # wing: shoulder, elbow, wrist
WF = [[W2, V([4.35, 5.42, -1.18]), V([6.02, 4.38, -1.02])], [W2, V([3.98, 4.42, -1.10]), V([4.98, 3.12, -.94])], [W2, V([3.22, 3.92, -1.08]), V([3.50, 2.48, -.92])]]
BONES = [('hips', None, (0, 1.75, 0)), ('spine', 'hips', (0, 2.25, 0)), ('chest', 'spine', (0, 2.80, 0)), ('head', 'chest', (0, 3.18, -.04)), ('jaw', 'head', (0, 3.36, .12)), ('belly', 'spine', (0, 2.30, .20)), ('lip', 'head', (0, 3.46, .45))]
for s, m in (('L', V([1, 1, 1.])), ('R', V([-1, 1, 1.]))):
    BONES += [('cheek' + s, 'head', V([.40, 3.40, .38]) * m), ('brow' + s, 'head', V([.27, 3.87, .55]) * m), ('arm' + s, 'chest', S * m), ('fore' + s, 'arm' + s, E_ * m), ('hand' + s, 'fore' + s, W_ * m)]
    for i, q in enumerate(FING): BONES += [(f'f{i + 1}a{s}', 'hand' + s, q[0] * m), (f'f{i + 1}b{s}', f'f{i + 1}a{s}', q[1] * m)]
    BONES += [('t1' + s, 'hand' + s, THUMB[0] * m), ('t2' + s, 't1' + s, THUMB[1] * m), ('thigh' + s, 'hips', H_ * m), ('shin' + s, 'thigh' + s, K_ * m), ('foot' + s, 'shin' + s, A_ * m)]
    BONES += [('wa' + s, 'chest', W0 * m), ('wb' + s, 'wa' + s, W1 * m)] + [b for i, q in enumerate(WF) for b in ((f'w{i + 1}a{s}', 'wb' + s, q[0] * m), (f'w{i + 1}b{s}', f'w{i + 1}a{s}', q[1] * m))]
BONES += [('clothF1', 'hips', (0, 1.72, .52)), ('clothF2', 'clothF1', (0, 1.20, .58)), ('clothB1', 'hips', (0, 1.72, -.50)), ('clothB2', 'clothB1', (0, 1.20, -.56))]
BONES = [(n, p, V(h, float)) for n, p, h in BONES]

# ---------- links: a, b, radius a, radius b, the bone that carries it ----------
def links():
    L = [(V([.45, 3.22, -.02]), S + AD * .02, .30, .31, 'chest'), (S + AD * .16, S + AD * .34, .345, .335, 'arm'), (S + AD * .80, S + AD * .98, .325, .320, 'arm'), (S + AD * 1.46, S + AD * 1.68, .305, .275, 'fore')]
    L += [(at(.13, .02, 0), at(.30, .01, .01), .225, .245, 'hand'), (at(.18, .10, 0), at(.34, .13, .01), .140, .140, 'hand'), (at(.18, -.09, 0), at(.34, -.12, .01), .140, .140, 'hand')]
    for i, q in enumerate(FING): r = .106 if i < 3 else .096; d1, d2 = nrm(q[1] - q[0]), nrm(q[2] - q[1]); L += [(q[0] + d1 * .02, q[1] - d1 * .055, r * 1.02, r, f'f{i + 1}a'), (q[1] + d2 * .055, q[2], r, r * .92, f'f{i + 1}b')]
    d1, d2 = nrm(THUMB[1] - THUMB[0]), nrm(THUMB[2] - THUMB[1]); L += [(THUMB[0], THUMB[1] - d1 * .055, .135, .122, 't1'), (THUMB[1] + d2 * .055, THUMB[2], .122, .110, 't2')]
    d1, d2 = nrm(K_ - H_), nrm(A_ - K_); L += [(H_ + d1 * .06, K_ - d1 * .28, .375, .350, 'thigh'), (K_ + d2 * .20, A_ - d2 * .20, .325, .300, 'shin'), (A_ + V([0, -.18, -.08]), T_, .235, .192, 'foot')]
    return L
LK = links(); NL = len(LK); LA = V([l[0] for l in LK]); LB = V([l[1] for l in LK]); LR = V([[l[2], l[3]] for l in LK]); LG = V([0 if l[4] in ('chest', 'arm', 'fore') else 1 if l[4] in ('hand',) else 2 if l[4][0] in 'ft' and l[4][1].isdigit() else 3 for l in LK])
PINCH = [(S + AD * .57, AD, .34), (E_, AD, .33), (W_, AD, .30), (K_ + V([0, .0, 0]), nrm(A_ - H_), .35), (A_ + V([0, .03, 0]), nrm([.06, -1, .22]), .30)]                                # where the twine goes: centre, axis, about how wide

# ---------- the face and the wounds ----------
CR = V([  # creases: from, to, width, depth (minus: a ridge). Both sides of the face
    [.12, 3.585, .80, .30, 3.47, .74, .030, .034], [.30, 3.47, .74, .455, 3.27, .62, .032, .036], [.455, 3.27, .62, .47, 3.06, .56, .030, .026], [.10, 3.62, .78, .27, 3.555, .73, .020, .018], [.27, 3.555, .73, .46, 3.62, .58, .020, .018],
    [.045, 3.76, .78, .075, 3.93, .72, .020, .030], [.14, 3.955, .74, .34, 4.02, .64, .018, .016], [.45, 3.70, .60, .60, 3.78, .42, .016, .014], [.45, 3.66, .60, .62, 3.66, .42, .016, .014], [.50, 3.44, .57, .60, 3.18, .46, .022, .018], [.0, 2.905, .80, .30, 2.93, .76, .036, .050], [.30, 2.93, .76, .62, 3.06, .46, .036, .040],
    [.20, 3.03, .78, .40, 3.10, .66, .018, .016]])
GA = V([  # wounds: from, to, half width, depth
    [.22, 2.70, .86, .46, 2.86, .70, .050, .10], [.30, 2.62, .86, .50, 2.70, .70, .030, .07], [-.38, 2.46, .84, -.02, 2.66, .90, .028, .06], [-.42, 2.20, .86, .16, 2.46, .97, .040, .08], [.06, 2.10, .98, .52, 2.32, .84, .034, .07], [.34, 1.93, .84, .66, 2.12, .62, .062, .11],
    [-.60, 2.74, .50, -.44, 2.82, .68, .030, .06], [1.62, 2.78, .33, 1.78, 2.60, .32, .026, .05], [-2.06, 2.36, .30, -2.20, 2.18, .30, .026, .05], [.46, 1.30, .43, .70, 1.42, .38, .028, .06], [-.72, .66, .36, -.52, .78, .38, .026, .05], [-.30, 2.6, -.80, .25, 2.9, -.80, .04, .08]])
GR = V([  # grill marks
    [-.62, 2.02, .60, .12, 2.24, 1.00], [-.64, 2.36, .62, .52, 2.62, .80], [-.52, 2.60, .72, .30, 2.80, .84], [-.30, 1.88, .86, .60, 2.18, .74], [1.30, 3.24, .34, 1.56, 3.02, .36], [-1.30, 3.24, .34, -1.52, 2.98, .36], [1.70, 2.72, .36, 1.98, 2.50, .34], [-1.66, 2.76, .34, -1.94, 2.52, .34], [2.06, 2.26, .32, 2.28, 2.12, .30], [-2.06, 2.30, .30, -2.24, 2.10, .30],
    [.28, 1.24, .38, .80, 1.44, .30], [.32, 1.46, .36, .72, 1.58, .30], [-.80, 1.20, .30, -.28, 1.38, .38], [-.76, 1.44, .30, -.34, 1.56, .36], [.38, .64, .34, .80, .80, .26], [-.80, .58, .26, -.40, .74, .34], [.42, .24, .52, .84, .28, .42], [-.86, .26, .42, -.46, .28, .52], [-.3, 2.3, -.8, .5, 2.6, -.75]])

@njit(**F)
def mouth_c(x, y): return abs(x), y - 3.27 + .30 * x * x                                                 # the mouth turns down at the corners
@njit(**F)
def cavity(x, y, z): ax, my = mouth_c(x, y); return ell(ax, my, z, 0., 0., .66, .385, .155, .46)
@njit(**F)
def body(x, y, z):
    ax = abs(x)
    d = cap(x, y, z, (0., 2.14, 0.), (0., 2.85, -.02), .79, .755); d = smin(d, cap(x, y, z, (0., 2.85, -.02), (0., 3.45, 0.), .75, .725), .10); d = smin(d, cap(x, y, z, (0., 3.45, 0.), (0., 3.93, -.03), .725, .695), .10); d = smin(d, ell(x, y, z, 0., 1.80, 0., .70, .36, .64), .16); d = smin(d, ell(x, y, z, 0., 2.30, .24, .82, .62, .74), .18)
    if y > 2.75 and ax < .95 and z > -.1:  # ---- the face
        fx = ax + .012 * math.sin(y * 9.)
        d = smin(d, ell(ax, y, z, .40, 3.43, .50, .20, .17, .20), .12)                                    # cheeks
        d = smin(d, ell(ax, y, z, 0., 2.99, .58, .40, .15, .25), .10)                                      # chin
        d = smin(d, cap(ax, y, z, (.07, 3.785, .755), (.27, 3.885, .73), .062, .086), .11); d = smin(d, cap(ax, y, z, (.27, 3.885, .73), (.50, 3.97, .52), .086, .050), .12)  # brows, down in the middle
        d = smin(d, cap(ax, y, z, (.13, 3.795, .72), (.42, 3.80, .62), .050, .055), .05)  # heavy lids
        d = smin(d, ell(ax, y, z, 0., 3.565, .755, .105, .085, .115), .06); d = smin(d, ell(ax, y, z, .092, 3.545, .735, .062, .055, .075), .04); d = smax(d, -ell(ax, y, z, .055, 3.515, .825, .030, .024, .045), .02)  # nose
        d = smax(d, -ell(ax, y, z, .270, 3.685, .745, .150, .078, .170), .045)                                # sockets
        mx, my = mouth_c(x, y); r = math.sqrt((mx / .415) ** 2 + (my / .180) ** 2)                        # lips: a roll of flesh around the mouth
        zf = .765 - .42 * mx * mx; lip = math.sqrt(((r - 1.) * .185) ** 2 + (z - zf) ** 2) - (.046 + .016 * vn(x * 9., y * 9., 1.)); d = smin(d, lip, .075)
        c = cavity(x, y, z); d = smax(d, -c, .045)
        for i in range(len(CR)):
            q, t = seg(fx, y, z, CR[i, 0:3], CR[i, 3:6]); w = CR[i, 6]
            if q < w * 3: d += CR[i, 7] * math.exp(-(q / w) ** 2)
    lx = ax; dl = 9.; dh = 9.; df = 9.; dg = 9.
    for i in range(NL):  # ---- arms, hands and legs of tied links
        q = cap(lx, y, z, LA[i], LB[i], LR[i, 0], LR[i, 1]); g = LG[i]
        if g == 0: dl = smin(dl, q, .045)
        elif g == 1: dh = smin(dh, q, .10)
        elif g == 2: df = smin(df, q, .022)
        else: dg = smin(dg, q, .040)
    return min(smin(d, min(dl, dg), .035), smin(smin(dh, df, .055), dl, .040))
@njit(**F)
def gash(x, y, z):  # how deep in a wound (1 at the bottom), and how close to its lips
    jx = x + .040 * (vn(x * 17., y * 17., z * 17.) - .5) + .03 * (vn(x * 6., y * 6., z * 6. + 9.) - .5); jy = y + .040 * (vn(x * 17. + 5., y * 17., z * 17.) - .5) + .05 * (vn(x * 6. + 3., y * 6., z * 6.) - .5); a = 0.; dep = 0.; lip = 0.
    for i in range(len(GA)):
        q, t = seg(jx, jy, z, GA[i, 0:3], GA[i, 3:6]); w = GA[i, 6] * (.25 + .75 * math.sqrt(max(0., 1. - (2. * t - 1.) ** 2)))
        if q < w * 3.:
            u = q / w; k = 1. - sst(.55, 1.05, u)
            if k * GA[i, 7] > dep: dep = k * GA[i, 7]
            a = max(a, k); lip = max(lip, math.exp(-((u - 1.45) / .42) ** 2) * GA[i, 6])
    return a, dep, lip
@njit(**F)
def grill(x, y, z):
    j = .05 * (vn(x * 5., y * 5., z * 5.) - .5); a = 0.
    for i in range(len(GR)): q, t = seg(x, y + j, z, GR[i, 0:3], GR[i, 3:6]); w = .036 * (.4 + .6 * math.sqrt(max(0., 1. - (2. * t - 1.) ** 2))); a = max(a, 1. - sst(.5, 1.25, q / w * (.8 + .5 * vn(x * 30., y * 30., z * 30.))))
    return a
PC = V([p[0] for p in PINCH]); PA = V([p[1] for p in PINCH]); PW = V([p[2] for p in PINCH])
@njit(**F)
def pinched(x, y, z):  # 1 at the string, with the angle around it
    b = 0.; ang = 0.; ax = abs(x)
    if ax < .28 and y > 1.0: return 0., 0.
    for i in range(len(PC)):
        dx = ax - PC[i, 0]; dy = y - PC[i, 1]; dz = z - PC[i, 2]; t = dx * PA[i, 0] + dy * PA[i, 1] + dz * PA[i, 2]; r = math.sqrt(max(0., dx * dx + dy * dy + dz * dz - t * t))
        if r < PW[i] * 1.5 and abs(t) < .16:
            k = math.exp(-(t / .055) ** 2)
            if k > b: b = k; ang = math.atan2(dz, dx * PA[i, 1] - dy * PA[i, 0])
    return b, ang
@njit(**F)
def body_mid(x, y, z):  # what the light mesh is made from
    d = body(x, y, z)
    if d > .15 or d < -.2: return d
    g, dep, lip = gash(x, y, z); return d + dep - lip * .40 + .020 * (fbm(x * 2.3, y * 2.3, z * 2.3, 2) - .5)
@njit(**F)
def body_fine(x, y, z):  # what the pictures are made from
    d = body_mid(x, y, z); c = cavity(x, y, z) if y > 3. and z > .1 else 1.
    b, a = pinched(x, y, z)
    if b > .02: d += b * .010 * math.sin(a * 17. + 2. * vn(x * 8., y * 8., z * 8.))
    w1, w2, r = worley(x * 11., y * 11., z * 11.); blis = max(0., 1. - w1 / .42) if r > .78 else 0.
    if c > .02: d -= .0065 * blis * blis * (3. - 2. * blis)
    n = fbm(x * 7., y * 13., z * 7., 4); rid = 1. - abs(2. * n - 1.); d += .0060 * rid ** 7                 # the casing has shrunk into fine folds
    d += .0016 * (vn(x * 42., y * 42., z * 42.) - .5) + .0010 * (vn(x * 95., y * 95., z * 95.) - .5) + .009 * grill(x, y, z) * (.6 + .8 * vn(x * 50., y * 50., z * 50.))
    return d

# ---------- the bun ----------
@njit(**F)
def bun_whole(x, y, z):  # the crust side, and the crumb side
    ax = abs(x); n = fbm(x * 1.7, y * 1.7, z * 1.7, 3) - .5
    q = cap(ax, y, z * .80, (1.02, 1.52, -.02), (.98, 3.62, -.06), .60, .605); q = smin(q, cap(ax, y, z, (.46, 1.62, -.66), (.44, 3.50, -.64), .46, .48), .22); q -= .05 * n + .035 * math.sin(y * 2.9 + 1.)
    t = fbm(x * 5., y * 5., z * 5., 3) - .5; cut = .845 - math.sqrt(x * x + (z * 1.0) ** 2); front = .60 + .05 * math.sin(y * 3.1) + .80 * max(0., z - .05) - ax if z > -.05 else -1.
    return q, max(cut, front) + .055 * t + .020 * (vn(x * 19., y * 19., z * 19.) - .5)
CH = V([[1.25, 3.85, .15], [1.30, 2.62, .25], [1.25, 1.35, .15], [-1.25, 3.80, .15], [-1.30, 2.55, .25], [-1.25, 1.45, .15], [.25, 3.30, -1.0], [-.15, 1.75, -1.0]])  # one point in each piece it breaks into
def bun_piece(i):
    c = CH[i].copy(); others = V([CH[j] for j in range(len(CH)) if j != i])
    @njit(fastmath=True)
    def f(x, y, z):
        a, b = bun_whole(x, y, z); d = smax(a, b, .035)
        if d > .4: return d
        jx = x + .20 * (fbm(x * 2.4, y * 2.4, z * 2.4, 3) - .5); jy = y + .42 * (fbm(x * 2.4 + 7., y * 2.4, z * 2.4, 3) - .5); jz = z + .20 * (fbm(x * 2.4, y * 2.4 + 5., z * 2.4, 3) - .5); m = -9.; r0 = (jx - c[0]) ** 2 + (jy - c[1]) ** 2 + (jz - c[2]) ** 2
        for k in range(len(others)): o = others[k]; r1 = (jx - o[0]) ** 2 + (jy - o[1]) ** 2 + (jz - o[2]) ** 2; m = max(m, (r0 - r1) / (2. * math.sqrt((c[0] - o[0]) ** 2 + (c[1] - o[1]) ** 2 + (c[2] - o[2]) ** 2)))
        return smax(d, m + .012, .02)
    @njit(fastmath=True)
    def fine(x, y, z):
        d = f(x, y, z)
        if abs(d) > .1: return d
        a, b = bun_whole(x, y, z); crumb = sst(.012, .035, -a)
        p1, p2, r = worley(x * 15., y * 15., z * 15.); pore = max(0., 1. - p1 / .55); q1, q2, r2 = worley(x * 3.1 + .3 * vn(x * 7., y * 7., z * 7.), y * 3.1, z * 3.1); crack = math.exp(-((q2 - q1) / .035) ** 2)
        return d + crumb * (.026 * pore * pore + .010 * (vn(x * 60., y * 60., z * 60.) - .5)) + (1. - crumb) * (.016 * crack + .0030 * (fbm(x * 26., y * 26., z * 26., 3) - .5))
    return f, fine

# ---------- the crown, laid out flat: s runs around it ----------
CROWN_R, CROWN_Y, SPIKES = .735, 3.985, 8
@njit(**F)
def crown_flat(s, h, r, fine):
    P = 2 * math.pi * CROWN_R / SPIKES; k = math.floor(s / P + .5); u = abs(s - k * P); big = (int(k) % 2) == 0; top = .86 if big else .66; d2 = 9.
    band = max(-h, h - .245); edge = .215 + .030 * math.cos(s / P * 2 * math.pi); band = max(-h, h - edge)
    # a spear head on a narrowing stem
    hw = (.170 * (1 - sst(.20, top * .60, h)) + .036) if h < top * .62 else 0.; tip0 = top * .58; tip1 = top * .72
    head = (.036 + .064 * (h - tip0) / (tip1 - tip0)) if tip0 < h < tip1 else (.100 * (top - h) / (top - tip1) if h >= tip1 else 0.); w = max(hw, head); sp = max(u - w, h - top, .10 - h); d2 = smin(band, sp, .03)
    th = .030 + .020 * math.exp(-((h - .030) / .026) ** 2) + .017 * math.exp(-((h - edge + .012) / .022) ** 2) * (1. if u > .11 else .3) + .016 * max(0., 1. - u / max(.02, w)) * (1. if h > .26 else 0.)
    if fine > 0.:
        b = math.sqrt(u * u + (h - .125) ** 2); th += .016 * math.exp(-((b - .066) / .012) ** 2)                 # the setting around each stone
        v = abs(abs(s - (k + .0) * P) - P * .5); th += .010 * math.exp(-((math.sqrt(v * v + (h - .115) ** 2) - .030) / .010) ** 2) + .012 * max(0., 1. - math.sqrt(v * v + (h - .115) ** 2) / .018)
        w1, w2, rr = worley(s * 17., h * 17., 3.); th += .007 * w1 - .008 * (fbm(s * 9., h * 9., 2., 3) - .5)     # hammered
        q = fbm(s * 3.7, h * 5.1, 8., 4); th -= .010 * (1. - abs(2 * q - 1.)) ** 14                               # old scratches
    return smax(d2, abs(r) - th, .014)
def _crown(fine):
    @njit(fastmath=True)
    def f(x, y, z):
        h = y - CROWN_Y + .12 * z + .02 * x; a = math.atan2(x, z); rr = math.sqrt(x * x + z * z); lean = .24 * max(0., h - .10) + .012 * math.sin(a * 3.)
        return crown_flat(a * CROWN_R, h, rr - CROWN_R - lean, fine) * .9
    return f
crown_mid, crown_fine = _crown(0.), _crown(1.)

# ---------- the carving fork: stands along y, 0 in his fist, prongs up ----------
@njit(**F)
def fork_mid(x, y, z):
    wob = .014 * math.sin(y * 2.3); d = cap(x - wob, y, z, (0., -1.95, 0.), (0., 1.05, 0.), .062, .056)
    for h, r, w in ((-1.95, .082, .06), (.62, .088, .045), (.98, .098, .055)): d = smin(d, max(math.sqrt((x - wob) ** 2 + z * z) - r, abs(y - h) - w), .02)
    ax = abs(x); a = cap(ax, y, z * 1.25, (0., 1.05, 0.), (.12, 1.32, 0.), .080, .066); a = smin(a, cap(ax, y, z * 1.25, (.12, 1.32, 0.), (.225, 1.62, .015), .066, .058), .05); a = smin(a, cap(ax, y, z * 1.25, (.225, 1.62, .015), (.215, 2.10, .05), .058, .044), .05); a = smin(a, cap(ax, y, z * 1.25, (.215, 2.10, .05), (.165, 2.72, .15), .044, .007), .04); return smin(d, a, .05)
@njit(**F)
def fork_fine(x, y, z):
    d = fork_mid(x, y, z)
    if y < .95: g = fbm(x * 14., y * 1.6, z * 14., 4); d += .012 * (1. - abs(2. * g - 1.)) ** 4 * (1. if abs(y - .62) > .05 and y > -1.88 else .2)
    return d + .006 * (fbm(x * 18., y * 18., z * 18., 3) - .5) + .004 * worley(x * 12., y * 12., z * 12.)[0]
