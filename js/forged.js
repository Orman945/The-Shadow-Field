// The best armor and the best sword, forged out of fire: dragon heads, scales, horns and a river of lava. Sculpted, thinned in Blender and baked by tools/forge.
import * as THREE from 'three';
import { shared } from './world.js';
import { lava, burn } from './knight.js';
import { Aura, LOOKS } from './aura.js';
const LEVEL = [0, 0, .34, .54, .72], HEM = [0, 0, .22, .55, 1], under = (o, n) => { while (o && o.name !== n) o = o.parent; return !!o; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random;

// The colours, the relief and the glow are baked pictures; the red channel of the last one says where lava shows.
export function burning(m, k, wild = { value: 0 }) { // wild: how much fire runs over the plates, beside the lava in their cracks
  m.envMapIntensity = 1.25; m.normalScale.set(1, 1); for (const q of [m.map, m.normalMap, m.roughnessMap]) q.anisotropy = 4;
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; s.uniforms.uHeat = k; s.uniforms.uWild = wild; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=(modelMatrix*vec4(position,0.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform sampler2D uNoise; uniform float uTime, uHeat, uWild;')
      .replace('#include <emissivemap_fragment>', `float ember=texture2D(roughnessMap,vRoughnessMapUv).r, run=texture2D(uNoise,vec2(vO.x+vO.z,vO.y*.8+uTime*.05)*1.3).g; ember*=.62+.75*run;
totalEmissiveRadiance+=mix(vec3(1.7,.11,.004),vec3(3.9,.98,.07),smoothstep(.3,1.05,ember))*ember*ember*uHeat;
if(uWild>0.){ float a=texture2D(uNoise,vec2(vO.x+vO.z*.6,vO.y*.55-uTime*.34)*1.25).g, c=texture2D(uNoise,vec2(vO.z-vO.x*.5,vO.y*.8-uTime*.55)*2.6).r, rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),1.6); float f=smoothstep(.50,.92,a*.62+c*.38+rim*.30)*uWild*.75; totalEmissiveRadiance+=mix(vec3(.75,.05,.002),vec3(2.4,.42,.02),f*f)*f; }`);
  }; m.customProgramCacheKey = () => 'forged'; return m;
}

export class Forged {
  constructor(game, gltf, sword, flame) {
    this.g = game; const k = game.k; this.parts = []; this.e = 0; this.heat = { value: 1 }; this.wild = { value: 1 }; let mat; this.aura = new Aura(game, gltf, flame);
    const take = o => { mat ??= burning(o.material, this.heat, this.plain ? undefined : this.wild); const m = new THREE.Mesh(o.geometry, mat); m.scale.copy(o.scale); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m; };
    for (const o of gltf.scene.children) { const at = o.name.slice(2), m = take(o); k.n[at].add(m); this.parts.push(m); if (/L$/.test(at)) { const r = m.clone(); r.scale.x *= -1; k.n[at.slice(0, -1) + 'R'].add(r); this.parts.push(r); } } // the right side mirrors the left
    this.plain = []; k.root.traverse(o => { if (o.isMesh && (['steel', 'trim'].includes(o.material.name) || (o.material.name === 'void' && under(o, 'head'))) && !this.parts.includes(o)) { let p = o; while (p && !/^(hand[LR])$/.test(p.name)) p = p.parent; if (!p) this.plain.push(o); } }); // the old steel under it is not drawn, except the fingers
    mat = null; this.sword = take(sword.scene.children.find(o => o.name === 'a_sword')); this.sword.position.y = .055; this.old = [...k.sword.children]; k.sword.add(this.sword);
    this.set(1, 1);
  }
  set(armor, sword) { this.armor = armor; this.on = null; this.aura.set(armor); lava.value = LEVEL[armor]; const look = LOOKS[this.aura.style]; burn.value = HEM[armor] * (look.hem ?? 1); this.wild.value = look.plates ?? 1; for (const m of this.old) m.visible = sword < 4; this.sword.visible = sword >= 4; }
  update(dt) { // small flames on forearms, boots and the hem of the cape; none where they would hide the view
    const g = this.g, k = g.k, on = this.armor >= 4 && !k.broken && k.root.visible; if (on !== this.on) { this.on = on; for (const m of this.parts) m.visible = on; for (const m of this.plain) m.visible = !on; k.bulk = on ? .045 : 0; lava.value = on ? .3 : LEVEL[this.armor]; k.front.mesh && (k.front.mesh.visible = k.back.mesh.visible = !on); } if (!on) return;
    this.e += dt * 34 * g.blaze.q; while (this.e > 1) { this.e--; const q = R(), v = V(); if (q < .34) { v.set((R() - .5) * .06, -.02 - R() * .15, -.05).applyMatrix4(k.n[R() < .5 ? 'foreL' : 'foreR'].matrixWorld); } else if (q < .60) { v.set((R() - .5) * .08, -.06, (R() - .3) * .16).applyMatrix4(k.n[R() < .5 ? 'footL' : 'footR'].matrixWorld); } else { const c = k.cape; v.copy(c.p[c.p.length - 1 - (R() * c.w * 1.99 | 0)]); } const u = k.vel; g.blaze.add(v.x, v.y, v.z, u.x * .55 + (R() - .5) * .2, .45 + R() * .5, u.z * .55 + (R() - .5) * .2, .030, .075 + R() * .05, .22 + R() * .25, .85, 0, 1.5, 1.2); }
  }
}
