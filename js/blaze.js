// The burning sword: fire on the steel, fire in the slash, the wave it throws, and the trees it sets alight.
import * as THREE from 'three';
import { heightAt } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, R = Math.random, UP = V(0, 1, 0), smooth = THREE.MathUtils.smoothstep;
const N = 1000, SLASH = 72, SLASH_LIFE = .46, WAVES = 3, SEG = 40, WAVE_LIFE = .62, WAVE_SPEED = 13.5;
const QUALITY = [.4, .6, .85, 1]; // fewer flames at the lower picture settings
const BURN = { climb: 5, out: 24, end: 33 }; // seconds, except climb: metres a second up the tree
export const PREMUL = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
// Heat to colour, shared by every flame. Kept orange rather than white so that it reads against a bright sky.
export const HEAT = 'vec3 heat(float h){ vec3 c=mix(vec3(.30,.010,.0005),vec3(1.05,.105,.002),smoothstep(.05,.36,h)); c=mix(c,vec3(1.6,.40,.003),smoothstep(.34,.70,h)); return mix(c,vec3(2.6,1.30,.05),smoothstep(.74,1.08,h)); }\n';

// Tiling noise in a small texture: one lookup costs far less than computing noise for every pixel of every flame.
function noiseTexture() {
  const n = 128, d = new Uint8Array(n * n * 4), layer = () => { const out = new Float32Array(n * n); let amp = .5; for (let c = 4; c <= 64; c *= 2, amp *= .56) { const g = Float32Array.from({ length: c * c }, R), f = t => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * c, v = y / n * c, i = u | 0, j = v | 0, a = f(u - i), b = f(v - j), at = (p, q) => g[(q % c) * c + p % c]; out[y * n + x] += amp * lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); } } const lo = Math.min(...out), hi = Math.max(...out); return out.map(v => (v - lo) / (hi - lo)); };
  const a = layer(), b = layer(); for (let i = 0; i < n * n; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class Blaze {
  constructor(game) {
    this.g = game; const s = game.scene, noise = { value: noiseTexture() }, time = this.time = { value: 0 }; this.p = []; this.fires = []; this.emit = 0; this.heat = 1; this.was = null; this.flash = 0; this.stoke = 0;
    // ---- flames, smoke and sparks: one draw call
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, uniforms: { tN: noise },
      vertexShader: 'attribute vec4 a,b; varying vec2 u; varying vec4 w; varying float z; void main(){ u=position.xy; w=b; z=1.+min(a.w,2.)*.55; float c=cos(b.y),s=sin(b.y); vec4 p=viewMatrix*vec4(a.xyz,1.); vec2 q=position.xy*(b.w<2.?vec2(.78,1.3):vec2(1.)); p.xy+=mat2(c,s,-s,c)*q*a.w; p.z+=min(a.w*.3,.4); gl_Position=projectionMatrix*p; }',
      fragmentShader: HEAT + `uniform sampler2D tN; varying vec2 u; varying vec4 w; varying float z; void main(){ float r=length(u); if(r>1.) discard; float t=w.x;
if(w.w>=4.){ float k=pow(1.-r,2.)*(1.-t)*(w.w-4.); gl_FragColor=vec4(vec3(9.,3.6,.6)*k,k*.4); return; }
vec2 n=texture2D(tN,u*z*vec2(.21,.15)+vec2(w.z*7.3,w.z*3.1-t*.30)).rg; float f=texture2D(tN,u*z*.36+(n-.5)*.34+vec2(w.z*5.,-t*.55)).r;
if(w.w>=2.){ float m=smoothstep(1.,.1,r+(.5-f)*1.2)*smoothstep(0.,.18,t)*pow(1.-t,1.4)*(w.w-2.); gl_FragColor=vec4(vec3(.030,.026,.024)*m,m*.8); return; }
float rr=length(vec2(u.x*(1.+max(u.y,0.)*.9),u.y)); float m=smoothstep(.95,.12,rr+(.52-f)*(1.25+t)+t*t*.85); float h=m*(1.12-t*.6)+(f-.5)*.55; float al=smoothstep(.0,.26,m)*(1.-smoothstep(.86,1.,t))*w.w; if(al<.004) discard; gl_FragColor=vec4(heat(h)*al,al*.93); }` }));
    // ---- the slash: a sheet of fire swept by the steel
    const sg = this.sg = new THREE.BufferGeometry(); this.sp = new THREE.BufferAttribute(new Float32Array(SLASH * 6), 3).setUsage(THREE.DynamicDrawUsage); this.sf = new THREE.BufferAttribute(new Float32Array(SLASH * 6), 3).setUsage(THREE.DynamicDrawUsage); sg.setAttribute('position', this.sp); sg.setAttribute('f', this.sf); const I = []; for (let i = 0; i < SLASH - 1; i++) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } sg.setIndex(I); sg.setDrawRange(0, 0);
    this.slash = new THREE.Mesh(sg, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { tN: noise, t: time },
      vertexShader: 'attribute vec3 f; varying vec3 v; void main(){ v=f; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: HEAT + `uniform sampler2D tN; uniform float t; varying vec3 v; void main(){ float age=v.x; float n=texture2D(tN,vec2(v.z*.30-age*.10,v.y*.42+t*.35)).r*.55+texture2D(tN,vec2(v.z*.9,v.y*1.1+t*.9)).g*.45; float edge=smoothstep(.12,.80,v.y)*(1.-smoothstep(.93,1.,v.y)); float m=edge*(1.12-age*.95)-(1.-n)*(.72+age*.65); float al=smoothstep(0.,.20,m); if(al<.004) discard; gl_FragColor=vec4(heat(m*1.35+(1.-age)*.12)*al,al*.92); }` })); this.hist = []; this.arc = 0;
    // ---- the wave: a crescent that flies on after the blow
    const wg = new THREE.BufferGeometry(), W = [], wi = []; for (let i = 0; i <= SEG; i++) W.push(i / SEG * 2 - 1, 0, 0, i / SEG * 2 - 1, 1, 0); for (let i = 0; i < SEG; i++) { const k = i * 2; wi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); wg.setIndex(wi);
    this.waves = Array.from({ length: WAVES }, () => { const m = new THREE.Mesh(wg, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { tN: noise, t: time, C: { value: V() }, F: { value: V() }, S: { value: V() }, r: { value: 1 }, k: { value: 0 }, seed: { value: 0 } },
      vertexShader: `uniform vec3 C,F,S; uniform float r,k; varying vec2 v; vec3 at(float s){ return C+F*(cos(s*1.2)-.5)*r+S*sin(s*1.2)*r; }
void main(){ float s=position.x; vec3 p=at(s), T=normalize(at(s+.02)-at(s-.02)), E=normalize(cameraPosition-p), w=vec3(0.,.9,0.)-F*.7; w-=T*dot(w,T); w-=E*dot(w,E); w/=max(length(w),.05); float wd=pow(max(1.-s*s,0.),.55)*(.80+k*.65); v=vec2(s,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p+w*(position.y-.22)*wd,1.); }`,
      fragmentShader: HEAT + `uniform sampler2D tN; uniform float t,k,seed; varying vec2 v; void main(){ float n=texture2D(tN,vec2(v.x*.85+seed,v.y*.24-t*1.1)).r*.58+texture2D(tN,vec2(v.x*2.4-seed,v.y*.5-t*2.)).g*.42; float b=smoothstep(0.,.13,v.y)*(1.-v.y*.92); float end=1.-smoothstep(.55,1.,abs(v.x)); float m=b*(1.25-k*.55)*(.45+.55*end)-(1.-n)*(.86+k*.62)+.16*end; float al=smoothstep(0.,.17,m); if(al<.004) discard; gl_FragColor=vec4(heat(m*1.5+.14)*al,al*.94); }` })); m.visible = false; s.add(m); return { m, u: m.material.uniforms, t: 9 }; });
    for (const m of [this.mesh, this.slash, ...this.waves.map(w => w.m)]) { m.frustumCulled = false; m.renderOrder = 7; } s.add(this.mesh, this.slash);
    // ---- the steel itself glows; the dragon guard and the handle stay as they were
    this.steel = { value: 1 }; game.k.sword.traverse(o => { if (!o.isMesh) return; const m = o.material; m.onBeforeCompile = sh => { sh.uniforms.uHot = this.steel; sh.uniforms.uT = time; sh.uniforms.tN = noise; sh.vertexShader = 'varying vec3 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;'); sh.fragmentShader = 'varying vec3 vL; uniform float uHot,uT; uniform sampler2D tN;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float on=smoothstep(.100,.135,vL.y)*step(abs(vL.z),.0042); float n=texture2D(tN,vec2(vL.x*5.,vL.y*1.6-uT*.45)).r; float e=smoothstep(.004,.023,abs(vL.x)); totalEmissiveRadiance+=mix(vec3(1.5,.20,.012),vec3(4.6,1.5,.16),clamp(n*1.1+e*.35-.25,0.,1.))*on*uHot; }'); }; m.customProgramCacheKey = () => 'burning-sword'; m.needsUpdate = true; });
    // ---- where flames can sit on each kind of tree, lowest first
    this.spots = {}; for (const k of ['oakA', 'oakB', 'ash', 'bush']) { const [w, l] = game.world.inst[k].map(m => { const p = m.geometry.attributes.position, o = []; for (let i = 0; i < 420; i++) o.push(V().fromBufferAttribute(p, R() * p.count | 0)); return o.sort((a, b) => a.y - b.y); }); this.spots[k] = { w, l, top: l[l.length - 1].y }; }
  }
  get q() { return QUALITY[this.g.level] ?? 1; }
  // kind 0 flame, 2 smoke, 4 spark
  add(x, y, z, vx, vy, vz, s0, s1, life, al = 1, kind = 0, drag = 2, lift = 1.5) { if (this.p.length >= N) return; this.p.push({ x, y, z, vx, vy, vz, s0, s1, life, t: 0, r: kind === 2 ? R() * 6.28 : (R() - .5) * .7, w: (R() - .5) * (kind === 2 ? .5 : 1.2), s: R(), al: kind + Math.min(al, kind ? 1.99 : 1), drag, lift, kind }); }
  sparks(p, n, sp, dir) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) { const a = R() * 6.28, k = sp * (.3 + R()); this.add(p.x, p.y, p.z, Math.cos(a) * k + (dir ? dir.x * sp * .7 : 0), R() * sp * .9, Math.sin(a) * k + (dir ? dir.z * sp * .7 : 0), .018 + R() * .022, .01, .4 + R() * .8, 1, 4, 1.1, -4.5); } }
  burst(p, n, size) { n = Math.ceil(n * this.q); for (let i = 0; i < n; i++) { const a = R() * 6.28, s = (.6 + R() * 2) * size; this.add(p.x + Math.cos(a) * .2 * size, p.y + (R() - .3) * .5 * size, p.z + Math.sin(a) * .2 * size, Math.cos(a) * s, .8 + R() * 2.2, Math.sin(a) * s, .14 * size, (.4 + R() * .45) * size, .35 + R() * .45); } this.sparks(p, n, 3.2 * size); }
  reset() { this.p.length = this.hist.length = 0; for (const w of this.waves) { w.t = 9; w.m.visible = false; } for (const f of this.fires) { f.s.burn = null; } this.fires.length = 0; this.g.world.lastSort = null; this.g.audio.blaze(0); }

  // ---- trees
  ignite(s, at) { // s: one of the world's trees or bushes
    if (s.burn) return false; s.burn = { t: 0, front: .01, gone: 0, from: clamp((at.y - s.y) / s.s, .1, 3), e: 0, sm: 0 }; this.fires.push({ s }); this.burst(at, s.kind === 'bush' ? 14 : 34, s.kind === 'bush' ? .7 : 1.1); this.g.audio.ignite(at); return true;
  }
  touch(p, reach) { for (const s of this.g.world.spots) { if (s.burn) continue; const r = (s.kind === 'bush' ? 2.2 : .55) * s.s + reach, dx = p.x - s.x, dz = p.z - s.z; if (dx * dx + dz * dz < r * r) this.ignite(s, V(s.x + dx * .55, Math.max(p.y, s.y + .4), s.z + dz * .55)); } }
  burnTrees(dt) {
    const cam = this.g.cam.position, live = this.fires.filter(f => f.s.burn.t < BURN.end).length || 1, share = Math.min(1, 2.5 / live); let near = null, nd = 1e9, loud = 0;
    for (const f of this.fires) {
      const s = f.s, b = s.burn; if (b.t >= BURN.end) continue; b.t += dt; const S = this.spots[s.kind], bush = s.kind === 'bush', end = BURN.end, out = bush ? 9 : BURN.out, t = b.t;
      b.front = Math.min(S.top + 5, b.from + 1 + Math.max(0, t - .25) * BURN.climb / s.s); b.gone = smooth(t, out * .14, out * .96); this.g.world.scorch(s);
      const power = smooth(t, 0, 1.6) * (1 - smooth(t, out * .82, out + 4)), d = Math.hypot(s.x - cam.x, s.z - cam.z), far = d > 90 ? .45 : 1; loud = Math.max(loud, power / (1 + d * .06)); if (power > .1 && d < nd) { nd = d; near = s; near.power = power; } if (d > 420) continue;
      const c = Math.cos(s.a), n = Math.sin(s.a), put = (q, j) => [s.x + (q.x * c + q.z * n) * s.s + (R() - .5) * j, s.y + q.y * s.s + (R() - .5) * j, s.z + (-q.x * n + q.z * c) * s.s + (R() - .5) * j], crown = bush ? 1 : smooth(b.front, S.l[0].y, S.top * .8);
      b.e += dt * power * this.q * share * far * (bush ? 34 : 46 + crown * 270); while (b.e > 1) {
        b.e--; const big = (far < 1 ? 1.5 : 1) * s.s; let x, y, z, k = 1;
        if (!bush && R() > crown * .74) { const h = Math.pow(R(), .8) * Math.min(b.front, 7), a = R() * 6.28, r = .56 * s.s * (1 - h * .035); x = s.x + Math.cos(a) * r; y = s.y + h * s.s; z = s.z + Math.sin(a) * r; k = .30; }
        else { const L = R() < .3 && !bush ? S.w : S.l; let i = L.length; while (i > 1 && L[i - 1].y > b.front) i = i >> 1; [x, y, z] = put(L[R() * i | 0], .5 * s.s); if (!bush) { const ex = cam.x - x, ey = cam.y - y, ez = cam.z - z, m = Math.min(2.6 * s.s, Math.hypot(ex, ey, ez) * .25) / Math.hypot(ex, ey, ez), hx = x - s.x, hz = z - s.z; x += ex * m + hx * .06; y += ey * m; z += ez * m + hz * .06; } k = bush ? 1.1 : 1.25; }
        this.add(x, y, z, .5 + (R() - .5) * .5, 1 + R() * 1.4, .3 + (R() - .5) * .5, .35 * k * big, (1.0 + R() * 1.15) * k * big, .55 + R() * .65, .92, 0, .8, 2.2);
      }
      b.sm += dt * this.q * share * (t < out + 6 ? 5 : 2) * (t > 2 ? 1 : 0); while (b.sm > 1) { b.sm--; const q = S.l[S.l.length * (.4 + R() * .6) | 0], [x, y, z] = put(q, 1); this.add(x, y + .5, z, 1.4, 2.2 + R(), .8, .8 * s.s, (3 + R() * 2.5) * s.s, 3 + R() * 1.8, .42, 2, .25, .25); }
      if (R() < dt * 14 * power * this.q) { const q = S.l[R() * S.l.length | 0], [x, y, z] = put(q, 1); if (q.y < b.front) this.add(x, y, z, 1.5 + R(), 1.5 + R() * 2, 1 + R(), .05, .02, 1.5 + R() * 1.5, 1, 4, .5, .1); }
    }
    this.g.audio.blaze(clamp(loud, 0, 1)); return near;
  }

  // ---- the wave
  throw(from, to) { // from, to: the tip of the blade at the start and end of the blow
    const k = this.g.k, w = this.waves.reduce((a, b) => b.t > a.t ? b : a), F = V(Math.sin(k.yaw), 0, Math.cos(k.yaw)), S = to.clone().sub(from); S.addScaledVector(F, -S.dot(F)); if (S.length() < .2) S.set(F.z, 0, -F.x); S.normalize();
    w.t = 0; w.met = false; w.F = F; w.S = S; w.h = 1.08; w.C = k.pos.clone().addScaledVector(F, .9); w.C.y = heightAt(w.C.x, w.C.z) + w.h; w.wide = Math.max(.3, Math.hypot(S.x, S.z)); w.e = 0; w.u.F.value.copy(F); w.u.S.value.copy(S); w.u.seed.value = R() * 9; w.m.visible = true; this.g.audio.flare(); this.flash = 1;
  }
  flyWaves(dt) {
    for (const w of this.waves) {
      if (!w.m.visible) continue; w.t += dt; const u = w.t / WAVE_LIFE; if (u >= 1) { w.m.visible = false; continue; }
      w.C.addScaledVector(w.F, WAVE_SPEED * (1 + .15 * ((this.level || 1) - 1)) * (1 - u * .45) * dt); w.C.y = lerp(w.C.y, heightAt(w.C.x, w.C.z) + w.h, 1 - Math.exp(-dt * 14)); const r = w.r = (1.35 + u * 1.35) * (1 + .22 * ((this.level || 1) - 1)); w.u.C.value.copy(w.C); w.u.r.value = r; w.u.k.value = u;
      const at = s => w.C.clone().addScaledVector(w.F, (Math.cos(s * 1.2) - .5) * r).addScaledVector(w.S, Math.sin(s * 1.2) * r);
      w.e += dt * 260 * this.q * (1 - u); while (w.e > 1) { w.e--; const s = (R() + R() - 1) * .95, p = at(s); if (R() < .16) this.sparks(p, 1, 2, w.F); else this.add(p.x, p.y, p.z, w.F.x * 4.5, .5 + R(), w.F.z * 4.5, .12, .34 + R() * .34, .24 + R() * .28, .95, 0, 3, 2.5); }
      const head = V().copy(w.C).addScaledVector(w.F, r * .45), side = V(w.F.z, 0, -w.F.x), half = r * .95 * w.wide;
      for (const b of this.g.beasts.list) { if (b.dead || (b.state === 'form' && b.t < .6) || (b.king && w.met)) continue; const d = b.pos.clone().sub(head); if (Math.abs(d.dot(w.F)) < .85 + .4 * b.k.size && Math.abs(d.dot(side)) < half + .4 * b.k.size) { if (b.king) w.met = true; this.burst(b.pos.clone().add(V(0, .6 * b.k.size, 0)), 20, 1.1 * b.k.size); this.g.banish(b, w.F, false); } }
      for (const s of [-1, -.5, 0, .5, 1]) this.touch(head.clone().addScaledVector(side, s * half), .15);
    }
  }

  // ---- every frame, after the knight has moved
  update(dt, striking) {
    const g = this.g, k = g.k, cam = g.cam.position, base = k.base, tip = k.tip; this.time.value += dt; if (!this.was) this.was = { base: base.clone(), tip: tip.clone() }; const w = this.was; if (w.base.distanceTo(base) > 4) { w.base.copy(base); w.tip.copy(tip); this.hist.length = 0; }
    // at rest only small flames lick along the steel; a blow stokes them to full size and they die down again
    this.stoke = striking ? 1 : this.stoke * Math.exp(-dt * 7); const hot = this.stoke;
    // fire on the steel: every flame keeps some of the speed of the point it left
    const vb = base.clone().sub(w.base).divideScalar(Math.max(dt, 1e-3)), vt = tip.clone().sub(w.tip).divideScalar(Math.max(dt, 1e-3)); this.emit += dt * lerp(150, 560, hot) * (.5 + .5 * this.q);
    while (this.emit > 1) { this.emit--; const u = Math.pow(R(), .85), s = R(), p = w.base.clone().lerp(w.tip, u).lerp(base.clone().lerp(tip, u), s), v = vb.clone().lerp(vt, u).sub(k.vel).multiplyScalar(.10).clampLength(0, 3).addScaledVector(k.vel, lerp(.97, .6, hot)); const z = (1.05 - u * .35) * lerp(.45, 1, hot); this.add(p.x + (R() - .5) * lerp(.012, .03, hot), p.y, p.z + (R() - .5) * lerp(.012, .03, hot), v.x + lerp(.06, .35, hot) + (R() - .5) * lerp(.12, .4, hot), v.y + (.55 + R() * .7) * lerp(.55, 1, hot), v.z + lerp(.04, .2, hot) + (R() - .5) * lerp(.12, .4, hot), .050 * z, (.085 + R() * .085) * z, (.20 + R() * .30) * lerp(.72, 1, hot), lerp(.70, .95, hot), 0, lerp(.5, 2.4, hot), lerp(1.6, 3.2, hot)); }
    if (R() < dt * (striking ? 90 : 2)) { const p = base.clone().lerp(tip, R()); this.sparks(p, 1, 1.1); }
    // the slash
    if (striking) { if (!this.on) { this.on = true; this.t0 = w.tip.clone(); this.thrown = false; } const db = V().subVectors(w.tip, w.base), de = V().subVectors(tip, base), L = lerp(db.length(), de.length(), .5) * 1.12; db.normalize(); de.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(db, de), n = clamp(Math.ceil(db.angleTo(de) / .10), 1, 14); for (let i = 1; i <= n; i++) { const u = i / n, b = w.base.clone().lerp(base, u), d = db.clone().applyQuaternion(new THREE.Quaternion().slerp(q, u)); const e = b.clone().addScaledVector(d, L); this.arc += this.hist.length ? this.hist[this.hist.length - 1].e.distanceTo(e) : 0; this.hist.push({ b, e, t: dt * (1 - u), a: this.arc }); }
      this.touchBlade(base, tip); if (!this.thrown && k.attack.t > lerp(k.attack.def.from, k.attack.def.to, .72)) { this.thrown = true; this.throw(this.t0, tip); }
    } else this.on = false;
    for (const h of this.hist) { h.t += dt; h.b.y += dt * .35; h.e.y += dt * .55; } while (this.hist.length && (this.hist[0].t > SLASH_LIFE || this.hist.length > SLASH)) this.hist.shift(); const H = this.hist; H.forEach((h, i) => { const u = h.t / SLASH_LIFE; this.sp.setXYZ(i * 2, h.b.x, h.b.y, h.b.z); this.sp.setXYZ(i * 2 + 1, h.e.x, h.e.y, h.e.z); const cut = i && h.a - H[i - 1].a > 1.2 ? 1 : u; this.sf.setXYZ(i * 2, cut, 0, h.a); this.sf.setXYZ(i * 2 + 1, cut, 1, h.a); }); this.sg.setDrawRange(0, Math.max(0, H.length - 1) * 6); this.sp.needsUpdate = this.sf.needsUpdate = true; w.base.copy(base); w.tip.copy(tip);
    this.flyWaves(dt); const near = this.burnTrees(dt);
    // particles
    const P = this.p; let j = 0; for (const q of P) { q.t += dt; if (q.t >= q.life) continue; const d = Math.exp(-dt * q.drag); q.vx *= d; q.vz *= d; q.vy = q.vy * d + q.lift * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt; q.d = (q.x - cam.x) ** 2 + (q.y - cam.y) ** 2 + (q.z - cam.z) ** 2; P[j++] = q; } P.length = j; P.sort((a, b) => b.d - a.d);
    P.forEach((q, i) => { const u = q.t / q.life; this.a.setXYZW(i, q.x, q.y, q.z, lerp(q.s0, q.s1, Math.pow(u, q.kind === 2 ? .8 : .55))); this.b.setXYZW(i, u, q.r, q.s, q.al); }); this.geo.instanceCount = P.length; this.a.needsUpdate = this.b.needsUpdate = true;
    // light: the dragon's two fire lights serve the sword and the trees while he is not breathing, so nothing is added to the cost of a frame
    this.flash *= Math.exp(-dt * 6); this.steel.value = lerp(.26, .85, hot) + Math.sin(this.time.value * 13) * lerp(.03, .08, hot) + this.flash * .8; const [A, B] = g.ride.fl.lights, fk = .85 + R() * .3; if (g.d.fire < .06) { const w = g.realm.forged.aura.power; A.position.copy(base).lerp(tip, .55); if (w) A.position.lerp(V(k.pos.x - Math.sin(k.yaw) * .55, k.root.position.y + .75, k.pos.z - Math.cos(k.yaw) * .55), Math.min(.7, w * .7)); A.intensity = (lerp(1.3, 4.5, hot) + w * 3.4 + this.flash * 22) * fk; } if (near && g.ride.fl.hot < .06) { const d = V(cam.x - near.x, 0, cam.z - near.z).normalize(); B.position.set(near.x + d.x * 2.4, near.y + 2.6, near.z + d.z * 2.4); B.intensity = near.power * 95 * fk; }
  }
  touchBlade(a, b) { for (const u of [.35, .7, 1.08]) this.touch(a.clone().lerp(b, u), .04); }
}
