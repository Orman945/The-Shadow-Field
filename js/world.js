// The land: rolling terrain, wind-blown grass, scattered trees, sky, sun and drifting cloud shadows.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { shape, surface, stop, clear, cover, CASTLE, MOUNT, FOOT } from './layout.js';
import { Hidden } from './hidden.js';

export const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 17), THREE.MathUtils.degToRad(38));
const SIDE = new THREE.Vector3(0, 1, 0).cross(SUN).normalize(), RISE = new THREE.Vector3().crossVectors(SUN, SIDE); // the shadow map's own axes
export const SIZE = 1400, LIMIT = 430;
// How far the small things reach, in metres: grass, trees in full detail, shadow animals. The land, the trees, the castle and the mountain are always there.
export const VIEWS = [{ name: 'Low', grass: 76, tree: 70, beast: 60 }, { name: 'Medium', grass: 139, tree: 70, beast: 110 }, { name: 'High', grass: 210, tree: 110, beast: 180 }, { name: 'Super high', grass: 279, tree: 165, beast: 320 }];
const GRID = 560, CELL = SIZE / GRID;

// ---------- noise ----------
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, o) => { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; a *= .5; const t = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2; x = t + 17.3; } return s / n; };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function landHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm(x / 210 + 3, z / 210 + 9, 3) - .5) * 26 + (fbm(x / 62, z / 62, 2) - .5) * 4.2 + (vnoise(x / 13, z / 13) - .5) * .35;
  h *= .35 + .65 * smooth(10, 150, r);
  if (r > LIMIT) {
    const k = smooth(LIMIT, 1100, r), far = smooth(900, 3600, r);
    const ridge = 1 - Math.abs(fbm(x / 1500 + 5, z / 1500, 4) * 2 - 1);
    h += k * 46 * fbm(x / 240, z / 240, 3) + far * 560 * Math.pow(ridge, 1.7) * (.55 + .9 * vnoise(x / 1500 + 8, z / 1500));
  }
  return h;
}
const N1 = GRID + 1, H = new Float32Array(N1 * N1);
for (let j = 0; j < N1; j++) for (let i = 0; i < N1; i++) { const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2; H[j * N1 + i] = shape(x, z, landHeight(x, z)); }
export function heightAt(x, z) { return surface(x, z, landAt(x, z)); } // what feet stand on: the land, or a floor above it
function landAt(x, z) {
  let u = (x + SIZE / 2) / CELL, v = (z + SIZE / 2) / CELL; u = Math.min(GRID - 1e-3, Math.max(0, u)); v = Math.min(GRID - 1e-3, Math.max(0, v));
  const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * N1 + i;
  return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + N1] * (1 - f) + H[k + N1 + 1] * f) * g;
}
export function normalAt(x, z, out) { const e = 1.2; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }

const landY = (x, z) => H[Math.min(GRID, Math.max(0, Math.round((z + SIZE / 2) / CELL))) * N1 + Math.min(GRID, Math.max(0, Math.round((x + SIZE / 2) / CELL)))];

