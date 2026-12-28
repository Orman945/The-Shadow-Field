"""The best armor as distance fields, one for every joint of the knight, in that joint's own metres (y up, z forward, x to his left).
Black steel that overlaps downward in points, dragon heads on chest and shoulders, and cracks with lava in them."""
from kit import *
import dragon as D
J = dict(fastmath=True, cache=True)
PLATE, BONE, TOOTH, FLESH, HOT, BRASS = 0., 1., 2., 3., 4., 5.
@njit(**J)
def crack(x, y, z, f, much):  # 0..1: how much a point lies in a crack; much: how wide the cracked part of the steel is
    n = fbm(x * f * .55 + 5.1, y * f * .55, z * f * .55, 3); w = fbm(x * f * 2.1, y * f * 2.1, z * f * 2.1, 3) - .5; a, b, r = worley(x * f + w * .9, y * f + w * .9, z * f - w * .9); m = sst(.60 - much, .70 - much, n); return sst(.080 * m + .001, .02 * m, b - a) * sst(.02, .3, m)
@njit(**J)
def rows(s, lip):  # overlapping plates along s: height and how near the lower rim
    f = s - math.floor(s); return lip * (f ** 1.4 * sst(1., .93, f)) + lip * .28 * math.exp(-((f - .86) / .035) ** 2), f
@njit(**J)
def put(d, k, e, k2):  # the nearer of two
    return (e, k2) if e < d else (d, k)
@njit(**J)
def head(x, y, z, fine, ox, oy, oz, yaw, pitch, s, flat, long):  # a dragon head set down at o, turned, s metres in size, pressed flat along its own length
    x -= ox; y -= oy; z -= oz; c = math.cos(yaw); n = math.sin(yaw); x, z = x * c - z * n, x * n + z * c; c = math.cos(pitch); n = math.sin(pitch); y, z = y * c + z * n, -y * n + z * c; x /= s; y /= s; z /= s * flat
    r = math.sqrt(x * x + y * y + z * z)
    if r > 1.5: return (r - 1.3) * s * flat, FLESH, 0.
    a, b, c, e, g = D.parts(x, y, z, fine)
    a = max(a, -.31 - z)
    if long > 0: q = abs(x); b = min(b, horn(q, y, z, (.10, .15, -.16), (.23, .40, .10), (.42, .50, .95), .088, 52.))
    d, k = put(a, FLESH, b, BONE); d, k = put(d, k, c, TOOTH); d, k = put(d, k, e, HOT); d, k = put(d, k, g, FLESH); Y, Z = D.jawed(y, z); q = abs(x)
    hot = sst(.02, -.03, q - (.15 - .10 * max(0., z))) * sst(.0, .02, -.055 - y) * sst(0., .02, Y + .115) * sst(-.12, -.04, z) * sst(.62, .05, z) * (1. if g > a else .55)
    if k == HOT: hot = 1. - .95 * sst(.010, .004, abs(z - .17 + (y - .09) * .5))
    elif k == BONE or k == TOOTH: hot = 0. if k == BONE else hot * .10
    return d * s * min(1., flat), k, hot
