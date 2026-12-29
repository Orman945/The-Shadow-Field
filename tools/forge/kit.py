"""Shared by the forge scripts: the sculpting kit of tools/king plus a quick look at a distance field without meshing it."""
import os, sys, math, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'king'))
from field import *
from field import _raster
from numba import njit, prange
V3 = lambda *a: np.array(a, float)
@njit(fastmath=True, cache=True)
def bez(x, y, z, a, b, c, n=10):  # distance to a bent line through three handles, and how far along it
    best = 9.; at = 0.; px, py, pz = a
    for i in range(1, n + 1):
        t = i / n; u = 1 - t; qx = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0]; qy = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]; qz = u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]
        ex = qx - px; ey = qy - py; ez = qz - pz; s = min(1., max(0., ((x - px) * ex + (y - py) * ey + (z - pz) * ez) / (ex * ex + ey * ey + ez * ez + 1e-12))); dx = x - px - ex * s; dy = y - py - ey * s; dz = z - pz - ez * s; d = dx * dx + dy * dy + dz * dz
        if d < best: best = d; at = (i - 1 + s) / n
        px = qx; py = qy; pz = qz
    return math.sqrt(best), at
@njit(fastmath=True, cache=True)
def horn(x, y, z, a, b, c, r, rings=34., k=.07):  # a ringed horn that ends in a point
    d, t = bez(x, y, z, a, b, c); return d - r * ((1 - t) ** .75 * (1 + k * (abs(math.sin(t * rings)) * 1.6 - 1.) * (1 - t)) + .03)
def look(fn, col=None, yaws=(0, 40, 90), pitch=-6, size=460, half=.8, at=(0, 0, 0), out='/tmp/look.png', step=.6, glow=True):
    """march straight rays at fn; col(P, N, ao) -> rgb, mask (ember, rough, metal)"""
    from PIL import Image
    tools = field_tools(fn)
    @njit(parallel=True, fastmath=True)
    def march(O, D, far):
        t = np.zeros(len(O)); hit = np.zeros(len(O), np.bool_)
        for i in prange(len(O)):
            s = 0.
            for _ in range(260):
                d = fn(O[i, 0] + D[0] * s, O[i, 1] + D[1] * s, O[i, 2] + D[2] * s)
                if d < .0006 * half: hit[i] = True; break
                s += d * step
                if s > far: break
            t[i] = s
        return t, hit
    ims = []
    for yw in yaws:
        yaw, pt = (yw if isinstance(yw, tuple) else (yw, pitch)); a, b = np.radians(yaw), np.radians(pt); B = np.array([np.sin(a) * np.cos(b), -np.sin(b), np.cos(a) * np.cos(b)]); R = np.array([np.cos(a), 0, -np.sin(a)]); U = np.cross(B, R)
        g = (np.arange(size) + .5) / size * 2 - 1; X, Y = np.meshgrid(g * half, -g * half); O = np.asarray(at) + B * half * 2.2 + X.reshape(-1, 1) * R + Y.reshape(-1, 1) * U; t, h = march(O, -B, half * 4.4); im = np.tile(V3(.42, .47, .55), (size * size, 1)); P = (O - B * t[:, None])[h]; N = tools[2](P, .0012 * half); ao = np.ones(len(P))
        for d, w in ((.03, .35), (.10, .4), (.25, .35)): ao *= 1 - w * np.clip(1 - tools[1](P + N * d * half) / d / half, 0, 1)
        c, m = col(P, N, ao) if col else (np.full((len(P), 3), .5), np.tile(V3(0, .5, 0), (len(P), 1))); c = np.clip(c, 0, 1) ** 2.2; L = B * .35 + R * -.55 + U * .75; L /= np.linalg.norm(L); H = L + B; H /= np.linalg.norm(H); L2 = R * .9 + U * .1 - B * .3; L2 /= np.linalg.norm(L2); r = m[:, 1]; me = m[:, 2]
        dif = np.clip(N @ L, 0, 1) * 1.9 + np.clip(N @ L2, 0, 1) * .5 + .45 * (.6 + .4 * N[:, 1]); sp = np.clip(N @ H, 0, 1) ** (2 / np.maximum(r, .1) ** 3) * (1.5 - r) * 1.6 + np.clip(N @ L2, 0, 1) ** 3 * .5 + .30 * (.6 + .4 * N[:, 1]); o = c * (dif * (1 - me * .7))[:, None] + (c * me[:, None] * 1.5 + .04 * (1 - me[:, None])) * sp[:, None]; o *= ao[:, None]
        e = m[:, 0]; o += np.stack([2.6 * e, .9 * e ** 2.2, .16 * e ** 4], 1); im[h] = (o / (1 + o * .35)) ** (1 / 2.2); ims.append(im.reshape(size, size, 3))
    Image.fromarray((np.clip(np.concatenate(ims, 1), 0, 1) * 255).astype('u1')).save(out); return tools
