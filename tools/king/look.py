"""Quick clay pictures of a mesh from numpy, for checking the sculpt."""
import sys; sys.path.insert(0, 'tools/king')
import numpy as np
from numba import njit
from field import *; import shapes as sh
def shot(tools, lo, hi, view, out, w=700):
    """Sphere-traces the field straight on. view: front, back, side, or (yaw, pitch)."""
    from PIL import Image
    a, b = {'front': (0, 0), 'back': (180, 0), 'side': (90, 0)}.get(view, view) if isinstance(view, str) else view; a, b = np.radians([a, b]); c = (np.array(lo) + hi) / 2; r = np.array([np.cos(a), 0, -np.sin(a)]); fw = -np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)]); up = np.cross(r, fw) * 1.; up = up if up[1] > 0 else -up
    H = hi[1] - lo[1]; Wd = max(hi[0] - lo[0], .01); n = w; m = int(w * H / Wd); X, Y = np.meshgrid((np.arange(n) + .5) / n * Wd - Wd / 2, H / 2 - (np.arange(m) + .5) / m * H); P = c + X.ravel()[:, None] * r + Y.ravel()[:, None] * up - fw * 4.; act = np.arange(len(P)); D = np.zeros(len(P)); hit = np.zeros(len(P), bool)
    for i in range(110):
        d = tools[1](P[act] + fw * D[act][:, None]); h = d < .0015; hit[act[h]] = True; D[act] += np.maximum(d, 0) * .8 + .0004; act = act[~h & (D[act] < 9)]
        if not len(act): break
    im = np.full((len(P), 3), 60.); Q = P[hit] + fw * D[hit][:, None]; N = tools[2](Q); L = np.array([.5, .7, .6]) if view != 'back' else np.array([-.5, .7, -.6]); L = L / np.linalg.norm(L); ao = np.ones(len(Q))
    for s, k in ((.05, .4), (.18, .4)): ao *= 1 - k * np.clip(1 - tools[1](Q + N * s) / s, 0, 1)
    hv = L - fw; hv /= np.linalg.norm(hv); im[hit] = ((.25 + .75 * np.clip(N @ L, 0, 1)) * ao * 190 + 60 * np.clip(N @ hv, 0, 1) ** 30)[:, None]; Image.fromarray(np.clip(im, 0, 255).astype('u1').reshape(m, n, 3)).save(out)
if __name__ == '__main__':
    T = field_tools(sh.body_fine); shot(T, (-2.9, 0, -1), (2.9, 4.8, 1), 'front', 'build/king/c_front.png', 900); shot(T, (-1.0, 2.75, -1), (1.0, 4.4, 1), 'front', 'build/king/c_face.png', 800); shot(T, (-1.0, 2.75, -1), (1.0, 4.4, 1), (42, 8), 'build/king/c_face2.png', 800)