// ---------- textures drawn in code ----------
function noiseTexture() { // R,G,B: tiling fbm at three scales
  const n = 256, d = new Uint8Array(n * n * 4);
  const tile = (x, y, f, s) => { let v = 0, a = .5; for (let o = 0; o < 4; o++) { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, w = Y - j, U = u * u * (3 - 2 * u), W = w * w * (3 - 2 * w), h = (p, q) => hash(((p % f) + f) % f + s, ((q % f) + f) % f + s * 7); v += a * ((h(i, j) * (1 - U) + h(i + 1, j) * U) * (1 - W) + (h(i, j + 1) * (1 - U) + h(i + 1, j + 1) * U) * W); a *= .5; f *= 2; } return v / .9375; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, x = i / n, y = j / n; d[k] = tile(x, y, 4, 1) * 255; d[k + 1] = tile(x, y, 8, 31) * 255; d[k + 2] = tile(x, y, 24, 77) * 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function turfTexture() { // ground seen between the blades
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = rng(4); g.fillStyle = '#6b6552'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 9000; i++) {
    const x = r() * n, y = r() * n, a = r() * 6.28, l = 8 + r() * 22, q = r(), v = 70 + r() * 130; g.strokeStyle = q < .75 ? `rgba(${v * .9 | 0},${v | 0},${v * .62 | 0},.55)` : `rgba(${v * 1.15 | 0},${v | 0},${v * .7 | 0},.5)`; g.lineWidth = .8 + r() * 1.6;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (x + ox < -30 || x + ox > n + 30 || y + oy < -30 || y + oy > n + 30) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * .5 + 3, y + oy + Math.sin(a) * l * .5, x + ox + Math.cos(a + .4) * l, y + oy + Math.sin(a + .4) * l); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function plantAtlas() { // four wild plants: seed head, daisy, knapweed, dry stalk
  const W = 512, c = document.createElement('canvas'); c.width = W; c.height = 256; const g = c.getContext('2d'), r = rng(9);
  const stem = (x, col, h, bend) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x, 256 - h * .6, x + bend, 256 - h); g.stroke(); };
  for (let s = 0; s < 3; s++) { const x = 34 + s * 30, b = (s - 1) * 14, h = 175 + r() * 50; stem(x, '#9a8b55', h, b); for (let i = 0; i < 46; i++) { const t = i / 46, y = 256 - h + t * 74; g.fillStyle = ['#cdb67c', '#b89c5f', '#dcc894'][i % 3]; g.beginPath(); g.ellipse(x + b * (1 - t * .5) + (r() - .5) * 15 * Math.sin(t * 3.1), y, 2.2, 6, (r() - .5) * 1.2, 0, 7); g.fill(); } }
  for (const [x, h, R] of [[165, 190, 17], [205, 150, 15], [230, 210, 14]]) { stem(x, '#5d7434', h, 4); for (let i = 0; i < 13; i++) { g.save(); g.translate(x + 4, 256 - h); g.rotate(i * .483); g.fillStyle = '#efece0'; g.beginPath(); g.ellipse(0, -R * .7, 3, R * .55, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#d9a520'; g.beginPath(); g.arc(x + 4, 256 - h, 5.5, 0, 7); g.fill(); }
  for (const [x, h] of [[290, 200], [325, 160], [358, 215]]) { stem(x, '#56683a', h, -4); for (let i = 0; i < 34; i++) { const a = -3.1 * r(), l = 9 + r() * 13; g.strokeStyle = ['#8a4d92', '#a066a8', '#6f3c7b'][i % 3]; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - 4, 256 - h); g.lineTo(x - 4 + Math.cos(a) * l, 256 - h + Math.sin(a) * l); g.stroke(); } g.fillStyle = '#4b5a30'; g.beginPath(); g.ellipse(x - 4, 259 - h, 6, 7, 0, 0, 7); g.fill(); }
  for (let s = 0; s < 5; s++) { const x = 400 + s * 22; stem(x, '#b7a066', 120 + r() * 110, (r() - .5) * 26); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const LAWN = 128, lawn = new Uint8Array(LAWN * LAWN); // is there any grass at all in this square?
const bald = (x0, z0, x1, z1) => { const f = v => Math.min(LAWN - 1, Math.max(0, Math.floor((v + SIZE / 2) / SIZE * LAWN))); for (let j = f(z0); j <= f(z1); j++) for (let i = f(x0); i <= f(x1); i++) if (lawn[j * LAWN + i]) return false; return true; };
function coverTexture() { // how much grass, stone and bare earth there is
  const n = 1024, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, c = cover((i + .5) / n * SIZE - SIZE / 2, (j + .5) / n * SIZE - SIZE / 2); d[k] = c[0] * 255; if (d[k]) for (const a of [-1, 1]) for (const b of [-1, 1]) lawn[Math.min(LAWN - 1, Math.max(0, j + a >> 3)) * LAWN + Math.min(LAWN - 1, Math.max(0, i + b >> 3))] = 1; d[k + 1] = c[1] * 255; d[k + 2] = c[2] * 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------- shared shader code ----------
export const shared = { uTime: { value: 0 }, uNoise: { value: null }, uHeight: { value: null }, uShade: { value: null }, uCover: { value: null }, uTurf: { value: null }, uHero: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uStep: { value: 1 }, uShock: { value: new THREE.Vector4(0, 0, 9, 0) }, uBare: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) }, uFogA: { value: new THREE.Color() }, uFogB: { value: new THREE.Color() } };
const F0 = n => n.toFixed(5);
const v3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
// A ring that runs out through the ground from a heavy blow: x and z of the blow, its age, its strength.
const SHOCK = /* glsl */`uniform vec4 uShock; float shock(vec2 p){ float d=distance(p,uShock.xy), s=d-uShock.z*17.; return uShock.w*exp(-s*s*.22)*exp(-d*.13)*smoothstep(1.1,.2,uShock.z); }\n`;
export const LAND = /* glsl */`
uniform sampler2D uNoise, uShade; uniform float uTime; uniform vec3 uHero;
vec3 meadow(vec2 p, out float dry){
  float a=texture2D(uNoise,p/310.).r, b=texture2D(uNoise,p/73.+.3).g, c=texture2D(uNoise,p/11.).b;
  dry=smoothstep(.43,.76,a*.55+b*.45+(c-.5)*.16);
  vec3 lush=mix(vec3(.060,.098,.018),vec3(.105,.142,.030),b), gold=mix(vec3(.225,.178,.066),vec3(.300,.245,.105),c);
  return mix(lush,gold,dry*.80);
}
float landLight(vec2 p){ // drifting cloud shadow, and the shade of far trees
  vec2 q=p/520.+uTime*vec2(.0032,.0014); float c=texture2D(uNoise,q).r*.65+texture2D(uNoise,q*2.7+.4).g*.35;
  float cloud=mix(1.,.55,smoothstep(.52,.68,c)), near=smoothstep(38.,50.,distance(p,uHero.xz));
  return cloud*mix(1.,mix(.40,1.,texture2D(uShade,p/${SIZE.toFixed(1)}+.5).r),near);
}`;
const MIST = { thick: .0011, floor: -4, top: 9 };
// Small relief for one normal: what the mesh is too coarse to hold. The slope of the noise tilts the surface.
export const RELIEF = /* glsl */`
vec3 tilt(vec3 n, vec3 g){ return normalize(n-mat3(viewMatrix)*(g-dot(g,n*mat3(viewMatrix))*(n*mat3(viewMatrix)))); }
float ridge(vec2 p,float a,float b){ return texture2D(uNoise,p/a).g*a+texture2D(uNoise,p/b+.37).g*b; }
vec3 slope(vec2 p,float a,float b){ float e=b*.03, h=ridge(p,a,b); return vec3(ridge(p+vec2(e,0.),a,b)-h,0.,ridge(p+vec2(0.,e),a,b)-h)/e; }\n`;
// Aerial perspective: haze is warm toward the sun and blue away from it.
export function installFog(horizonAway, horizonSun) {
  const col = c => `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogPos;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogPos=mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogPos; uniform vec3 fogColor; uniform float fogDensity;
vec3 airlight(vec3 col, vec3 vp){ float d=length(vp); vec3 w=(vec4(vp/d,0.)*viewMatrix).xyz; float s=max(dot(w,${v3(SUN)}),0.);
 float k=w.y*d*${F0(1 / MIST.top)}, low=${F0(MIST.thick)}*exp(-(cameraPosition.y-(${F0(MIST.floor)}))*${F0(1 / MIST.top)})*(abs(k)<.001?1.:(1.-exp(-k))/k); // mist that lies in the low ground and thins with height
 float f=1.-exp(-d*fogDensity-min(d,900.)*low); vec3 h=mix(${col(horizonAway)},${col(horizonSun)},.75*pow(s,5.)+.25*s); return mix(col,h,f*(.97-.12*(1.-f))); }
#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=airlight(gl_FragColor.rgb,vFogPos);\n#endif';
}

function coarseIndex(n, k) { // the same corners, joined in larger steps; the rim keeps every corner, so that neighbours always meet without a gap
  const I = [], id = (i, j) => j * (n + 1) + i; for (let j = 0; j < n; j += k) for (let i = 0; i < n; i += k) {
    const ring = [], edge = (x0, y0, x1, y1, rim) => { for (let s = 0; s < k; s += rim ? 1 : k) ring.push([x0 + (x1 - x0) * s / k, y0 + (y1 - y0) * s / k]); }; edge(i, j, i, j + k, !i); edge(i, j + k, i + k, j + k, j + k === n); edge(i + k, j + k, i + k, j, i + k === n); edge(i + k, j, i, j, !j);
    if (ring.length === 4) { const [a, b, c, d] = ring.map(q => id(...q)); I.push(a, b, d, d, b, c); } else { const c = id(i + (k >> 1), j + (k >> 1)); ring.forEach((q, s) => I.push(c, id(...q), id(...ring[(s + 1) % ring.length]))); }
  } return new THREE.BufferAttribute(new Uint32Array(I), 1);
}
const castersFirst = m => { let n = 0; m.casters = 0; m.onBeforeShadow = () => { n = m.count; m.count = m.casters; }; m.onAfterShadow = () => { m.count = n; }; };
export class World {
  constructor(renderer, scene, trees) {
    this.scene = scene; this.quality = 1; this.view = VIEWS[1]; this.hidden = new Hidden(); this.reach = { value: new THREE.Vector2(139, 111) }; this.solids = []; this.patches = []; this.chunks = []; this.stones = []; this.cutouts = []; this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.box = new THREE.Box3(); this.aim = new THREE.Vector3();
    shared.uNoise.value = noiseTexture(); shared.uTurf.value = turfTexture(); shared.uCover.value = coverTexture();
    const hd = new Uint16Array(N1 * N1); for (let i = 0; i < H.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(H[i]);
    const ht = new THREE.DataTexture(hd, N1, N1, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true; shared.uHeight.value = ht;
    this.sky(renderer); this.placeTrees(trees); this.terrain(); this.mountains(); this.grass(); this.rocks();
  }
  sky(renderer) {
    const sky = this.skyMesh = new Sky(); sky.scale.setScalar(9000); const u = sky.material.uniforms;
    u.rayleigh.value = 1.5; u.mieCoefficient.value = .0042; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(SUN); u.sunSize.value = 1.5;
    u.cloudCoverage.value = .37; u.cloudDensity.value = .55; u.cloudElevation.value = .5; u.cloudScale.value = .00022;
    sky.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace(/gl_FragColor\s*=\s*vec4\(\s*([^;]+),\s*1(\.0)?\s*\);/, 'vec3 skyC=$1; float skL=dot(skyC,vec3(.3,.5,.2)); skyC=mix(vec3(skL),skyC,1.25); skyC*=.30; float skM=max(max(skyC.r,skyC.g),skyC.b), skT=skM<1.?skM:1.+1.35*(1.-exp(1.-skM)); skT=mix(skT,min(skM,26.),smoothstep(12.,24.,skM)); skyC*=skT/max(skM,1e-4); skyC*=mix(vec3(1.),vec3(1.08,.93,.70),smoothstep(.9,2.1,skT)*(1.-smoothstep(4.,12.,skT))); gl_FragColor=vec4(skyC,1.);'); if (!q.fragmentShader.includes('skyC')) console.warn('sky patch missed'); };
    const env = new THREE.Scene(); u.showSunDisc.value = 0; env.add(sky);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4d4a2c })); ground.position.y = -160; env.add(ground);
    const cam = new THREE.PerspectiveCamera(4, 1, 1, 20000), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), px = new Float32Array(64);
    const probe = (x, y, z) => { cam.position.set(0, 0, 0); cam.lookAt(x, y, z); cam.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.render(env, cam); renderer.readRenderTargetPixels(rt, 0, 0, 4, 4, px); renderer.setRenderTarget(null); let r = 0, g = 0, b = 0; for (let i = 0; i < 16; i++) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; } return new THREE.Color(r / 16, g / 16, b / 16); };
    const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(env, 0, 1, 20000).texture;
    const away = probe(-SUN.x, .035, -SUN.z).lerp(probe(-SUN.z, .035, SUN.x), .5), toward = probe(SUN.x, .05, SUN.z);
    this.horizon = [away.toArray(), toward.toArray()]; const lum = (c, t, tint, k) => c.multiplyScalar(t / (c.r * .3 + c.g * .5 + c.b * .2)).lerp(new THREE.Color(...tint), k); // keep the haze in the range the eye reads as distance
    installFog(lum(away, .60, [.52, .62, .72], .6), lum(toward, 1.15, [1.45, 1.12, .76], .65));
    this.scene.fog = new THREE.FogExp2(0xffffff, .00036);
    u.showSunDisc.value = 1; sky.renderOrder = 3; this.scene.add(sky);
    const sun = this.sun = new THREE.DirectionalLight(0xffd29a, 7.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = c.bottom = -42; c.right = c.top = 42; c.near = 1; c.far = 260; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.2; this.scene.add(sun, sun.target);
    this.scene.environmentIntensity = 1.5;
  }
  placeTrees(gltf) {
    const G = {}; gltf.scene.traverse(o => { if (o.isMesh) G[o.name] = o; });
    for (const p of ['wood', 'leaf']) G['bushFar_' + p] = { geometry: p === 'leaf' ? thinned(G.bush_leaf.geometry, 4, 1.75) : G.bush_wood.geometry.clone(), material: G['bush_' + p].material };
    const mats = {}; const matFor = o => mats[o.material.name] ??= this.treeMaterial(o.material);
    const r = rng(77), spots = [];
    const ok = (x, z, d) => Math.hypot(x, z) > 26 && spots.every(s => Math.hypot(s.x - x, s.z - z) > d);
    const put = (x, z, kind, s) => spots.push({ x, z, kind, s, a: r() * 6.28, tint: .8 + r() * .35 });
    put(-17, 31, 'oakB', 1.0); put(34, 52, 'oakA', .95);
    let guard = 0; while (spots.length < 74 && guard++ < 6000) { const a = r() * 6.28, d = 30 + Math.sqrt(r()) * 600, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ok(x, z, 38)) put(x, z, ['oakA', 'oakB', 'ash'][r() * 3 | 0], .7 + r() * .5); }
    const nT = spots.length; guard = 0; while (spots.length < nT + 60 && guard++ < 6000) { const a = r() * 6.28, d = 22 + Math.sqrt(r()) * 420, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ok(x, z, 9)) put(x, z, 'bush', .22 + r() * .26); }
    for (let i = spots.length - 1; i >= 0; i--) if (clear(spots[i].x, spots[i].z, spots[i].kind === 'bush' ? 0 : 3)) spots.splice(i, 1); // room for the castle, the mountain and the road
    this.spots = spots; this.inst = {};
    const mk = (key, geoName, n) => { this.inst[key] = ['wood', 'leaf'].map(p => { const src = G[geoName + '_' + p], m = new THREE.InstancedMesh(src.geometry, matFor(src), n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; if (key === 'bushFar') m.userData.far = .8; m.geometry.setAttribute('aBurn', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); if (p === 'leaf') m.customDepthMaterial = this.leafDepth(src.material.map); castersFirst(m); this.scene.add(m); return m; }); };
    for (const k of ['oakA', 'oakB', 'ash']) { const n = spots.filter(s => s.kind === k).length; mk(k, k, n); mk(k + 'Far', k + 'Far', n); } mk('bush', 'bush', 60); mk('bushFar', 'bushFar', 60);
    for (const s of spots) { s.y = heightAt(s.x, s.z) - .12; s.m = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.a), new THREE.Vector3(s.s, s.s, s.s)); s.c = new THREE.Color(s.tint, s.tint, s.tint * .92); const b = this.inst[s.kind].map(m => (m.geometry.boundingSphere || m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).reduce((a, b) => a.radius > b.radius ? a : b).clone(); b.radius *= 1.12; s.ball = b.applyMatrix4(s.m); if (s.kind !== 'bush') this.solids.push({ x: s.x, z: s.z, r: .55 * s.s + .1 }); }
    // baked soft shade of every tree, for the distance
    const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.filter = 'blur(1.3px)';
    for (const s of spots) { const hgt = { oakA: 17, oakB: 26, ash: 20, bush: 7 }[s.kind] * s.s, w = { oakA: 5, oakB: 11, ash: 6, bush: 2.5 }[s.kind] * s.s, L = hgt / Math.tan(Math.asin(SUN.y)), dx = -SUN.x / Math.hypot(SUN.x, SUN.z), dz = -SUN.z / Math.hypot(SUN.x, SUN.z), k = n / SIZE; g.save(); g.translate((s.x + SIZE / 2) * k, (s.z + SIZE / 2) * k); g.rotate(Math.atan2(dz, dx)); g.fillStyle = 'rgba(0,0,0,.85)'; g.beginPath(); g.ellipse(L * .62 * k, 0, L * .42 * k, w * k, 0, 0, 7); g.fill(); g.fillRect(0, -.6 * k, L * .4 * k, 1.2 * k); g.restore(); }
    { const k = n / SIZE, L = Math.hypot(SUN.x, SUN.z), dx = -SUN.x / L, dz = -SUN.z / L, cone = (x, z, r, h) => { const far = h / Math.tan(Math.asin(SUN.y)); g.fillStyle = 'rgba(0,0,0,.9)'; g.beginPath(); g.moveTo((x - dz * r + SIZE / 2) * k, (z + dx * r + SIZE / 2) * k); g.lineTo((x + dx * far + SIZE / 2) * k, (z + dz * far + SIZE / 2) * k); g.lineTo((x + dz * r + SIZE / 2) * k, (z - dx * r + SIZE / 2) * k); g.fill(); }; cone(MOUNT.x, MOUNT.z, FOOT - 6, 44); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; shared.uShade.value = t;
  }
  leafDepth(map) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .45, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uTime = shared.uTime; s.vertexShader = 'uniform float uTime;\n' + BURN_V + s.vertexShader.replace('#include <begin_vertex>', SWAY + BURN_SET); s.fragmentShader = BURN_F + s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(ash(vB)<vBurn.y) discard;'); }; return m; }
  treeMaterial(src) {
    const leaf = src.name.startsWith('leaf');
    const m = new (leaf ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ map: src.map, ...(leaf ? {} : { normalMap: src.normalMap, roughness: 1 }), alphaTest: leaf ? .42 : 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide, color: leaf ? 0xa8a052 : 0xb5aa98, envMapIntensity: leaf ? .4 : 1 });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = shared.uTime; s.vertexShader = 'uniform float uTime;\n' + BURN_V + s.vertexShader.replace('#include <begin_vertex>', (leaf ? SWAY : '#include <begin_vertex>') + BURN_SET);
      // fire climbs to height vBurn.x and eats the share vBurn.y of the leaves; the wood stays, black and cracked with embers
      s.fragmentShader = 'uniform float uTime;\n' + BURN_F + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat bn=smoothstep(0.,2.6,vBurn.x-vB.y)*step(.001,vBurn.x);' + (leaf ? 'float ax=ash(vB); if(ax<vBurn.y) discard; float hot=bn*(1.-smoothstep(.0,.09,ax-vBurn.y))*step(.002,vBurn.y)*.55; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.018,.008),bn*(.25+.7*smoothstep(0.,.5,vBurn.y)));' : 'float ck=abs(ash3(vB*vec3(11.,5.,11.))-.5); float hot=bn*(1.-smoothstep(.0,.10,ck))*smoothstep(.42,.75,ash3(vB*2.3+vec3(0.,-uTime*.35,0.)))*(1.-vBurn.y*.93)*.6; diffuseColor.rgb*=mix(vec3(1.),vec3(.10,.085,.08),bn);')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(2.6,.34,.008)*hot;');
      if (leaf) {
        s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(position.x,(position.y-9.)*.8,position.z)*.12+normal*.5+vec3(0.,.35,0.));'); // puffed normals: the crown lights as one volume
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
          .replace('#include <opaque_fragment>', `vec3 vd=-normalize(vViewPosition); float bl=pow(max(dot(vd,(viewMatrix*vec4(${v3(SUN)},0.)).xyz),0.),3.); outgoingLight+=diffuseColor.rgb*vec3(1.5,1.35,.35)*(.10+bl*1.6)*(.35+reflectedLight.directDiffuse.g*2.);\n#include <opaque_fragment>`);
      }
    };
    if (leaf) this.cutouts.push(m); m.customProgramCacheKey = () => 'tree' + leaf; return m;
  }
  sortTrees(p) { // swap detailed and light trees as the camera travels; those that throw a shadow into view come first
    const n = {}, cast = {}; for (const k in this.inst) n[k] = cast[k] = 0;
    for (const want of [2, 0]) for (const s of this.spots) {
      if (want) s.slot = null; if (!s.seen || (s.seen & 2) !== want) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); const k = s.kind + (d > this.view.tree * (s.kind === 'bush' ? .45 : 1) * this.quality ? 'Far' : ''); if (want) cast[k]++;
      for (const m of this.inst[k]) { m.setMatrixAt(n[k], s.m); m.setColorAt(n[k], s.c); m.geometry.attributes.aBurn.setXY(n[k], s.burn?.front || 0, s.burn?.gone || 0); } s.slot = [k, n[k]++];
    }
    for (const k in this.inst) for (const m of this.inst[k]) { m.count = n[k]; m.visible = n[k] > 0; m.casters = cast[k]; m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aBurn.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.lastSort = p.clone();
  }
  scorch(s) { if (!s.slot) return; for (const m of this.inst[s.slot[0]]) { const a = m.geometry.attributes.aBurn; a.setXY(s.slot[1], s.burn.front, s.burn.gone); a.needsUpdate = true; } }
  terrainMaterial(far) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .75 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;\n' + SHOCK).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=shock(position.xz)*.30; vW=(modelMatrix*vec4(position,1.)).xyz; vUp=normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp; uniform sampler2D uTurf, uCover;' + LAND + RELIEF)
        .replace('#include <color_fragment>', `float dry; vec3 mc=meadow(vW.xz,dry); float dist=length(vViewPosition);
          vec3 t1=texture2D(uTurf,vW.xz/2.3).rgb, t2=texture2D(uTurf,vW.zx/13.7+.2).rgb; vec3 tx=mix(t1*t2*12.,t2*4.,smoothstep(18.,80.,dist)); tx=mix(tx,vec3(1.),smoothstep(120.,420.,dist)*.75);
          float soil=smoothstep(.60,.72,texture2D(uNoise,vW.xz/37.).g)*(1.-smoothstep(40.,140.,dist))*.6;
          diffuseColor.rgb=mix(mc*mix(1.05,.86,smoothstep(30.,140.,dist)),vec3(.105,.078,.046),soil)*clamp(tx,.4,1.9)*mix(.85,1.,smoothstep(12.,75.,dist));
          ${far ? '' : `vec3 cv=texture2D(uCover,vW.xz/${SIZE.toFixed(1)}+.5).rgb; float cn=texture2D(uNoise,vW.xz/5.3).b, cm=texture2D(uNoise,vW.xz/19.).g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.150,.112,.070)*(.55+cn*.6+cm*.4),cv.b);
          vec2 cq=mat2(.5,.866,-.866,.5)*vW.xz/.62; cq.x+=.5*step(1.,mod(cq.y,2.)); vec2 cf=abs(fract(cq)-.5); float joint=smoothstep(.36,.49,max(cf.x,cf.y)+(cn-.5)*.12)*(1.-smoothstep(25.,70.,dist)), slab=fract(sin(dot(floor(cq),vec2(12.9,78.2)))*437.5);
          vec3 stone=vec3(.135,.124,.108)*(.55+cm*.55+cn*.25)*(.82+slab*.36*(1.-smoothstep(30.,90.,dist)))*(1.-joint*.62); stone=mix(vec3(.150,.140,.125)*(.35+cn*.9+cm*.3),stone,smoothstep(.90,.985,vUp)); diffuseColor.rgb=mix(diffuseColor.rgb,stone,smoothstep(.35,.65,cv.g+(cn-.5)*.3));`}
          ${far ? `float n9=texture2D(uNoise,vW.xz/160.).g, rk=smoothstep(.93,.78,vUp+(n9-.5)*.18); diffuseColor.rgb=mix(diffuseColor.rgb*.85,vec3(.128,.114,.100)*(.45+1.*texture2D(uNoise,vW.xz/90.+vW.y/120.).b)*(.8+.4*texture2D(uNoise,vec2(vW.x+vW.z,vW.y*6.)/700.).g),rk); float wood=smoothstep(.52,.60,texture2D(uNoise,vW.xz/420.).g)*(1.-rk)*smoothstep(300.,120.,vW.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.042,.016),wood*.85); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.82,.86),smoothstep(300.,430.,vW.y+230.*(texture2D(uNoise,vW.xz/520.).g-.5)-190.*rk));` : ''}`)
        .replace('#include <normal_fragment_maps>', `normal=tilt(normal,slope(vW.xz,${far ? '1300.,310.' : '190.,47.'})*${far ? '.18' : '.028'});`)
        .replace('#include <opaque_fragment>', 'outgoingLight*=landLight(vW.xz);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'land' + far; return m;
  }
  terrain() {
    const C = 8, n = GRID / C, mat = this.terrainMaterial(false), nr = new THREE.Vector3();
    for (let cz = 0; cz < C; cz++) for (let cx = 0; cx < C; cx++) {
      const P = [], N = [], I = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const gi = cx * n + i, gj = cz * n + j, x = gi * CELL - SIZE / 2, z = gj * CELL - SIZE / 2; P.push(x, H[gj * N1 + gi], z); normalAt(x, z, nr); N.push(nr.x, nr.y, nr.z); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; I.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m); this.fine ??= g.index; g.setIndex(this.fine); this.chunks.push({ m, x: (cx + .5) * n * CELL - SIZE / 2, z: (cz + .5) * n * CELL - SIZE / 2, r: n * CELL / 2 });
    }
    this.coarse = coarseIndex(n, 5);
  }
  mountains() {
    const A = 420, R = 54, P = [], I = [];
    for (let j = 0; j <= R; j++) { const t = j / R, r = 640 + 6400 * Math.pow(t, 1.7); for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, landHeight(x, z) - (r < 1010 ? 3.5 : 0) * (1 - smooth(690, 1010, r)), z); } }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const mat = this.terrainMaterial(true), K = 12, W = A / K; for (let k = 0; k < K; k++) { // in slices, like a cake: only those in view are drawn
      const q = new THREE.BufferGeometry(), L = []; for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); for (let j = 0; j < R; j++) for (let i = j * A + k * W; i < j * A + (k + 1) * W; i++) for (let c = 0; c < 6; c++) L.push(I[i * 6 + c]); q.setIndex(L); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of L) b.expandByPoint(v.fromArray(P, i * 3)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(q, mat); m.renderOrder = 2; this.scene.add(m);
    }
  }
  // Grass is one tile of blades per ring, wrapped around the camera in the vertex shader, so the field never ends.
  grass() {
    this.rings = [];
    const tuft = (blades, segs, w) => { const P = [], B = [], I = [], r = rng(blades * 7 + segs); for (let b = 0; b < blades; b++) { const a = r() * 6.28, o = r() * .12, ox = Math.cos(a) * o, oz = Math.sin(a) * o, f = r() * 6.28, h = .65 + r() * .5, base = P.length / 3; for (let s = 0; s <= segs; s++) { const t = s / segs, ww = w * (1 - t * t) * .5; if (s === segs) { P.push(ox, h, oz); B.push(t, f, 0); } else { P.push(ox - Math.cos(f) * ww, t * h, oz - Math.sin(f) * ww, ox + Math.cos(f) * ww, t * h, oz + Math.sin(f) * ww); B.push(t, f, -1, t, f, 1); } } for (let s = 0; s < segs; s++) { const k = base + s * 2; if (s === segs - 1) I.push(k, k + 1, k + 2); else I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const L = []; if (segs > 1) for (let b = 0, n = segs * 2 + 1; b < blades; b++) { const k = b * n, u = k + (segs - 1) * 2; if (segs > 2) L.push(k, k + 1, u, k + 1, u + 1, u, u, u + 1, u + 2); else L.push(k, k + 1, k + 4); } return { P, B, I, L: L.length ? L : null }; }; // L: the same blades with fewer bends, for a little further away
    const add = (tile, count, geo, near, farR, tall, map) => {
      const low = geo.L && new THREE.Uint16BufferAttribute(geo.L, 1), A = { position: [geo.P, 3], blade: [geo.B, 3], normal: [geo.P.map((_, i) => i % 3 === 1 ? 1 : 0), 3] }; if (geo.U) A.uv = [geo.U, 2]; for (const k in A) A[k] = new THREE.Float32BufferAttribute(...A[k]); const ix = new THREE.Uint16BufferAttribute(geo.I, 1);
      const mat = this.grassMaterial(tile, near, farR, tall, map), cells = map ? 3 : tile < 40 ? 6 : 7, w = tile / cells, each = Math.round(count / cells / cells), r = rng(count);
      for (let c = 0; c < cells * cells; c++) { // one mesh for each patch, so that patches out of view cost nothing
        const g = new THREE.InstancedBufferGeometry(), x = c % cells * w, z = (c / cells | 0) * w, o = new Float32Array(each * 4); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(ix); for (let i = 0; i < o.length; i += 4) { o[i] = x + r() * w; o[i + 1] = z + r() * w; o[i + 2] = r(); o[i + 3] = r(); } g.setAttribute('off', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = each;
        // drawn nearest first: ground that the grass hides is then never shaded
        const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = .1 + farR / 1000; this.scene.add(m); this.rings.push({ g, count: each, m }); this.patches.push({ m, x: x - tile / 2, z: z - tile / 2, w, tile, far: farR, near: near * .8, full: ix, low, easy: farR < 20 ? 7.5 : 25 });
      }
    };
    add(28, 30000, tuft(4, 3, .021), 0, 13.6, .50);
    add(90, 42000, tuft(4, 2, .048), 8.5, 44, .52);
    add(280, 42000, tuft(4, 1, .19), 30, 139, .56);
    add(560, 72000, tuft(4, 1, .34), 125, 279, .58); // only with a high view distance
    const card = cell => { const P = [], B = [], U = [], I = []; for (let k = 0; k < 2; k++) { const f = k * 1.57, c = Math.cos(f) * .2, s = Math.sin(f) * .2, b = k * 4; P.push(-c, 0, -s, c, 0, s, -c, 1, -s, c, 1, s); B.push(0, f, 0, 0, f, 0, 1, f, 0, 1, f, 0); U.push(cell / 4, 0, (cell + 1) / 4, 0, cell / 4, 1, (cell + 1) / 4, 1); I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } return { P, B, U, I }; };
    const atlas = plantAtlas(); add(90, 4600, card(0), 0, 44, .82, atlas); add(80, 900, card(1), 0, 39, .56, atlas); add(80, 700, card(2), 0, 39, .66, atlas); add(90, 3000, card(3), 0, 44, .74, atlas);
  }
  grassMaterial(tile, near, farR, tall, map) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: map || null, alphaTest: map ? .4 : 0, envMapIntensity: .7 });
    const F = n => n.toFixed(3);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared, { uReach: this.reach });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec2 uReach; attribute vec4 off; attribute vec3 blade; uniform sampler2D uHeight, uCover; uniform vec3 uCenter; varying float vT; varying vec3 vTint; varying vec3 vW; varying float vL; uniform float uStep; uniform vec3 uBare[8];` + SHOCK + LAND)
        .replace('#include <begin_vertex>', `
