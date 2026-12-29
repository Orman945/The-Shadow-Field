// The fire that comes out of the armor: more with every level, until the last one burns from the shoulders to the boots.
// The flames are moving pictures of a simulated fire (tools/fire/flame.py), standing on the plates in one draw call; embers and burning footprints go through the sword's own fire.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { PREMUL } from './blaze.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

// ---------- the numbers to play with: one row per part, [flames, height in metres] at level 3 and at level 4 ----------
const FIRE = {
  pauld: { 3: [3, .30], 4: [6, .52] }, chest: { 3: [2, .22], 4: [5, .36] }, head: { 3: [0], 4: [4, .40] },
  arm: { 3: [0], 4: [2, .30] }, fore: { 3: [3, .26], 4: [4, .38] }, hips: { 3: [0], 4: [4, .42] },
  thigh: { 3: [0], 4: [2, .34] }, shin: { 3: [2, .24], 4: [4, .38] }, foot: { 3: [1, .18], 4: [2, .28] }, cape: { 3: [8, .34], 4: [18, .56] }
};
// Ways to show it: the same table with other numbers; a part that is left out does not burn. `calm` is how it looks until he fights, `hem` how far up the cape glows.
export const LOOKS = [
  { name: 'All of it burns' },
  { name: 'Burning shoulders', 3: { pauld: [2, .24], cape: [5, .20] }, 4: { pauld: [4, .34], cape: [7, .28] }, hem: .6, plates: .55 },
  { name: 'Wakes when you fight', calm: { 3: { pauld: [1, .18], cape: [4, .16] }, 4: { pauld: [2, .24], fore: [1, .20], cape: [6, .20] } }, hem: .6, plates: .6 },
  { name: 'Cape of fire', 3: { cape: [9, .26] }, 4: { cape: [24, .36], fore: [1, .20] }, hem: 1.25, plates: .45 }
];
const PEAK = [.7, .74];                    // at his wildest: this share of the flames in FIRE, at this share of their height; every part keeps at least one
const FURY = 2.2;                           // seconds for the fire to calm down again after the last blow
const SHEET = [10, 8, 48], WIDE = .5 * 96 / 176, STEPS = 12;  // the sheet of pictures: columns, rows, pictures a second; half the width of a flame, for a height of 1; burning footprints at once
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
  constructor(game, gltf, sheet) {
    this.g = game; const k = game.k, L = this.list = []; let seed = 7;
    for (const o of gltf.scene.children) { const at = o.name.slice(2), name = at.replace(/L$/, ''), f = FIRE[name]; if (!f) continue; places(o, f[4][0], name, seed += 91).forEach((a, i) => { for (const m of /L$/.test(at) ? [1, -1] : [1]) L.push({ n: k.n[m < 0 ? name + 'R' : at], p: a.p.clone().setX(a.p.x * m), q: a.q.clone().setX(a.q.x * m), f, i, top: /head|pauld|chest/.test(name), part: name }); }); }
    { const f = FIRE.cape, c = k.cape; for (let i = 0; i < f[4][0]; i++) { const low = i < 12; L.push({ part: 'cape', cape: low ? c.p.length - c.w + Math.round((i + .5) / 12 * (c.w - 1)) : (c.h - 2 - (i * 5 % 7)) * c.w + (i % 2 ? c.w - 1 - (i % 3 === 0) : +(i % 3 === 0)), f, i: i % 12 < 7 && low ? i * 3 % 7 : i + 7, q: V(0, 0, 0) }); } }
    for (const a of L) { a.s = R(); a.k = .78 + R() * .44; a.w = V(); a.flow = V(0, 1, 0); a.was = null; }
    const n = L.length + STEPS, g = this.geo = new THREE.InstancedBufferGeometry(), P = [], I = [], S = 5; for (let j = 0; j <= S; j++) P.push(-1, j / S, 0, 1, j / S, 0); for (let j = 0; j < S; j++) { const q = j * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const at = name => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); return b; };
    this.a = at('a'); this.b = at('b'); this.c = at('c'); g.instanceCount = 0; this.time = { value: 0 };
    // a: foot of the flame, width; b: where its tip goes; c: outward bend, seed; b.w: strength
    const map = new THREE.Texture(sheet); map.flipY = false; map.generateMipmaps = false; map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { map: { value: map }, t: this.time },
      vertexShader: 'attribute vec4 a,b,c; varying vec2 v; varying vec2 w; void main(){ float y=position.y; v=vec2(position.x,y); w=vec2(c.w,b.w); vec3 p=a.xyz+b.xyz*y+c.xyz*y*(1.-y)*1.6, d=normalize(b.xyz+c.xyz*(1.6-3.2*y)+vec3(0.,.0001,0.)), e=normalize(cameraPosition-p), s=normalize(cross(d,e)+vec3(.0001)); p+=s*position.x*a.w; vec4 q=viewMatrix*vec4(p,1.); q.z+=.035; gl_Position=projectionMatrix*q; }',
      fragmentShader: `uniform sampler2D map; uniform float t; varying vec2 v; varying vec2 w; const vec2 N=vec2(${SHEET[0]}.,${SHEET[1]}.);
float pic(float f,vec2 q){ f=mod(f,N.x*N.y); float s=texture2D(map,(vec2(mod(f,N.x),floor(f/N.x))+q)/N).r; return s*s; }
void main(){ vec2 q=vec2(v.x*(fract(w.x*37.)<.5?-.5:.5)+.5,1.-v.y); q=clamp(q,vec2(.006),vec2(.994)); float f=t*${SHEET[2]}.*(.88+.24*fract(w.x*17.))+w.x*N.x*N.y, i=mix(pic(floor(f),q),pic(floor(f)+1.,q),fract(f))*w.y; if(i<.003) discard;
float e=i*1.45; vec3 c=e*vec3(1.55,.27-.13*v.y,.008)+e*e*vec3(1.0,.52,.045)*(1.2-v.y); gl_FragColor=vec4(c,min(1.,i*1.7)*.80); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; game.scene.add(this.mesh); this.level = 1; this.flare = 0; this.e = 0; this.sm = 0; this.power = 0; this.prints = []; this.style = 2; this.fury = 0;
  }
  // a new level flares up as soon as the smith's door is behind him
  set(level) { if (level > this.level) this.flare = 1; this.level = level; for (const a of this.list) a.was = null; }
  get on() { const k = this.g.k; return k.root.visible && !k.broken && !(k.crack.value > .02); }
  update(dt) { // after the knight, his cape and the camera have moved
    const g = this.g, k = g.k, l = this.level, on = this.on && l > 1, B = g.blaze, cam = g.cam.position, vel = k.vel; this.time.value += dt; this.mesh.visible = on && l > 2; this.power = on ? [0, 0, .08, .35, 1][l] * (1 + this.flare) : 0; if (!on) return;
    if (this.flare > 0 && g.state === 'play') { if (this.flare === 1) { const p = V(k.pos.x, k.pos.y + .9, k.pos.z); B.sparks(p, l * 16, 1.2 + l * .5); } this.flare = Math.max(0, this.flare - dt * .7); }
    const look = LOOKS[this.style], calm = look.calm; this.fury = k.striking || k.hurt > 0 || k.attack ? Math.min(1, this.fury + dt * 6) : Math.max(0, this.fury - dt / FURY); const wild = smooth(this.fury, 0, 1); if (calm) this.power *= .35 + .5 * wild; else if (this.style) this.power *= .6;
    const stoke = 1 + this.flare * .8 + B.stoke * (LOOKS[this.style].calm ? .1 : .22), helm = k.n.head.getWorldPosition(V()).y + .26; let n = 0;
    if (l > 2) for (const a of this.list) {
      let many, h, on = 1; const full = a.f[l], less = lerp(.55, 1, B.q);
      if (calm) { const c = calm[l][a.part] ?? [0, full[1] * .4], still = a.i < c[0]; [many, h] = full; h = lerp(c[1], h * PEAK[1], wild); if (!still) { on = wild; many *= PEAK[0]; } } else [many, h] = look[l] ? look[l][a.part] ?? [0, 0] : full;
      if (on < .02 || a.i >= Math.ceil(many * less)) continue; const p = a.w; if (a.cape !== undefined) p.copy(k.cape.p[a.cape]); else p.copy(a.p).multiply(l > 3 ? ONE : SLIM[a.part] ?? ONE).applyMatrix4(a.n.matrixWorld);
      const H = h * a.k * stoke; let q = a.o ??= V(); if (a.cape === undefined) q.copy(a.q).transformDirection(a.n.matrixWorld); else q.set(0, 0, 0);
      // it rises, and is left behind by whatever carries it
      a.was ??= p.clone(); const vx = (p.x - a.was.x) / Math.max(dt, .002), vy = (p.y - a.was.y) / Math.max(dt, .002), vz = (p.z - a.was.z) / Math.max(dt, .002); a.was.copy(p); const lag = .15, F = V(-clamp(vx * lag, -1.5, 1.5) + .10, 1 - clamp(vy * lag, -.8, .9), -clamp(vz * lag, -1.5, 1.5) + .06).addScaledVector(q, .22); const len = F.length(); if (len > 1.35) F.multiplyScalar(1.35 / len); a.flow.lerp(F, 1 - Math.exp(-dt * 13));
      let tall = H; if (a.top) tall = Math.min(H, Math.max(.06, (helm + TALL - p.y) / Math.max(.35, a.flow.y))); const d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z), al = smooth(d, ...NEAR) * (a.f === FIRE.cape ? .9 : 1) * on; if (al < .01) continue;
      this.a.setXYZW(n, p.x, p.y - tall * .10, p.z, H * WIDE); this.b.setXYZW(n, a.flow.x * tall, a.flow.y * tall, a.flow.z * tall, al); this.c.setXYZW(n, q.x * tall * .35, q.y * tall * .2, q.z * tall * .35, a.s); n++;
    }
    // the ground burns for a moment where the last armor steps
    if (l > 3 && k.footfall && (!calm || wild > .3) && this.style !== 1 && !g.ride.on) { const f = k.n['foot' + k.footfall]?.getWorldPosition(V()); if (f) { f.y = heightAt(f.x, f.z) + .02; this.prints.push({ p: f, t: 0, s: R(), k: .8 + R() * .5 }); if (this.prints.length > STEPS) this.prints.shift(); } }
    this.prints = this.prints.filter(q => (q.t += dt) < 1.1); for (const q of this.prints) { const u = q.t / 1.1, H = .34 * q.k * smooth(u, 0, .15) * (1 - u * .6); this.a.setXYZW(n, q.p.x, q.p.y - H * .05, q.p.z, H * WIDE * 1.2); this.b.setXYZW(n, .10 * H, H, .06 * H, 1 - smooth(u, .55, 1)); this.c.setXYZW(n, 0, 0, 0, q.s); n++; }
    this.geo.instanceCount = n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    // thin smoke over the last armor
    if (l > 3) { this.sm += dt * 5 * B.q; while (this.sm > 1) { this.sm--; const a = this.list[R() * this.list.length | 0]; if (!a.top) continue; const p = V().copy(a.p).applyMatrix4(a.n.matrixWorld); if (Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) < NEAR[1]) continue; B.add(p.x, p.y + .25, p.z, vel.x * .3, .7 + R() * .4, vel.z * .3, .05, .22 + R() * .16, 1.1 + R() * .7, .16, 2, .6, .3); } }
    // embers from the plates, and a trail when he runs
    const sp = Math.min(vel.length(), 8); this.e += dt * EMBERS[l] * (.5 + sp * .12) * stoke * B.q; while (this.e > 1) { this.e--; const a = this.list[R() * this.list.length | 0], p = a.cape !== undefined ? k.cape.p[a.cape] : V().copy(a.p).applyMatrix4(a.n.matrixWorld); if (Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z) < NEAR[1]) continue; B.add(p.x, p.y, p.z, vel.x * .5 + (R() - .5) * .7, .5 + R() * .9, vel.z * .5 + (R() - .5) * .7, .010 + R() * .010, .006, .5 + R() * .8, 1, 4, 1.2, .5); }
  }
}
