"""Sculpting kit for the Smoked King: distance fields, noise, meshing, UVs and texture baking. Everything is in game axes (y up, z forward, x to his left), metres."""
import numpy as np, numba as nb, math
from numba import njit, prange
F = dict(fastmath=True, cache=True)

# ---------- noise ----------
@njit(**F)
def _h(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
@njit(**F)
def vn(x, y, z):
    i = math.floor(x); j = math.floor(y); k = math.floor(z); u = x - i; v = y - j; w = z - k; i = int(i); j = int(j); k = int(k); u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
    a = _h(i, j, k) * (1 - u) + _h(i + 1, j, k) * u; b = _h(i, j + 1, k) * (1 - u) + _h(i + 1, j + 1, k) * u; c = _h(i, j, k + 1) * (1 - u) + _h(i + 1, j, k + 1) * u; d = _h(i, j + 1, k + 1) * (1 - u) + _h(i + 1, j + 1, k + 1) * u
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w
@njit(**F)
def fbm(x, y, z, o=4):
    s = 0.; a = .5; t = 0.
    for _ in range(o): s += a * vn(x, y, z); t += a; a *= .5; x = x * 2.03 + 11.3; y = y * 2.01 + 4.7; z = z * 2.02 + 7.9
    return s / t
@njit(**F)
def worley(x, y, z):  # nearest, second nearest, random number of the nearest cell
    i = int(math.floor(x)); j = int(math.floor(y)); k = int(math.floor(z)); a = 9.; b = 9.; r = 0.
    for p in range(-1, 2):
        for q in range(-1, 2):
            for s in range(-1, 2):
                u = i + p; v = j + q; w = k + s; dx = u + _h(u, v, w) - x; dy = v + _h(u + 57, v + 13, w + 7) - y; dz = w + _h(u + 5, v + 91, w + 31) - z; d = dx * dx + dy * dy + dz * dz
                if d < a: b = a; a = d; r = _h(u + 3, v + 17, w + 71)
                elif d < b: b = d
    return math.sqrt(a), math.sqrt(b), r

# ---------- shapes ----------
@njit(**F)
def smin(a, b, k): h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25
@njit(**F)
def smax(a, b, k): h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25
@njit(**F)
def sst(a, b, x): t = min(1., max(0., (x - a) / (b - a))); return t * t * (3 - 2 * t)
@njit(**F)
def cap(x, y, z, a, b, ra, rb):  # capsule whose radius runs from ra to rb
    ux = b[0] - a[0]; uy = b[1] - a[1]; uz = b[2] - a[2]; t = min(1., max(0., ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); dx = x - a[0] - ux * t; dy = y - a[1] - uy * t; dz = z - a[2] - uz * t
    return math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t
@njit(**F)
def seg(x, y, z, a, b):  # distance to a line, and how far along it
    ux = b[0] - a[0]; uy = b[1] - a[1]; uz = b[2] - a[2]; t = min(1., max(0., ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); dx = x - a[0] - ux * t; dy = y - a[1] - uy * t; dz = z - a[2] - uz * t
    return math.sqrt(dx * dx + dy * dy + dz * dz), t
@njit(**F)
def ell(x, y, z, cx, cy, cz, rx, ry, rz):
    x -= cx; y -= cy; z -= cz; k0 = math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2); k1 = math.sqrt((x / rx ** 2) ** 2 + (y / ry ** 2) ** 2 + (z / rz ** 2) ** 2)
    return k0 * (k0 - 1) / k1 if k1 > 1e-9 else -min(rx, ry, rz)

# ---------- meshing ----------
def field_tools(fn):
    """Compiles the helpers for one distance function fn(x,y,z)->float."""
    @njit(parallel=True, fastmath=True)
    def grid(x0, y0, z0, nx, ny, nz, h, skip):
        o = np.full((nx, ny, nz), 1., np.float32); m = 4
        for bi in prange((nx + m - 1) // m):  # blocks far from the surface are skipped
            for bj in range((ny + m - 1) // m):
                for bk in range((nz + m - 1) // m):
                    i0 = bi * m; j0 = bj * m; k0 = bk * m; d = fn(x0 + (i0 + 1.5) * h, y0 + (j0 + 1.5) * h, z0 + (k0 + 1.5) * h)
                    far = abs(d) > skip * h * m
                    for i in range(i0, min(nx, i0 + m)):
                        for j in range(j0, min(ny, j0 + m)):
                            for k in range(k0, min(nz, k0 + m)): o[i, j, k] = d if far else fn(x0 + i * h, y0 + j * h, z0 + k * h)
        return o
    @njit(parallel=True, fastmath=True)
    def many(P):
        o = np.empty(len(P))
        for i in prange(len(P)): o[i] = fn(P[i, 0], P[i, 1], P[i, 2])
        return o
    def grad(P, e=.0025):
        g = np.stack([many(P + v) - many(P - v) for v in np.eye(3) * e], 1); return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-12)
    return grid, many, grad
def mesh(fn_tools, lo, hi, h, skip=1.6):
    from skimage.measure import marching_cubes
    lo = np.array(lo, float); n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; g = fn_tools[0](*lo, *n, h, skip); v, f, _, _ = marching_cubes(g, 0., gradient_direction='ascent'); v = v * h + lo
    from scipy.sparse import csr_matrix; from scipy.sparse.csgraph import connected_components
    k, lab = connected_components(csr_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (len(v), len(v))), False); c = np.bincount(lab); keep = c[lab] > max(60, c.max() * .01)  # crumbs that came loose
    idx = np.cumsum(keep) - 1; f = f[keep[f].all(1)]; return v[keep], idx[f][:, ::-1]  # faces look outward

# ---------- thinning, in Blender ----------
def decimate(v, f, target, weight=None):
    import bpy
    me = bpy.data.meshes.new('t'); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f4').ravel()); me.loops.add(len(f) * 3); me.loops.foreach_set('vertex_index', f.astype('i4').ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, 'i4')); me.update(calc_edges=True)
    o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    if weight is not None:
        g = o.vertex_groups.new(name='w'); q = np.round(np.clip(weight, 0, 1) * 20).astype(int)
        for k in range(21): g.add(np.nonzero(q == k)[0].tolist(), k / 20, 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / len(f))
    if weight is not None: m.vertex_group = 'w'; m.vertex_group_factor = 1.; m.invert_vertex_group = True
    e = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); e.calc_loop_triangles(); V = np.empty(len(e.vertices) * 3, 'f4'); e.vertices.foreach_get('co', V); T = np.empty(len(e.loop_triangles) * 3, 'i4'); e.loop_triangles.foreach_get('vertices', T); bpy.data.objects.remove(o); return V.reshape(-1, 3).astype(float), T.reshape(-1, 3)
def vnormals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, f[:, k], c)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

# ---------- UVs and baking ----------
@njit(parallel=True, fastmath=True)
def _raster(uv, f, N):
    I = np.full((N, N), -1, np.int32); D = np.full((N, N), 1e9, np.float32)
    for t in range(len(f)):
        ax, ay = uv[f[t, 0]] * N - .5; bx, by = uv[f[t, 1]] * N - .5; cx, cy = uv[f[t, 2]] * N - .5; den = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(den) < 1e-9: continue
        for y in range(max(0, int(min(ay, by, cy)) - 1), min(N, int(max(ay, by, cy)) + 3)):
            for x in range(max(0, int(min(ax, bx, cx)) - 1), min(N, int(max(ax, bx, cx)) + 3)):
                v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / den; w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / den; e = max(0., -min(v, w, 1 - v - w)) * math.sqrt(abs(den))
                if e < 1.6 and e < D[y, x]: D[y, x] = e; I[y, x] = t
    return I
def unwrap(v, f, n, pad=4, res=2048, cost=4.):
    import xatlas
    a = xatlas.Atlas(); a.add_mesh(v.astype('f4'), f.astype('u4'), n.astype('f4')); c = xatlas.ChartOptions(); c.max_iterations = 2; c.max_cost = cost; c.normal_deviation_weight = 1.4; p = xatlas.PackOptions(); p.resolution = res; p.padding = pad; p.bilinear = True; a.generate(c, p); vm, fi, uv = a[0]; print('  uv charts', a.chart_count, 'use', round(a.utilization, 2)); uv = uv / max(1e-9, uv.max()) if uv.max() > 1 else uv; return vm.astype('i8'), fi.astype('i8'), uv.astype('f8')
def pull(tools, P, N, reach=.05, it=3):
    for _ in range(it): d = np.clip(tools[1](P), -reach, reach); P = P - tools[2](P) * d[:, None] * .9
    return P
def bake(v, f, n, uv, tools, paint, N, reach=.05, bump=1.):
    """v,f,n,uv: split at the seams. tools: field to take the fine shape from. paint(P,Nf,ao)->rgb (sRGB), mask (ao, rough, ember). Returns three N x N x 3 byte pictures; the first row is v = 0."""
    I = _raster(uv, f, N); yx = np.argwhere(I >= 0); t = I[yx[:, 0], yx[:, 1]]; A, B, C = (uv[f[t, k]] * N - .5 for k in range(3)); x, y = yx[:, 1].astype(float), yx[:, 0].astype(float); den = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (B[:, 1] - A[:, 1]) * (C[:, 0] - A[:, 0])
    b1 = ((x - A[:, 0]) * (C[:, 1] - A[:, 1]) - (y - A[:, 1]) * (C[:, 0] - A[:, 0])) / den; b2 = ((B[:, 0] - A[:, 0]) * (y - A[:, 1]) - (B[:, 1] - A[:, 1]) * (x - A[:, 0])) / den; W = np.clip(np.stack([1 - b1 - b2, b1, b2], 1), 0, 1); W /= W.sum(1, keepdims=True)
    P0 = sum(v[f[t, k]] * W[:, k:k + 1] for k in range(3)); Ns = sum(n[f[t, k]] * W[:, k:k + 1] for k in range(3)); Ns /= np.linalg.norm(Ns, axis=1, keepdims=True) + 1e-9
    P = pull(tools, P0, N, reach); Nf = tools[2](P); bad = (Nf * Ns).sum(1) < .05; Nf[bad] = Ns[bad]
    ao = np.ones(len(P))
    for d, w in ((.02, .30), (.06, .38), (.16, .42), (.36, .35)): ao *= 1 - w * np.clip(1 - tools[1](P + Nf * d) / d, 0, 1)
    e1, e2 = v[f[t, 1]] - v[f[t, 0]], v[f[t, 2]] - v[f[t, 0]]; u1, u2 = uv[f[t, 1]] - uv[f[t, 0]], uv[f[t, 2]] - uv[f[t, 0]]; dt = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]; T = (e1 * u2[:, 1:2] - e2 * u1[:, 1:2]) / dt[:, None]; Bt = -(e2 * u1[:, :1] - e1 * u2[:, :1]) / dt[:, None]  # up in the picture is toward v = 0
    for q in (T, Bt): q -= Ns * (q * Ns).sum(1, keepdims=True); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    tn = np.stack([(Nf * T).sum(1) * bump, (Nf * Bt).sum(1) * bump, np.maximum(.08, (Nf * Ns).sum(1))], 1); tn /= np.linalg.norm(tn, axis=1, keepdims=True); rgb, mask = paint(P, Nf, ao); out = []
    from scipy.ndimage import distance_transform_edt
    idx = distance_transform_edt(I < 0, return_distances=False, return_indices=True)
    for a, fill in ((rgb, 0), (tn * .5 + .5, 0), (mask, 0)): im = np.zeros((N, N, 3), 'u1'); im[yx[:, 0], yx[:, 1]] = np.clip(a * 255 + .5, 0, 255).astype('u1'); out.append(im[idx[0], idx[1]])
    return out
