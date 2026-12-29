// The old knight: a rigid plate-armour rig driven by procedural animation (two-bone IK for arms and legs), with cloth for cape and tabard.
import * as THREE from 'three';
import { shared, heightAt, normalAt, SUN } from './world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = t => t * t * (3 - 2 * t);

// ---------- how he walks, jogs and runs ----------
// One full cycle of a leg. Contact is at 0; `duty` is the share of the cycle the foot is on the ground. Distances in metres from under the hip.
// swing: [share of the swing, forward, height of the ankle above standing, pitch of the foot (toes down is positive)]
export const GAIT = {
  walk: { stride: 1.45, duty: .61, front: .42, heel: -.30, toe: .62, bob: .016, swing: [[.28, -.30, .15, .62], [.60, .12, .07, .02], [.86, .43, .05, -.28]] },
  jog: { stride: 2.25, duty: .37, front: .33, heel: -.10, toe: .72, bob: -.030, swing: [[.26, -.47, .27, 1.10], [.52, -.05, .27, .62], [.76, .33, .17, .02], [.92, .39, .05, -.12]] },
  run: { stride: 3.70, duty: .27, front: .37, heel: -.04, toe: .85, bob: -.042, swing: [[.24, -.62, .42, 1.45], [.50, -.08, .46, 1.00], [.74, .42, .30, .20], [.91, .50, .10, -.10]] },
};
GAIT.walk.swing.splice(1, 0, [.44, -.09, .11, .30]); // the same number of keys as the others, so that they can be blended
const BALL = [.135, -.085], HEEL = [-.06, -.085]; // from the ankle: forward, up
export const blendGait = (a, b, u) => { const o = {}; for (const k in a) o[k] = k === 'swing' ? a.swing.map((q, i) => q.map((v, j) => lerp(v, b.swing[i][j], u))) : lerp(a[k], b[k], u); return o; };
// The ankle for a foot pitched about its ball (toes down) or its heel (toes up), where the sole's middle is `x` forward of the hip.
const rolled = (x, pitch) => { const [f, h] = pitch > 0 ? BALL : HEEL, c = Math.cos(pitch), n = Math.sin(pitch); return [x + f - f * c - h * n, h + f * n - h * c, pitch]; };
export function footAt(g, u) { // forward, height above standing, pitch
  const span = g.stride * g.duty, sole = v => { const x = g.front - span * v, roll = v < .16 ? lerp(g.heel, 0, ease(v / .16)) : v > .50 ? g.toe * Math.pow((v - .50) / .50, 1.6) : 0; return rolled(x, roll); };
  if (u < g.duty) return sole(u / g.duty);
  const q = (u - g.duty) / (1 - g.duty), k = (1 - g.duty) / g.duty, e0 = sole(1), b0 = sole(.96), e1 = sole(0), b1 = sole(.04), keys = [[0, ...e0], ...g.swing, [1, ...e1]]; let i = 0; while (i < keys.length - 2 && q > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], d = B[0] - A[0], t = (q - A[0]) / d, t2 = t * t, t3 = t2 * t;
  const slope = (n, j) => n === 0 ? (e0[j - 1] - b0[j - 1]) / .04 * k : n === keys.length - 1 ? (b1[j - 1] - e1[j - 1]) / .04 * k : (keys[n + 1][j] - keys[n - 1][j]) / (keys[n + 1][0] - keys[n - 1][0]);
  return [1, 2, 3].map(j => (2 * t3 - 3 * t2 + 1) * A[j] + (t3 - 2 * t2 + t) * d * slope(i, j) + (3 * t2 - 2 * t3) * B[j] + (t3 - t2) * d * slope(i + 1, j));
}

// ---------- sword poses, in body space: P right-hand grip, D blade direction, E edge direction ----------
const K = (t, P, D, tw = 0, pt = 0, two = 1) => ({ t, P: V(...P), D: V(...D).normalize(), tw, pt, two });
const POSE = {
  rest: K(0, [-.33, .90, .14], [-.12, -.42, .90], -.04, .05, 0),
  run: K(0, [-.37, 1.04, .06], [-.30, -.16, -.94], -.05, .07, 0),
  guard: K(0, [-.10, 1.12, .30], [.10, .78, .50], -.22, .10, 1),
  planted: K(0, [-.015, 1.115, .34], [.0, -1, .02], 0, .06, 1),
};
const ATTACKS = [
  { dur: .74, from: .23, to: .47, step: 2.6, dmg: 1, keys: [K(.18, [-.30, 1.50, .02], [-.45, .62, -.62], -.62, -.04), K(.28, [-.12, 1.32, .42], [-.32, .18, .92], -.14, .18), K(.38, [.14, 1.04, .43], [.58, -.34, .74], .38, .28), K(.50, [.26, .95, .26], [.86, -.42, -.05], .62, .22)] },
  { dur: .70, from: .20, to: .45, step: 2.4, dmg: 1, keys: [K(.15, [.28, 1.22, .16], [.84, .22, -.50], .66, .06), K(.26, [.06, 1.10, .46], [.38, -.20, .90], .16, .20), K(.35, [-.22, 1.08, .42], [-.62, -.20, .76], -.38, .20), K(.47, [-.40, 1.12, .16], [-.93, -.08, -.35], -.70, .10)] },
  { dur: .92, from: .32, to: .58, step: 3.2, dmg: 1, keys: [K(.26, [-.03, 1.70, .06], [-.05, .42, -.90], -.06, -.22), K(.38, [-.02, 1.58, .38], [0, .72, .69], 0, .06), K(.47, [0, 1.16, .52], [.02, -.20, .98], .02, .34), K(.58, [.01, .92, .44], [.03, -.52, .85], .03, .44)] },
];

