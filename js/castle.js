// The castle on its island, the bridge, the lake, and the mountain with the king's hall, in plain shapes. Sizes and places are in layout.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared, rng, heightAt, SUN } from './world.js';
import * as L from './layout.js';
const { YARD, WATER, ROCK, HALL, TUNNEL, FOOT, GATE, COURT, THRONE, FORGE, BRIDGE } = L;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const C = { stone: [.36, .34, .31], dark: [.25, .24, .23], pale: [.44, .41, .36], roof: [.15, .16, .19], wood: [.20, .125, .07], plaster: [.50, .44, .34], cloth: [.23, .025, .035], iron: [.06, .06, .065], coal: [.9, .22, .03] };

// Collects plain shapes, each in one colour, into one mesh. In local axes x is l, y is up and z is s.
class Pile {
  constructor() { this.g = []; }
  put(g, col, m) { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(g.attributes)) if (a !== 'position') g.deleteAttribute(a); g.computeVertexNormals(); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.g.push(g); }
  box(s0, s1, l0, l1, y0, y1, col) { this.put(new THREE.BoxGeometry(l1 - l0, y1 - y0, s1 - s0), col, new THREE.Matrix4().makeTranslation((l0 + l1) / 2, (y0 + y1) / 2, (s0 + s1) / 2)); }
  tube(s, l, y0, y1, r0, r1, col, n = 10) { this.put(new THREE.CylinderGeometry(r1, r0, y1 - y0, n), col, new THREE.Matrix4().makeTranslation(l, (y0 + y1) / 2, s)); }
  wall([s0, l0], [s1, l1], y0, y1, w, col, teeth) { // a straight wall between two points, with battlements
    const d = Math.hypot(s1 - s0, l1 - l0), m = new THREE.Matrix4().makeRotationY(Math.atan2(l1 - l0, s1 - s0)).setPosition(l0, 0, s0), at = (a, b, u, v, p, q) => this.put(new THREE.BoxGeometry(v - u, q - p, b - a), col, new THREE.Matrix4().makeTranslation((u + v) / 2, (p + q) / 2, (a + b) / 2).premultiply(m));
    at(-w / 2, d + w / 2, -w / 2, w / 2, y0, y1); if (teeth) { const n = Math.max(1, Math.round(d / 2.6)); for (let i = 0; i < n; i++) at((i + .2) * d / n, (i + .75) * d / n, -w / 2, -w / 2 + .5, y1, y1 + teeth); }
  }
  teeth(s0, s1, l0, l1, y, h, col) { for (const [a, b] of [[[s0, l0], [s1, l0]], [[s1, l0], [s1, l1]], [[s1, l1], [s0, l1]], [[s0, l1], [s0, l0]]]) { const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.2)); for (let i = 0; i < n; i++) { const u = (i + .1) / n, s = lerp(a[0], b[0], u), l = lerp(a[1], b[1], u); this.box(s - .45, s + .45, l - .45, l + .45, y, y + h, col); } } }
  roof(s0, s1, l0, l1, y, h, col, over = .6) { const q = new THREE.Shape([new THREE.Vector2(l0 - over, y - .3), new THREE.Vector2(l1 + over, y - .3), new THREE.Vector2((l0 + l1) / 2, y + h)]); this.put(new THREE.ExtrudeGeometry(q, { depth: s1 - s0 + over * 2, bevelEnabled: false }), col, new THREE.Matrix4().makeTranslation(0, 0, s0 - over)); }
  mesh(mat) { const m = new THREE.Mesh(mergeGeometries(this.g), mat); m.castShadow = m.receiveShadow = true; return m; }
}

