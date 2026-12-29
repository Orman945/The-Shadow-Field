// The fire that comes out of the armor: more with every level, until the last one burns from the shoulders to the boots.
// Tongues of flame stand on the plates (one draw call); embers and burning footprints go through the sword's own fire.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { HEAT, PREMUL } from './blaze.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

// ---------- the numbers to play with: one row per part, [tongues, height, width] at level 3 and at level 4 ----------
const FIRE = {
  pauld: { 3: [6, .27, .12], 4: [10, .50, .19] }, chest: { 3: [3, .24, .12], 4: [8, .34, .17] }, head: { 3: [0], 4: [7, .32, .12] },
  arm: { 3: [0], 4: [3, .22, .10] }, fore: { 3: [6, .24, .095], 4: [7, .29, .115] }, hips: { 3: [0], 4: [6, .28, .14] },
  thigh: { 3: [0], 4: [2, .22, .11] }, shin: { 3: [4, .20, .09], 4: [6, .28, .11] }, foot: { 3: [2, .13, .08], 4: [3, .20, .10] }, cape: { 3: [12, .32, .14], 4: [24, .46, .17] }
};
const EMBERS = [0, 0, 7, 20, 60];          // sparks a second at each level
const NEAR = [1.0, 2.4];                   // flames this close to the eye fade out, metres: they never cover the view
const TALL = .27;                          // no tongue on the head or the shoulders rises more than this above the helmet

const ONE = V(1, 1, 1), SLIM = { pauld: V(.55, .55, .6), fore: V(.6, 1, .5), shin: V(.8, 1, .7), foot: V(.8, .8, .8) }; // the places are measured on the best armor; the older steel is slimmer
// Evenly spread places on a part where fire can stand: on faces that look up, out or back, never on the face of the helmet.
function places(o, n, name, seed) {
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, P = o.geometry.attributes.position, N = o.geometry.attributes.normal, out = [], sc = o.scale.x;
  for (let i = 0; i < n; i++) { let best = null, bd = -1; for (let t = 0; t < 60; t++) { const k = rnd() * P.count | 0, p = V().fromBufferAttribute(P, k).multiplyScalar(sc), q = V().fromBufferAttribute(N, k).normalize(); if (q.y < -.35) continue; if (name === 'head' && (p.z > -.02 || p.y < .10)) continue; if (/chest|hips|thigh/.test(name) && (q.z > .05 || p.z > .0)) continue; let d = out.length ? Math.min(...out.map(a => a.p.distanceTo(p))) : 1; d *= 1 + q.y * .3; if (d > bd) { bd = d; best = { p, q }; } } if (best) out.push(best); }
  return out;
}

