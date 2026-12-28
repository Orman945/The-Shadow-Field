"""Paints the eight surfaces of the castle and the mountain. Every tile repeats without a seam.
Run: python3 tools/castle/textures.py   (needs numpy, scipy, pillow)
Writes assets/castle/N_color.webp and N_relief.webp: red and green tilt the surface, blue is how rough it is."""
import os, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image
N = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'castle')
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
blur = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
Y, X = np.mgrid[0:N, 0:N] / N

def noise(seed, lo, hi, power=1.0, stretch=(1, 1)):
    """Repeating noise with features between 1/hi and 1/lo of a tile, 0 to 1, middle about .5"""
    g = np.random.default_rng(seed); f = np.fft.fft2(g.standard_normal((N, N)))
    ky, kx = np.meshgrid(np.fft.fftfreq(N) * N * stretch[1], np.fft.fftfreq(N) * N * stretch[0], indexing='ij'); k = np.hypot(kx, ky); k[0, 0] = 1
    a = np.fft.ifft2(f * np.where((k >= lo) & (k <= hi), k ** -(power + .0), 0)).real; return np.clip(.5 + a / a.std() * .18, 0, 1)

def cells(rows, wmin, wmax, seed, jitter=0.0, split=0.0, shift=None, warp=.0, equal=False, round=.30):
    """Stones laid in rows. Gives for every pixel: number of the stone, distance to its edge in tiles, place inside it (0..1)"""
    g = np.random.default_rng(seed); h = np.ones(rows) if equal else g.uniform(.72, 1.28, rows); h = np.r_[0, np.cumsum(h / h.sum())]
    wx = X + (noise(seed + 1, 3, 40, 1.2) - .5) * warp; wy = Y + (noise(seed + 2, 3, 40, 1.2) - .5) * warp; wx %= 1; wy %= 1
    idn = np.zeros((N, N), int); D = np.zeros((N, N)); U = np.zeros((N, N)); W = np.zeros((N, N)); n = 0
    r = np.clip(np.searchsorted(h, wy, 'right') - 1, 0, rows - 1)
    for j in range(rows):
        w = []; 
        while sum(w) < 1: w.append(g.uniform(wmin, wmax))
        w = np.array(w); w /= w.sum(); x0 = g.random() if shift is None else shift * j; e = np.r_[0, np.cumsum(w)]; m = r == j; x = (wx[m] - x0) % 1; y = (wy[m] - h[j]) / (h[j + 1] - h[j]); H = h[j + 1] - h[j]
        i = np.clip(np.searchsorted(e, x, 'right') - 1, 0, len(w) - 1); u = (x - e[i]) / w[i]; dx = np.minimum(u, 1 - u) * w[i]; dy = np.minimum(y, 1 - y) * H; k = i * 2
        cut = g.random(len(w)) < split; at = g.uniform(.38, .62, len(w)); c = cut[i] & (w[i] > H * .8); up = c & (y > at[i]); dy = np.where(c, np.minimum(dy, np.abs(y - at[i]) * H), dy); k = k + up
        R = min(H, wmin) * round; q = np.hypot(np.maximum(R - dx, 0), np.maximum(R - dy, 0)); d = np.where((dx < R) & (dy < R), R - q, np.minimum(dx, dy))
        idn[m] = n + k; D[m] = d; U[m] = u; W[m] = y; n += len(w) * 2 + 2
    return idn, D, U, W, n

def pick(idn, n, seed, lo=0., hi=1.): return np.random.default_rng(seed).uniform(lo, hi, n)[idn]
def tint(a, b, t): return np.array(a)[None, None] * (1 - t[..., None]) + np.array(b)[None, None] * t[..., None]

def save(i, col, h, size, rough, depth=1.0):
    """col in linear light, h in metres, size of the tile in metres"""
    px = size / N; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px) * depth; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px) * depth; L = np.sqrt(gx * gx + gy * gy + 1)
    # light held back in the joints: how far a point lies under its surroundings
    occ = np.clip(1 - np.maximum(0, blur(h, .035 / px) - h) * 17 / max(size / 4, .6), .32, 1.06)
    c = np.clip(col * occ[..., None], 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); r = np.dstack([.5 - gx / L * .5, .5 + gy / L * .5, np.clip(rough, 0, 1)])
    os.makedirs(OUT, exist_ok=True); im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')[::-1])
    im(c).save(f'{OUT}/{i}_color.webp', quality=80, method=5); im(r).save(f'{OUT}/{i}_relief.webp', quality=82, method=5); return c

