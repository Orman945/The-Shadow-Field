// Broken things: flying pieces of plate and earth, and the cracks a heavy blow leaves in the ground.
import * as THREE from 'three';
import { heightAt, LAND, shared, rng } from './world.js';
import { armour } from './knight.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

function plateShard() { // a torn, bent bit of steel, about a hand wide
  const r = rng(12), n = 7, P = [], C = [], I = [], rim = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, q = .055 + r() * .055; return [Math.cos(a) * q, Math.sin(a) * q]; }); const at = (x, y, z) => { P.push(x, y, z - (x * x + y * y) * 4.2); }; for (const z of [.004, -.004]) { at(0, 0, z); C.push(.1, .9, 1); for (const [x, y] of rim) { at(x, y, z); C.push(.55, .9, 1); } }
  for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n, k = n + 1; I.push(0, a, b, k, k + b, k + a, a, k + a, b, b, k + a, k + b); } let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
function clod() { let g = new THREE.IcosahedronGeometry(.11, 1); const p = g.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const h = Math.sin(v.x * 71 + v.y * 37) * Math.cos(v.z * 53 + v.y * 23); v.multiplyScalar(1 + h * .28); p.setXYZ(i, v.x, v.y * .72, v.z); } g.computeVertexNormals(); return g; }

export class Debris {
  constructor(scene, n, kind) {
    const mat = kind === 'plate' ? armour('steel') : new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 1, envMapIntensity: .6, flatShading: true }); this.m = new THREE.InstancedMesh(kind === 'plate' ? plateShard() : clod(), mat, n); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; this.lift = kind === 'plate' ? .015 : .035; this.n = n; this.i = 0; this.p = Array(n).fill(null); for (let i = 0; i < n; i++) this.m.setMatrixAt(i, HIDE); this.m.visible = false; scene.add(this.m);
  }
  clear() { this.p.fill(null); for (let i = 0; i < this.n; i++) this.m.setMatrixAt(i, HIDE); this.m.instanceMatrix.needsUpdate = true; this.m.visible = false; }
  put(o) { this.p[this.i] = o; this.i = (this.i + 1) % this.n; this.m.visible = true; }
  // life: seconds it lies on the ground before it sinks into the grass
  throw(at, vel, size, life) { this.put({ p: at.clone(), v: vel.clone(), q: new THREE.Quaternion().random(), w: V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(22), s: size, life, t: 0, rest: false }); }
  recall(to, time) { const a = Math.random() * 6.28, r = 1 + Math.random() * 1.6, p = V(to.x + Math.cos(a) * r, 0, to.z + Math.sin(a) * r); p.y = heightAt(p.x, p.z) + .05; this.put({ p, from: p.clone(), to: to.clone(), time, q: new THREE.Quaternion().random(), w: V(9, 7, 5), s: .5 + Math.random() * .5, t: 0 }); }
  update(dt) {
    if (!this.m.visible) return; const M = new THREE.Matrix4(), z = V(), dq = new THREE.Quaternion(), ax = V(); let any = false, moved = false;
    for (let i = 0; i < this.n; i++) {
      const o = this.p[i]; if (!o) continue; any = true; o.t += dt; let s = o.s; if (o.rest && o.t < o.life - 1.5) continue; moved = true;
      if (o.to) { const u = o.t / o.time; if (u >= 1) { this.p[i] = null; this.m.setMatrixAt(i, HIDE); continue; } o.p.lerpVectors(o.from, o.to, u * u); o.p.y += Math.sin(u * Math.PI) * .5; }
      else if (!o.rest) { o.v.y -= 15 * dt; o.p.addScaledVector(o.v, dt); const g = heightAt(o.p.x, o.p.z) + this.lift * o.s; if (o.p.y < g) { o.p.y = g; if (o.v.length() < 1.3) { o.rest = true; } else { o.v.y *= -.28; o.v.x *= .55; o.v.z *= .55; o.w.multiplyScalar(.45); } } }
      if (o.t > o.life) { this.p[i] = null; this.m.setMatrixAt(i, HIDE); continue; } if (o.life - o.t < 1.5) s *= (o.life - o.t) / 1.5;
      if (!o.rest) { const a = o.w.length() * dt; if (a > 1e-5) o.q.premultiply(dq.setFromAxisAngle(ax.copy(o.w).normalize(), a)); } this.m.setMatrixAt(i, M.compose(o.p, o.q, z.setScalar(s)));
    } if (moved) this.m.instanceMatrix.needsUpdate = true; if (!any) this.m.visible = false;
  }
}

