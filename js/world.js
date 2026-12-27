// The land: rolling terrain, wind-blown grass, scattered trees, sky, sun and drifting cloud shadows.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { shape, surface, stop, clear, cover, CASTLE, MOUNT, FOOT } from './layout.js';

export const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 24), THREE.MathUtils.degToRad(38));
export const SIZE = 1400, LIMIT = 430;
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

function coverTexture() { // how much grass, stone and bare earth there is
  const n = 1024, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4, c = cover((i + .5) / n * SIZE - SIZE / 2, (j + .5) / n * SIZE - SIZE / 2); d[k] = c[0] * 255; d[k + 1] = c[1] * 255; d[k + 2] = c[2] * 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---------- shared shader code ----------
export const shared = { uTime: { value: 0 }, uNoise: { value: null }, uHeight: { value: null }, uShade: { value: null }, uCover: { value: null }, uTurf: { value: null }, uHero: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() }, uStep: { value: 1 }, uShock: { value: new THREE.Vector4(0, 0, 9, 0) }, uBare: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) }, uFogA: { value: new THREE.Color() }, uFogB: { value: new THREE.Color() } };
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
// Aerial perspective: haze is warm toward the sun and blue away from it.
export function installFog(horizonAway, horizonSun) {
  const col = c => `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogPos;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogPos=mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogPos; uniform vec3 fogColor; uniform float fogDensity;
vec3 airlight(vec3 col, vec3 vp){ float d=length(vp); vec3 w=(vec4(vp/d,0.)*viewMatrix).xyz; float s=max(dot(w,${v3(SUN)}),0.);
 float f=1.-exp(-d*fogDensity); vec3 h=mix(${col(horizonAway)},${col(horizonSun)},.75*pow(s,5.)+.25*s); return mix(col,h,f*(.97-.12*(1.-f))); }
#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=airlight(gl_FragColor.rgb,vFogPos);\n#endif';
}

export class World {
  constructor(renderer, scene, trees) {
    this.scene = scene; this.quality = 1; this.solids = [];
    shared.uNoise.value = noiseTexture(); shared.uTurf.value = turfTexture(); shared.uCover.value = coverTexture();
    const hd = new Uint16Array(N1 * N1); for (let i = 0; i < H.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(H[i]);
    const ht = new THREE.DataTexture(hd, N1, N1, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true; shared.uHeight.value = ht;
    this.sky(renderer); this.placeTrees(trees); this.terrain(); this.mountains(); this.grass(); this.rocks();
  }
  sky(renderer) {
    const sky = this.skyMesh = new Sky(); sky.scale.setScalar(9000); const u = sky.material.uniforms;
    u.rayleigh.value = 1.5; u.mieCoefficient.value = .0042; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(SUN); u.sunSize.value = 1.5;
    u.cloudCoverage.value = .37; u.cloudDensity.value = .55; u.cloudElevation.value = .5; u.cloudScale.value = .00022;
    sky.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace(/gl_FragColor\s*=\s*vec4\(\s*([^;]+),\s*1(\.0)?\s*\);/, 'vec3 skyC=$1; float skL=dot(skyC,vec3(.3,.5,.2)); skyC=mix(vec3(skL),skyC,1.25); skyC*=.30; gl_FragColor=vec4(skyC*min(1.,26./max(max(skyC.r,skyC.g),skyC.b)),1.);'); if (!q.fragmentShader.includes('skyC')) console.warn('sky patch missed'); };
    const env = new THREE.Scene(); u.showSunDisc.value = 0; env.add(sky);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4d4a2c })); ground.position.y = -160; env.add(ground);
    const cam = new THREE.PerspectiveCamera(4, 1, 1, 20000), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType }), px = new Float32Array(64);
    const probe = (x, y, z) => { cam.position.set(0, 0, 0); cam.lookAt(x, y, z); cam.updateMatrixWorld(); renderer.setRenderTarget(rt); renderer.render(env, cam); renderer.readRenderTargetPixels(rt, 0, 0, 4, 4, px); renderer.setRenderTarget(null); let r = 0, g = 0, b = 0; for (let i = 0; i < 16; i++) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; } return new THREE.Color(r / 16, g / 16, b / 16); };
    const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(env, 0, 1, 20000).texture;
    const away = probe(-SUN.x, .035, -SUN.z).lerp(probe(-SUN.z, .035, SUN.x), .5), toward = probe(SUN.x, .05, SUN.z);
    this.horizon = [away.toArray(), toward.toArray()]; const lum = (c, t, tint, k) => c.multiplyScalar(t / (c.r * .3 + c.g * .5 + c.b * .2)).lerp(new THREE.Color(...tint), k); // keep the haze in the range the eye reads as distance
    installFog(lum(away, .60, [.52, .62, .72], .6), lum(toward, 1.15, [1.45, 1.12, .76], .65));
    this.scene.fog = new THREE.FogExp2(0xffffff, .00036);
    u.showSunDisc.value = 1; this.scene.add(sky);
    const sun = this.sun = new THREE.DirectionalLight(0xffdaa4, 6.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = c.bottom = -42; c.right = c.top = 42; c.near = 1; c.far = 260; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.2; this.scene.add(sun, sun.target);
    this.scene.environmentIntensity = 1.5;
  }
  placeTrees(gltf) {
    const G = {}; gltf.scene.traverse(o => { if (o.isMesh) G[o.name] = o; });
    const mats = {}; const matFor = o => mats[o.material.name] ??= this.treeMaterial(o.material);
    const r = rng(77), spots = [];
    const ok = (x, z, d) => Math.hypot(x, z) > 26 && spots.every(s => Math.hypot(s.x - x, s.z - z) > d);
    const put = (x, z, kind, s) => spots.push({ x, z, kind, s, a: r() * 6.28, tint: .8 + r() * .35 });
    put(-17, 31, 'oakB', 1.0); put(34, 52, 'oakA', .95);
    let guard = 0; while (spots.length < 74 && guard++ < 6000) { const a = r() * 6.28, d = 30 + Math.sqrt(r()) * 600, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ok(x, z, 38)) put(x, z, ['oakA', 'oakB', 'ash'][r() * 3 | 0], .7 + r() * .5); }
    const nT = spots.length; guard = 0; while (spots.length < nT + 60 && guard++ < 6000) { const a = r() * 6.28, d = 22 + Math.sqrt(r()) * 420, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ok(x, z, 9)) put(x, z, 'bush', .22 + r() * .26); }
    for (let i = spots.length - 1; i >= 0; i--) if (clear(spots[i].x, spots[i].z, spots[i].kind === 'bush' ? 0 : 3)) spots.splice(i, 1); // room for the castle, the mountain and the road
    this.spots = spots; this.inst = {};
    const mk = (key, geoName, n) => { this.inst[key] = ['wood', 'leaf'].map(p => { const src = G[geoName + '_' + p], m = new THREE.InstancedMesh(src.geometry, matFor(src), n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.geometry.setAttribute('aBurn', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); if (p === 'leaf') m.customDepthMaterial = this.leafDepth(src.material.map); this.scene.add(m); return m; }); };
    for (const k of ['oakA', 'oakB', 'ash']) { const n = spots.filter(s => s.kind === k).length; mk(k, k, n); mk(k + 'Far', k + 'Far', n); } mk('bush', 'bush', 60);
    for (const s of spots) { s.y = heightAt(s.x, s.z) - .12; s.m = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.a), new THREE.Vector3(s.s, s.s, s.s)); s.c = new THREE.Color(s.tint, s.tint, s.tint * .92); if (s.kind !== 'bush') this.solids.push({ x: s.x, z: s.z, r: .55 * s.s + .1 }); }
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
    m.customProgramCacheKey = () => 'tree' + leaf; return m;
  }
  sortTrees(p) { // swap detailed and light trees as the camera travels
    const n = {}; for (const k in this.inst) n[k] = 0;
    for (const s of this.spots) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (s.kind === 'bush' && d > 260) continue; const k = s.kind + (s.kind !== 'bush' && d > 85 * this.quality ? 'Far' : ''); for (const m of this.inst[k]) { m.setMatrixAt(n[k], s.m); m.setColorAt(n[k], s.c); m.geometry.attributes.aBurn.setXY(n[k], s.burn?.front || 0, s.burn?.gone || 0); } s.slot = [k, n[k]++]; }
    for (const k in this.inst) for (const m of this.inst[k]) { m.count = n[k]; m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aBurn.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.lastSort = p.clone();
  }
  scorch(s) { if (!s.slot) return; for (const m of this.inst[s.slot[0]]) { const a = m.geometry.attributes.aBurn; a.setXY(s.slot[1], s.burn.front, s.burn.gone); a.needsUpdate = true; } }
  terrainMaterial(far) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .75 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp;\n' + SHOCK).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=shock(position.xz)*.30; vW=(modelMatrix*vec4(position,1.)).xyz; vUp=normal.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vUp; uniform sampler2D uTurf, uCover;' + LAND)
        .replace('#include <color_fragment>', `float dry; vec3 mc=meadow(vW.xz,dry); float dist=length(vViewPosition);
          vec3 t1=texture2D(uTurf,vW.xz/2.3).rgb, t2=texture2D(uTurf,vW.zx/13.7+.2).rgb; vec3 tx=mix(t1*t2*12.,t2*4.,smoothstep(18.,80.,dist)); tx=mix(tx,vec3(1.),smoothstep(120.,420.,dist)*.75);
          float soil=smoothstep(.60,.72,texture2D(uNoise,vW.xz/37.).g)*(1.-smoothstep(40.,140.,dist))*.6;
          diffuseColor.rgb=mix(mc*mix(1.05,.86,smoothstep(30.,140.,dist)),vec3(.105,.078,.046),soil)*clamp(tx,.4,1.9)*mix(.85,1.,smoothstep(12.,75.,dist));
          ${far ? '' : `vec3 cv=texture2D(uCover,vW.xz/${SIZE.toFixed(1)}+.5).rgb; float cn=texture2D(uNoise,vW.xz/5.3).b, cm=texture2D(uNoise,vW.xz/19.).g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.150,.112,.070)*(.55+cn*.6+cm*.4),cv.b);
          vec2 cq=mat2(.5,.866,-.866,.5)*vW.xz/.62; cq.x+=.5*step(1.,mod(cq.y,2.)); vec2 cf=abs(fract(cq)-.5); float joint=smoothstep(.36,.49,max(cf.x,cf.y)+(cn-.5)*.12)*(1.-smoothstep(25.,70.,dist)), slab=fract(sin(dot(floor(cq),vec2(12.9,78.2)))*437.5);
          vec3 stone=vec3(.135,.124,.108)*(.55+cm*.55+cn*.25)*(.82+slab*.36*(1.-smoothstep(30.,90.,dist)))*(1.-joint*.62); stone=mix(vec3(.150,.140,.125)*(.35+cn*.9+cm*.3),stone,smoothstep(.90,.985,vUp)); diffuseColor.rgb=mix(diffuseColor.rgb,stone,smoothstep(.35,.65,cv.g+(cn-.5)*.3));`}
          ${far ? `float rk=smoothstep(.93,.80,vUp+(texture2D(uNoise,vW.xz/160.).g-.5)*.12); diffuseColor.rgb=mix(diffuseColor.rgb*.85,vec3(.17,.16,.15)*(.6+.8*texture2D(uNoise,vW.xz/90.+vW.y/120.).b),rk); float wood=smoothstep(.52,.60,texture2D(uNoise,vW.xz/420.).g)*(1.-rk)*smoothstep(300.,120.,vW.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.042,.016),wood*.85); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.82,.86),smoothstep(330.,430.,vW.y+60.*(texture2D(uNoise,vW.xz/300.).b-.5)));` : ''}`)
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
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.scene.add(m);
    }
  }
  mountains() {
    const A = 420, R = 54, P = [], I = [];
    for (let j = 0; j <= R; j++) { const t = j / R, r = 640 + 6400 * Math.pow(t, 1.7); for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, landHeight(x, z) - (r < 1010 ? 3.5 : 0) * (1 - smooth(690, 1010, r)), z); } }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); this.scene.add(new THREE.Mesh(g, this.terrainMaterial(true)));
  }
  // Grass is one tile of blades per ring, wrapped around the camera in the vertex shader, so the field never ends.
  grass() {
    this.rings = [];
    const tuft = (blades, segs, w) => { const P = [], B = [], I = [], r = rng(blades * 7 + segs); for (let b = 0; b < blades; b++) { const a = r() * 6.28, o = r() * .12, ox = Math.cos(a) * o, oz = Math.sin(a) * o, f = r() * 6.28, h = .65 + r() * .5, base = P.length / 3; for (let s = 0; s <= segs; s++) { const t = s / segs, ww = w * (1 - t * t) * .5; if (s === segs) { P.push(ox, h, oz); B.push(t, f, 0); } else { P.push(ox - Math.cos(f) * ww, t * h, oz - Math.sin(f) * ww, ox + Math.cos(f) * ww, t * h, oz + Math.sin(f) * ww); B.push(t, f, -1, t, f, 1); } } for (let s = 0; s < segs; s++) { const k = base + s * 2; if (s === segs - 1) I.push(k, k + 1, k + 2); else I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } return { P, B, I }; };
    const add = (tile, count, geo, near, farR, tall, map) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(geo.P, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(geo.B, 3)); if (geo.U) g.setAttribute('uv', new THREE.Float32BufferAttribute(geo.U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(geo.P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(geo.I);
      const o = new Float32Array(count * 4), r = rng(count); for (let i = 0; i < o.length; i += 4) { o[i] = r() * tile; o[i + 1] = r() * tile; o[i + 2] = r(); o[i + 3] = r(); } g.setAttribute('off', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = count;
      const m = new THREE.Mesh(g, this.grassMaterial(tile, near, farR, tall, map)); m.frustumCulled = false; m.receiveShadow = true; this.scene.add(m); this.rings.push({ g, count, m });
    };
    add(28, 30000, tuft(4, 3, .021), 0, 13.6, .50);
    add(90, 42000, tuft(4, 2, .048), 8.5, 44, .52);
    add(280, 42000, tuft(4, 1, .19), 30, 139, .56);
    const card = cell => { const P = [], B = [], U = [], I = []; for (let k = 0; k < 2; k++) { const f = k * 1.57, c = Math.cos(f) * .2, s = Math.sin(f) * .2, b = k * 4; P.push(-c, 0, -s, c, 0, s, -c, 1, -s, c, 1, s); B.push(0, f, 0, 0, f, 0, 1, f, 0, 1, f, 0); U.push(cell / 4, 0, (cell + 1) / 4, 0, cell / 4, 1, (cell + 1) / 4, 1); I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } return { P, B, U, I }; };
    const atlas = plantAtlas(); add(90, 4600, card(0), 0, 44, .82, atlas); add(80, 900, card(1), 0, 39, .56, atlas); add(80, 700, card(2), 0, 39, .66, atlas); add(90, 3000, card(3), 0, 44, .74, atlas);
  }
  grassMaterial(tile, near, farR, tall, map) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: map || null, alphaTest: map ? .4 : 0, envMapIntensity: .7 });
    const F = n => n.toFixed(3);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 off; attribute vec3 blade; uniform sampler2D uHeight, uCover; uniform vec3 uCenter; varying float vT; varying vec3 vTint; varying vec3 vW; varying float vL; uniform float uStep; uniform vec3 uBare[8];` + SHOCK + LAND)
        .replace('#include <begin_vertex>', `
vec2 root=mod(off.xy-uCenter.xz,${F(tile)})+uCenter.xz-${F(tile / 2)}; float cd=distance(root,uCenter.xz);
float gone=smoothstep(${F(farR)},${F(farR * .8)},cd+off.z*${F(farR * .12)})${near ? `*smoothstep(${F(near * .8)},${F(near * 1.25)},cd+off.w*${F(near * .2)})` : ''}; gone*=smoothstep(.15,.9,texture2D(uCover,root/${SIZE.toFixed(1)}+.5).r+(off.z-.5)*.3);
float hgt=texture2D(uHeight,((root+${F(SIZE / 2)})/${F(CELL)}+.5)/${F(N1)}).r, dry; vec3 mc=meadow(root,dry);
float lush=texture2D(uNoise,root/23.).g, h=${F(tall)}*(.45+.75*off.z)*(.55+.95*lush)*gone;
float ca=cos(off.w*6.283), sa=sin(off.w*6.283); vec3 lp=position; lp.xz=mat2(ca,-sa,sa,ca)*lp.xz*smoothstep(0.,.25,gone)*(${map ? '1.' : '.75+.6*off.z'}); float t=blade.x;
vec2 wq=root/46.-uTime*vec2(.085,.05); float gust=texture2D(uNoise,wq).r, flut=sin(uTime*(3.+off.z*2.5)+off.w*40.+root.x*.6);
vec2 lean=vec2(cos(off.z*50.),sin(off.z*50.))*.30+vec2(.86,.5)*(gust*1.5-.45)+flut*.05;
vec2 away=root-uHero.xz; float hd=length(away), press=(1.-smoothstep(.15*uStep,.85*uStep,hd))*step(abs(hgt-uHero.y),1.5); lean+=away/max(hd,.05)*press*1.6; h*=1.-press*.55;
float sk=shock(root); hgt+=sk*.30; lean+=normalize(root-uShock.xy+.001)*sk*1.7;
for(int i=0;i<8;i++) if(uBare[i].z>0.){ vec2 bv=root-uBare[i].xy; float bd=length(bv)/uBare[i].z, bp=1.-smoothstep(.62,1.12,bd+(off.w-.5)*.34); h*=1.-bp*.90; lean+=bv/max(length(bv),.05)*bp*1.4; }
float b2=t*t; transformed=vec3(root.x+lp.x+lean.x*b2*h, hgt+lp.y*h*(1.-.22*b2*dot(lean,lean)), root.y+lp.z+lean.y*b2*h);
vT=t; vW=transformed; vL=landLight(root); vTint=mix(mc*${map ? '1.' : near > 20 ? '.9' : '.6'},mc*mix(vec3(1.25,1.32,1.1),vec3(1.35,1.25,1.05),dry),t)*(.78+.44*off.w);`.replace('transformed=', 'vec3 transformed='))
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(sin(blade.y+off.w*6.283)*.32,1.,cos(blade.y+off.w*6.283)*.32));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vTint; varying vec3 vW; varying float vL;')
        .replace('#include <color_fragment>', map ? 'diffuseColor.rgb*=.62/clamp(diffuseColor.a,.3,1.);' : 'diffuseColor.rgb=vTint;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        .replace('#include <opaque_fragment>', `vec3 vd=normalize(vW-cameraPosition); float bl=pow(max(dot(vd,${v3(SUN)}),0.),4.); outgoingLight+=reflectedLight.directDiffuse*vec3(1.25,1.15,.45)*bl*vT*2.4; outgoingLight*=vL*mix(${near > 20 ? '.95' : near ? '.62' : '.45'},${near > 20 ? '1.18' : '1.05'},smoothstep(0.,.55,vT)); if(!(dot(outgoingLight,vec3(1.))>1e-4)) discard;\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'grass' + tile + near + tall + !!map; return m;
  }
  rocks() {
    let g = new THREE.IcosahedronGeometry(1, 12); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g); const r = rng(31), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.4 + 5, v.y * 1.4 + v.z * 1.7 + 9, 5), q = .62 + Math.round(n * 7) / 7 * .38 + n * .37; v.multiplyScalar(q); v.y *= .62; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a4842, roughness: .95 }); mat.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vUpp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vUpp=normal.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vUpp; uniform sampler2D uNoise;').replace('#include <color_fragment>', 'float a=texture2D(uNoise,vO.xy*.9).b, b=texture2D(uNoise,vO.zy*.5+.3).g, l=texture2D(uNoise,vO.xz*1.3).r; diffuseColor.rgb*=.35+a*.6+b*.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.060,.026),smoothstep(.40,.75,l*.6+a*.4)*smoothstep(.0,.9,vUpp)*.75);'); };
    const n = 46, m = new THREE.InstancedMesh(g, mat, n), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i < 3 ? 9 + i * 7 : 25 + Math.sqrt(r()) * 380, x = Math.cos(a) * d, z = Math.sin(a) * d, s = (.35 + r() * r() * 1.7) * (clear(x, z) ? 0 : 1); m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + s * .1, z), q.setFromEuler(e.set(r() * .5, r() * 6, r() * .5)), new THREE.Vector3(s, s * (.7 + r() * .5), s))); if (s > .6) this.solids.push({ x, z, r: s * .85 }); }
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
  }
  setQuality(q) { this.quality = q; for (const r of this.rings) r.g.instanceCount = Math.floor(r.count * q); this.lastSort = null; }
  update(dt, hero, cam, fwd) {
    shared.uTime.value += dt; this.skyMesh.material.uniforms.time.value += dt; this.skyMesh.position.copy(cam);
    shared.uHero.value.copy(hero); shared.uCenter.value.set(cam.x + fwd.x * 8, 0, cam.z + fwd.z * 8);
    const s = this.sun, step = 84 / 2048 * 8, x = Math.round(hero.x / step) * step, z = Math.round(hero.z / step) * step, y = Math.round(hero.y / step) * step;
    s.target.position.set(x + fwd.x * 14 | 0, y, z + fwd.z * 14 | 0); s.position.copy(s.target.position).addScaledVector(SUN, 130);
    if (!this.lastSort || this.lastSort.distanceToSquared(cam) > 64) this.sortTrees(cam);
  }
  collide(p, rad, air = false) { if (!air) stop(p, Math.max(rad, .3), rad < 0); for (const s of this.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + rad; if (d < m && d > 1e-4) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } } const r = Math.hypot(p.x, p.z); if (r > LIMIT) { p.x *= LIMIT / r; p.z *= LIMIT / r; return true; } return false; }
}
const BURN_V = 'attribute vec2 aBurn; varying vec3 vB; varying vec2 vBurn;\n', BURN_SET = '\nvB=position; vBurn=aBurn;', BURN_F = `varying vec3 vB; varying vec2 vBurn;
float ash1(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
float ash3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(ash1(i),ash1(i+vec3(1,0,0)),f.x),mix(ash1(i+vec3(0,1,0)),ash1(i+vec3(1,1,0)),f.x),f.y),mix(mix(ash1(i+vec3(0,0,1)),ash1(i+vec3(1,0,1)),f.x),mix(ash1(i+vec3(0,1,1)),ash1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float ash(vec3 p){ return clamp(ash3(p*1.3)*.7+ash3(p*6.)*.3,.002,.998); }\n`;
const SWAY = `vec3 transformed=vec3(position); { vec3 wp=(instanceMatrix*vec4(position,1.)).xyz; float k=smoothstep(2.,12.,position.y)*.10+.02; transformed.x+=sin(uTime*1.1+wp.x*.25+wp.z*.2)*k+sin(uTime*4.3+wp.x*2.1+wp.y*1.7)*.035; transformed.z+=cos(uTime*.9+wp.z*.3)*k*.7+cos(uTime*3.7+wp.z*2.3)*.03; }`;
