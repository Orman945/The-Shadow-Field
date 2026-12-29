// Less work for the graphics card, with the same picture: lighter models where the difference is smaller than a dot on the screen,
// the knight's many pieces drawn together, the castle cut into blocks, and nothing sent that neither the eye nor the sun can see.
import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';
const V = () => new THREE.Vector3(), ONE = new THREE.Matrix4();

// ---------- the numbers to play with ----------
const DOT = .7, SOFT = .022;               // a lighter model may be wrong by this many dots on the screen; in the shadow map by this many metres
const STEPS = [.5, .2, .07];               // the share of triangles in each lighter model
const BLOCK = 24;                          // the size of the castle's blocks, metres

// ---------- lighter models, kept behind the full one in the same list of triangles ----------
const floats = a => { const n = a.itemSize, F = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) F[i * n + j] = a.getComponent(i, j); return F; };
const listOf = g => g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
const indexOf = (a, corners) => new THREE.BufferAttribute(corners < 65536 ? Uint16Array.from(a) : a, 1);
function lighter(list, P, N) { // [triangles, how far they lie from the true surface]
  const out = []; for (const k of STEPS) { const want = Math.floor(list.length * k / 3) * 3, [I] = N ? S.simplifyWithAttributes(list, P, 3, N, 3, [.4, .4, .4], null, want, 1) : S.simplify(list, P, 3, want, 1), last = out.at(-1)?.[0] ?? list; if (I.length > last.length * .85 || I.length < 12) continue; out.push([I, astray(list, I, P)]); }
  return out;
}
// Every corner that was dropped, against the nearest triangle that is left: how far off is the lighter surface? The worst hundredth is left out
function astray(list, I, P) {
  const kept = new Set(I), cell = (() => { let a = 0; for (let i = 0; i < I.length; i += 3) a += Math.hypot(P[I[i] * 3] - P[I[i + 1] * 3], P[I[i] * 3 + 1] - P[I[i + 1] * 3 + 1], P[I[i] * 3 + 2] - P[I[i + 1] * 3 + 2]); return a / (I.length / 3) * 1.5 || 1; })(), grid = new Map(), key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, at = v => Math.floor(v / cell);
  const A = V(), B = V(), C = V(), p = V(), q = V(), T = new THREE.Triangle(); for (let i = 0; i < I.length; i += 3) { const lo = [0, 1, 2].map(k => at(Math.min(P[I[i] * 3 + k], P[I[i + 1] * 3 + k], P[I[i + 2] * 3 + k]))), hi = [0, 1, 2].map(k => at(Math.max(P[I[i] * 3 + k], P[I[i + 1] * 3 + k], P[I[i + 2] * 3 + k]))); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); } }
  const gone = [...new Set(list)].filter(i => !kept.has(i)), step = Math.max(1, gone.length / 500), D = []; for (let n = 0; n < gone.length; n += step) {
    const i = gone[n | 0]; p.fromArray(P, i * 3); let d = cell * cell * 2; const c = [at(p.x), at(p.y), at(p.z)]; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const t of grid.get(key(c[0] + x, c[1] + y, c[2] + z)) || []) { T.set(A.fromArray(P, I[t] * 3), B.fromArray(P, I[t + 1] * 3), C.fromArray(P, I[t + 2] * 3)); d = Math.min(d, T.closestPointToPoint(p, q).distanceToSquared(p)); } D.push(Math.sqrt(d));
  } D.sort((a, b) => a - b); return D[Math.floor(D.length * .99)] ?? 0;
}
const scaleOf = m => { if (!m.isSkinnedMesh) return m.matrixWorld.getMaxScaleOnAxis(); const s = m.skeleton, t = new THREE.Matrix4(); return t.multiplyMatrices(s.bones[0].matrixWorld, s.boneInverses[0]).getMaxScaleOnAxis() * m.bindMatrix.getMaxScaleOnAxis(); };