export class Aura {
  constructor(game, gltf) {
    this.g = game; const k = game.k, L = this.list = []; let seed = 7;
    for (const o of gltf.scene.children) { const at = o.name.slice(2), name = at.replace(/L$/, ''), f = FIRE[name]; if (!f) continue; places(o, f[4][0], name, seed += 91).forEach((a, i) => { for (const m of /L$/.test(at) ? [1, -1] : [1]) L.push({ n: k.n[m < 0 ? name + 'R' : at], p: a.p.clone().setX(a.p.x * m), q: a.q.clone().setX(a.q.x * m), f, i, top: /head|pauld|chest/.test(name), part: name }); }); }
    { const f = FIRE.cape, c = k.cape; for (let i = 0; i < f[4][0]; i++) { const low = i < 12; L.push({ cape: low ? c.p.length - c.w + Math.round((i + .5) / 12 * (c.w - 1)) : (c.h - 2 - (i * 5 % 7)) * c.w + (i % 2 ? c.w - 1 - (i % 3 === 0) : +(i % 3 === 0)), f, i: i % 12 < 7 && low ? i * 3 % 7 : i + 7, q: V(0, 0, 0) }); } }
    for (const a of L) { a.s = R(); a.k = .72 + R() * .56; a.w = V(); a.flow = V(0, 1, 0); a.was = null; }
    const n = L.length, g = this.geo = new THREE.InstancedBufferGeometry(), P = [], I = [], S = 5; for (let j = 0; j <= S; j++) P.push(-1, j / S, 0, 1, j / S, 0); for (let j = 0; j < S; j++) { const q = j * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const at = name => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); return b; };
    this.a = at('a'); this.b = at('b'); this.c = at('c'); g.instanceCount = 0; this.time = { value: 0 };
    // a: foot of the flame, width; b: where its tip goes; c: outward bend, seed; b.w: strength
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { tN: game.blaze.mesh.material.uniforms.tN, t: this.time },
      vertexShader: 'attribute vec4 a,b,c; varying vec2 v; varying vec2 w; void main(){ float y=position.y; v=vec2(position.x,y); w=vec2(c.w,b.w); vec3 p=a.xyz+b.xyz*y+c.xyz*y*(1.-y)*1.6, d=normalize(b.xyz+c.xyz*(1.6-3.2*y)+vec3(0.,.0001,0.)), e=normalize(cameraPosition-p), s=normalize(cross(d,e)+vec3(.0001)); p+=s*position.x*a.w; vec4 q=viewMatrix*vec4(p,1.); q.z+=.035; gl_Position=projectionMatrix*q; }',
      fragmentShader: HEAT + `uniform sampler2D tN; uniform float t; varying vec2 v; varying vec2 w; void main(){ float y=v.y, T=t*1.25+w.x*9.;
vec2 n=texture2D(tN,vec2(v.x*.20+w.x*5.,y*.24-T*.40)).rg-.5; float x=v.x+n.x*(.25+y*.9); float f=texture2D(tN,vec2(x*.30+w.x*3.,y*.20-T*.52)).r*.62+texture2D(tN,vec2(x*.74+w.x,y*.46-T*.95)).g*.38;
float env=max(1.-x*x,0.)*(1.-y*.55), m=(f-.5)*1.7+env*.80-.42-y*.62; float al=smoothstep(0.,.30,m)*smoothstep(0.,.16,y)*(1.-smoothstep(.82,1.,y))*w.y*.88; if(al<.006) discard; float h=.16+m*1.05-y*.10; gl_FragColor=vec4(heat(h)*al,al*.80); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; game.scene.add(this.mesh); this.level = 1; this.flare = 0; this.e = 0; this.power = 0;
  }
  // a new level flares up as soon as the smith's door is behind him
  set(level) { if (level > this.level) this.flare = 1; this.level = level; for (const a of this.list) a.was = null; }
  get on() { const k = this.g.k; return k.root.visible && !k.broken && !(k.crack.value > .02); }
  update(dt) { // after the knight, his cape and the camera have moved
    const g = this.g, k = g.k, l = this.level, on = this.on && l > 1, B = g.blaze, cam = g.cam.position, vel = k.vel; this.time.value += dt; this.mesh.visible = on && l > 2; this.power = on ? [0, 0, .08, .35, 1][l] * (1 + this.flare) : 0; if (!on) return;
    if (this.flare > 0 && g.state === 'play') { if (this.flare === 1) { const p = V(k.pos.x, k.pos.y + .9, k.pos.z); B.sparks(p, l * 16, 1.2 + l * .5); } this.flare = Math.max(0, this.flare - dt * .7); }
    const stoke = 1 + this.flare * .8 + B.stoke * .22, helm = k.n.head.getWorldPosition(V()).y + .26; let n = 0;
    if (l > 2) for (const a of this.list) {
      const [many, h, w] = a.f[l]; if (a.i >= many * lerp(.55, 1, B.q)) continue; const p = a.w; if (a.cape !== undefined) p.copy(k.cape.p[a.cape]); else p.copy(a.p).multiply(l > 3 ? ONE : SLIM[a.part] ?? ONE).applyMatrix4(a.n.matrixWorld);
      const flick = .82 + .18 * Math.sin(this.time.value * (7 + a.s * 5) + a.s * 40), H = h * a.k * stoke * flick; let q = a.o ??= V(); if (a.cape === undefined) q.copy(a.q).transformDirection(a.n.matrixWorld); else q.set(0, 0, 0);
      // it rises, and is left behind by whatever carries it
      a.was ??= p.clone(); const vx = (p.x - a.was.x) / Math.max(dt, .002), vy = (p.y - a.was.y) / Math.max(dt, .002), vz = (p.z - a.was.z) / Math.max(dt, .002); a.was.copy(p); const lag = .15, F = V(-clamp(vx * lag, -1.5, 1.5) + .10, 1 - clamp(vy * lag, -.8, .9), -clamp(vz * lag, -1.5, 1.5) + .06).addScaledVector(q, .22); const len = F.length(); if (len > 1.35) F.multiplyScalar(1.35 / len); a.flow.lerp(F, 1 - Math.exp(-dt * 13));
      let tall = H; if (a.top) tall = Math.min(H, Math.max(.06, (helm + TALL - p.y) / Math.max(.35, a.flow.y))); const d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z), al = smooth(d, ...NEAR) * (a.f === FIRE.cape ? .9 : 1); if (al < .01) continue;
      this.a.setXYZW(n, p.x, p.y - tall * .17, p.z, w * a.k * (.8 + .2 * stoke)); this.b.setXYZW(n, a.flow.x * tall, a.flow.y * tall, a.flow.z * tall, al); this.c.setXYZW(n, q.x * tall * .35, q.y * tall * .2, q.z * tall * .35, a.s); n++;
    }
    this.geo.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    // embers from the plates, and a trail when he runs
    const sp = Math.min(vel.length(), 8); this.e += dt * EMBERS[l] * (.5 + sp * .12) * stoke * B.q; while (this.e > 1) { this.e--; const a = this.list[R() * this.list.length | 0], p = a.cape !== undefined ? k.cape.p[a.cape] : V().copy(a.p).applyMatrix4(a.n.matrixWorld); if (Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) < NEAR[1]) continue; B.add(p.x, p.y, p.z, vel.x * .5 + (R() - .5) * .7, .5 + R() * .9, vel.z * .5 + (R() - .5) * .7, .010 + R() * .010, .006, .5 + R() * .8, 1, 4, 1.2, .5); }
    // the ground burns for a moment where the last armor steps
    if (l > 3 && k.footfall && !g.ride.on) { const f = k.n[k.footfall.length > 1 ? k.footfall : 'foot' + k.footfall]?.getWorldPosition(V()); if (f) for (let i = 0; i < 7 * B.q; i++) { const x = f.x + (R() - .5) * .22, z = f.z + (R() - .5) * .28; B.add(x, heightAt(x, z) + .05 + R() * .08, z, 0, .1 + R() * .15, 0, .05, .10 + R() * .09, .45 + R() * .55, .9, 0, 1.5, .5); } }
  }
}