vec2 root=mod(off.xy-uCenter.xz,${F(tile)})+uCenter.xz-${F(tile / 2)}; float cd=distance(root,uCenter.xz);
float gone=${farR > 60 ? `smoothstep(min(uReach.x,${F(farR)}),min(uReach.y,${F(farR * .8)}),cd+off.z*uReach.x*.12)` : `smoothstep(${F(farR)},${F(farR * .8)},cd+off.z*${F(farR * .12)})`}${near ? `*smoothstep(${F(near * .8)},${F(near * 1.25)},cd+off.w*${F(near * .2)})` : ''}; gone*=smoothstep(.15,.9,texture2D(uCover,root/${SIZE.toFixed(1)}+.5).r+(off.z-.5)*.3);
float hgt=texture2D(uHeight,((root+${F(SIZE / 2)})/${F(CELL)}+.5)/${F(N1)}).r, dry; vec3 mc=meadow(root,dry);
float lush=texture2D(uNoise,root/23.).g, h=${F(tall)}*(.45+.75*off.z)*(.55+.95*lush)*gone;
float ca=cos(off.w*6.283), sa=sin(off.w*6.283); vec3 lp=position; lp.xz=mat2(ca,-sa,sa,ca)*lp.xz*smoothstep(0.,.25,gone)*(${map ? '1.' : '.75+.6*off.z'}); float t=blade.x;
vec2 wq=root/46.-uTime*vec2(.085,.05); float gust=texture2D(uNoise,wq).r, flut=sin(uTime*(3.+off.z*2.5)+off.w*40.+root.x*.6);
vec2 lean=vec2(cos(off.z*50.),sin(off.z*50.))*.30+vec2(.86,.5)*(gust*1.5-.45)+flut*.05;
vec2 away=root-uHero.xz; float hd=length(away), press=(1.-smoothstep(.15*uStep,.85*uStep,hd))*step(abs(hgt-uHero.y),1.5); lean+=away/max(hd,.05)*press*1.6; h*=1.-press*.55;
float sk=shock(root); hgt+=sk*.30; lean+=normalize(root-uShock.xy+.001)*sk*1.7;
for(int i=0;i<8;i++) if(uBare[i].z>0.){ vec2 bv=root-uBare[i].xy; float bd=length(bv)/uBare[i].z, bp=1.-smoothstep(.62,1.12,bd+(off.w-.5)*.34); h*=1.-bp*.90; lean+=bv/max(length(bv),.05)*bp*1.4; }
float b2=t*t; transformed=vec3(root.x+lp.x+lean.x*b2*h, hgt+lp.y*h*(1.-.22*b2*dot(lean,lean)), root.y+lp.z+lean.y*b2*h);
vT=t; vW=transformed; vL=landLight(root); vTint=mix(mc*${map ? '1.' : near > 20 ? '.9' : '.6'},mc*mix(vec3(1.25,1.32,1.1),vec3(1.35,1.25,1.05),dry),t)*(.78+.44*off.w)*(.84+.36*gust);`.replace('transformed=', 'vec3 transformed='))
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(sin(blade.y+off.w*6.283)*.32,1.,cos(blade.y+off.w*6.283)*.32));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vTint; varying vec3 vW; varying float vL;')
        .replace('#include <color_fragment>', map ? 'diffuseColor.rgb*=.62/clamp(diffuseColor.a,.3,1.);' : 'diffuseColor.rgb=vTint;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        .replace('#include <opaque_fragment>', `vec3 vd=normalize(vW-cameraPosition); float bl=pow(max(dot(vd,${v3(SUN)}),0.),4.); outgoingLight+=reflectedLight.directDiffuse*vec3(1.25,1.15,.45)*bl*vT*2.4; outgoingLight*=vL*mix(${near > 20 ? '.95' : near ? '.62' : '.45'},${near > 20 ? '1.18' : '1.05'},smoothstep(0.,.55,vT)); if(!(dot(outgoingLight,vec3(1.))>1e-4)) discard;\n#include <opaque_fragment>`);
    };
    if (map) this.cutouts.push(m); m.customProgramCacheKey = () => 'grass' + tile + near + tall + !!map; return m;
  }
  rocks() {
    let g = new THREE.IcosahedronGeometry(1, 12); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const r = rng(31), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.4 + 5, v.y * 1.4 + v.z * 1.7 + 9, 5), q = .62 + Math.round(n * 7) / 7 * .38 + n * .37; v.multiplyScalar(q); v.y *= .62; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a4842, roughness: .95 }); mat.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO, vR0, vR1, vR2; varying float vUpp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vUpp=normal.y; { mat3 R=mat3(viewMatrix)*mat3(instanceMatrix); vR0=normalize(R[0]); vR1=normalize(R[1]); vR2=normalize(R[2]); }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO, vR0, vR1, vR2; varying float vUpp; uniform sampler2D uNoise;