// ---------- cracks ----------
const N = 512;
function crackMaps(seed) { // colour with a soft torn edge, and the slope of the broken earth
  const r = rng(seed), h = new Float32Array(N * N).fill(1), soil = new Float32Array(N * N), mid = N / 2;
  const dig = (x, y, w, d) => { const R = Math.ceil(w * 2.6); for (let j = Math.max(0, y - R | 0); j <= Math.min(N - 1, y + R); j++) for (let i = Math.max(0, x - R | 0); i <= Math.min(N - 1, x + R); i++) { const q = Math.hypot(i - x, j - y) / w, k = j * N + i; h[k] = Math.min(h[k], q < 1 ? 1 - d * (1 - q * q * .35) : h[k]); if (q >= 1 && q < 2.6 && h[k] >= 1) h[k] = Math.max(h[k], 1 + .22 * (1 - (q - 1) / 1.6)); } };
  // straight splits with sharp turns, thinner toward the end
  const run = (x, y, a, len, w, lv) => { const L = len, a0 = a; let leg = 0, side = r() < .5 ? 1 : -1, fat = 1; while (len > 0) { if ((leg -= 2) <= 0) { leg = 7 + r() * 20; side = -side; a = a0 + side * (.12 + r() * .62); fat = .55 + r() * .8; } const u = len / L, ww = w * (.14 + .86 * u) * fat * (.85 + r() * .3); dig(x, y, Math.max(.8, ww), .55 + .45 * u); x += Math.cos(a) * 2; y += Math.sin(a) * 2; len -= 2; if (lv < 3 && r() < .034) run(x, y, a + (r() < .5 ? -1 : 1) * (.5 + r() * .7), len * (.35 + r() * .4), w * .62 * u, lv + 1); } };
  const arms = 8; for (let i = 0; i < arms; i++) run(mid + (r() - .5) * 30, mid + (r() - .5) * 30, i / arms * 6.283 + (r() - .5) * .6, 120 + r() * 110, 3.0 + r() * 2.6, 0); for (let i = 0; i < 5; i++) { const a = r() * 6.28, q = 45 + r() * 60; run(mid + Math.cos(a) * q, mid + Math.sin(a) * q, a + 1.57, 50 + r() * 70, 1.7, 1); }
  for (const s of [-1, 1]) for (let j = -26; j <= 26; j++) for (let i = -26; i <= 26; i++) { const q = Math.hypot(i, j) / 26, k = (mid + j + 4) * N + mid + s * 58 + i; if (q < 1) h[k] = Math.min(h[k], .62 + .38 * q * q + (r() - .5) * .05); } // where the two fists landed
  const noise = Float32Array.from({ length: 64 * 64 }, () => r()), ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = (a, b) => noise[(b & 63) * 64 + (a & 63)]; return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; };
  const c = new Uint8Array(N * N * 4), m = new Uint8Array(N * N * 4), H = (i, j) => h[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)] * 9 + ns(i / 5, j / 5) * 1.5 + ns(i / 2, j / 2) * .7;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, d = Math.hypot(i - mid, j - mid) / mid, g = ns(i / 17, j / 17) * .6 + ns(i / 6, j / 6) * .4, deep = clamp((1 - h[k]) / .7, 0, 1), lit = 1 - deep * .93, t = (.62 + g * .6) * lit; c[k * 4] = 92 * t; c[k * 4 + 1] = 78 * t; c[k * 4 + 2] = 54 * t; const edge = clamp((.66 - d + (g - .5) * .55) / .22, 0, 1); c[k * 4 + 3] = 255 * Math.max(edge, clamp(deep * 1.6, 0, 1) * clamp((1 - d) / .08, 0, 1)); const x = H(i - 1, j) - H(i + 1, j), y = H(i, j - 1) - H(i, j + 1), L = Math.hypot(x, y, 2.4); m[k * 4] = (x / L * .5 + .5) * 255; m[k * 4 + 1] = (y / L * .5 + .5) * 255; m[k * 4 + 2] = (2.4 / L * .5 + .5) * 255; m[k * 4 + 3] = 255; }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }; return [tex(c, true), tex(m)];
}
export class Cracks {
  constructor(scene, max = 24) {
    this.scene = scene; this.list = []; this.max = max; this.mats = [3, 17, 41].map(s => { const [map, normalMap] = crackMaps(s), m = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 1, envMapIntensity: .6, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); m.onBeforeCompile = q => { Object.assign(q.uniforms, shared); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + LAND).replace('#include <opaque_fragment>', 'outgoingLight*=landLight(vW.xz);\n#include <opaque_fragment>'); }; return m; });
  }
  clear() { for (const c of this.list) { this.scene.remove(c.o); c.o.geometry.dispose(); } this.list.length = 0; for (const b of shared.uBare.value) b.z = 0; }
  open(at, R, yaw) { // a patch of ground that follows the land
    const n = 14, P = [], U = [], I = [], c = Math.cos(yaw), s = Math.sin(yaw); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = (i / n * 2 - 1) * R, b = (j / n * 2 - 1) * R, x = at.x + a * c + b * s, z = at.z - a * s + b * c; P.push(x, heightAt(x, z) + .035, z); U.push(i / n, j / n); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const o = new THREE.Mesh(g, this.mats[Math.random() * 3 | 0]); o.receiveShadow = true; o.renderOrder = 1; this.scene.add(o); this.list.push({ o, x: at.x, z: at.z, r: R * .72 }); if (this.list.length > this.max) { const q = this.list.shift(); this.scene.remove(q.o); q.o.geometry.dispose(); } this.stale = true;
  }
  near(p) { // the grass shader knows the eight closest
    if (!this.list.length || (!this.stale && this.was && Math.hypot(p.x - this.was.x, p.z - this.was.z) < 2)) return; this.stale = false; this.was = { x: p.x, z: p.z }; const L = [...this.list].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); shared.uBare.value.forEach((b, i) => L[i] ? b.set(L[i].x, L[i].z, L[i].r) : b.set(0, 0, 0));
  }
}
