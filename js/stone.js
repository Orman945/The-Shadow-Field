// What the castle and the mountain are made of: eight painted surfaces in one stack, and the collector that builds big models out of simple pieces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './world.js';
export const RUBBLE = 0, ASHLAR = 1, COBBLE = 2, SLAB = 3, SLATE = 4, PLASTER = 5, WOOD = 6, CLIFF = 7, TILE = [4, 3, 3, 5, 3, 4, 2, 9]; // metres that one picture covers
export const IRON = [.10, .10, .11], N = 8;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp;

const stack = (data, size, srgb) => { const t = new THREE.DataArrayTexture(data, size, size, N); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = srgb ? 4 : 2; t.needsUpdate = true; return t; };
// pics: 'castle/3_color' and so on -> picture. The lowest row comes first, so up in the picture is up on the wall.
export class Skins {
  constructor(pics) {
    const read = (kind, size) => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * N); x.translate(0, size); x.scale(1, -1); for (let i = 0; i < N; i++) { x.drawImage(pics[`castle/${i}_${kind}`], 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, i * size * size * 4); } return out; };
    this.color = { value: stack(read('color', 1024), 1024, true) }; this.relief = { value: stack(read('relief', 512), 512, false) }; this.pics = pics; this.emblem = pics['castle/emblem']; this.fire = { value: 0 };
  }
  // cut stone, wood, plaster and iron. inside: no sun, only fires and painted light
  worked(inside) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: inside ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = s => {
      this.bind(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aSkin; varying vec4 vSkin; varying vec3 vO, vN0; ${inside ? 'attribute vec4 aGlow; varying vec4 vGlow;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvSkin=aSkin; vO=position; vN0=normal; ${inside ? 'vGlow=aGlow;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + 'varying vec4 vSkin; varying vec3 vO, vN0;' + (inside ? 'varying vec4 vGlow;' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
float ly=floor(vSkin.z+.5), iron=step(.5,vSkin.w)*step(vSkin.w,1.5), glass=step(1.5,vSkin.w); vec3 tx=texture(uSkin,vec3(vSkin.xy,ly)).rgb, rl=texture(uRelief,vec3(vSkin.xy,ly)).rgb;
float big=texture2D(uNoise,(vO.xz+vO.y*vec2(.7,.3))/23.).g, mid=texture2D(uNoise,(vO.zx+vO.yy*vec2(.9,.6))/6.1).b, stone=step(ly,3.5)*(1.-iron);
diffuseColor.rgb*=mix(tx,vec3(dot(tx,vec3(.4)))+.5,iron)*${inside ? '1.' : 'vec3(.80,.77,.74)'}*(.55+big*.5+mid*.30);
${inside ? '' : `float foot=vO.y-(${(1.5).toFixed(1)}), damp=smoothstep(2.6,0.,foot+mid*1.4)*step(-.3,foot)+smoothstep(4.5,0.,vO.y+6.5+mid*2.)*step(foot,-.3), moss=stone*smoothstep(.50,.66,mid*.55+big*.45+damp*.17+max(0.,vN0.y)*.05-step(ly,3.5)*step(2.5,ly)*.2-step(ly,2.5)*step(1.5,ly)*.2);
diffuseColor.rgb*=1.-damp*.42*stone; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.085,.030)*(.5+tx.g*2.2),moss*.75);`}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(rl.b,.25,1.),.42+mid*.3,iron);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=iron*.75;')
        .replace('#include <normal_fragment_maps>', 'normal=tilted(normal,-vViewPosition,vSkin.xy,(rl.rg*2.-1.)*(1.-iron*.8)*(1.-glass));')
        .replace('#include <emissivemap_fragment>', `if(glass>.5){ totalEmissiveRadiance+=vec3(2.6,1.15,.32)*(.55+.45*big)*vColor.r*${inside ? '1.' : '.55'}; diffuseColor.rgb*=.1; }${inside ? '' : ' if(vO.x>4.7&&vO.x<13.&&vO.z>26.&&vO.z<39.){ vec3 fv=vO-vec3(9.6,3.4,31.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(2.6,1.0,.26)*(.86+.14*sin(uTime*9.)*sin(uTime*5.3))/(1.+dot(fv,fv)*.28); }'}`);
      if (inside) dim(s, 'vGlow');
    }; m.customProgramCacheKey = () => 'worked' + !!inside; return m;
  }
  // natural rock, from three sides. aRock: shade in the corners, daylight, wetness. inside: also painted light
  rock({ layer = CLIFF, scale = 1, tint = [1, 1, 1], inside = false, wet = true, thin = false, deep = .85, own = null } = {}) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, color: new THREE.Color(...tint), side: thin ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = s => {
      this.bind(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aRock; varying vec4 vRock; varying vec3 vO, vN0; ${inside ? 'attribute vec4 aGlow; varying vec4 vGlow;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRock=aRock; vO=position; vN0=normal; ${inside ? 'vGlow=aGlow;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', HEAD + 'varying vec4 vRock; varying vec3 vO, vN0;' + (inside ? 'varying vec4 vGlow;' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
vec3 fn=normalize(vN0), w=pow(abs(fn),vec3(6.)); w/=w.x+w.y+w.z; float ts=${(scale / TILE[layer]).toFixed(4)}; vec2 qx=vO.zy*ts, qy=vO.xz*ts+.37, qz=vO.xy*ts+.61;
vec3 tx=vec3(0.), rl=vec3(0.); vec2 tl=vec2(0.); float ly=${layer}.;
if(w.x>.04){ tx+=w.x*texture(uSkin,vec3(qx,ly)).rgb; rl+=w.x*texture(uRelief,vec3(qx,ly)).rgb; } if(w.y>.04){ tx+=w.y*texture(uSkin,vec3(qy,ly)).rgb; rl+=w.y*texture(uRelief,vec3(qy,ly)).rgb; } if(w.z>.04){ tx+=w.z*texture(uSkin,vec3(qz,ly)).rgb; rl+=w.z*texture(uRelief,vec3(qz,ly)).rgb; }
${own ? 'if(vRock.a<.5) tx=mix(textureLod(uSkin,vec3(qx,ly),9.).rgb,tx,.38);' : ''}
float big=texture2D(uNoise,(vO.xz+vO.y*vec2(.6,.4))/47.).g, mid=texture2D(uNoise,(vO.zx+vO.yy*vec2(.9,.6))/9.).b; diffuseColor.rgb*=tx*(.60+big*.55+mid*.28);
${wet ? `diffuseColor.rgb*=1.-vRock.b*.5; float up=smoothstep(.55,.85,fn.y)*vRock.g; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.090,.035)*(.4+tx.g*2.),up*smoothstep(.42,.60,mid*.6+big*.4)*${inside ? '.35' : '.8'});` : ''}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(rl.b,.62,1.)*(1.-vRock.b*${wet ? '.45' : '0.'});`)
        .replace('#include <normal_fragment_maps>', '{ vec2 q=w.x>w.y&&w.x>w.z?qx:w.y>w.z?qy:qz; normal=tilted(normal,-vViewPosition,q,(texture(uRelief,vec3(q,ly)).rg*2.-1.)*' + deep.toFixed(2) + (own ? '*mine' : '') + '); }')
        .replace('#include <opaque_fragment>', `outgoingLight*=mix(1.,vRock.r,.75);\n#include <opaque_fragment>`);
      if (own) { // pictures of its own for what is seen from outside, made with the model: which way the rock faces, and how light it is
        s.uniforms.uOwnN = { value: own[0] }; s.uniforms.uOwnC = { value: own[1] }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn=uv;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOwn; uniform sampler2D uOwnN, uOwnC; uniform mat3 normalMatrix;').replace('{ vec2 q=w.x>w.y', 'float mine=vRock.a<.5?.45:1.; if(vRock.a<.5){ normal=normalize(normalMatrix*(texture2D(uOwnN,vOwn).xyz*2.-1.)); diffuseColor.rgb*=texture2D(uOwnC,vOwn).rgb*2.; }\n{ vec2 q=w.x>w.y');
      }
      if (inside) dim(s, 'vGlow', 'vRock.r');
    }; m.customProgramCacheKey = () => ['rock', layer, scale, inside, wet, deep, !!own].join(); return m;
  }
  own(...names) { return names.map(n => { const t = new THREE.Texture(this.pics['castle/' + n]); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }); }
  bind(s) { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS); s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; s.uniforms.uSkin = this.color; s.uniforms.uRelief = this.relief; s.uniforms.uHeat = this.fire; }
}
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=smoothstep(-.02,.22,dot(nonPerturbedNormal,directLight.direction));'); // what faces away from the sun stays in the shade, however rough it is
const HEAD = `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uSkin, uRelief; uniform sampler2D uNoise; uniform float uTime, uHeat;
vec3 tilted(vec3 n, vec3 e, vec2 q, vec2 t){ vec3 a=dFdx(e), b=dFdy(e); vec2 c=dFdx(q), d=dFdy(q); vec3 x=cross(b,n), y=cross(n,a), T=x*c.x+y*d.x, B=x*c.y+y*d.y; float k=max(dot(T,T),dot(B,B)); if(k<1e-20) return n; k=inversesqrt(k); return normalize(T*t.x*k+B*t.y*k+n*sqrt(max(.05,1.-dot(t,t)))); }
`;
// aGlow.a is how much of the sky and sun gets here; the rest is painted light, which flickers a little and grows with the king's anger
function dim(s, g, ao = '1.') {
  s.fragmentShader = s.fragmentShader.replace('directLight.color*=smoothstep', `directLight.color*=${g}.a*smoothstep`)
    .replace('#include <opaque_fragment>', `outgoingLight=reflectedLight.directDiffuse+reflectedLight.directSpecular+(reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular)*${g}.a*mix(1.,${ao},.75)+totalEmissiveRadiance+(diffuseColor.rgb+.02)*${g}.rgb*(.55+.45*max(0.,dot(normal,normalize(vViewPosition))))*(.93+.07*sin(uTime*6.3+vO.x*.4)*sin(uTime*2.9+vO.z*.3))*mix(1.,${ao},.9);\n#include <opaque_fragment>`);
}

// Collects pieces into one model. In local axes x is l, y is up and z is s. A tint is a number or a colour; kind 1 is iron, 2 a lit window.
export class Pile {
  constructor(light) { this.g = []; this.light = light; }
  put(g, skin, tint = 1, { m, uv, kind = 0, glow } = {}) {
    g = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'uv' && !(a === 'normal' && uv)) g.deleteAttribute(a); if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = p.count, k = new Float32Array(n * 4), c = new Float32Array(n * 3), q = g.attributes.normal, t = TILE[skin], col = typeof tint === 'number' ? [tint, tint, tint] : tint, w = g.attributes.uv;
    for (let i = 0; i < n; i += 3) { const x = Math.abs(q.getX(i) + q.getX(i + 1) + q.getX(i + 2)), y = Math.abs(q.getY(i) + q.getY(i + 1) + q.getY(i + 2)), z = Math.abs(q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)); for (let j = i; j < i + 3; j++) { let u, v; if (uv) { u = w.getX(j) * uv[0]; v = w.getY(j) * uv[1] + (uv[2] || 0); } else if (y > x && y > z) { u = p.getX(j); v = p.getZ(j); } else if (x > z) { u = p.getZ(j); v = p.getY(j); } else { u = p.getX(j); v = p.getY(j); } k.set([u / t, v / t, skin, kind], j * 4); c.set(col, j * 3); } }
    if (w) g.deleteAttribute('uv'); g.setAttribute('aSkin', new THREE.BufferAttribute(k, 4)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (m) g.applyMatrix4(m);
    if (this.light) { const L = new Float32Array(n * 4), P = g.attributes.position; for (let i = 0; i < n; i++) L.set(glow || this.light(P.getZ(i), P.getY(i), P.getX(i)), i * 4); g.setAttribute('aGlow', new THREE.BufferAttribute(L, 4)); } this.g.push(g); return this;
  }
  box(s0, s1, l0, l1, y0, y1, skin, tint, o) { const g = new THREE.BoxGeometry(l1 - l0, y1 - y0, s1 - s0); g.translate((l0 + l1) / 2, (y0 + y1) / 2, (s0 + s1) / 2); return this.put(g, skin, tint, o); }
  // six faces from eight corners, bottom then top, each round the same way: [l, y, s]
  hexa(b, t, skin, tint, o) { const P = [], f = (a, c, d, e) => P.push(...a, ...c, ...d, ...a, ...d, ...e); f(t[0], t[1], t[2], t[3]); f(b[3], b[2], b[1], b[0]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f(b[i], b[j], t[j], t[i]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return this.put(g, skin, tint, o); }
  // a flat sheet with its picture running from a to b, and up from a to d
  sheet(a, b, c, d, skin, tint, o) { const L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), g = new THREE.BufferGeometry(), t = TILE[skin], w = L(a, b), h = L(a, d); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); g.computeVertexNormals(); return this.put(g, skin, tint, { uv: [w, h], ...o }); }
  tube(s, l, y0, y1, r0, r1, skin, tint, n = 10, o = {}) { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n); g.translate(0, (y1 - y0) / 2, 0); return this.put(g, skin, tint, { uv: [Math.max(1, Math.round(Math.max(r0, r1) * 6.283 / TILE[skin])) * TILE[skin], y1 - y0, y0], m: new THREE.Matrix4().makeTranslation(l, y0, s), ...o }); }
  rod([l0, y0, s0], [l1, y1, s1], r, skin, tint, n = 6, o = {}) { const a = V(l0, y0, s0), d = V(l1, y1, s1).sub(a), h = d.length(), g = new THREE.CylinderGeometry(o.r1 ?? r, r, h, n, 1, !!o.open); g.translate(0, h / 2, 0); return this.put(g, skin, tint, { uv: [Math.max(.4, r * 6.283), h], ...o, m: new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)) }); }
  beam([l0, y0, s0], [l1, y1, s1], w, skin, tint, o = {}) { const a = V(l0, y0, s0), d = V(l1, y1, s1).sub(a), h = d.length(), g = new THREE.BoxGeometry(w, h, o.w1 ?? w); g.translate(0, h / 2, 0); return this.put(g, skin, tint, { ...o, m: new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)) }); }
  mesh(mat) { const m = new THREE.Mesh(mergeGeometries(this.g), mat); m.castShadow = m.receiveShadow = true; this.g = []; return m; }
}
// A carved model from a file, made ready for rock()
export function carved(gltf, name) { const o = gltf.scene.getObjectByName(name) || gltf.scene.children[0]; o.updateMatrixWorld(true); const g = o.geometry.clone(), p = g.attributes.position, n = p.count, P = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); P.set([v.x, v.y, v.z], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const c = g.attributes.color; if (c) { g.setAttribute('aRock', c); g.deleteAttribute('color'); } else { const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w.set([1, 1, 0, 1], i * 4); g.setAttribute('aRock', new THREE.BufferAttribute(w, 4)); } g.computeBoundingSphere(); return g; }
export { V, lerp };