export class Lean {
  constructor(game) {
    this.g = game; this.on = true; this.rigs = []; this.joined = []; this.jobs = []; this.size = new THREE.Vector2(); this.at = V();
    const { k, d, king, beasts, giant, realm, world } = game;
    this.join(k.root); this.rig([d.root], d.root); this.rig([king.root], king.root); king.root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) { o.geometry.computeBoundingSphere(); o.boundingSphere = o.geometry.boundingSphere.clone(); o.boundingSphere.radius *= 1.35; o.frustumCulled = true; } });
    for (const b of Object.values(beasts.pool).flat()) this.beast(b); beasts.born = b => this.beast(b);
    k.sword.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
    // the work that can wait until the menu is up: small steps, so that nothing stutters
    const later = (o, f) => this.jobs.push(() => f.call(this, o)); k.sword.traverse(o => { if (o.isMesh) later(o, this.lod); }); for (const r of [d.root, king.root]) r.traverse(o => { if (o.isMesh && !o.material.transparent) later(o, this.lod); }); for (const k in beasts.pool) later(k, k => { for (const b of [...beasts.pool[k], ...beasts.list]) if (b.kind === k) this.pelt(b); });
    for (const o of giant.body.children) if (o !== giant.moss && o.geometry.drawRange.count === Infinity && !(o.geometry.attributes.position.array instanceof Float32Array)) later(o, this.lod);
    for (const q of [realm.places.castle, realm.places.mount]) for (const o of [...q.children]) { if (!o.isMesh || o.material.transparent || o.geometry.attributes.aWind || o.geometry.attributes.position.count < 3000) continue; later(o, o.geometry.attributes.aRock ? this.lod : this.blocks); }
    for (const o of [world.rockMesh, world.rockFar, ...Object.values(world.inst).map(l => l[0])]) later(o, this.instanced); for (const j of this.joined) for (const p of j.parts) later(p, p => { const l = lighter(listOf(p.geometry), floats(p.geometry.attributes.position), floats(p.geometry.attributes.normal)); const best = l.filter(q => q[1] < SOFT * .45).at(-1); if (best) { p.light.set(p.geometry.index, best[0]); j.key = ''; } });
    this.done = S.ready.then(() => this.work()).catch(e => { console.info('No lighter models:', e.message); });
  }
  work() { return new Promise(ok => { const turn = dl => { const t = performance.now(); do { const f = this.jobs.shift(); if (!f) return ok(); f(); } while (performance.now() - t < 6); next(turn); }, next = globalThis.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 30); next(turn); }); }

  // ---------- the pieces of a body that share one surface, drawn as one ----------
  join(root) {
    root.updateMatrixWorld(true); const sets = new Map(); root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return; const k = o.material.uuid + Object.keys(o.geometry.attributes).sort(); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); });
    for (const list of sets.values()) {
      if (list.length < 2) continue; const g = new THREE.BufferGeometry(), total = list.reduce((n, o) => n + o.geometry.attributes.position.count, 0), names = Object.keys(list[0].geometry.attributes);
      for (const n of names) { const a = list[0].geometry.attributes[n], w = a.itemSize, T = a.array.constructor, A = new T(total * w); let c = 0; for (const o of list) { const q = o.geometry.attributes[n], u = q.isInterleavedBufferAttribute, s = u ? q.data.stride : w, f = u ? q.offset : 0; for (let i = 0; i < q.count; i++) for (let j = 0; j < w; j++) A[c++] = q.array[i * s + f + j]; } g.setAttribute(n, new THREE.BufferAttribute(A, w, a.normalized)); }
      const who = new Uint8Array(total * 4), much = new Uint8Array(total * 4); let c = 0; const parts = list.map((o, i) => { const from = c; for (let j = 0; j < o.geometry.attributes.position.count; j++, c++) { who[c * 4] = i; much[c * 4] = 255; } return { o, from, geometry: o.geometry, light: new Map() }; }); g.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(much, 4, true));
      const room = list.reduce((n, o) => n + o.geometry.index.count, 0) * 2; g.setIndex(new THREE.BufferAttribute(total < 65536 ? new Uint16Array(room) : new Uint32Array(room), 1).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.SkinnedMesh(g, list[0].material); m.bindMode = 'detached'; m.bind(new THREE.Skeleton(list, list.map(() => ONE.clone())), ONE.clone()); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.frustumCulled = false; this.g.scene.add(m); for (const o of list) o.layers.disableAll();
      const j = { m, parts, key: '', full: 0, less: 0 }; m.onBeforeShadow = () => { if (j.less) g.setDrawRange(j.full, j.less); }; m.onAfterShadow = () => g.setDrawRange(0, j.full); this.joined.push(j); this.gather(j);
    }
  }
  gather(j) { // which pieces are to be seen, and in which state? Only a change costs anything
    let key = ''; for (const p of j.parts) { let v = true; for (let o = p.o; o; o = o.parent) if (!o.visible) { v = false; break; } p.v = v; key += v ? p.geometry.index.id ??= Math.random() : '-'; } if (key === j.key) return; j.key = key;
    const I = j.m.geometry.index, A = I.array; let n = 0; const put = (L, from) => { for (let i = 0; i < L.length; i++) A[n++] = L[i] + from; }; for (const p of j.parts) if (p.v) put(p.geometry.index.array, p.from); j.full = n; for (const p of j.parts) if (p.v) put(p.light.get(p.geometry.index) || p.geometry.index.array, p.from); j.less = n - j.full; I.needsUpdate = true; j.m.geometry.setDrawRange(0, j.full); j.m.visible = j.full > 0;
  }

  // ---------- a lighter model for the distance, and for the shadow ----------
  lod(m) {
    if (m.userData.lean) return; const g = m.geometry, L = LEVELS.get(g) ?? this.levels(g); if (!L || L.length < 2) return; g.setDrawRange(0, L[0][1]); m.userData.lean = true;
    m.onBeforeRender = (r, s, cam) => { if (this.on) { const [a, n] = L[this.pick(m, L, cam)]; g.setDrawRange(a, n); } }; m.onAfterRender = () => g.setDrawRange(0, L[0][1]);
    m.onBeforeShadow = () => { if (this.on) { const k = scaleOf(m); let i = 0; while (i < L.length - 1 && L[i + 1][2] * k < SOFT) i++; g.setDrawRange(L[i][0], L[i][1]); } }; m.onAfterShadow = m.onAfterRender;
  }
  levels(g) { // each level: where it starts in the list, how long it is, how far off
    const list = listOf(g), all = [[list, 0], ...lighter(list, floats(g.attributes.position), floats(g.attributes.normal))]; if (all.length < 2) return null; const A = new Uint32Array(all.reduce((n, q) => n + q[0].length, 0)); let n = 0; const out = all.map(([I, off]) => { A.set(I, n); n += I.length; return [n - I.length, I.length, off]; }); g.setIndex(indexOf(A, g.attributes.position.count)); LEVELS.set(g, out); return out;
  }
  pick(m, L, cam) { const s = BALL.copy(m.boundingSphere || m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).applyMatrix4(m.matrixWorld), d = Math.max(.5, s.center.distanceTo(this.at.setFromMatrixPosition(cam.matrixWorld)) - s.radius), k = scaleOf(m) * this.dots / d; let i = 0; while (i < L.length - 1 && L[i + 1][2] * k < DOT) i++; return i; }
  instanced(m) { // copies of one thing all share one model: only its shadow can be lighter, unless it is the far kind
    const g = m.geometry; if (!g.attributes.normal || LEVELS.has(g)) return; const L = this.levels(g); if (!L) return; g.setDrawRange(0, L[0][1]); const a = m.onBeforeShadow, b = m.onAfterShadow; let i = 0; while (i < L.length - 1 && L[i + 1][2] < SOFT * 1.5) i++; if (m.userData.far) { let n = 0; while (n < L.length - 1 && L[n + 1][2] < m.userData.far) n++; g.setDrawRange(L[n][0], L[n][1]); i = Math.max(i, n); } const { start, count } = g.drawRange;
    m.onBeforeShadow = (...q) => { a.apply(m, q); g.setDrawRange(L[i][0], L[i][1]); }; m.onAfterShadow = (...q) => { b.apply(m, q); g.setDrawRange(start, count); };
  }

  // ---------- the castle, cut into blocks; in each the largest pieces come first, so that far away the small ones can be left out ----------
  blocks(m) {
    const g = m.geometry, n = g.attributes.position.count, P = floats(g.attributes.position), same = S.generatePositionRemap(P, 3), up = Uint32Array.from({ length: n }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, list = listOf(g); for (let i = 0; i < n; i++) up[top(i)] = top(same[i]); for (let i = 0; i < list.length; i += 3) { up[top(list[i + 1])] = top(list[i]); up[top(list[i + 2])] = top(list[i]); }
    const parts = new Map(); for (let i = 0; i < list.length; i += 3) { const t = top(list[i]); let p = parts.get(t); if (!p) parts.set(t, p = { I: [], b: new THREE.Box3() }); for (let j = 0; j < 3; j++) { p.I.push(list[i + j]); p.b.expandByPoint(this.at.fromArray(P, list[i + j] * 3)); } }
    const cells = new Map(), c = V(), s = V(); for (const p of parts.values()) { p.b.getCenter(c); p.b.getSize(s); p.size = [s.x, s.y, s.z].sort((a, b) => b - a); p.big = Math.sqrt(p.size[0] * p.size[1]); const k = Math.floor(c.x / BLOCK) + ',' + Math.floor(c.z / BLOCK); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    for (const l of cells.values()) {
      l.sort((a, b) => b.big - a.big); const q = new THREE.BufferGeometry(), box = new THREE.Box3(), I = [], ends = []; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const p of l) { for (const i of p.I) I.push(i); box.union(p.b); ends.push([p.big, I.length]); } q.setIndex(indexOf(Uint32Array.from(I), n)); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const o = new THREE.Mesh(q, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; o.renderOrder = m.renderOrder; m.parent.add(o); o.updateMatrixWorld(true); const near = V(), upto = size => { let a = 0, b = ends.length; while (a < b) { const c = a + b >> 1; if (ends[c][0] > size) a = c + 1; else b = c; } return a ? ends[a - 1][1] : 0; };
      o.onBeforeRender = (r, s, cam) => { if (!this.on) return; near.setFromMatrixPosition(cam.matrixWorld); o.worldToLocal(near); q.setDrawRange(0, upto(DOT * .8 * box.distanceToPoint(near) / this.dots)); }; o.onBeforeShadow = () => { if (this.on) q.setDrawRange(0, upto(.08)); }; o.onAfterRender = o.onAfterShadow = () => q.setDrawRange(0, Infinity);
      if (this.g.realm.places.hall === m) (this.g.realm.places.hallBlocks ??= []).push(o);
    }
    m.layers.disableAll(); m.castShadow = false;
  }

  // ---------- out of sight: neither in the picture nor in the shadow map ----------
  rig(roots, body) { const r = { body, bones: [], skins: [], ball: new THREE.Sphere() }; for (const q of roots) q.traverse(o => { if (o.isBone) r.bones.push(o); if (o.isSkinnedMesh) { o.boundingSphere = new THREE.Sphere(); o.frustumCulled = true; r.skins.push(o); } }); this.rigs.push(r); return r; }
  beast(b) { if (b.lean) return; b.lean = this.rig([b.o], b.o); b.o.traverse(o => { if (o.isMesh && LEVELS.has(o.geometry)) this.lod(o); }); }
  pelt(b) { b.o.traverse(o => { if (o.isMesh && o.geometry.attributes.position.count > 500) this.lod(o); }); }
  update() {
    const g = this.g, h = g.r.getDrawingBufferSize(this.size).y * g.pic.scale; this.dots = h / 2 / Math.tan(g.cam.fov * Math.PI / 360); for (const j of this.joined) this.gather(j);
    const p = V(), inv = new THREE.Matrix4(); for (const r of this.rigs) { if (!r.body.visible || !r.body.parent) continue; const b = r.ball; b.center.set(0, 0, 0); for (const o of r.bones) b.center.add(p.setFromMatrixPosition(o.matrixWorld)); b.center.divideScalar(r.bones.length); b.radius = 0; for (const o of r.bones) b.radius = Math.max(b.radius, b.center.distanceTo(p.setFromMatrixPosition(o.matrixWorld))); b.radius += 1.5; for (const m of r.skins) m.boundingSphere.copy(b).applyMatrix4(inv.copy(m.matrixWorld).invert()); }
  }
}
const LEVELS = new WeakMap(), BALL = new THREE.Sphere();