@njit(**J)
def rivet(x, y, z, a, b, c, r=.0045): return math.sqrt((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) - r
@njit(**J)
def plates(x, y, z, r, R, fine, f, much):  # the skin of a turned piece of steel of radius R: dents and cracks added
    d = (r - R) * .62; hot = 0.
    if fine and abs(d) < .03:
        hot = crack(x, y, z, f, much); b1, b2, br = worley(x * 13., y * 13., z * 13.); d += .0030 * b1 + .0040 * sst(0., .7, hot) - .0007 * (fbm(x * 55., y * 55., z * 55., 3) - .5) * 2. + .0004 * sst(.62, .75, fbm(x * 210., y * 60., z * 210., 2))
    return d, hot
@njit(**J)
def polar(x, z, rx, rz): u = x / rx; w = z / rz; r = math.sqrt(u * u + w * w); return r * .5 * (rx + rz), math.atan2(u, w), .5 * (rx + rz)

@njit(**J)
def chest(x, y, z, fine):
    q = abs(x); w = .93 + .17 * sst(-.09, .12, y) - .70 * sst(.13, .33, y) ** 1.4 ; r, a, m = polar(x, z + .004, .176 * w, .148 * (w * .6 + .4)); b = abs(a); back = sst(1.7, 2.3, b); low = sst(.05, -.01, y)
    h, g = rows((-y + .28 + .050 * b * (1 - back) - .060 * sst(1.9, 3.1, b)) / .098, .013); pec = .022 * math.exp(-((b - .60) / .40) ** 2 - ((y - .13) / .07) ** 2)
    R = m + h * (low + .6 * back * (1 - low)) - .02 * sst(2.2, 2.9, b) + pec + .010 * math.exp(-b * 9.) * (1 - back) + .010 * math.exp(-(3.1416 - b) * 9.); d, hot = plates(x, y, z, r, R, fine, 9., .21 + .09 * math.exp(-(b / .9) ** 2)); d = smax(d, max(-.105 - y, y - .272), .010); k = PLATE
    e, t = bez(q, y, z, (.060, .175, .160), (.120, .200, .150), (.160, .215, .085)); d = smin(d, e - .013 * (1.1 - .7 * t), .014)
    e, k2, h2 = head(x, y, z, fine, 0., .105, .138, 0., -.03, .43, .46, 0.)
    if e < d: d = e; k = k2; hot = h2
    e = horn(q, y, z, (.050, .172, .165), (.125, .190, .205), (.165, .300, .110), .027, 40.); d, k = put(d, k, e, BONE)
    for i in range(3): d, k = put(d, k, rivet(q, y, z, .158, .19 - i * .055, .100 - i * .004), BRASS)
    return d, k, hot if k != BRASS else 0.
@njit(**J)
def spine(x, y, z, fine):
    r, a, m = polar(x, z, .152, .122); b = abs(a); h, g = rows((-y + .2 + .034 * b) / .052, .009); R = m + h + .008 * math.exp(-b * 9.); d, hot = plates(x, y, z, r, R, fine, 11., .14); return smax(d, max(-.085 - y, y - .09), .008), PLATE, hot
@njit(**J)
def neck(x, y, z, fine):
    r, a, m = polar(x, z + .004, .118, .108); b = abs(a); y1 = y + .012 * b - .02; R = m + .030 * sst(.03, -.06, y1) + rows((-y1 + .2) / .040, .007)[0]; d, hot = plates(x, y, z, r, R, fine, 16., .02); d = smax(d, max(-.060 - y, y - .070 - .012 * sst(1.2, 2.6, b)), .006)
    return smax(d, -(r - m + .014) * .62, .004), PLATE, hot
@njit(**J)
def helm(x, y, z, fine):
    q = abs(x); f = sst(-.01, .10, z); d = ell(x, y, z, 0., .105, -.008, .112, .152, .138); d = smin(d, cap(q, y, z, (0., .02, -.012), (0., .10, -.012), .108, .112), .02)
    v = max((z - .172 + q * .82 + .55 * max(0., .075 - y) * .55 + .75 * max(0., y - .115)) * .70, max(q - .108, max(max(-.058 - y + .20 * max(0., .12 - z), -.030 - z), y - .172))); d = smin(d, v + .004, .014)   # the visor, a keel that comes forward
    d = smax(d, -.062 - y + .05 * sst(.0, .10, z) * 0., .006); w = .009 * math.exp(-(q / .008) ** 2) * sst(.0, .06, z) * sst(.10, .13, y); d -= w
    e = abs(y - .128 - q * .10) - .010; band = max(e, -.02 - z) ; d -= .0045 * sst(.003, -.002, band) * sst(.02, .05, z)                                                # brow band
    d -= .004 * sst(.003, -.002, abs(q - .012) - .007) * sst(-.05, .0, y - .15) * sst(.10, .0, z)
    slit = max(abs(y - .094 - q * .16) - .0075 * (1. - .3 * q / .1), max(.040 - z, q - .092)); hot = sst(.004, -.002, slit); d = smax(d, -slit, .003); k = PLATE
    for i in range(3 if fine else 0):
        for j in range(4): bx = .022 + j * .017; by = .052 - i * .019 + j * .003; e = math.sqrt((q - bx) ** 2 + (y - by) ** 2) - .0042; d = smax(d, -max(e, .05 - z), .002)
    if fine and d < .02: g = crack(x, y, z, 16., .05) * sst(.10, .16, y); hot = max(hot, g); d += .003 * g - .001 * (fbm(x * 55., y * 55., z * 55., 3) - .5) * 2.
    inner = ell(x, y, z, 0., .09, .02, .095, .12, .115); 
    if inner < d and slit < .006: d = inner; hot = 1.
    e = horn(q, y, z, (.088, .165, -.012), (.262, .165, -.015), (.168, .405, .010), .038, 46., .09); d, k = put(d, k, e, BONE)
    e = 9.
    for i in range(5): t = i / 4.; a = -.75 + 1.5 * t; e = min(e, cap(x, y, z, (math.sin(a) * .088, .190 + .035 * math.cos(a * 1.4), .075 * math.cos(a) - .01), (math.sin(a) * .115, .262 + .045 * math.cos(a * 1.6), .070 * math.cos(a) - .02), .0125, .0015))
    for i in range(4): e = min(e, cap(q, y, z, (0., .250 - .012 * i * i, .02 - i * .045), (0., .302 - .016 * i * i, -.012 - i * .052), .0125, .0015))
    d, k = put(d, k, e, BRASS)
    for i in range(4): d, k = put(d, k, rivet(q, y, z, .105, .128 + .0 * i, .045 - i * .04, .005), BRASS)
    return d, k, hot if k == PLATE else 0.
@njit(**J)
def pauld(x, y, z, fine):
    r = math.sqrt((x / .96) ** 2 + z * z); a = math.atan2(z, x); s = -y + .16 - .040 * abs(math.sin(a)); h, g = rows(s / .070, .016); R = .136 * math.sqrt(max(.0, 1. - (max(0., y + .02) / .150) ** 2)) + h * sst(.13, .09, y) + .018 * sst(.02, -.09, y)
    d, hot = plates(x, y, z, r, R, fine, 11., .06); d = max(d * .9, max(-.085 - y - .035 * math.cos(a) - .02 * math.cos(a * 3.), y - .135)); d = smax(d, -.105 - x, .01); k = PLATE
    c = math.sqrt((x + .015) ** 2 + (z + .01) ** 2 * .5) - .098; e = max(abs(c) - .007, max(max(y - .205 + 1.1 * abs(z + .012) + .012 * math.cos(z * 60.), .04 - y), x + .01)); d = smin(d, e, .010)   # a tall plate that guards the neck
    e, k2, h2 = head(x, y, z, fine, .085, .035, .020, 1.12, .02, .345, .72, .95)
    if e < d: d = e; k = k2; hot = h2
    return d, k, hot
@njit(**J)
def arm(x, y, z, fine):
    r, a, m = polar(x, z, .064, .064); h, g = rows((-y + .3 + .010 * math.cos(a)) / .046, .009); d, hot = plates(x, y, z, r, m + h, fine, 18., .03); return smax(d, max(-.262 - y, y + .035), .006), PLATE, hot
@njit(**J)
def fore(x, y, z, fine):
    r, a, m = polar(x - .004, z, .064, .062); b = abs(a - 1.2); t = sst(-.03, -.20, y); h, g = rows((-y + .3 + .016 * b) / .070, .008); R = m - .008 * math.sin(t * 3.1) + h + .012 * sst(-.150, -.205, y) * sst(-.27, -.215, y) + .008 * math.exp(-b * 8.); d, hot = plates(x, y, z, r, R, fine, 12., .13); d = smax(d, max(-.262 - y, y + .025), .006); k = PLATE
    e = ell(x, y, z, .0, .004, -.018, .072, .062, .076); e -= .005 * math.exp(-(abs(y) / .006) ** 2); d = smin(d, e, .010); d = smin(d, cap(x, y, z, (.01, .0, -.06), (.035, .028, -.150), .030, .002), .02)         # the elbow and its spike
    e = 9.
    for i in range(3): yy = -.055 - i * .048; e = min(e, bez(x, y, z, (.052, yy - .03, -.022), (.108, yy - .015, -.045), (.112, yy + .075 - i * .006, -.075))[0] - .017 * (1 - sst(-.06, .07, y - yy)) - .0015)   # blades like flames
    d = smin(d, e, .008)
    if fine and e < .012: hot = max(hot, .75 * sst(.050, .0, r - m) * sst(.01, .03, r - m) * sst(.35, .6, fbm(x * 30., y * 30., z * 30., 3)))
    return d, k, hot
@njit(**J)
def hand(x, y, z, fine):  # a guard over the back of the hand, with three claws
    s = x - .036 - .012 * math.cos(z * 26.); d = max(abs(s) - .007, max(abs(z) - .046 + .1 * max(0., -y - .05), max(y - .035, -.085 - y))); d -= .004 * math.exp(-((y + .02) / .006) ** 2); hot = 0.
    if fine and d < .02: hot = crack(x, y, z, 22., .16); d += .002 * hot - .0008 * (fbm(x * 55., y * 55., z * 55., 3) - .5) * 2.
    e = 9.
    for i in range(3): zz = (i - 1) * .029; e = min(e, bez(x, y, z, (.044, -.045, zz), (.075, -.055, zz * 1.1), (.072, -.105, zz * 1.2))[0] - .0105 * sst(-.118, -.03, y) - .0008)
    d, k = put(d * .7, PLATE, e, BONE); return d, k, hot if k == PLATE else 0.
@njit(**J)
def hips(x, y, z, fine):  # belt, and long plates that hang in points, open between them
    r, a, m = polar(x, z, .178, .146); b = abs(a) / 1.0472; c = abs(b - math.floor(b + .5)); t = sst(.03, -.24, y); u = 1. - 2. * c; s = (-y + .115 - .085 * u) / .068; h, g = rows(s, .013); R = m + .055 * t + h + .016 * u * sst(.03, -.04, y) - .035 * sst(1.9, 2.8, abs(a)); d, hot = plates(x, y, z, r, R, fine, 11., .11)
    front = sst(.6, .3, b); low = -.095 - .085 * u - .045 * front; d = smax(d, low - y, .004); d = max(d, -(r - m - .055 * t + .006 + .035 * sst(1.9, 2.8, abs(a))) * .62); d = smax(d, (c - .485 + .13 * sst(.0, -.20, y)) * .17, .004); d = max(d, y - .04)
    belt = max(abs(y - .055 + .02 * front * u) - .026, abs(r - m - .014 + .035 * sst(1.9, 2.8, abs(a))) - .014); d = smin(d, belt, .004); d = smax(d, y - .085, .004); k = PLATE; hot *= sst(.035, .015, y)
    for i in range(12): v = (i + .5) * .5236; d, k = put(d, k, rivet(x, y, z, math.sin(v) * .206, .055, math.cos(v) * .173, .0065), BRASS)
    e, k2, h2 = head(x, y, z, fine, 0., .058, .155, 0., .0, .135, .50, 0.)
    if e < d: d = e; k = k2; hot = h2
    return d, k, hot if k != BRASS else 0.
@njit(**J)
def thigh(x, y, z, fine):
    r, a, m = polar(x - .014, z - .016, .096, .094); b = abs(a - .25); t = sst(.0, -.36, y); h, g = rows((-y + .4 + .030 * b) / .088, .011); R = m * (1. - .16 * t) + h + .010 * math.exp(-b * 7.); d, hot = plates(x, y, z, r, R, fine, 11., .12); return smax(d, max(-.345 - y - .02 * math.cos(a), y - .015), .008), PLATE, hot
@njit(**J)
def shin(x, y, z, fine):
    r, a, m = polar(x - .003, z - .004, .068, .072); b = abs(a - .06); t = sst(.0, -.40, y); calf = .010 * math.exp(-((y + .12) / .09) ** 2); h, g = rows((-y + .5 + .036 * b) / .112, .010); R = m * (1. - .20 * t) + calf + h + .013 * math.exp(-b * 6.) + .010 * sst(-.33, -.40, y); d, hot = plates(x, y, z, r, R, fine, 12., .13); d = smax(d, max(-.405 - y - .015 * math.cos(a), y + .02), .008)
    e = ell(x, y, z, .002, .005, .020, .080, .082, .078); e = min(e, cap(x, y, z, (.002, .055, .060), (.002, .125, .098), .034, .004)); e = smin(e, cap(x, y, z, (.002, -.02, .075), (.002, .015, .118), .030, .008), .03); e -= .004 * math.exp(-(abs(y - .028 - .3 * abs(x)) / .005) ** 2); w = max(math.sqrt((y - .005) ** 2 + (z + .012) ** 2 * 1.4) - .052 + .3 * abs(x - .085), abs(x - .085) - .008); e = smin(e, w * .8, .012)
    if e < d: hot = crack(x, y, z, 13., .09) if fine and e < .01 else 0.; e += .003 * hot
    return smin(d, e, .006), PLATE, hot
@njit(**J)
def foot(x, y, z, fine):
    t = sst(-.05, .20, z); w = .050 + .012 * math.sin(t * 3.1); top = .012 - .085 * t; h, g = rows((z + .3) / .045, .0085); u = x - .004; d = (math.sqrt((u / w) ** 2 + (max(0., y + .100) / (top + .112 + h)) ** 2) - 1.) * .042; d -= .3 * h; d = smax(d, max(-.102 - y, max(-.072 - z, z - .205 + 3. * u * u)), .010); d = smin(d, cap(x, y, z, (0., -.04, -.01), (0., .035, -.008), .060, .062), .02); d = smax(d, y - .040, .006); hot = 0.
    if fine and d < .02: hot = crack(x, y, z, 18., .13) * sst(-.095, -.07, y); d += .003 * hot - .001 * (fbm(x * 55., y * 55., z * 55., 3) - .5) * 2.
    e = 9.
    for i in range(3): xx = (i - 1) * .036 + .004; e = min(e, bez(x, y, z, (xx, -.070, .175), (xx * 1.1, -.040, .235), (xx * 1.2, -.098, .282))[0] - .0175 * sst(.292, .17, z) - .001)
    e = min(e, bez(x, y, z, (0., -.03, -.055), (0., -.02, -.10), (0., .05, -.135))[0] - .014 * sst(-.140, -.05, z) - .001); d, k = put(d, PLATE, e, BONE); return d, k, hot if k == PLATE else 0.
# joint: field, box to mesh in, where the joint stands in the whole body
PARTS = dict(a_chest=(chest, (-.27, -.13, -.19), (.27, .33, .36), (0, 1.26, 0)), a_spine=(spine, (-.19, -.10, -.16), (.19, .11, .16), (0, 1.10, 0)), a_neck=(neck, (-.17, -.08, -.16), (.17, .10, .16), (0, 1.53, -.01)), a_head=(helm, (-.29, -.08, -.17), (.29, .43, .22), (0, 1.62, 0)), a_pauldL=(pauld, (-.17, -.17, -.24), (.50, .30, .34), (.195, 1.46, -.01)), a_armL=(arm, (-.10, -.28, -.10), (.10, -.01, .10), (.205, 1.44, -.01)), a_foreL=(fore, (-.10, -.28, -.17), (.14, .09, .11), (.205, 1.17, -.015)), a_handL=(hand, (0., -.13, -.07), (.10, .06, .07), (.205, .9, 0)), a_hips=(hips, (-.28, -.27, -.26), (.28, .12, .29), (0, .98, 0)), a_thighL=(thigh, (-.13, -.39, -.13), (.15, .04, .15), (.105, .95, 0)), a_shinL=(shin, (-.11, -.44, -.12), (.12, .15, .15), (.11, .52, .01)), a_footL=(foot, (-.09, -.12, -.16), (.09, .06, .30), (.115, .09, -.01)))
def only(fn, fine):
    @njit(fastmath=True)
    def f(x, y, z): return fn(x, y, z, fine)[0]
    return f
def tell(fn):  # kind and heat of many points
    @njit(parallel=True, fastmath=True)
    def g(P):
        o = np.empty((len(P), 5))
        for i in prange(len(P)): x, y, z = P[i]; d, k, h = fn(x, y, z, True); w = crack(x, y, z, 15., .15); o[i, 0] = k; o[i, 1] = h; o[i, 2] = fbm(x * 14., y * 14., z * 14., 4); o[i, 3] = fbm(x * 90., y * 90., z * 90., 3); o[i, 4] = fbm(x * 160., y * 12., z * 160., 2)
        return o
    return g
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda c, b, w: c + (np.asarray(b, float) - c) * np.clip(w, 0, 1)[:, None]
def painter(fn, tools):
    T = tell(fn)
    def paint(P, N, ao):
        k, hot, n, f, s = T(P).T; e = .0022; edge = sum(tools[1](P + v) + tools[1](P - v) for v in np.eye(3) * e) / 6; edge = np.clip(edge / e * 2.2, -1, 1); wear = ss(.10, .55, edge + (n - .5) * .5); c = np.tile(V3(.40, .385, .38), (len(P), 1)) * (.70 + .55 * n)[:, None]; r = .50 + .35 * (n - .5) + .12 * (f - .5); m = np.full(len(P), .84)
        c = mix(c, (.25, .205, .18), ss(.55, .72, n) * .7); c = mix(c, (.70, .67, .64), wear * .85); c = mix(c, (.58, .55, .53), ss(.66, .74, s) * .35); r -= wear * .12
        q = k == FLESH; c[q] = mix(np.tile(V3(.36, .31, .285), (q.sum(), 1)) * (.7 + .7 * f[q])[:, None], (.62, .56, .50), wear[q] * .7); r[q] = .46 + .3 * (f[q] - .5); m[q] = .70
        q = k == BONE; ring = .5 + .5 * n[q]; c[q] = mix(np.tile(V3(.34, .27, .185), (q.sum(), 1)) * (.55 + .8 * f[q])[:, None] * ring[:, None] * 1.25, (.74, .64, .46), wear[q] * .8); r[q] = .48; m[q] = .1
        q = k == TOOTH; c[q] = V3(.80, .70, .52); r[q] = .35; m[q] = 0; q = k == BRASS; c[q] = V3(.62, .45, .22) * (.6 + .7 * f[q])[:, None]; r[q] = .34; m[q] = 1.
        h = np.clip(hot, 0, 1); em = np.where((k == PLATE) | (k == HOT) | (k == FLESH) | (k == TOOTH), h, 0); c = mix(c, (.06, .02, .01), em); c *= (.30 + .70 * np.clip(ao, 0, 1) ** 1.2)[:, None]; return c, np.stack([em, np.clip(r + em * .3, .12, .95), m * (1 - em)], 1)
    return paint
FILE = 'forged'; COUNT = dict(a_chest=8000, a_spine=1300, a_neck=1300, a_head=5500, a_pauldL=6500, a_armL=1300, a_foreL=2400, a_handL=1000, a_hips=5000, a_thighL=1500, a_shinL=2000, a_footL=1800)