fine, mid, big = noise(1, 60, 400, .6), noise(2, 10, 120, 1.0), noise(3, 2, 14, 1.0)
def chips(seed, d, amount): return np.maximum(0, noise(seed, 12, 90, .8) - .52) * amount * sm(.03, .0, d)

def rubble():  # 0: rough field stones in courses, 4 m
    i, d, u, v, n = cells(11, .07, .20, 11, split=.33, warp=.020); d = d - (noise(12, 20, 120, .9) - .5) * .006; j = sm(.0015, .0085, d); dome = sm(0, .035, d)
    t = pick(i, n, 3); h = j * .045 + dome * .035 + (pick(i, n, 4) - .5) * .034 * j + (mid - .5) * .035 * j + (fine - .5) * .010 + ((u - .5) * (pick(i, n, 5) - .5) + (v - .5) * (pick(i, n, 6) - .5)) * .05 * j
    c = tint([.145, .132, .112], [.290, .264, .220], t) * (.72 + mid * .4 + fine * .22)[..., None]; warm = pick(i, n, 7); c *= tint([.96, .99, 1.02], [1.08, 1., .88], warm); mortar = np.array([.200, .178, .138]) * (.55 + fine * .5 + big * .2)[..., None]; c = mortar * (1 - j[..., None]) + c * j[..., None]
    moss = sm(.52, .70, noise(13, 3, 60, 1.) * .75 + (1 - j) * .16 + fine * .12); c = mix(c, np.array([.060, .078, .026]) * (.6 + fine * .8)[..., None], (moss * .62)[..., None]); return c, h, 4.0, .84 + fine * .14 - t * .05
def ashlar():  # 1: dressed blocks, 3 m
    i, d, u, v, n = cells(6, .20, .36, 21, warp=.004, round=.07); d = d - chips(23, d, .02); j = sm(.0012, .0065, d); e = sm(0, .014, d); chisel = noise(24, 40, 300, .5, (1, 3))
    t = pick(i, n, 3); h = j * .022 + e * .012 + (pick(i, n, 4) - .5) * .010 * j + (mid - .5) * .014 + (chisel - .5) * .007 * j
    c = tint([.200, .184, .156], [.335, .306, .252], t) * (.74 + mid * .34 + chisel * .2)[..., None]; c = c * (.42 + .58 * j)[..., None]; st = sm(.5, .8, noise(25, 2, 40, .9, (.25, 1))); c *= (1 - st * .28)[..., None]
    moss = sm(.60, .78, noise(26, 3, 60, 1.) * .8 + (1 - j) * .16 + fine * .1); c = mix(c, np.array([.066, .080, .030])[None, None] * (.6 + fine * .8)[..., None], (moss * .5)[..., None]); return c, h, 3.0, .80 + fine * .16
def cobbles():  # 2: setts of the street, 3 m
    i, d, u, v, n = cells(17, .055, .098, 31, warp=.014); d = d - (noise(32, 30, 160, .8) - .5) * .004; j = sm(.0004, .0060, d); dome = np.sqrt(np.clip(sm(0, .030, d), 0, 1))
    t = pick(i, n, 3); h = dome * .034 + (pick(i, n, 4) - .5) * .018 * j + (mid - .5) * .012 + (fine - .5) * .004
    c = tint([.130, .122, .108], [.285, .262, .220], t) * (.72 + mid * .4 + fine * .22)[..., None]; dirt = np.array([.098, .076, .048]) * (.6 + fine * .7)[..., None]; k = (j * (1 - sm(.62, .78, big) * .35))[..., None]; c = dirt * (1 - k) + c * k
    gr = (1 - j) * sm(.50, .66, noise(33, 3, 30, 1.)); c = mix(c, np.array([.062, .088, .024])[None, None] * (.6 + fine)[..., None], gr[..., None] * .8); return c, h, 3.0, .86 - dome * .22 * t + fine * .1