float grit(vec3 p,vec3 w){ return texture2D(uNoise,p.zy).g*w.x+texture2D(uNoise,p.xz).g*w.y+texture2D(uNoise,p.xy).g*w.z; }
float face(vec3 p,vec3 w){ float c=grit(p*.55+.2,w); return grit(p*.9,w)*.55+grit(p*2.3,w)*.12-smoothstep(.035,.0,abs(c-.5))*.10; }`)
        .replace('#include <color_fragment>', `vec3 w=pow(abs(normalize(cross(dFdx(vO),dFdy(vO)))),vec3(3.)); w/=w.x+w.y+w.z; float a=grit(vO*1.3,w), b=grit(vO*2.7+.3,w), h0=face(vO,w), crack=smoothstep(.03,.0,abs(grit(vO*.55+.2,w)-.5));
          diffuseColor.rgb*=(.62+a*.66)*(.84+b*.32)*(1.-crack*.45); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.19,.14),smoothstep(.54,.72,grit(vO*.8+.6,w)*.75+b*.25)*.35); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.050,.062,.020)*(.8+b*.4),smoothstep(.42,.62,grit(vO*.6+.1,w)*.8+b*.2)*smoothstep(.25,.9,vUpp)*.85);`)
        .replace('#include <normal_fragment_maps>', `{ float e=.035; vec3 g=vec3(face(vO+vec3(e,0.,0.),w)-h0,face(vO+vec3(0.,e,0.),w)-h0,face(vO+vec3(0.,0.,e),w)-h0)/e; normal=normalize(normal-normalize(mat3(vR0,vR1,vR2)*g+1e-5)*min(length(g),1.4)*.30); }`); };
    const n = 46, m = new THREE.InstancedMesh(g, mat, n), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i < 3 ? 9 + i * 7 : 25 + Math.sqrt(r()) * 380, x = Math.cos(a) * d, z = Math.sin(a) * d, s = (.35 + r() * r() * 1.7) * (clear(x, z) ? 0 : 1); m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + s * .1, z), q.setFromEuler(e.set(r() * .5, r() * 6, r() * .5)), new THREE.Vector3(s, s * (.7 + r() * .5), s))); if (s > .6) this.solids.push({ x, z, r: s * .85 }); }
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; castersFirst(m); this.scene.add(m); this.rockMesh = m; g.computeBoundingSphere(); { const f = this.rockFar = new THREE.InstancedMesh(g.clone(), mat, n); f.castShadow = f.receiveShadow = true; f.frustumCulled = false; f.userData.far = .03; f.count = 0; castersFirst(f); this.scene.add(f); }
    for (let i = 0; i < n; i++) { const M = new THREE.Matrix4(); m.getMatrixAt(i, M); this.stones.push({ m: M, ball: g.boundingSphere.clone().applyMatrix4(M) }); }
  }
  setView(n) { this.view = VIEWS[n]; const g = this.view.grass; this.reach.value.set(g, g * (g < 100 ? .6 : .8)); this.lastSort = null; }
  setQuality(q) { this.quality = q; for (const r of this.rings) r.g.instanceCount = Math.floor(r.count * q); this.lastSort = null; }
  update(dt, hero, cam, fwd) {
    shared.uTime.value += dt; this.skyMesh.material.uniforms.time.value += dt; this.skyMesh.position.copy(cam);
    shared.uHero.value.copy(hero); shared.uCenter.value.set(cam.x + fwd.x * 8, 0, cam.z + fwd.z * 8);
    // the shadow map moves in whole texels of its own grid, so that edges stand still while he walks
    const s = this.sun, c = this.aim.set(hero.x + fwd.x * 14, hero.y, hero.z + fwd.z * 14), px = 2 * s.shadow.camera.right / s.shadow.mapSize.x, a = Math.round(c.dot(SIDE) / px) * px, b = Math.round(c.dot(RISE) / px) * px, d = Math.round(c.dot(SUN));
    s.target.position.set(0, 0, 0).addScaledVector(SIDE, a).addScaledVector(RISE, b).addScaledVector(SUN, d); s.position.copy(s.target.position).addScaledVector(SUN, 130); this.cull(cam);
  }
  // Draw only what the camera can see, plus what throws a shadow into the picture.
  cull(cam) {
    const E = this.eye; if (!E) return; E.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(E.projectionMatrix, E.matrixWorldInverse)); this.hidden.look(E.position);
    const R = this.sun.shadow.camera.right, T = this.sun.target.position, ta = T.dot(SIDE), tb = T.dot(RISE), H = this.hidden, far = Math.min(this.reach.value.x, 279), look = o => { const q = o.ball; return (this.frustum.intersectsSphere(q) && !H.ball(q) ? 1 : 0) + (Math.abs(q.center.dot(SIDE) - ta) < R + q.radius && Math.abs(q.center.dot(RISE) - tb) < R + q.radius ? 2 : 0); };
    let moved = !this.lastSort || this.lastSort.distanceToSquared(cam) > 64; for (const o of this.spots) { const n = look(o); if (n !== o.seen) { o.seen = n; moved = true; } } if (moved) this.sortTrees(cam);
    let rocks = false; for (const o of this.stones) { const n = look(o) + (o.ball.center.distanceToSquared(cam) > (this.view.tree * .5) ** 2 ? 4 : 0); if (n !== o.seen) { o.seen = n; rocks = true; } } if (rocks) for (const [m, w] of [[this.rockMesh, 0], [this.rockFar, 4]]) { const l = this.stones.filter(o => o.seen & 3 && (o.seen & 4) === w).sort((x, y) => (y.seen & 2) - (x.seen & 2)); l.forEach((o, i) => m.setMatrixAt(i, o.m)); m.count = l.length; m.casters = l.filter(o => o.seen & 2).length; m.instanceMatrix.needsUpdate = true; }
    const C = shared.uCenter.value, B = this.box; for (const p of this.patches) {
      const edge = p.far > 60 ? Math.min(p.far, far) : p.far; let on = false, close = 1e9; if (p.near < edge) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { // the same patch of grass repeats around the camera: is any copy of it in view?
        const t = p.tile, ox = (Math.floor((C.x - p.x) / t + .5) + i) * t, oz = (Math.floor((C.z - p.z) / t + .5) + j) * t, x0 = Math.max(p.x + ox, C.x - t / 2), x1 = Math.min(p.x + ox + p.w, C.x + t / 2), z0 = Math.max(p.z + oz, C.z - t / 2), z1 = Math.min(p.z + oz + p.w, C.z + t / 2); if (x1 <= x0 || z1 <= z0) continue;
        const nx = Math.max(x0 - C.x, 0, C.x - x1), nz = Math.max(z0 - C.z, 0, C.z - z1), fx = Math.max(Math.abs(x0 - C.x), Math.abs(x1 - C.x)), fz = Math.max(Math.abs(z0 - C.z), Math.abs(z1 - C.z)); if (nx * nx + nz * nz > edge * edge || fx * fx + fz * fz < p.near * p.near || bald(x0, z0, x1, z1)) continue;
        let lo = 1e9, hi = -1e9; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const h = landY(x0 + (x1 - x0) * a / 2, z0 + (z1 - z0) * b / 2); lo = Math.min(lo, h); hi = Math.max(hi, h); } const g = (hi - lo) * .4 + .3;
        B.min.set(x0 - 1.4, lo - g, z0 - 1.4); B.max.set(x1 + 1.4, hi + g + 1.6, z1 + 1.4); if (this.frustum.intersectsBox(B) && !H.box(B)) { on = true; close = Math.min(close, B.distanceToPoint(E.position)); }
      } p.m.visible = on; if (on && p.low) { const ix = close > p.easy * (this.view.tree / 70) ** .5 ? p.low : p.full; if (p.m.geometry.index !== ix) p.m.geometry.setIndex(ix); }
    }
    for (const k of this.chunks) { const n = Math.hypot(Math.max(0, Math.abs(cam.x - k.x) - k.r), Math.max(0, Math.abs(cam.z - k.z) - k.r)); k.m.geometry.setIndex(n > 190 ? this.coarse : this.fine); const b = k.m.geometry; b.boundingBox || b.computeBoundingBox(); k.m.visible = !H.box(b.boundingBox); }
  }
  smoothLeaves(on) { for (const m of this.cutouts) if (m.alphaToCoverage !== on) { m.alphaToCoverage = on; m.needsUpdate = true; } }
  collide(p, rad, air = false) { if (!air) stop(p, Math.max(rad, .3), rad < 0); for (const s of this.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + rad; if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } } const r = Math.hypot(p.x, p.z); if (r > LIMIT) { p.x *= LIMIT / r; p.z *= LIMIT / r; return true; } return false; }
}
// Leaves for the distance: one pair of cards in so many, each larger, so that the crown stays as full
function thinned(g, keep, grow) {
  const P = g.attributes.position, I = [], C = P.clone(), v = new THREE.Vector3(), c = new THREE.Vector3(); for (let q = 0; q + 8 <= P.count; q += 8 * keep) { c.set(0, 0, 0); for (let i = 0; i < 8; i++) c.add(v.fromBufferAttribute(P, q + i)); c.divideScalar(8); for (let i = 0; i < 8; i++) { v.fromBufferAttribute(P, q + i).sub(c).multiplyScalar(grow).add(c); C.setXYZ(q + i, v.x, v.y, v.z); } }
  const L = g.index.array; for (let i = 0; i < L.length; i += 3) if ((L[i] >> 3) % keep === 0) I.push(L[i], L[i + 1], L[i + 2]); const o = g.clone(); o.setAttribute('position', C); o.setIndex(I); return o;
}
const BURN_V = 'attribute vec2 aBurn; varying vec3 vB; varying vec2 vBurn;\n', BURN_SET = '\nvB=position; vBurn=aBurn;', BURN_F = `varying vec3 vB; varying vec2 vBurn;
float ash1(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float ash3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(ash1(i),ash1(i+vec3(1,0,0)),f.x),mix(ash1(i+vec3(0,1,0)),ash1(i+vec3(1,1,0)),f.x),f.y),mix(mix(ash1(i+vec3(0,0,1)),ash1(i+vec3(1,0,1)),f.x),mix(ash1(i+vec3(0,1,1)),ash1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ash(vec3 p){ return clamp(ash3(p*1.3)*.7+ash3(p*6.)*.3,.002,.998); }\n`;
const SWAY = `vec3 transformed=vec3(position); { vec3 wp=(instanceMatrix*vec4(position,1.)).xyz; float k=smoothstep(2.,12.,position.y)*.10+.02; transformed.x+=sin(uTime*1.1+wp.x*.25+wp.z*.2)*k+sin(uTime*4.3+wp.x*2.1+wp.y*1.7)*.035; transformed.z+=cos(uTime*.9+wp.z*.3)*k*.7+cos(uTime*3.7+wp.z*2.3)*.03; }`;
