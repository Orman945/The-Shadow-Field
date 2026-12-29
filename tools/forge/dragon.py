"""A roaring dragon's head as a distance field, looking along +z: back of the skull near z -.3, tip of the snout near z .72. It sits on the breastplate, the shoulders, the sword and the stone statues."""
from kit import *
JAW = .56  # how far the mouth is open, radians
CJ, SJ = math.cos(JAW), math.sin(JAW); HY, HZ = -.055, -.03
@njit(fastmath=True, cache=True)
def jawed(y, z):  # a point seen from the lower jaw
    b = y - HY; c = z - HZ; return HY + b * CJ + c * SJ, HZ - b * SJ + c * CJ
@njit(fastmath=True, cache=True)
def flesh(x, y, z, fine):
    q = abs(x); Y, Z = jawed(y, z)
    d = ell(q, y, z, 0., .045, -.10, .215, .165, .27)
    sn = cap(q * .86, (y - .035) * 1.12, z, (0., .02, .02), (0., -.012, .60), .165, .088); d = smin(d, sn, .09)
    d = smin(d, cap(q, y, z, (.060, .150, .16), (.047, .088, .60), .034, .026), .035)                       # two ridges along the snout
    d = smin(d, ell(q, y, z, .062, .062, .655, .045, .042, .055), .035)                                     # nostrils
    d = smin(d, cap(q, y, z, (.155, -.035, .12), (.235, -.03, -.16), .055, .085), .06)                      # cheek
    d = smin(d, cap(q, y, z, (.088, -.040, .62), (.168, -.032, .10), .024, .034), .028)                     # lip
    d = smin(d, cap(q, y, z, (0., .02, -.22), (0., -.05, -.55), .19, .215), .10)                            # neck
    d = smax(d, -ell(q, y, z, .165, .098, .155, .066, .040, .085), .022)                                    # eye socket
    b, t = bez(q, y, z, (.048, .112, .300), (.135, .152, .19), (.250, .235, -.09)); d = smin(d, b - (.028 + .016 * math.sin(t * 3.0)) * (1.05 - .7 * t * t), .018)  # brow, a frown that ends in a spike
    d = smin(d, cap(q, y, z, (.115, .050, .235), (.225, .052, .06), .016, .024), .02)                       # under the eye
    d = smax(d, -ell(q, y, z, .080, .070, .705, .017, .013, .040), .012)
    roof = -.062 - .018 * math.sin(min(1., max(0., z / .62)) * 6.6) + .05 * sst(.10, .0, q) * sst(.62, .5, z)
    if z > -.10: d = smax(d, (roof - y) * .92 - sst(.05, -.06, z) * .2, .016)                               # the mouth cut open
    # lower jaw
    j = smin(cap(q, Y, Z, (.165, -.095, -.03), (.066, -.108, .56), .052, .038), ell(q, Y, Z, 0., -.115, .565, .078, .040, .055), .04); j = smin(j, cap(q, Y * 1.25, Z, (0., -.175, .05), (0., -.160, .50), .095, .05), .05); j = smin(j, cap(q, Y, Z, (.17, -.10, .02), (.225, -.09, -.16), .05, .07), .05)
    j = smax(j, Y + .078 + .012 * math.sin(Z * 13.) - .30 * sst(.06, -.02, Z), .014); j = smax(j, -ell(q, Y, Z, 0., -.070, .30, .075, .045, .27), .02)
    j = smin(j, cap(q, Y, Z, (0., -.15, .53), (0., -.215, .50), .030, .008), .02)                           # chin spike
    d = smin(d, j, .03 + .05 * sst(.10, -.05, z)); d = smin(d, cap(q, y, z, (.178, -.045, .02), (.170, -.125, .00), .030, .034), .03)
    if fine and d < .05:
        s = 17. + 8. * sst(.20, -.1, y); w1, w2, r = worley(q * s + .4 * y * s, y * s, z * s * .55 + .45 * q * s); top = sst(-.02, .10, y); inside = max(sst(.012, -.012, roof - y), sst(-.088, -.112, Y)) if z > -.08 else 1.; s = 1.
        d -= ((.010 + .005 * top) * (1. - w1 * 1.25) + .006 * (r - .5)) * inside * sst(-.02, .02, 1.) - .010 * math.exp(-((w2 - w1) / .12) ** 2) * inside; w1, w2, r = worley(q * 44., y * 44., z * 34.); d -= .0032 * (1. - w1 * 1.3) * inside; d += .004 * (fbm(q * 26., y * 26., z * 26., 3) - .5)
    return d