def slabs():  # 3: large worn slabs, 5 m
    i, d, u, v, n = cells(6, .13, .30, 41, split=.25, warp=.013, round=.10); d = d - chips(43, d, .012); j = sm(.0008, .0050, d); e = sm(0, .011, d); cr = noise(44, 2, 60, 1.25); crack = sm(.006, .0, np.abs(cr - .5)) * sm(.5, .62, noise(45, 1, 8, 1.)) * j
    t = pick(i, n, 3); h = j * .020 + e * .010 + (pick(i, n, 4) - .5) * .012 * j + (mid - .5) * .016 - crack * .016 + ((u - .5) * (pick(i, n, 5) - .5)) * .02
    c = tint([.180, .168, .146], [.290, .266, .222], t) * (.70 + mid * .42 + fine * .18)[..., None]; c = c * ((.38 + .62 * j) * (1 - crack * .6))[..., None]; c *= (1 - sm(.55, .8, big) * .25)[..., None]
    gr = (1 - j) * sm(.54, .68, noise(46, 3, 30, 1.)); c = mix(c, np.array([.062, .084, .026])[None, None] * (.6 + fine)[..., None], gr[..., None] * .8); return c, h, 5.0, .78 + fine * .16 - big * .1
def slates():  # 4: roof slates, 3 m; up the roof is up the picture
    i, d, u, v, n = cells(14, .055, .105, 51, warp=.003, equal=True); side = np.minimum(u, 1 - u); w = pick(i, n, 8, -.10, .10) + (noise(52, 8, 90, .8) - .5) * .12; low = sm(.0, .05, v - .06 - np.maximum(w, 0) * .5); gap = sm(.0, .035, side)
    t = pick(i, n, 3); h = (1 - v) * .036 * low * gap + (pick(i, n, 4) - .5) * .010 + (noise(53, 10, 160, .8, (1, .4)) - .5) * .010 + low * gap * .008
    c = tint([.066, .072, .086], [.170, .172, .184], t) * (.68 + mid * .5 + fine * .2)[..., None]; c *= tint([.95, .98, 1.08], [1.18, 1.0, .82], pick(i, n, 9) ** 3); c *= (.30 + .70 * low * gap)[..., None]
    li = sm(.60, .76, noise(54, 6, 90, .9)); c = mix(c, np.array([.17, .17, .10])[None, None] * (.7 + fine * .6)[..., None], li[..., None] * .5); return c, h, 3.0, .62 + mid * .3
def plaster():  # 5: old lime plaster, 4 m
    cr = noise(61, 2, 80, 1.15); crack = sm(.0035, .0, np.abs(cr - .5)) * sm(.52, .66, noise(62, 1, 10, 1.)); bare = sm(.71, .76, noise(63, 2, 60, 1.05)); st = noise(64, 2, 60, .9, (.22, 1))
    h = (mid - .5) * .016 + (fine - .5) * .005 - crack * .006 - bare * .012; c = tint([.430, .375, .275], [.600, .545, .430], big * .5 + mid * .5) * (.86 + fine * .2)[..., None]; c *= (1 - sm(.52, .85, st) * .42)[..., None]; c = c * (1 - crack * .5)[..., None]
    c = mix(c, np.array([.25, .185, .115])[None, None] * (.6 + fine * .7)[..., None], bare[..., None] * .8); return c, h, 4.0, .90 + fine * .08