class Cloth {
  constructor(w, h, W, L, tex, anchor, taper = 1, opts = {}) {
    this.w = w; this.h = h; this.anchor = anchor; this.p = []; this.o = []; this.c = []; const g = this.geo = new THREE.PlaneGeometry(1, 1, w - 1, h - 1); this.opts = opts;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { this.p.push(V()); this.o.push(V()); }
    const id = (i, j) => j * w + i, dx = j => W * lerp(1, taper, j / (h - 1)) / (w - 1), dy = L / (h - 1);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (i) this.c.push([id(i - 1, j), id(i, j), dx(j)]); if (j) this.c.push([id(i, j - 1), id(i, j), dy]); if (i && j) { const d = Math.hypot(dx(j), dy); this.c.push([id(i - 1, j - 1), id(i, j), d], [id(i, j - 1), id(i - 1, j), d]); } if (j > 1) this.c.push([id(i, j - 2), id(i, j), dy * 2 * .97, .35]); }
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide, roughness: .95, envMapIntensity: .7 }); this.mesh = new THREE.Mesh(g, m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.fresh = true;
  }
  shift(d) { for (const a of this.p) a.add(d); for (const a of this.o) a.add(d); }
  step(dt, mat, caps, wind, ground, keep) {
    const O = V().setFromMatrixPosition(mat), F = V(0, 0, 1).transformDirection(mat).multiplyScalar(keep); F.y = 0; F.normalize(); // the cloth stays on its own side of the body
    const { p, o, w, h } = this, t = V(), d = V(); for (let i = 0; i < w; i++) { this.anchor(i / (w - 1), t); t.applyMatrix4(mat); if (this.loose) continue; if (this.fresh) for (let j = 0; j < h; j++) { p[j * w + i].copy(t); p[j * w + i].y -= j * .08; o[j * w + i].copy(p[j * w + i]); } p[i].copy(t); }
    this.fresh = false; const T = shared.uTime.value, held = this.loose ? 0 : w; // a loose cloth has torn off and blows away
    for (let k = held; k < p.length; k++) { const a = p[k], b = o[k]; t.copy(a); const damp = .972, gust = .6 + .8 * Math.sin(T * 1.7 + a.y * 3 + k * .13) * Math.sin(T * .9 + a.x); a.x += clamp((a.x - b.x) * damp, -.075, .075) + wind.x * gust * dt * dt; a.y += clamp((a.y - b.y) * damp, -.12, .12) + (-13 + wind.y * gust) * dt * dt; a.z += clamp((a.z - b.z) * damp, -.075, .075) + wind.z * gust * dt * dt; b.copy(t); }
    for (let it = 0; it < 6; it++) {
      for (const c of this.c) { const a = p[c[0]], b = p[c[1]]; d.subVectors(b, a); const L = d.length() || 1e-5, wa = c[0] < held ? 0 : 1, wb = c[1] < held ? 0 : 1; if (!(wa + wb)) continue; d.multiplyScalar((L - c[2]) / L * (c[3] || 1) / (wa + wb)); if (wa) a.add(d); if (wb) b.sub(d); }
      if (it % 2 && this.loose) { for (const a of p) if (a.y < ground + .05) { a.y = ground + .05; } } else if (it % 2) for (let k = w; k < p.length; k++) { const a = p[k], s = (a.x - O.x) * F.x + (a.z - O.z) * F.z; if (s < .10) a.addScaledVector(F, (.10 - s) * .6); for (const c of caps) { d.subVectors(a, c.a); const u = clamp(d.dot(c.ab) / c.l2, 0, 1); t.copy(c.a).addScaledVector(c.ab, u); d.subVectors(a, t); const L = d.length(); if (L < c.r) a.copy(t).addScaledVector(d, c.r / (L || 1e-5)); } if (a.y < ground + .03) a.y = ground + .03; }
    }
  }
  sync() { const a = this.geo.attributes.position; for (let i = 0; i < this.p.length; i++) a.setXYZ(i, this.p[i].x, this.p[i].y, this.p[i].z); a.needsUpdate = true; this.geo.computeVertexNormals(); }
}
function woolTexture(seed, base, emblem) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768; const g = c.getContext('2d'); let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = base; g.fillRect(0, 0, 512, 768);
  for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = v < .5 ? `rgba(0,0,0,${.05 + r() * .12})` : `rgba(150,130,115,${.02 + r() * .05})`; if (r() < .5) g.fillRect(r() * 512, r() * 768, 1.4, 6 + r() * 26); else g.fillRect(r() * 512, r() * 768, 6 + r() * 26, 1.4); }
  for (let i = 0; i < 26; i++) { const x = r() * 512, y = 330 + r() * 438, R = 20 + r() * 80, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(96,78,54,${.12 + r() * .22})`); q.addColorStop(1, 'rgba(96,78,54,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); }
  if (emblem) { // a faded dragon wing and eye, the sword's own sign
    g.save(); g.translate(256, 300); g.globalAlpha = .34; g.strokeStyle = g.fillStyle = '#b9a27a'; g.lineWidth = 7; for (const m of [1, -1]) { g.save(); g.scale(m, 1); g.beginPath(); g.moveTo(14, 40); g.quadraticCurveTo(40, -60, 128, -110); g.quadraticCurveTo(118, -70, 134, -46); g.quadraticCurveTo(104, -44, 108, -8); g.quadraticCurveTo(76, -14, 74, 22); g.quadraticCurveTo(44, 14, 14, 40); g.stroke(); for (const [x, y] of [[134, -46], [108, -8], [74, 22]]) { g.beginPath(); g.moveTo(26, 14); g.quadraticCurveTo(x * .6, y - 34, x, y); g.stroke(); } g.restore(); } g.beginPath(); g.ellipse(0, 66, 34, 20, 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(0, 66, 6, 18, 0, 0, 7); g.fill(); g.restore();
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 2500; i++) { g.fillStyle = 'rgba(20,14,14,.35)'; g.fillRect(100 + r() * 312, 170 + r() * 240, 2, 3 + r() * 9); } g.globalCompositeOperation = 'source-over';
  }
  g.globalCompositeOperation = 'destination-out'; // torn hem, slits and moth holes
  g.beginPath(); g.moveTo(-5, 790); let x = -5; while (x < 520) { const dp = 24 + r() * 120 * (r() < .3 ? 1.7 : .7); g.lineTo(x, 768 - dp * .25); x += 7 + r() * 14; g.lineTo(x, 768 - dp); x += 7 + r() * 16; } g.lineTo(520, 790); g.fill();
  for (const e of [0, 512]) { g.beginPath(); g.moveTo(e, 0); for (let y = 60; y < 768; y += 16) g.lineTo(e + (e ? -1 : 1) * r() * (4 + y / 60), y); g.lineTo(e, 768); g.fill(); }
  for (let i = 0; i < 13; i++) { g.beginPath(); g.ellipse(40 + r() * 432, 400 + r() * 320, 2 + r() * 7, 5 + r() * 26, (r() - .5) * .5, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// How a plate cracks: the edges of 3D cells, bent by noise, opening in more and more places as `uCrack` goes from 0 to 1.
export const burn = { value: 0 }; // the same for the cape
export const lava = { value: 0 }; // how far the fire has got into his armor, 0 to 1: grows with every level the smith adds
export const CELLS = `vec3 ck3(vec3 p){ return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453); }\n`;
export const LAVA = `uniform float uLava; float lavaAt(vec3 q,float k){ if(k<.01) return 0.; float on=smoothstep(.66-k*.30,.78-k*.32,tri(q*1.6+.23).g); if(on<.01) return 0.; vec3 p=q*17.+(tri(q*4.1)-.5)*1.5, c=floor(p), f=fract(p); float a=9., b=9.; for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g=vec3(float(i),float(j),float(k)), r=g+ck3(c+g)-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else if(d<b) b=d; } float e=sqrt(b)-sqrt(a), w=(.015+.055*tri(q*2.7).b)*(.5+k*.6), z=fwidth(e); return (1.-smoothstep(w-z,w+.03+z,e))*on*(.35+.65*on); }\n`;
const CRACKS = `uniform float uCrack; float gCrack=0., gLip=0.;
${CELLS}void crackAt(vec3 q){ if(uCrack<.004) return; float reach=smoothstep(.60-uCrack*.22,.72-uCrack*.24,texture2D(uNoise,q.xy*1.15+q.z*.8+.31).g); if(reach<.01) return;
 vec3 p=q*7.2+(tri(q*2.3)-.5)*1.3+(tri(q*7.)-.5)*.22, c=floor(p), f=fract(p), r0=vec3(0.); float d1=9., e=9.; for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g=vec3(float(i),float(j),float(k)), r=g+ck3(c+g)-f; float d=dot(r,r); if(d<d1){ d1=d; r0=r; } }
 for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g=vec3(float(i),float(j),float(k)), r=g+ck3(c+g)-f, d=r-r0; if(dot(d,d)>1e-4) e=min(e,dot(.5*(r0+r),normalize(d))); }
 float w=(.010+.050*uCrack*smoothstep(.30,.65,texture2D(uNoise,q.zy*2.3+.6).g))*reach, aa=fwidth(e)+.004; gCrack=(1.-smoothstep(w-aa,w+aa,e))*smoothstep(0.,.25,reach); gLip=(1.-smoothstep(w,w+.022,e))*reach*(1.-gCrack); }