@njit(fastmath=True, cache=True)
def teeth(x, y, z):
    q = abs(x); Y, Z = jawed(y, z); d = 9.
    if z < -.05 or q > .30: return max(.03, max(-.05 - z, q - .30))
    for i in range(9):
        t = i / 8.; zz = .635 - .50 * t; xx = .060 + .090 * t ** .8 if i else .034; L = (.075, .125, .070, .058, .088, .056, .050, .044, .036)[i]; ro = -.058 - .018 * math.sin(min(1., max(0., zz / .62)) * 6.6); d = min(d, cap(q, y, z, (xx, ro + .006, zz), (xx * 1.06, ro - L, zz + .010 - .02 * t), .0165 + .06 * L, .0015))
        zz = .600 - .46 * t; xx = .052 + .098 * t ** .8 if i else .024; L = (.060, .110, .050, .066, .052, .046, .040, .034, .028)[i]; ro = -.082 - .012 * math.sin(zz * 13.); d = min(d, cap(q, Y, Z, (xx, ro - .02, zz), (xx * 1.05, ro + L, zz + .008 - .02 * t), .0155 + .06 * L, .0015))
    return d
@njit(fastmath=True, cache=True)
def eye(x, y, z): return ell(abs(x), y, z, .140, .092, .165, .040, .026, .052)
@njit(fastmath=True, cache=True)
def tongue(x, y, z):
    Y, Z = jawed(y, z); b, t = bez(abs(x) * .55, Y, Z, (0., -.105, .0), (0., -.030, .26), (0., -.082, .50)); return b - .032 * (1 - .55 * t) + .010 * math.exp(-(x / .012) ** 2) * (1 - t)
@njit(fastmath=True, cache=True)
def spikes(x, y, z):  # the smaller horns: cheeks, jaw and the crest
    q = abs(x); d = horn(q, y, z, (.225, -.01, -.17), (.315, .015, -.30), (.365, .075, -.47), .042, 26.); d = min(d, horn(q, y, z, (.215, -.085, -.15), (.285, -.115, -.27), (.315, -.105, -.41), .032, 22.)); d = min(d, horn(q, y, z, (.190, .115, -.17), (.270, .165, -.30), (.300, .240, -.45), .036, 24.))
    d = min(d, horn(q, y, z, (.17, -.175, -.10), (.21, -.235, -.19), (.225, -.255, -.29), .024, 16.))
    for i in range(6):
        c = -.02 - i * .085; h = .085 + .02 * math.sin(i * 1.1); b = .20 - .010 * i - .018 * i * i * .5; d = min(d, cap(q * 1.5, y, z, (0., b - .02, c), (0., b + h * .65, c - h * .95), .027, .002))
    return d
@njit(fastmath=True, cache=True)
def horns(x, y, z): return horn(abs(x), y, z, (.115, .165, -.17), (.215, .345, -.36), (.335, .330, -.82), .062, 40.)
@njit(fastmath=True, cache=True)
def parts(x, y, z, fine): return flesh(x, y, z, fine), min(spikes(x, y, z), horns(x, y, z)), teeth(x, y, z), eye(x, y, z), tongue(x, y, z)
@njit(fastmath=True, cache=True)
def mid(x, y, z): a, b, c, d, e = parts(x, y, z, False); return min(smin(a, b, .012), c, d, e)
@njit(fastmath=True, cache=True)
def fine(x, y, z): a, b, c, d, e = parts(x, y, z, True); return min(smin(a, b, .012), c, d, e)
@njit(parallel=True, fastmath=True, cache=True)
def facts(P):  # what each point is: horn, tooth, eye, how deep in the mouth, tongue, two noises, a crack
    o = np.empty((len(P), 9))
    for i in prange(len(P)):
        x, y, z = P[i]; a, b, c, d, e = parts(x, y, z, False); m = min(a, b, c, d, e); q = abs(x); Y, Z = jawed(y, z); inn = sst(.02, -.03, q - (.15 - .10 * max(0., z))) * sst(.0, .02, -.055 - y) * sst(0., .02, Y + .115) * sst(-.12, -.04, z); f = 5.; n = fbm(q * 9., y * 9., z * 9., 4); w1, w2, r = worley(q * f + n * .8, y * f + n * .8, z * f)
        o[i] = (1. if b < m + .002 else 0., 1. if c < m + .002 else 0., 1. if d < m + .002 else 0., inn * sst(.62, .15, z), 1. if e < m + .002 else 0., n, fbm(x * 40., y * 40., z * 40., 3), w2 - w1, fbm(q * 2.6 + 3., y * 2.6, z * 2.6, 2))
    return o
