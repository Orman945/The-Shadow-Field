// The best armor and the best sword, forged out of fire: dragon heads, scales, horns and a river of lava. Carved by tools/castle/forged.py.
import * as THREE from 'three';
import { shared } from './world.js';
import { lava, LAVA, CELLS } from './knight.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random;

function forgedMaterial() { // aForge: glow, shade, horn, bright metal
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: .7, envMapIntensity: 1.1, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uNoise = shared.uNoise; s.uniforms.uTime = shared.uTime; s.uniforms.uLava = lava; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aForge; varying vec4 vF; varying vec3 vO, vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aForge; vO=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vF; varying vec3 vO, vON; uniform sampler2D uNoise; uniform float uTime;
vec3 tri(vec3 p){ vec3 w=pow(abs(normalize(vON)),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(uNoise,p.zy).rgb*w.x+texture2D(uNoise,p.xz).rgb*w.y+texture2D(uNoise,p.xy).rgb*w.z; }
${CELLS}${LAVA}`)
      .replace('#include <color_fragment>', `vec3 n1=tri(vO*2.1), n2=tri(vO*7.7), st=tri(vO*vec3(16.,2.2,16.)); float horn=vF.b, metal=vF.a, body=(1.-horn)*(1.-metal);
diffuseColor.rgb=vec3(.034,.032,.032)*(.35+n1.g*.9+n2.b*.7)*body+vec3(.150,.120,.090)*(.35+st.g*1.1+n2.b*.4)*horn+vec3(.155,.150,.150)*(.6+st.b*.7)*metal; diffuseColor.rgb*=mix(.30,1.15,vF.g);
float vein=lavaAt(vO*.85,.58)*(1.-metal)*(1.-horn)*mix(1.,.45,smoothstep(.2,.9,vF.g)), hot=vF.r*(.40+1.1*texture2D(uNoise,vec2(vO.x*5.+vO.z*3.,vO.y*2.6-uTime*.30)).g); diffuseColor.rgb*=1.-clamp(vein+hot,0.,1.)*.8;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(.62,.30,metal)+(n2.g-.5)*.35+horn*.15,.2,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(.55,.95,metal)*(1.-horn*.9);')
      .replace('#include <normal_fragment_maps>', '{ vec3 e=vec3(.012,0.,0.); float h0=tri(vO*6.).g; vec3 gd=vec3(tri((vO+e.xyy)*6.).g-h0,tri((vO+e.yxy)*6.).g-h0,tri((vO+e.yyx)*6.).g-h0); normal=normalize(normal-mat3(viewMatrix)*gd*(1.1-metal*.9)); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=mix(vec3(1.3,.12,.008),vec3(3.6,.85,.07),clamp(vein*.8+hot*.75-.25,0.,1.))*max(vein,hot)*(.8+.2*sin(uTime*2.3+vO.y*9.));');
  }; m.customProgramCacheKey = () => 'forged'; return m;
}

export class Forged {
  constructor(game, gltf) {
    this.g = game; const k = game.k, mat = forgedMaterial(); this.parts = []; this.e = 0; gltf.scene.updateMatrixWorld(true);
    for (const o of [...gltf.scene.children]) { const g = o.geometry; g.setAttribute('aForge', g.attributes.color); g.deleteAttribute('color'); const m = new THREE.Mesh(g, mat); m.position.copy(o.position); m.scale.copy(o.scale); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const at = o.name.slice(2);
      // the numbers in the file are small steps: turn them into metres, because the veins are drawn by place
      const p = g.attributes.position, P = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).multiply(o.scale).add(o.position); P.set([v.x, v.y, v.z], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.position.set(0, 0, 0); m.scale.set(1, 1, 1);
      if (at === 'sword') { this.old = [...k.sword.children]; m.position.y = .055; k.sword.add(m); this.sword = m; } else { k.n[at].add(m); this.parts.push(m); } }
    this.set(1, 1);
  }
  set(armor, sword) { this.armor = armor; lava.value = [0, 0, .28, .52, .72][armor]; for (const m of this.old) m.visible = sword < 4; this.sword.visible = sword >= 4; }
  update(dt) { // small flames on forearms, boots and the hem of the cape; none where they would hide the view
    const g = this.g, k = g.k, on = this.armor >= 4 && !k.broken && k.root.visible; if (on !== this.on) { this.on = on; for (const m of this.parts) m.visible = on; } if (!on) return;
    this.e += dt * 34 * g.blaze.q; while (this.e > 1) { this.e--; const q = R(), v = V(); if (q < .34) { v.set((R() - .5) * .06, -.02 - R() * .15, -.05).applyMatrix4(k.n[R() < .5 ? 'foreL' : 'foreR'].matrixWorld); } else if (q < .60) { v.set((R() - .5) * .08, -.06, (R() - .3) * .16).applyMatrix4(k.n[R() < .5 ? 'footL' : 'footR'].matrixWorld); } else { const c = k.cape; v.copy(c.p[c.p.length - 1 - (R() * c.w * 1.99 | 0)]); } const u = k.vel; g.blaze.add(v.x, v.y, v.z, u.x * .55 + (R() - .5) * .2, .45 + R() * .5, u.z * .55 + (R() - .5) * .2, .030, .075 + R() * .05, .22 + R() * .25, .85, 0, 1.5, 1.2); }
  }
}