def wood():  # 6: planks, 2 m; the grain runs up the picture
    k = 8; x = X * k; p = np.floor(x).astype(int) % k; f = x % 1; g = np.random.default_rng(71); tone = g.uniform(0, 1, k)[p]; off = g.random(k)[p]; seam = sm(.0, .035, np.minimum(f, 1 - f))
    yy = ((Y + off) % 1 * N).astype(int) % N; A, B = noise(72, 2, 300, .55, (.06, 1)), noise(73, 3, 40, .9, (.18, 1)); xi = (X * N).astype(int); gr, wv = A[yy, xi], B[yy, xi]; ring = .5 + .5 * np.sin((f * 9 + wv * 9 + tone * 6) * 2.6); split = sm(.72, .82, gr) * .8
    h = seam * .012 + (gr - .5) * .010 + ring * .0022 - split * .006 + (tone - .5) * .005; c = tint([.082, .050, .028], [.215, .142, .082], np.clip(tone * .55 + ring * .25 + gr * .3 - .05, 0, 1)) * (.62 + gr * .6)[..., None]; c = c * ((.32 + .68 * seam) * (1 - split * .5))[..., None]
    c = mix(c, np.dstack([c.mean(2)] * 3) * np.array([1.02, 1., .95]), .34); return c, h, 2.0, .74 + gr * .2
def facets(n, seed, tilt, stretch, warp):
    """Flat faces that meet at sharp edges, repeating"""
    g = np.random.default_rng(seed); p = g.random((n, 2)); q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); w = np.dstack([X + (noise(seed + 1, 2, 60, 1.1) - .5) * warp, Y + (noise(seed + 2, 2, 60, 1.1) - .5) * warp]); s = np.array([1, stretch])
    d, i = cKDTree(q * s).query((w * s).reshape(-1, 2), k=2); v = w.reshape(-1, 2) - q[i[:, 0]]; k = i[:, 0] % n; T = g.normal(0, tilt, (n, 2)); return ((v * T[k]).sum(1) + g.uniform(-.5, .5, n)[k] * tilt * .12).reshape(N, N), sm(0, .012, (d[:, 1] - d[:, 0]).reshape(N, N)), g.random(n)[k].reshape(N, N)
def cliff():  # 7: broken rock, 9 m
    a, ea, ta = facets(26, 81, 1.0, .5, .05); b, eb, tb = facets(150, 84, 1.0, .55, .03); c0, ec, tc = facets(900, 87, 1.0, .6, .014); lay = noise(90, 2, 70, 1.15, (.45, 1))
    h = a * 3.2 + b * 2.4 + c0 * 1.7 + (lay - .5) * .16 + (mid - .5) * .07 + (fine - .5) * .022 - (1 - ea) * .10 - (1 - eb) * .05; h = nd.gaussian_filter(h, .9, mode='wrap')
    t = np.clip(ta * .3 + tb * .35 + tc * .25 + (lay - .5) * .7 + .05, 0, 1); c = tint([.120, .110, .098], [.262, .242, .208], t) * (.64 + mid * .45 + fine * .28)[..., None] * ((.62 + .38 * ea) * (.75 + .25 * eb))[..., None]
    li = sm(.60, .74, noise(91, 3, 80, 1.)); c = mix(c, np.array([.150, .150, .085])[None, None] * (.6 + fine * .8)[..., None], li[..., None] * .35); return c, h, 9.0, .86 + fine * .12

ALL = [rubble, ashlar, cobbles, slabs, slates, plaster, wood, cliff]
if __name__ == '__main__':
    which = [int(a) for a in sys.argv[1:]] or range(8); sheet = []
    for k in which:
        c, h, size, rough = ALL[k](); p = save(k, c, h, size, rough); lit = Image.open(f'{OUT}/{k}_relief.webp'); r = np.asarray(lit)[..., :2] / 127.5 - 1; nz = np.sqrt(np.clip(1 - (r ** 2).sum(2), 0, 1)); sh = np.clip(r[..., 0] * -.55 + r[..., 1] * .5 + nz * .67, 0, 1)[..., None]; a = np.asarray(Image.open(f'{OUT}/{k}_color.webp')) / 255.
        sheet.append(Image.fromarray((np.clip((a ** 2.2 * (sh * 3.4 + .5)) ** (1 / 2.2), 0, 1) * 255).astype('uint8')).resize((500, 500)))
    S = Image.new('RGB', (2000, 500 * ((len(sheet) + 3) // 4))); [S.paste(s, (i % 4 * 500, i // 4 * 500)) for i, s in enumerate(sheet)]; S.save('/tmp/tex.jpg', quality=88)