function stoneMaterial() { // courses of blocks and some dirt, worked out from where a point is
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(.50, .46, .40), vertexColors: true, roughness: .92 });
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vN0=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vN0; uniform sampler2D uNoise;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 a=abs(vN0); vec2 q=a.y>.7?vO.xz:vec2(a.x>a.z?vO.z:vO.x,vO.y); float d=length(vViewPosition), grey=step(max(vColor.r,max(vColor.g,vColor.b))-min(vColor.r,min(vColor.g,vColor.b)),.09)*step(.2,vColor.r);
vec2 b=q/vec2(1.05,.52); b.x+=.5*step(1.,mod(b.y,2.)); vec2 f=abs(fract(b)-.5); float n=texture2D(uNoise,q/3.1).b, k=texture2D(uNoise,q/13.).g, e=smoothstep(.40,.49,max(f.x+.02,f.y-.02)+(n-.5)*.1)*(1.-smoothstep(30.,90.,d))*grey, t=fract(sin(dot(floor(b),vec2(12.9,78.2)))*437.5);
diffuseColor.rgb*=(.6+k*.5+n*.3)*mix(1.,(.84+t*.32),grey*(1.-smoothstep(50.,140.,d)))*(1.-e*.45); }`);
  }; m.customProgramCacheKey = () => 'blocks'; return m;
}
function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x55514c, roughness: .95, flatShading: true });
  m.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform sampler2D uNoise;').replace('#include <color_fragment>', 'float a=texture2D(uNoise,vO.xy*.06).b, b=texture2D(uNoise,vO.zy*.021+.3).g, c=texture2D(uNoise,vO.xz*.09).r; diffuseColor.rgb*=.35+a*.7+b*.6; diffuseColor.rgb*=mix(1.,.55,smoothstep(26.,44.,vO.y));'); };
  m.customProgramCacheKey = () => 'crag'; return m;
}
// Inside the mountain the sun does not count: only the fires, and a dim light painted on beforehand
function caveMaterial(side) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side, flatShading: true });
  m.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow; varying vec3 vO, vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vG=aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vG; uniform sampler2D uNoise; uniform float uTime;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 fn=abs(normalize(cross(dFdx(vO),dFdy(vO)))); vec2 q=fn.y>.6?vO.xz:fn.x>fn.z?vO.zy:vO.xy; float a=texture2D(uNoise,q*.11).b, b=texture2D(uNoise,q*.05+.3).g, c=texture2D(uNoise,q*.31).b; diffuseColor.rgb*=.10+a*.45+b*.55+c*.35;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('( NUM_DIR_LIGHTS > 0 )', '( 0 > 1 )')).replace('#include <opaque_fragment>', 'outgoingLight=reflectedLight.directDiffuse+diffuseColor.rgb*(vG*vG*.16+vG*.095)*(.94+.06*sin(uTime*7.+vO.x*.3));\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'cave'; return m;
}

export class Places {
  constructor(scene) {
    this.scene = scene; this.fires = []; this.home = true; const at = (f, y) => { const g = new THREE.Group(); g.position.set(f.x, y, f.z); g.rotation.y = f.yaw; scene.add(g); g.updateMatrixWorld(true); return g; };
    this.castle = at(L.CASTLE, 0); this.mount = at(L.MOUNT, ROCK); this.lake(); this.buildCastle(); this.buildMountain(); this.buildHall();
  }
  fire(f, s, l, y, size, zone) { const [x, z] = f.at(s, l); this.fires.push({ p: V(x, y, z), size, zone, e: Math.random() }); }
  basket(P, f, s, l, y, base, zone, size = 1) { P.tube(s, l, y, y + .9 * size, .16, .10, C.iron, 6); P.tube(s, l, y + .9 * size, y + 1.45 * size, .24 * size, .46 * size, C.iron, 8); this.fire(f, s, l, base + y + 1.45 * size, size, zone); }

  lake() {
    const m = new THREE.MeshStandardMaterial({ color: 0x0b1f22, roughness: .10, metalness: 0 });
    m.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform float uTime;').replace('#include <normal_fragment_maps>', `{ vec2 p=vW.xz; vec3 a=texture2D(uNoise,p/19.+uTime*vec2(.010,.006)).rgb, b=texture2D(uNoise,p.yx/7.3-uTime*vec2(.014,.009)).rgb; float far=1.-smoothstep(40.,260.,length(vViewPosition))*.8; vec2 t=((a.rg-.5)+(b.gb-.5)*.55)*.17*far; normal=normalize((viewMatrix*vec4(normalize(vec3(t.x,1.,t.y)),0.)).xyz); }`); };
    { const was = m.onBeforeCompile; m.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=vec3(.36,.46,.54);\n#include <opaque_fragment>'); }; } m.customProgramCacheKey = () => 'lake'; const w = this.water = new THREE.Mesh(new THREE.CircleGeometry(L.LAKE + 14, 72).rotateX(-Math.PI / 2), m), [x, z] = L.CASTLE.at(L.LAKE_S, 0); w.position.set(x, WATER, z); w.receiveShadow = true; this.scene.add(w);
  }

  buildCastle() {
    const P = new Pile(), Y = YARD, r = rng(5);
    // the rock under the walls
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + r() * .1, d = 51 + r() * 5; if (Math.abs(Math.sin(a) * d) < 9 && Math.cos(a) > 0) continue; const k = 2.6 + r() * 3.4; P.put(new THREE.DodecahedronGeometry(k, 0), C.dark, new THREE.Matrix4().compose(V(Math.sin(a) * d, lerp(Y - 1.6, WATER, clamp((d - 49) / 6, 0, 1)) - k * .25, Math.cos(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), V(1.25, .85, 1.1))); }
    // walls, towers and gate
    for (const [a, b] of L.WALLS) P.wall(a, b, Y - 5, Y + 10, 2.4, C.stone, 1.3); for (let i = 1; i < L.LOW.length; i++) P.wall(L.LOW[i - 1], L.LOW[i], Y - 5, Y + 1.1, 1.4, C.stone, .6);
    for (const e of [-1, 1]) { for (const [s, l] of L.RING.slice(1)) { P.tube(s, l * e, Y - 6, Y + 14, 3.5, 3.1, C.stone, 14); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; P.box(s + Math.cos(a) * 3 - .5, s + Math.cos(a) * 3 + .5, l * e + Math.sin(a) * 3 - .5, l * e + Math.sin(a) * 3 + .5, Y + 14, Y + 15.3, C.stone); } } }
    for (const [a, b, c, d, h] of [...L.KEEPS, ...L.GATES]) { P.box(a, b, c, d, Y - 5, Y + h, C.pale); P.box(a - .4, b + .4, c - .4, d + .4, Y + h - 1.6, Y + h, C.stone); P.teeth(a, b, c, d, Y + h, 1.4, C.stone); }
    { const q = new THREE.Shape(); q.moveTo(-GATE - .1, 6); q.lineTo(-GATE - .1, 13); q.lineTo(GATE + .1, 13); q.lineTo(GATE + .1, 6); for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; q.lineTo(Math.cos(a) * GATE, 6 + Math.sin(a) * GATE); } P.put(new THREE.ExtrudeGeometry(q, { depth: 4, bevelEnabled: false }), C.stone, new THREE.Matrix4().makeTranslation(0, Y - .5, 43)); P.teeth(43, 47, -GATE, GATE, Y + 12.5, 1.1, C.stone); for (let i = -3; i <= 3; i++) P.box(46.2, 46.4, i * .9 - .08, i * .9 + .08, Y + 6.2, Y + 9.6, C.iron); }
    for (const e of [-1, 1]) { P.box(50, 50.15, e * 7.4 - 1.3, e * 7.4 + 1.3, Y + 7, Y + 15, C.cloth); for (const s of [19, 4]) P.box(s - .7, s + .7, e * 4.9 - .06, e * 4.9 + .06, Y + 3.2, Y + 6, C.cloth); }
    // the street: closed houses, and small walls between them
    for (const [s0, s1, l0, l1, h] of L.HOUSES) { const e = l0 < 0 ? -1 : 1, f = e < 0 ? l1 : l0; P.box(s0, s1, l0, l1, Y - 1, Y + 3, C.stone); P.box(s0 - .2, s1 + .2, l0 - .3, l1 + .3, Y + 3, Y + h, C.plaster); P.roof(s0, s1, l0, l1, Y + h, 4.2, C.roof); P.box(s0 + 1.2, s0 + 2.4, (l0 + l1) / 2 + 1.4, (l0 + l1) / 2 + 2.6, Y + h, Y + h + 5, C.dark); const m = (s0 + s1) / 2; P.box(m - .7, m + .7, f - .08, f + .08, Y, Y + 2.3, C.wood); for (let s = s0; s <= s1 + .1; s += (s1 - s0) / 4) P.box(s - .14, s + .14, f - .38, f + .38, Y + 3, Y + h, C.wood); P.box(s0 - .25, s1 + .25, f - .4, f + .4, Y + 2.85, Y + 3.15, C.wood); for (const s of [m - 3.6, m + 3.6]) P.box(s - .55, s + .55, f - .36, f + .36, Y + 4, Y + 5.4, [.75, .42, .14]); }
    for (const [s0, s1, e] of [[24.5, 25.5, -1], [11, 12, -1], [-6.6, -3, -1], [38, 40, -1], [11.5, 12.5, 1], [26, 27, 1], [-6.6, -3, 1], [38, 40, 1]]) P.box(s0, s1, e * 5.7 - .35, e * 5.7 + .35, Y - 1, Y + 3, C.dark);
    // the armory, open to the street
    { const { s0, s1, l0, l1 } = FORGE; P.box(s0, s1, l1 - .5, l1 + .3, Y - 1, Y + 3.4, C.stone); P.box(s0 - .3, s0 + .3, l0, l1, Y - 1, Y + 3.4, C.stone); P.box(s1 - .3, s1 + .3, l0 + 3.6, l1, Y - 1, Y + 3.4, C.stone); for (const s of [s0 + .1, (s0 + s1) / 2, s1 - .1]) P.box(s - .18, s + .18, l0 + .1, l0 + .46, Y, Y + 3.4, C.wood); P.roof(s0, s1, l0, l1, Y + 3.6, 2.6, C.roof); P.box(30, 32, 9, 11, Y, Y + 1.1, C.dark); P.box(30.25, 31.75, 9.25, 10.75, Y + 1.1, Y + 1.2, C.coal); P.box(30.2, 31.8, 11, 12.6, Y, Y + 3.8, C.dark); P.tube(34.4, 8.4, Y, Y + .6, .32, .28, C.wood, 8); P.box(34, 34.8, 8.2, 8.6, Y + .6, Y + .9, C.iron); P.box(35.5, 37.5, 11.6, 12.4, Y + .85, Y + .95, C.wood); for (let i = 0; i < 4; i++) P.box(35.6 + i * .5, 35.68 + i * .5, 12.3, 12.42, Y + 1.1, Y + 2.4, C.iron); P.box(s0 - .5, s0 - .4, 3.9, 5.1, Y + 3, Y + 4.2, C.wood); this.fire(L.CASTLE, 31, 10, Y + 1.2, .9, 'castle'); }
    // the round courtyard
    { const n = 34, a0 = Math.asin(5.6 / COURT.r), pt = (a, d) => [COURT.s + Math.cos(a) * d, Math.sin(a) * d]; for (let i = 0; i < n; i++) { const a = lerp(a0, 2 * Math.PI - a0, i / n), b = lerp(a0, 2 * Math.PI - a0, (i + 1) / n); P.wall(pt(a, COURT.r + .3), pt(b, COURT.r + .3), Y - 1, Y + 1.15, .8, C.stone); } for (const a of [.75, 1.55, 2.45, 3.83, 4.73, 5.53]) { const [s, l] = pt(a, COURT.r + .3); P.box(s - .7, s + .7, l - .7, l + .7, Y - 1, Y + 1.5, C.pale); this.basket(P, L.CASTLE, s, l, Y + 1.5, 0, 'castle'); } for (const [d, w] of [[11, .35], [6, .3]]) P.put(new THREE.RingGeometry(d - w, d, 48).rotateX(-Math.PI / 2), C.dark, new THREE.Matrix4().makeTranslation(0, Y + .03, COURT.s)); }
    // the bridge: arches cut out of one long side view
    { const [b0, b1, w] = BRIDGE, q = new THREE.Shape(), N = 40, sd = i => lerp(b0, b1 + 2, i / N); q.moveTo(sd(0), -14); for (let i = 0; i <= N; i++) q.lineTo(sd(i), L.deck(sd(i))); q.lineTo(b1 + 2, -14); for (let k = 0; k < 5; k++) { const c = 58 + k * 12.2, h = new THREE.Path(), R = 4.7, top = L.deck(c) - 1.3, base = Math.max(-13.5, top - R * .95 - 9); h.moveTo(c - R, base); for (let i = 0; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI; h.lineTo(c + Math.cos(a) * R, top - R * .95 + Math.sin(a) * R * .95); } h.lineTo(c + R, base); q.holes.push(h); }
      const turn = (g, l) => g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(l, 0, 0)); P.put(turn(new THREE.ExtrudeGeometry(q, { depth: w * 2 + 1.4, bevelEnabled: false }), w + .7), C.stone);
      for (const e of [-1, 1]) for (let i = 2; i < N; i++) { const a = sd(i), b = Math.min(sd(i + 1), b1); P.box(a, b, e * (w + .3) - .35, e * (w + .3) + .35, L.deck(a) - .3, L.deck(a) + 1.05, i % 7 === 2 ? C.pale : C.stone); }
      for (const e of [-1, 1]) for (let s = 60; s < b1; s += 14) { P.box(s - .6, s + .6, e * (w + .35) - .6, e * (w + .35) + .6, L.deck(s) - .5, L.deck(s) + 1.5, C.pale); this.basket(P, L.CASTLE, s, e * (w + .35), L.deck(s) + 1.5, 0, 'castle'); if (s < b1 - 6) { P.tube(s + 7, e * (w + .4), L.deck(s + 7), L.deck(s + 7) + 5.2, .07, .07, C.wood, 6); P.box(s + 6.4, s + 7.6, e * (w + .4) - .04, e * (w + .4) + .04, L.deck(s + 7) + 2.6, L.deck(s + 7) + 5, C.cloth); } }
      P.box(48, 54, -3.3, 3.3, Y - .3, Y + .02, C.wood); for (const e of [-1, 1]) P.wall([50, e * 3.2], [54, e * 3.2], Y - .2, Y + .1, .3, C.iron);
      for (const e of [-1, 1]) this.statue(P, b1 + 1.7, e * 8, L.SHORE, e); }
    for (const e of [-1, 1]) this.basket(P, L.CASTLE, 51.2, e * 4.5, Y, 0, 'castle');
    const m = this.stone = P.mesh(stoneMaterial()); this.castle.add(m);
  }
  statue(P, s, l, y, e) { // a sitting stone dragon, looking out over the field
    const ell = (x, h, z, a, b, c, rx = 0) => P.put(new THREE.IcosahedronGeometry(1, 2), C.dark, new THREE.Matrix4().compose(V(l + x, y + h, s + z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), V(a, b, c)));
    P.box(s - 1.5, s + 1.5, l - 1.5, l + 1.5, y - 2, y + 1.9, C.pale); ell(0, 3.0, -.3, .85, 1.25, .95, -.3); ell(0, 2.5, -.8, 1, .8, 1); ell(0, 4.4, .15, .42, 1.0, .45, .25); ell(0, 5.35, .65, .42, .40, .8, .1); for (const k of [-1, 1]) { ell(k * .5, 2.5, .7, .26, .85, .28); P.put(new THREE.ConeGeometry(.13, .8, 5), C.dark, new THREE.Matrix4().compose(V(l + k * .28, y + 5.9, s + .1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.8, 0, -k * .3)), V(1, 1, 1))); const w = new THREE.BufferGeometry(), a = [k * .5, 3.7, -.6], b = [k * 1.5, 6.3, -1.4], c = [k * 2.6, 3.9, -2.2], d = [k * 1.5, 2.6, -1.8], f = [k * 1.2, 3.8, -2.0]; w.setAttribute('position', new THREE.Float32BufferAttribute([a, b, f, b, c, f, c, d, f, d, a, f, b, a, f, c, b, f, d, c, f, a, d, f].flat(), 3)); P.put(w, C.dark, new THREE.Matrix4().makeTranslation(l, y, s)); }
    this.fire(L.CASTLE, s + 1.5, l, y + 5.25, .7, 'castle');
  }

  buildMountain() {
    // outside: a height for every direction and distance, with a hole for the mouth and one at the top
    const A = 132, R = 40, P = [], I = [], pt = (i, j) => { const a = i / A * Math.PI * 2, r = lerp(4.2, FOOT + 5, j / R), s = Math.cos(a) * r, l = Math.sin(a) * r; return [l, Math.max(-3, L.peak(s, l)), s]; }, inMouth = p => p[2] > 20 && (p[0] / (TUNNEL + .7)) ** 2 + (Math.max(0, p[1]) / 12.4) ** 2 < 1;
    for (let j = 0; j <= R; j++) for (let i = 0; i < A; i++) P.push(...pt(i, j)); const at = k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]];
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; for (const t of [[a, c, b], [b, c, d]]) { const m = [0, 1, 2].map(q => t.reduce((v, k) => v + at(k)[q], 0) / 3); if (!inMouth(m)) I.push(...t); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const mat = rockMaterial(); mat.shadowSide = THREE.DoubleSide; const m = this.hill = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; this.mount.add(m);
    // boulders around the mouth, and its teeth
    const Q = [], r = rng(12), rock = (l, y, s, k, sy = 1) => { const q = new THREE.DodecahedronGeometry(k, 0); q.applyMatrix4(new THREE.Matrix4().compose(V(l, y, s), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), V(1, sy, 1))); q.deleteAttribute('uv'); Q.push(q); }, fang = (l, y, s, h, w, down, lean = 0) => { const q = new THREE.ConeGeometry(w, h, 6).toNonIndexed(); q.applyMatrix4(new THREE.Matrix4().compose(V(l, y + (down ? -h / 2 : h / 2), s), new THREE.Quaternion().setFromEuler(new THREE.Euler(down ? Math.PI : 0, 0, lean)), V(1, 1, 1))); q.deleteAttribute('uv'); Q.push(q); };
    for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14, l = Math.cos(a) * (TUNNEL + 2.2), y = Math.sin(a) * 13.4; rock(l, y, this.lip(l, y) + .2, 2.1 + r() * 1.3); } for (const [l, h] of [[-3.9, 2.6], [-2.4, 3.6], [-.8, 3], [.8, 3.3], [2.4, 3.8], [3.9, 2.4]]) fang(l, 12.6 * Math.sqrt(1 - (l / 6.4) ** 2) + .5, this.lip(l, 11.5) + .6, h, .62, true); for (const e of [-1, 1]) for (const [d, h] of [[4.9, 2.6], [4.1, 1.5]]) fang(e * d, -.2, 50.5 + d * .2, h, .55, false, e * .12);
    for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = FOOT + 1 + r() * 6; if (Math.abs(Math.sin(a) * d) < 9 && Math.cos(a) > 0) continue; rock(Math.sin(a) * d, 0, Math.cos(a) * d, 1 + r() * 2.2, .8); } const q = new THREE.Mesh(mergeGeometries(Q), mat); q.castShadow = q.receiveShadow = true; this.mount.add(q);
    const F = new Pile(); for (const e of [-1, 1]) { F.tube(55, e * 9.5, -.5, 2.6, .5, .35, C.wood, 6); this.basket(F, L.MOUNT, 55, e * 9.5, 2.4, ROCK, 'cave', 1.7); } this.mount.add(F.mesh(this.stone.material));
  }
  lip(l, y) { let s = FOOT + 4; while (s > 25 && L.peak(s, l) < y) s -= .25; return s; } // how far out the slope is at this height

  buildHall() {
    // every surface gets its dim light painted on: red near the lava behind the throne, blue under the hole in the roof
    const G = [], light = (s, y, l) => { const f = 1 / (1 + ((s + 21) ** 2 + l * l * .5 + y * y * .6) / 90), d = Math.exp(-(s * s + l * l) / 90) * .5, b = L.PILLARS.reduce((v, p) => v + 1 / (1 + ((p[0] * .86 - s) ** 2 + (p[1] * .86 - l) ** 2 + (y - 3) ** 2) / 7), 0), way = s > 24 ? clamp((s - 26) / 26, 0, 1) ** 2 : 0; return [.16 + f * 3.2 + b * 1.15 + d * .7 + way * .8, .13 + f * .62 + b * .42 + d * .9 + way * .75, .13 + f * .10 + b * .10 + d * 1.15 + way * .7]; };
    const put = (g, col, glow, m) => { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(g.attributes)) if (a !== 'position') g.deleteAttribute(a); g.computeVertexNormals(); const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), w = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c.set(col, i * 3); w.set(glow || light(p.getZ(i), p.getY(i), p.getX(i)), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(w, 3)); G.push(g); }, box = (s0, s1, l0, l1, y0, y1, col, glow) => put(new THREE.BoxGeometry(l1 - l0, y1 - y0, s1 - s0, 2, 2, 2), col, glow, new THREE.Matrix4().makeTranslation((l0 + l1) / 2, (y0 + y1) / 2, (s0 + s1) / 2)), rockC = [.40, .37, .35], floorC = [.50, .48, .46], r = rng(8);
    const wob = (a, h) => Math.sin(a * 6 + h * .5) * .7 + Math.sin(a * 11 - h * .8) * .5 + Math.sin(a * 23 + h * 1.7) * .3;
    { // walls and roof
      const A = 96, B = 18, P = [], I = []; for (let j = 0; j <= B; j++) { const k = j / B, y = 25 * Math.pow(k, .85), R = Math.max(4, HALL * Math.pow(1 - Math.min(.9995, y / 25) ** 2, .25)) + .6; for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2, q = R + (j < B ? wob(a, y) * .8 : 0); P.push(Math.sin(a) * q, y - .1 + (j > 8 ? wob(a * 1.3, y) * .5 : 0), Math.cos(a) * q); } }
      for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; for (const t of [[a, b, c], [b, d, c]]) { const x = t.reduce((v, k) => v + P[k * 3], 0) / 3, y = t.reduce((v, k) => v + P[k * 3 + 1], 0) / 3, z = t.reduce((v, k) => v + P[k * 3 + 2], 0) / 3; if (!(z > 0 && (x / (TUNNEL + .5)) ** 2 + (y / 11.8) ** 2 < 1)) I.push(t[0], t[2], t[1]); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); put(g, rockC);
      put(new THREE.CylinderGeometry(4.4, 4.4, 15.5, 20, 4, true), rockC, [2.6, 2.9, 3.2], new THREE.Matrix4().makeTranslation(0, 32, 0)); }
    { // the way in: an arch that ends where the slope begins
      const N = 24, T = 22, P = [], I = []; for (let j = 0; j <= N; j++) { const a = Math.PI * j / N, l0 = Math.cos(a) * (TUNNEL + .8), y0 = Math.sin(a) * 12.2, end = this.lip(l0, y0) + .4; for (let i = 0; i <= T; i++) { const s = lerp(22.5, end, i / T), w = (Math.sin(s * .9 + a * 5) + Math.sin(s * .5 - a * 9)) * .28 * Math.sin(Math.min(1, (T - i) / 4) * 1.57); P.push(l0 + Math.cos(a) * w, y0 + Math.sin(a) * w - .1, s); } }
      for (let j = 0; j < N; j++) for (let i = 0; i < T; i++) { const a = j * (T + 1) + i, b = a + 1, c = a + T + 1, d = c + 1; I.push(a, b, c, b, d, c); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); put(g, rockC); }
    put(new THREE.RingGeometry(.01, HALL + 1.2, 48, 14).rotateX(-Math.PI / 2), floorC, null, new THREE.Matrix4().makeTranslation(0, .03, 0)); put(new THREE.PlaneGeometry(TUNNEL * 2 + 1.6, 30, 6, 14).rotateX(-Math.PI / 2), floorC, null, new THREE.Matrix4().makeTranslation(0, .035, 38.5));
    for (const [s, l, w] of L.PILLARS) { put(new THREE.CylinderGeometry(w * 1.5, w * .8, 12, 9, 5), rockC, null, new THREE.Matrix4().makeTranslation(l, 18, s)); put(new THREE.CylinderGeometry(w * .8, w * 1.25, 12.2, 9, 5), rockC, null, new THREE.Matrix4().makeTranslation(l, 6, s)); const k = 1 - 2.1 / Math.hypot(s, l); put(new THREE.CylinderGeometry(.5, .25, .6, 8), [.05, .05, .05], null, new THREE.Matrix4().makeTranslation(l * k, 3, s * k)); this.fire(L.MOUNT, s * k, l * k, ROCK + 3.2, 1.1, 'cave'); }
    for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(THRONE.r - i * .9, THRONE.r - i * .9 + .12, .4, 36), floorC, null, new THREE.Matrix4().makeTranslation(0, .2 + i * .4 + .03, THRONE.s));
    { const s = THRONE.s - 1.3, y = 1.2, iron = [.16, .15, .15]; box(s - 1.5, s + .7, -1.7, 1.7, y, y + 1.35, iron); box(s - 1.9, s - 1.3, -1.9, 1.9, y, y + 7.2, iron); for (const e of [-1, 1]) box(s - 1.5, s + .9, e * 2 - .3, e * 2 + .3, y, y + 2.6, iron); for (let i = -2; i <= 2; i++) put(new THREE.ConeGeometry(.3, 2.2 - Math.abs(i) * .4, 5), iron, null, new THREE.Matrix4().makeTranslation(i * .85, y + 8.2 - Math.abs(i) * .2, s - 1.6)); box(s - 1.28, s - 1.2, -1.1, 1.1, y + 2.2, y + 6.4, [.30, .03, .03]); }
    for (const [s, l, k] of [[-21.5, 8.5, 2.6], [-21.5, -8.5, 2.6], [-23, 4, 1.8], [-23, -4, 1.8], [-18.5, 12.8, 1.4], [-18.5, -12.8, 1.4]]) put(new THREE.CircleGeometry(k, 9).rotateX(-Math.PI / 2), [1, .5, .3], [7, 1.1, .1], new THREE.Matrix4().makeTranslation(l, .07, s));
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) box(1 + i * .5, 1.2 + i * .5, e * 8 - 1.4, e * 8 + 1.4, .04, .07, [.03, .03, .03]); for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 6 + (i * 37 % 13), h = 5 + r() * 7; put(new THREE.CylinderGeometry(.07, .07, h, 5, 3), [.10, .10, .11], null, new THREE.Matrix4().makeTranslation(Math.sin(a) * d, 23 - h / 2, Math.cos(a) * d)); }
    for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12, k = 1.6 + r() * 1.1; put(new THREE.DodecahedronGeometry(k, 0), rockC, null, new THREE.Matrix4().makeTranslation(Math.cos(a) * (TUNNEL + 1.9), Math.sin(a) * 13, 24.2)); }
    const m = this.hall = new THREE.Mesh(mergeGeometries(G), caveMaterial(THREE.DoubleSide)); this.mount.add(m);
    // daylight falling through the roof
    const beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 7.5, 27, 28, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: shared.uTime }, vertexShader: 'varying vec2 u; varying vec3 n,e; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 u; varying vec3 n,e; uniform float t; void main(){ float k=pow(abs(dot(normalize(n),normalize(e))),1.6)*u.y*(.8+.2*sin(u.x*40.+t*.4)); gl_FragColor=vec4(vec3(.55,.68,.82)*k*.16,1.); }' })); beam.position.y = 13; this.mount.add(beam);
  }

  // fires near the player, and the smoke over the mountain while its king is at home
  update(dt, g, zone) {
    const c = g.cam.position, near = this.fires.map(f => [f.p.distanceToSquared(c), f]).filter(q => q[0] < 75 * 75).sort((a, b) => a[0] - b[0]).slice(0, 10);
    for (const [d, f] of near) { f.e += dt * 15 * g.blaze.q * (d > 900 ? .6 : 1); while (f.e > 1) { f.e--; const k = f.size; g.blaze.add(f.p.x + (Math.random() - .5) * .45 * k, f.p.y + .05, f.p.z + (Math.random() - .5) * .45 * k, (Math.random() - .5) * .3, .9 + Math.random() * .8, (Math.random() - .5) * .3, .22 * k, (.42 + Math.random() * .3) * k, .45 + Math.random() * .4, .95, 0, 1, 2); } }
    const far = Math.hypot(L.MOUNT.x - c.x, L.MOUNT.z - c.z); this.sm = (this.sm || 0) + (this.home && zone !== 'cave' && far < 420 ? dt * 5 : 0); while (this.sm > 1) { this.sm--; const a = Math.random() * 6.28; g.fx.puff(V(L.MOUNT.x + Math.cos(a) * 2.5, ROCK + 42, L.MOUNT.z + Math.sin(a) * 2.5), V(1.2, 7 + Math.random() * 3, .8), 3 + Math.random() * 2.5, 6 + Math.random() * 3, .5); }
    this.hall.visible = this.beam.visible = far < 200;
  }
}