`;
// What is left of his armour once Wealdgrim has worn it: how far inside a piece that holds a point is, in metres. Below zero it has broken off.
const bite = (x, y, z, X, Y, Z, r) => Math.hypot(x - X, y - Y, z - Z) - r;
const LEFT = {
  head: { steel: (x, y, z) => Math.min(y - .120, bite(x, y, z, .055, .215, .085, .034)), trim: (x, y) => y - .137, hair: () => 1 },
  chest: { steel: (x, y, z) => Math.min(y - .095 + Math.abs(x) * .10, bite(x, y, z, -.075, .165, .13, .036), bite(x, y, z, .15, .10, .08, .045)), trim: (x, y) => y - .2, leather: () => 1 },
  pauld: { steel: (x, y) => y + .024, trim: (x, y) => y + .040 }, foreL: { steel: (x, y) => -.062 - y }, hips: { leather: () => 1, trim: () => 1, mail: () => 1 },
  shin: { steel: (x, y, z) => Math.min(1, bite(x, y, z, .05, -.33, .05, .045)), trim: () => 1 },
};
function wearDown(o, node) { // marks what is left, and keeps a second list of triangles without the parts that are gone
  const g = o.geometry, P = g.attributes.position, f = (LEFT[node] || LEFT[node.replace(/[LR]$/, '')] || {})[o.material.name] || (() => -1), side = node.endsWith('R') ? -1 : 1, a = new Float32Array(P.count); for (let i = 0; i < a.length; i++) a[i] = clamp(f(P.getX(i) * side, P.getY(i), P.getZ(i)), -1, 1);
  const all = g.index, I = []; for (let i = 0; i < all.count; i += 3) { const t = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (Math.max(...t.map(v => a[v])) > -.012) I.push(...t); } g.setAttribute('aLeft', new THREE.BufferAttribute(a, 1)); return [g, all, new THREE.BufferAttribute(new all.array.constructor(I), 1)];
}
export function armour(name, crack = { value: 0 }, unit = 1, broken = null) { // unit: metres in one step of the mesh's own numbers
  const D = { steel: [0x37342f, 1, .44], trim: [0x8a6a3c, 1, .42], mail: [0x33312e, .9, .5], leather: [0x2b1d14, 0, .72], hair: [0xa9a49b, 0, .62], void: [0x020203, 0, 1], skin: [0x8a6552, 0, .6], cloth: [0x4c3d2d, 0, .96], boot: [0x20150e, 0, .8] }[name] || [0x444444, 1, .5];
  const m = new THREE.MeshStandardMaterial({ name, color: D[0], metalness: D[1], roughness: D[2], vertexColors: true, side: name === 'steel' ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: name === 'void' ? 0 : name === 'hair' ? .6 : .85 });
  const metal = name === 'steel' || name === 'trim', solid = metal || name === 'leather';
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = shared.uNoise; s.uniforms.uCrack = crack; s.uniforms.uLava = unit === 1 ? lava : { value: 0 }; if (broken) s.uniforms.uBroken = broken; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO, vON;${broken ? ' attribute float aLeft; varying float vLeft;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO=position*${unit.toFixed(3)}; vON=normal;${broken ? ' vLeft=aLeft;' : ''}${name === 'mail' && unit !== 1 ? ` transformed+=normal*${(.022 / unit).toFixed(5)};` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO, vON; uniform sampler2D uNoise; float gRough=0.; float gMetal=1.;
vec3 tri(vec3 p){ vec3 w=pow(abs(normalize(vON)),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uNoise,p.zy).rgb*w.x+texture2D(uNoise,p.xz).rgb*w.y+texture2D(uNoise,p.xy).rgb*w.z; }
${solid ? CRACKS : ''}${metal ? LAVA : ''}${broken ? 'uniform float uBroken; varying float vLeft;' : ''}`)
      .replace('#include <color_fragment>', `${broken ? 'float torn=0.; if(uBroken>.5){ float l=vLeft+(tri(vO*5.3+.41).g-.5)*.045+(tri(vO*17.).b-.5)*.012; if(l<0.) discard; torn=1.-smoothstep(.002,.007,l); }' : ''}float wear=vColor.r*${unit === 1 ? '1.' : '.72'}, ao=vColor.g; vec3 n1=tri(vO*1.7+.13), n2=tri(vO*6.1); vec3 st=tri(vO*vec3(9.,1.3,9.)+.7);
${metal ? `float edge=smoothstep(.30,.75,wear+(n2.b-.5)*.5); float rust=smoothstep(.56,.70,n1.g*.6+n2.g*.4+(1.-ao)*.25); float soot=smoothstep(.40,.66,n1.r);
 float scr=smoothstep(.66,.74,st.b)*.5+smoothstep(.69,.72,n2.b)*.35;
 diffuseColor.rgb*=mix(.62,1.15,soot); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${name === 'steel' ? '.46,.43,.39' : '.78,.58,.32'}),clamp(edge*.85+scr*.12,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.062,.030)*(.6+n2.b),rust*.72*(1.-edge)); gMetal=1.-rust*.65; gRough=(n2.g-.5)*.34+rust*.35-edge*.08+(1.-soot)*.10;`
        : name === 'mail' ? `${unit === 1 ? '' : 'if(vColor.b>.5&&n1.g*.55+n2.g*.45<smoothstep(.45,1.05,vColor.b)*.86) discard; '}vec3 an=abs(normalize(vON)); vec2 mu=(an.z>an.x?vO.xy:vO.zy)*105.; if(an.y>.8) mu=vO.xz*105.; mu.x+=.5*step(1.,mod(mu.y,2.)); vec2 mf=fract(mu)-.5; float rr=length(mf*vec2(1.,1.15)); float ringv=smoothstep(.12,.30,rr)*(1.-smoothstep(.42,.56,rr)); float aa=clamp(1.6-fwidth(mu.y)*1.6,0.,1.); diffuseColor.rgb*=mix(.75,ringv*1.9+.06,aa)*(.7+n1.g*.6); gRough=(n2.g-.5)*.2;`
          : name === 'hair' ? 'diffuseColor.rgb*=.55+.75*st.b; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.18,.16),smoothstep(.52,.7,n1.g)*.55);' : 'diffuseColor.rgb*=.55+n2.b*.9; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.13,.085),wear*.6);'}
${name === 'cloth' ? 'vec3 cn=abs(normalize(vON)); float seam=abs(fract((cn.z>cn.x?vO.x:vO.z)*30.)-.5)*2.; float hose=smoothstep(.4,.6,vColor.b); diffuseColor.rgb*=mix(mix(1.,.6,smoothstep(.6,1.,seam)),.42,hose)*(.45+n1.g*.95);' : ''}diffuseColor.rgb*=mix(.35,1.,ao);${broken && metal ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.39,.35),torn*.8);' : ''}${solid ? ` crackAt(vO); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${name === 'leather' ? '.10,.065,.04' : '.50,.46,.41'}),gLip*.62); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.0035,.003),gCrack); gRough+=gCrack*.6; gMetal*=1.-gCrack;` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+gRough,.18,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*gMetal;')
      .replace('#include <normal_fragment_maps>', metal ? `{ vec3 e=vec3(.02,0.,0.); float h0=tri(vO*2.6).g; vec3 gd=vec3(tri((vO+e.xyy)*2.6).g-h0,tri((vO+e.yxy)*2.6).g-h0,tri((vO+e.yyx)*2.6).g-h0); normal=normalize(normal-mat3(viewMatrix)*gd*.55); if(gLip>.001) normal=normalize(normal+cross(normal,normalize(vec3(dFdx(gLip),dFdy(gLip),.02)))*gLip*.35); }` : '')
      .replace('#include <emissivemap_fragment>', metal ? '{ float vein=lavaAt(vO,uLava)*(1.-gCrack); diffuseColor.rgb*=1.-vein*.8; totalEmissiveRadiance+=mix(vec3(1.3,.13,.008),vec3(3.8,1.0,.09),vein)*vein*(.45+.55*uLava); }' : '')
      .replace('#include <opaque_fragment>', solid ? 'outgoingLight*=mix(.6,1.,vColor.g)*(1.-gCrack*.9);\n#include <opaque_fragment>' : 'outgoingLight*=mix(.6,1.,vColor.g);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'arm' + name + unit + !!broken; return m;
}

export class Knight {
  constructor(scene, gltf, sword, old) {
    this.root = new THREE.Group(); scene.add(this.root); this.n = {}; this.crack = { value: 0 }; this.worn = { value: 0 }; this.lists = []; this.armed = true; this.bulk = 0; // how much thicker the best armor is, so that the cape lies on it
    const mats = {};
    gltf.scene.traverse(o => { if (o.isMesh) { const k = o.material.name; o.material = mats[k] ??= armour(k, this.crack, 1, this.worn); this.lists.push(wearDown(o, (/^m_/.test(o.name) && !/_\d+$/.test(o.name) ? o : o.parent).name.replace('m_', ''))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } if (o.name) this.n[o.name] = o; });
    this.root.add(gltf.scene); this.bind = {}; for (const k in this.n) this.bind[k] = this.n[k].position.clone();
    this.under(scene, old.scene);
    this.sword = new THREE.Group(); const sm = sword.scene; sm.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material.envMapIntensity = 1.5; } }); sm.position.y = .055; this.sword.add(sm); scene.add(this.sword);
    const n = this.n;
    this.cape = new Cloth(11, 14, .50, 1.22, woolTexture(11, '#1c0f11', true), (u, t) => { const a = lerp(-1, 1, u); t.set(-a * .21, 1.505 - 1.26 - Math.abs(a) * .012, -.135 + a * a * .075); }, 1.75);
    this.front = new Cloth(6, 8, .20, .60, woolTexture(23, '#190e10', false), (u, t) => t.set(lerp(-.10, .10, u), .045, .158), 1.25);
    this.back = new Cloth(7, 8, .26, .62, woolTexture(37, '#190e10', false), (u, t) => t.set(lerp(.13, -.13, u), .045, -.150), 1.3);
    { const m = this.cape.mesh.material; m.onBeforeCompile = s => { s.uniforms.uLava = burn; s.uniforms.uTime = shared.uTime; s.uniforms.uNoise = shared.uNoise; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLava,uTime; uniform sampler2D uNoise;').replace('#include <emissivemap_fragment>', 'if(uLava>.01){ float n=texture2D(uNoise,vMapUv*vec2(2.9,3.4)-vec2(0.,uTime*.09)).g, low=smoothstep(.06+uLava*.60,.0,vMapUv.y), a=min(texture2D(map,vMapUv-vec2(0.,.035)).a,min(texture2D(map,vMapUv-vec2(.02,.012)).a,texture2D(map,vMapUv+vec2(.02,-.012)).a)), rim=(1.-smoothstep(.2,.9,a))*smoothstep(.10+uLava*.85,uLava*.5,vMapUv.y); float h=clamp(rim*(.7+uLava*.6)*smoothstep(.25,.75,n)+smoothstep(.60-low*.12*uLava,.78-low*.08*uLava,n)*low*(.35+.5*uLava),0.,1.); diffuseColor.rgb*=1.-h*.7; totalEmissiveRadiance+=mix(vec3(1.4,.14,.008),vec3(3.4,.85,.08),h*h)*h; }'); }; m.customProgramCacheKey = () => 'cape'; } // its hem burns once his armor is the best
    scene.add(this.cape.mesh, this.front.mesh, this.back.mesh);
    this.pos = V(0, 0, 0); this.vel = V(0, 0, 0); this.yaw = 0; this.phase = 0; this.move = 0; this.speed = 0; this.jog = 0; this.fight = 0; this.cur = K(0, [-.33, .9, .14], [-.12, -.42, .9], 0, 0, 0); this.edge = V(1, 0, 0); this.prevD = V(0, 1, 0);
    this.attack = null; this.combo = 0; this.dodge = 0; this.hurt = 0; this.dead = 0; this.combat = 0; this.planted = 0; this.lean = V(0, 0, 0); this.time = 0; this.acc = 0; this.base = V(); this.tip = V(); this.grip = V();
    this.feet = { L: { y: 0 }, R: { y: 0 } }; this.pelvisY = 0;
  }
  under(scene, old) { // the old man himself, seen once the armour is broken; every part follows the same joints
    const { bones, at } = old.children[0].userData, inv = at.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])), sk = new THREE.Skeleton(bones.map(b => this.n[b]), inv), M = { flesh: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66, envMapIntensity: .6 }), eye: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .18, envMapIntensity: .7 }), cloth: armour('cloth'), boot: armour('boot') };
    this.man = new THREE.Group(); this.man.visible = false; scene.add(this.man); const L = []; old.traverse(o => { if (o.isMesh) L.push(o); }); for (const o of L) { const m = new THREE.SkinnedMesh(o.geometry, M[o.material.name]); m.bindMode = 'detached'; m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.man.add(m); }
  }
  get broken() { return this.worn.value > 0; }
  set broken(v) { if (v === this.broken) return; this.worn.value = v ? 1 : 0; for (const [g, all, some] of this.lists) g.setIndex(v ? some : all); this.man.visible = v; }
  startAttack() {
    if (!this.armed || this.dead || this.dodge > 0) return false; if (this.attack) { if (this.attack.t > this.attack.def.dur * .45) this.queue = true; return false; }
    if (this.time - (this.lastAttack ?? -9) > 1.1) this.combo = 0; this.attack = { def: ATTACKS[this.combo % 3], t: 0, from: { P: this.cur.P.clone(), D: this.cur.D.clone(), tw: this.cur.tw, pt: this.cur.pt, two: this.cur.two }, hit: new Set() }; this.combo++; this.planted = 0; return true;
  }
  get striking() { const a = this.attack; return !!a && a.t > a.def.from && a.t < a.def.to; }
  target() { // which sword pose does the knight want now?
    const a = this.attack; if (a) {
      const ks = a.def.keys, end = ks[ks.length - 1]; let i = 0; while (i < ks.length && ks[i].t < a.t) i++;
      if (i === ks.length) { const g = POSE.guard, u = ease(clamp((a.t - end.t - .04) / (a.def.dur - end.t - .04), 0, 1)); return this.mix(end, g, u); }
      const k0 = i ? ks[i - 1] : { ...a.from, t: 0 }, k1 = ks[i]; let u = (a.t - k0.t) / (k1.t - k0.t); u = i === 0 ? ease(u) : i === ks.length - 1 ? 1 - (1 - u) * (1 - u) : u; return this.mix(k0, k1, u);
    }
    let r = this.mix(POSE.rest, POSE.run, this.jog); if (!this.armed) return r; r = this.mix(r, POSE.guard, this.combat * (1 - .8 * clamp(this.move - 1, 0, 1))); return this.mix(r, POSE.planted, ease(this.planted));
  }
  mix(a, b, u) { const D = a.D.clone(); const q = Q().setFromUnitVectors(a.D, b.D); D.applyQuaternion(Q().slerp(q, u)); return { P: a.P.clone().lerp(b.P, u), D, tw: lerp(a.tw, b.tw, u), pt: lerp(a.pt, b.pt, u), two: lerp(a.two, b.two, u) }; }
  // Rotate upper/lower so that the end joint reaches `target`, bending toward `pole`.
  ik(up, low, end, target, pole, hinge) {
    const n = this.n, A = n[up].getWorldPosition(V()), l1 = this.bind[low].length(), l2 = this.bind[end].length(), d = V().subVectors(target, A); let L = d.length(); const max = (l1 + l2) * .998; d.divideScalar(L); L = Math.min(L, max);
    const cosA = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA), pd = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const knee = A.clone().addScaledVector(d, cosA * l1).addScaledVector(pd, sinA * l1), foot = A.clone().addScaledVector(d, L), m = new THREE.Matrix4(), m2 = new THREE.Matrix4();
    const set = (name, dir, bindDir, pl) => { const bz = hinge.clone().addScaledVector(bindDir, -hinge.dot(bindDir)).normalize(), bx = V().crossVectors(bindDir, bz); m.makeBasis(bx, bindDir, bz); const wz = pl.clone().addScaledVector(dir, -pl.dot(dir)).normalize(), wx = V().crossVectors(dir, wz); m2.makeBasis(wx, dir, wz).multiply(m.transpose()); const w = Q().setFromRotationMatrix(m2); n[name].quaternion.copy(n[name].parent.getWorldQuaternion(Q()).invert().multiply(w)); n[name].updateMatrixWorld(true); return w; };
    set(up, knee.clone().sub(A).normalize(), this.bind[low].clone().normalize(), pd); set(low, foot.clone().sub(knee).normalize(), this.bind[end].clone().normalize(), pd);
  }
  worldRot(name, q) { const o = this.n[name]; o.quaternion.copy(o.parent.getWorldQuaternion(Q()).invert().multiply(q)); o.updateMatrixWorld(true); }
  update(dt) {
    const n = this.n; this.time += dt; const T = this.time, sp = Math.hypot(this.vel.x, this.vel.z), kf = 1 - Math.exp(-dt * 9), ks = 1 - Math.exp(-dt * 5);
    this.move = lerp(this.move, sp < .15 ? 0 : sp < 2.6 ? sp / 2.2 : 1 + clamp((sp - 2.6) / 3, 0, 1), kf); const run = clamp(this.move - 1, 0, 1), walk = clamp(this.move, 0, 1);
    // which gait: a walk, a jog or a full run. Blows, and steps that do not go the way he faces, keep the feet low.
    this.speed = lerp(this.speed, sp, kf); this.fight = lerp(this.fight, this.attack ? 1 : 0, kf); const ahead = sp > .15 ? (this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw)) / sp : 1; this.jog = lerp(this.jog, ease(clamp((this.speed - 1.9) / 1.0, 0, 1)) * (1 - .45 * this.fight) * clamp(ahead * 1.6, 0, 1), kf);
    const J = this.jog, fast = ease(clamp((this.speed - 3) / 3, 0, 1)), G = blendGait(blendGait(GAIT.walk, GAIT.jog, J), GAIT.run, fast * J); G.stride *= clamp(sp / lerp(1.9, lerp(3.1, 6.1, fast), J), .75, 1.5);
    if (this.attack) { this.attack.t += dt; if (this.attack.t >= this.attack.def.dur) { this.attack = null; this.lastAttack = T; if (this.queue) { this.queue = false; this.startAttack(); } } }
    const want = this.target(), c = this.cur; if (this.attack) { c.P.copy(want.P); c.D.copy(want.D); c.tw = want.tw; c.pt = want.pt; c.two = want.two; } else { const k = 1 - Math.exp(-dt * 11), m = this.mix(c, want, k); c.P.copy(m.P); c.D.copy(m.D).normalize(); c.tw = m.tw; c.pt = m.pt; c.two = m.two; }
    // ---- body
    const R = this.ride, ru = R ? ease(clamp(R.u, 0, 1)) : 0, wasAt = this.root.position.clone(); this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); const lv = this.vel.clone().applyAxisAngle(Y, -this.yaw); this.lean.x = lerp(this.lean.x, clamp(lv.z * .035, -.12, .22), ks); this.lean.z = lerp(this.lean.z, clamp(-lv.x * .03, -.12, .12), ks);
    if (sp > .15) this.phase = (this.phase + dt * sp / G.stride) % 1;
    const ph = this.phase * Math.PI * 2, swing = Math.cos(ph + .25) * walk /* 1: left foot ahead */, load = Math.cos(ph - G.duty * Math.PI) * walk /* 1: weight on the left foot */, bob = Math.cos((this.phase - G.duty / 2) * Math.PI * 4) * G.bob * walk, breath = Math.sin(T * 1.5) * .006, die = ease(clamp(this.dead / 1.3, 0, 1)), dg = this.dodge > 0 ? Math.sin(clamp(this.dodge / .5, 0, 1) * Math.PI) : 0, hit = this.hurt > 0 ? Math.sin(this.hurt / .35 * Math.PI) : 0;
    const crouch = R ? 0 : .025 + J * .035 + this.combat * .05 + this.fight * .07 + dg * .20 + die * .47;
    n.hips.position.set(load * .018, .98 - crouch + bob, this.fight * .04 - die * .06);
    const e = (o, x, y, z) => o.rotation.set(x, y, z, 'YXZ'), twist = swing * lerp(.07, lerp(.13, .20, fast), J);
    e(n.hips, this.lean.x * .35 + J * .03 + dg * .16, -twist * .7 + c.tw * .28, this.lean.z + load * lerp(.03, .055, J));
    e(n.spine, c.pt * .45 + this.lean.x * .2 + .035 + breath + dg * .20 + die * .22 - hit * .16, twist * .8 + c.tw * .30, Math.sin(T * .7) * .008 - load * lerp(.02, .035, J));
    e(n.chest, c.pt * .55 + .03 + breath * 2 + dg * .15 + die * .26 - hit * .14, twist * (1.1 - .5 * c.two) + c.tw * .42, -this.lean.z * .4 - load * .02 * J);
    e(n.neck, -c.pt * .4 - this.lean.x * .25 + .05, -twist * .7 - c.tw * .45 + (this.look || 0) * .4, 0); e(n.head, -c.pt * .35 - this.lean.x * .3 + bob * .8 * J + die * .55 + this.planted * .12 + hit * .2, -twist * .5 - c.tw * .45 + (this.look || 0) * .5 + Math.sin(T * .37) * .05 * (1 - this.combat), 0);
    if (R) { // in the saddle: hips on the seat, trunk swaying against his mount
      this.root.quaternion.copy(R.q0).slerp(R.q, ru); this.root.position.copy(R.p0).lerp(V(0, -.98, 0).applyQuaternion(R.q).add(R.seat), ru); this.root.position.y += Math.sin(ru * Math.PI) * .75; n.hips.position.set(0, .98, 0); const g = R.lean; e(n.hips, 0, 0, 0); e(n.spine, .06 + g.x * .5 + breath, 0, g.z * .5); e(n.chest, .05 + g.x * .5 + breath * 2, (this.look || 0) * .12, g.z * .4); e(n.neck, -.04 - g.x * .6, (this.look || 0) * .4, -g.z * .4); e(n.head, -.04 - g.x * .4, (this.look || 0) * .5, -g.z * .4);
    }
    this.root.updateMatrixWorld(true);
    // ---- legs: feet follow a stance/swing cycle and stand on the real ground
    const fwd = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), dir = sp > .15 ? V(this.vel.x / sp, 0, this.vel.z / sp) : fwd, nr = V(); this.footfall = null;
    if (R) for (const [k, s] of [['L', 1], ['R', -1]]) { const foot = R['foot' + k], q = this.root.quaternion, g = R['f0' + k].clone().lerp(foot, ru); g.y += Math.sin(ru * Math.PI) * (s < 0 ? .95 : .35); this.ik('thigh' + k, 'shin' + k, 'foot' + k, g, V(s * .62, .30, .75).applyQuaternion(q), Z); this.worldRot('foot' + k, q.clone().multiply(Q().setFromEuler(new THREE.Euler(.06, s * .30, 0)))); }
    else for (const [k, s, off] of [['L', 1, 0], ['R', -1, .5]]) {
      const u = (this.phase + off) % 1, step = clamp(this.speed / 1.4, 0, 1) * walk, [reach, high, roll] = footAt(G, u), off2 = reach, lift = u < G.duty ? 0 : Math.max(0, high) * walk, pitch = roll * step;
      const F = this.feet[k], down = u < G.duty; if (down && !F.down && sp > .4) this.footfall = k; F.down = down;
      const stance = this.combat * (1 - walk) + this.fight * .8, side = lerp(.105, .075, J) + stance * .05 + this.planted * .055, front = stance * (s > 0 ? .20 : -.20) + die * (s > 0 ? .20 : -.30);
      const g = V(s * side, 0, front).applyAxisAngle(Y, this.yaw).add(this.pos).addScaledVector(dir, off2 * step); const gy = heightAt(g.x, g.z); g.y = gy + .092 + high * step + (die && s < 0 ? die * .02 : 0);
      const pole = fwd.clone().addScaledVector(V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), s * (.14 + this.planted * .1)); this.ik('thigh' + k, 'shin' + k, 'foot' + k, g, pole, Z);
      normalAt(g.x, g.z, nr); const up = Y.clone().lerp(nr, .8 * clamp(1 - lift * 3, 0, 1)).normalize(), toe = V(Math.sin(this.yaw + s * (.10 + stance * .22 + this.planted * .14)), 0, Math.cos(this.yaw + s * (.10 + stance * .22 + this.planted * .14))), zx = V().crossVectors(up, toe).normalize(), zz = V().crossVectors(zx, up); this.worldRot('foot' + k, Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(zx, up, zz)).multiply(Q().setFromAxisAngle(X, pitch + (s < 0 ? die * 1.1 : 0))));
    }
    // ---- sword and arms
    const body = R ? this.root.quaternion.clone() : Q().setFromAxisAngle(Y, this.yaw - swing * .04), wob = V(Math.sin(T * 1.3) * .006, breath * 1.5 + bob * .8 + swing * .05 * J * (1 - c.two), swing * lerp(.07, lerp(.13, .19, fast), J) * (1 - c.two)); const P = c.P.clone().add(wob); P.y -= crouch * (this.planted > .5 ? .2 : .8); P.z += (this.lean.x * .3 + J * .02) * (1 - c.two); if (R) P.lerp(V(-.40, 1.10, .16), ru); P.applyQuaternion(body).add(this.root.position);
    const D = c.D.clone(); D.y += (swing * .10 - bob * 1.5) * J * (1 - c.two); D.x += swing * .05 * J * (1 - c.two); D.normalize(); if (R) D.lerp(V(-.34, .26, -.90), ru).normalize(); if (die) D.lerp(V(-.1, -.96, .25), die).normalize(); D.applyQuaternion(body);
    const mv = D.clone().sub(this.prevD); this.prevD.copy(D); mv.addScaledVector(D, -mv.dot(D)); const defE = V(1, 0, 0).applyQuaternion(body); defE.addScaledVector(D, -defE.dot(D)); if (defE.lengthSq() < .02) defE.copy(fwd); defE.normalize();
    if (this.attack && mv.length() > .02) { mv.normalize(); if (mv.dot(this.edge) < 0) mv.negate(); this.edge.lerp(mv, .5).normalize(); } else { if (defE.dot(this.edge) < 0) defE.negate(); this.edge.lerp(defE, kf).normalize(); } this.edge.addScaledVector(D, -this.edge.dot(D)).normalize();
    const hand = (k, p, bd) => { const S = n['arm' + k].getWorldPosition(V()), f = p.clone().sub(S); f.addScaledVector(bd, -f.dot(bd)).normalize(); const w = p.clone().addScaledVector(f, -.088), y = f.clone().negate(), x = V().crossVectors(y, bd).normalize(); const pole = V((k === 'L' ? 1 : -1) * lerp(.55, .32, J * (1 - c.two)), -.75, lerp(-.45, -.85, J * (1 - c.two))).applyQuaternion(body); this.ik('arm' + k, 'fore' + k, 'hand' + k, w, pole, V(0, 0, -1)); this.worldRot('hand' + k, Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, bd))); };
    const pump = lerp(1, 1.25, fast), up = this.combat * (1 - J) * (this.armed ? 0 : 1), free = (s, back) => [V(s * (.33 - J * (.035 - back * .05) - up * .10), .90 + J * (.20 - back * .13 * pump) - crouch * .8 + bob * .8 + up * .30, .06 - back * lerp(.15, .25 * pump, J) + J * .13 + up * .26).applyQuaternion(body).add(this.root.position), V(s * -.1, lerp(-.15, .85, Math.max(J, up)), lerp(.95, .50, J)).normalize().applyQuaternion(body)]; // an empty hand
    if (!this.armed) { const [p, d] = free(-1, -swing); if (R) { p.lerp(V(-.07, 0, 0).applyQuaternion(R.q).add(R.horn), ru); d.lerp(V(.9, .1, .3).applyQuaternion(body), ru).normalize(); } P.copy(p); D.copy(d); }
    hand('R', P, D); const gp = V(0, -.088, 0).applyMatrix4(n.handR.matrixWorld);
    if (this.armed) { this.grip.copy(gp); const sq = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.edge, D, V().crossVectors(this.edge, D))); this.sword.position.copy(gp); this.sword.quaternion.copy(sq); if (this.fetch) { const f = this.fetch, u = ease(Math.min(1, (f.t += dt) / .34)); this.sword.position.lerpVectors(f.p, gp, u); this.sword.position.y += Math.sin(u * Math.PI) * .25; this.sword.quaternion.slerpQuaternions(f.q, sq, u); if (u >= 1) this.fetch = null; } this.sword.updateMatrixWorld(true); }
    const [open, fd] = free(1, swing), on = gp.clone().addScaledVector(D, -.094), tw = this.armed ? ease(clamp(c.two, 0, 1)) * (1 - ru) : 0; if (R) { open.lerp(R.horn, ru); fd.lerp(V(-.9, .1, .3).applyQuaternion(body), ru).normalize(); } hand('L', open.lerp(on, tw), fd.lerp(D, tw).normalize());
    for (const k of ['L', 'R']) { const q = n['arm' + k].quaternion, id = Q(); n['pauld' + k].quaternion.copy(id.slerp(q, .42)); n['pauld' + k].updateMatrixWorld(true); }
    if (this.armed) { this.base.copy(gp).addScaledVector(D, .12); this.tip.copy(gp).addScaledVector(D, .955); this.reach = gp.clone().addScaledVector(D, 1.22); }
    this.drape(dt, wasAt);
    this.hurt = Math.max(0, this.hurt - dt); this.dodge = Math.max(0, this.dodge - dt);
  }
  drape(dt, wasAt) { // cloth, at a fixed step
    const n = this.n, R = this.ride, ru = R ? ease(clamp(R.u, 0, 1)) : 0, T = this.time;
    this.acc = Math.min(this.acc + dt, .05); const cap = (a, b, r) => { const ab = b.clone().sub(a); return { a, ab, l2: ab.lengthSq() || 1e-6, r }; }, w = k => n[k].getWorldPosition(V());
    const off = (k, x, y, z) => V(x, y, z).applyMatrix4(n[k].matrixWorld), caps = [cap(off('chest', .07, .16, -.0), off('chest', -.07, .16, 0), .165 + this.bulk), cap(off('chest', 0, .1, 0), off('hips', 0, 0, .0), .168 + this.bulk), cap(off('hips', .07, -.02, 0), off('hips', -.07, -.02, 0), .150 + this.bulk)]; for (const k of ['L', 'R']) { caps.push(cap(w('thigh' + k), w('shin' + k), .108 + this.bulk), cap(w('shin' + k), w('foot' + k), .085)); caps.push(cap(w('arm' + k), w('fore' + k), .08)); }
    const wind = V(3.4, .2, 2.0).multiplyScalar(1 + .5 * Math.sin(T * .6)).addScaledVector(this.vel.clone().clampLength(0, R ? 13 : 5), -.9), gy = R ? this.root.position.y + .55 * ru : this.pos.y; if (R) { const mv2 = this.root.position.clone().sub(wasAt); for (const c of [this.cape, this.front, this.back]) c.shift(mv2); } while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.cape.step(1 / 60, n.chest.matrixWorld, caps, wind, gy, -1); this.front.step(1 / 60, n.hips.matrixWorld, caps, wind, gy, 1); this.back.step(1 / 60, n.hips.matrixWorld, caps, wind, gy, -1); }
    this.cape.sync(); this.front.sync(); this.back.sync();
  }
  reset(x, z) { this.pos.set(x, heightAt(x, z), z); this.vel.set(0, 0, 0); this.attack = null; this.queue = false; this.dead = 0; this.hurt = 0; this.dodge = 0; this.crack.value = 0; this.broken = false; this.armed = true; this.fetch = null; for (const c of [this.cape, this.front, this.back]) { c.fresh = true; c.loose = false; c.mesh.visible = true; } }
}
