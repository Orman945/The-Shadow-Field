// Shadow animals: skinned rigs animated by gait formulas, a smoke-edged black material, and the dissolve when steel touches them.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { shared, heightAt, normalAt } from './world.js';
import { Ways } from './ways.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export const KINDS = {
  wolf: { name: 'Shadow wolf', walk: 1.7, run: 7.4, stride: 1.9, leg: .55, dmg: 9, wind: .42, lunge: 8.5, reach: 1.15, orbit: 6.5, rest: 1.5, size: 1, hits: [['head', .30], ['chest', .42], ['root', .38]] },
  boar: { name: 'Shadow boar', walk: 1.4, run: 6.6, stride: 1.4, leg: .50, dmg: 14, wind: .60, lunge: 9.5, reach: 1.2, orbit: 9, rest: 2.0, size: 1.12, hits: [['head', .36], ['chest', .48], ['root', .42]] },
  stag: { name: 'Shadow stag', walk: 1.8, run: 8.2, stride: 2.6, leg: .50, dmg: 16, wind: .65, lunge: 10, reach: 1.5, orbit: 10, rest: 2.2, size: 1, hits: [['head', .45], ['neck', .40], ['chest', .50], ['root', .45]] },
  bear: { name: 'Shadow bear', walk: 1.3, run: 5.6, stride: 2.0, leg: .42, dmg: 24, wind: .85, lunge: 6.0, reach: 1.9, orbit: 7.5, rest: 2.4, size: 1.08, hits: [['head', .48], ['chest', .75], ['spine', .75], ['root', .68]] },
};
function shadowMaterial(u) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uTime: shared.uTime, uNoise: shared.uNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uDis,uSeed,uTop; uniform sampler2D uNoise; varying vec3 vO,vSN,vVP; varying float vThin;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vO=position; vThin=step(uTop,position.y); float amp=1.-vThin*.9; float wn=texture2D(uNoise,position.zy*.55+vec2(uSeed,-uTime*.10)).g, wf=texture2D(uNoise,position.zy*1.9+vec2(position.x,-uTime*.32)).g;
vec3 on=normalize(objectNormal); transformed+=on*((wn-.42)*.10+(wf-.5)*.07)*amp; transformed.y+=amp*max(wf-.55,0.)*.30*smoothstep(.0,.6,on.y);
transformed+=on*uDis*(.05+wn*.30)+vec3((wf-.5)*.8,wn*1.1,(wn-.5)*.8)*uDis*uDis; vSN=normalMatrix*on;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvVP=-mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime,uDis,uSeed,uFar; uniform sampler2D uNoise; varying vec3 vO,vSN,vVP; varying float vThin;')
      .replace('#include <opaque_fragment>', `float rim=1.-abs(dot(normalize(vSN),normalize(vVP)));
float a=texture2D(uNoise,vO.zy*1.3+vec2(uSeed,-uTime*.18)+vO.x*.4).g, b=texture2D(uNoise,vO.zy*3.7+vec2(-uTime*.12,-uTime*.45)+vO.x).b; float n=a*.6+b*.4;
if(rim>.70+n*.42+vThin) discard; float dn=texture2D(uNoise,vO.zy*1.1+vO.x*.7+uSeed).g*.62+b*.38; if(uFar>.001&&dn<uFar*1.05) discard; float dd=dn-uDis*1.08; if(uDis>.001&&dd<0.) discard;
outgoingLight=vec3(.0035,.0035,.006)+vec3(.046,.050,.068)*pow(rim,2.)*n*2.; if(uDis>.001) outgoingLight+=vec3(.55,.66,1.0)*smoothstep(.045,.0,dd)*max(0.,1.-uDis*1.35)*1.5;
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'shadowbeast'; return m;
}
export class Beasts {
  constructor(scene, models, fx, audio) { this.scene = scene; this.models = models; this.fx = fx; this.audio = audio; this.list = []; this.pool = {}; this.ways = new Ways(); }
  spawn(kind, x, z) {
    if (kind === 'king') return this.king.arrive(x, z);
    const k = KINDS[kind]; let b = (this.pool[kind] ??= []).pop();
    if (!b) {
      const o = clone(this.models[kind].scene), u = { uFar: { value: 0 }, uDis: { value: 1 }, uSeed: { value: Math.random() * 9 }, uTop: { value: kind === 'stag' ? 1.80 : 99 } }, mat = shadowMaterial(u), eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.1, .7), fog: false }), bones = {}; eye.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed+=normalize(objectNormal)*.016;'); };
      o.traverse(m => { if (m.isMesh) { m.material = m.material.name === 'eye' ? eye : mat; m.castShadow = m.material === mat; m.frustumCulled = false; } if (m.isBone) bones[m.name] = m; });
      b = { kind, k, o, u, eye, bones, bind: {}, pos: V(), vel: V(), up: V(0, 1, 0), q: new THREE.Quaternion() }; for (const n in bones) b.bind[n] = bones[n].position.clone(); o.scale.setScalar(k.size);
    }
    Object.assign(b, { yaw: 0, state: 'form', t: 0, phase: Math.random(), move: 0, dead: false, bit: false, crouch: 0, rear: 0, jaw: 0, side: Math.random() < .5 ? 1 : -1, cool: .6 + Math.random() * 2, smoke: 0, orbit: k.orbit * (.85 + Math.random() * .4), headY: 0, turn: 0, vy: 0, hop: 0, spin: 0 });
    b.pos.set(x, heightAt(x, z), z); b.vel.set(0, 0, 0); b.u.uDis.value = 1; this.scene.add(b.o); this.list.push(b); this.fx.burst(b.pos.clone().add(V(0, .6, 0)), 9, .7, .26); this.born?.(b); return b;
  }
  // Far away they thin out into the haze. They still live, hunt and find their way there: only the picture leaves them out
  show(hero, eye, far) { for (const b of this.list) { if (b.king) continue; const d = Math.min(b.pos.distanceTo(hero), b.pos.distanceTo(eye)), f = b.u.uFar.value = clamp((d / far - .82) / .18, 0, 1); b.o.visible = f < 1; b.eye.visible = f < .5; } }
  clear() { for (const b of this.list) { if (b.king) { b.leave(); continue; } this.scene.remove(b.o); this.pool[b.kind].push(b); } this.list.length = 0; }
  get alive() { return this.list.filter(b => !b.dead).length; }
  kill(b, dir) {
    b.dead = true; b.state = 'die'; b.t = 0; b.vel.copy(dir).multiplyScalar(2.2); const s = b.k.size * (b.kind === 'bear' ? 1.5 : 1);
    for (const [n] of b.k.hits) { const p = b.bones[n].getWorldPosition(V()); this.fx.burst(p, 8, 1.5 * s, .27 * s, dir); this.fx.embers(p, 7, dir); }
    this.audio.dissolve(b);
  }
  // Does the blade (this frame and the last) pass through the animal?
  touched(b, a0, a1, b0, b1) {
    const p = V(), s0 = V(), s1 = V(), d = V();
    for (const [n, r] of b.k.hits) { b.bones[n].getWorldPosition(p); for (let i = 0; i <= 4; i++) { const u = i / 4; s0.lerpVectors(a0, b0, u); s1.lerpVectors(a1, b1, u); d.subVectors(s1, s0); const t = clamp(p.clone().sub(s0).dot(d) / d.lengthSq(), 0, 1); if (s0.addScaledVector(d, t).distanceTo(p) < r * b.k.size + .16) return s0.clone(); } }
    return null;
  }
  update(dt, hero, onBite) {
    let busy = this.list.filter(b => !b.dead && ['charge', 'wind', 'lunge'].includes(b.state)).length; const limit = 1 + (this.list.length > 2) + (this.list.length > 5);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i], k = b.k; if (b.king) { if (!b.update(dt, hero)) this.list.splice(i, 1); continue; } b.t += dt; const to = V(hero.pos.x - b.pos.x, 0, hero.pos.z - b.pos.z), far0 = to.length() || 1e-3, G = hero.girth || 0, high = (hero.high || 0) > 2.6, dist = Math.max(.05, far0 - G); to.divideScalar(far0); const detour = !b.dead && (b.state === 'stalk' || b.state === 'charge') && this.ways.guide(b, hero.pos, to, dt); const want = V(); let face = Math.atan2(to.x, to.z), speed = 0; b.crouchT = 0; b.rearT = 0; b.jawT = 0; b.headT = 0;
      if (b.state === 'form') { b.u.uDis.value = Math.max(0, 1 - b.t / 1.3); if (b.t > 1.3) this.go(b, 'stalk'); }
      else if (b.state === 'stalk') {
        b.cool -= dt; const tan = V(-to.z, 0, to.x).multiplyScalar(b.side); const far = clamp((dist - b.orbit) / 3, -1, 1); want.copy(tan).multiplyScalar(1 - Math.abs(far) * .8).addScaledVector(to, far).normalize(); if (detour) want.copy(to); speed = detour || dist > b.orbit + 6 ? k.run * .9 : k.walk * (far < -.4 ? 1.8 : 1); face = Math.atan2(want.x, want.z); if (dist < b.orbit + 3) b.headT = .6;
        if (Math.random() < dt * .12) b.side *= -1; if (b.cool <= 0 && busy < limit && dist < 26 && !detour && !hero.dead && !high) { this.go(b, 'charge'); busy++; if (Math.random() < .7) this.audio.growl(b); }
      } else if (b.state === 'charge') { want.copy(to); speed = k.run; if (dist < k.reach + k.wind * 2.2 + 1.0) this.go(b, 'wind'); if (b.t > 7 || hero.dead || high) this.go(b, 'stalk'); }
      else if (b.state === 'wind') { want.copy(to); speed = b.t < .12 ? k.run * .3 : 0; b.crouchT = 1; b.jawT = 1; if (b.kind === 'bear') b.rearT = 1; if (b.t > k.wind) { b.dir = to.clone(); b.bit = false; this.go(b, 'lunge'); this.audio.bite(b); } }
      else if (b.state === 'lunge') {
        want.copy(b.dir); speed = k.lunge * (1 - clamp((b.t - .28) / .3, 0, 1)); face = Math.atan2(b.dir.x, b.dir.z); b.jawT = 1; const nose = b.pos.clone().addScaledVector(b.dir, k.reach * .7);
        if (!b.bit && b.t > .08 && b.t < .45 && Math.hypot(nose.x - hero.pos.x, nose.z - hero.pos.z) < k.reach * .72 + .15 + G && !high) { b.bit = true; onBite(b, b.dir); } if (b.t > .62) { b.cool = k.rest * (.7 + Math.random() * .9); this.go(b, 'back'); }
      } else if (b.state === 'back') { want.copy(to).multiplyScalar(dist < b.orbit * .8 ? -1 : .2).add(V(-to.z, 0, to.x).multiplyScalar(b.side * .9)).normalize(); speed = k.run * .55; face = Math.atan2(want.x, want.z); if (b.t > 1.1) this.go(b, 'stalk'); }
      else if (b.state === 'die') { b.u.uDis.value = clamp(b.t / .8, 0, 1); b.o.traverse(m => { if (m.isMesh && m.material !== b.eye) m.castShadow = b.t < .3; if (m.isMesh && m.material === b.eye) m.visible = b.t < .12; }); if (b.t > 1) { this.scene.remove(b.o); b.o.traverse(m => { if (m.isMesh) { m.castShadow = m.material !== b.eye; m.visible = true; } }); this.pool[b.kind].push(b); this.list.splice(i, 1); continue; } }
      if (!b.dead) {
        for (const c of this.list) if (c !== b && !c.dead) { const dx = b.pos.x - c.pos.x, dz = b.pos.z - c.pos.z, d = Math.hypot(dx, dz); if (d < 2.2 && d > .01) { want.x += dx / d * (2.2 - d) * .8; want.z += dz / d * (2.2 - d) * .8; } }
        let dy = Math.atan2(Math.sin(face - b.yaw), Math.cos(face - b.yaw)); const rate = b.state === 'lunge' ? 2 : b.state === 'wind' ? 5 : 3.6; b.turn = clamp(dy * 4, -rate, rate); b.yaw += b.turn * dt; const kv = 1 - Math.exp(-dt * (b.state === 'lunge' ? 14 : 5)); b.vel.lerp(want.multiplyScalar(speed), kv);
        b.pos.addScaledVector(b.vel, dt); this.world.collide(b.pos, .5); const mind = high ? 0 : .55 + k.reach * .25 + G * .8; const hx = b.pos.x - hero.pos.x, hz = b.pos.z - hero.pos.z, hd = Math.hypot(hx, hz); if (hd < mind && hd > .01) { b.pos.x = hero.pos.x + hx / hd * mind; b.pos.z = hero.pos.z + hz / hd * mind; }
        b.smoke = b.o.visible ? b.smoke + dt * (6 + b.vel.length() * 1.6) : 0; while (b.smoke > 1) { b.smoke--; const h = k.hits[Math.random() * k.hits.length | 0], p = b.bones[h[0]].getWorldPosition(V()); p.x += (Math.random() - .5) * .4; p.y += .1 + Math.random() * .35; p.z += (Math.random() - .5) * .4; this.fx.puff(p, V(b.vel.x * .25, .35 + Math.random() * .4, b.vel.z * .25), .10 + Math.random() * .16, .7 + Math.random() * .6, .30); }
      } else b.pos.addScaledVector(b.vel, dt * (1 - clamp(b.t, 0, 1)));
      this.pose(b, dt);
    }
  }
  go(b, s) { b.state = s; b.t = 0; }
  pose(b, dt) {
    const { bones: B, k } = b, sp = Math.hypot(b.vel.x, b.vel.z), f = 1 - Math.exp(-dt * 10), gy = heightAt(b.pos.x, b.pos.z); b.pos.y = gy; b.move = lerp(b.move, clamp(sp / k.run, 0, 1.2), f); b.crouch = lerp(b.crouch, b.crouchT, f); b.rear = lerp(b.rear, b.rearT, f * .7); b.jaw = lerp(b.jaw, b.jawT, f); b.headY = lerp(b.headY, b.headT || 0, f * .5);
    const run = clamp((b.move - .35) / .45, 0, 1), go = clamp(sp / k.walk, 0, 1), stride = lerp(k.stride * .62, k.stride * 1.35, run); if (b.state !== 'die') { const was = b.phase; b.phase = (was + sp * dt / stride) % 1; if (sp > .4 && b.state !== 'form' && (b.phase < was || (was < .5 && b.phase >= .5))) this.audio.hoof(b, run); }
    const ph = b.phase * Math.PI * 2, A = k.leg * lerp(.62, 1.15, run) * go, T = shared.uTime.value + b.u.uSeed.value * 7, leap = b.state === 'lunge' ? Math.sin(clamp(b.t / .5, 0, 1) * Math.PI) : 0;
    normalAt(b.pos.x, b.pos.z, b.up); b.up.lerp(V(0, 1, 0), .35).normalize(); b.o.position.copy(b.pos); if (b.vy || b.hop) { b.hop = Math.max(0, b.hop + b.vy * dt); b.vy = b.hop ? b.vy - 15 * dt : 0; b.spin += dt * 5; } b.o.position.y += b.hop + leap * (b.kind === 'wolf' ? .38 : .12) - .03;
    const fw = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), x = V().crossVectors(b.up, fw).normalize(), z = V().crossVectors(x, b.up); b.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, b.up, z));
    const r = (n, x, y = 0, z = 0) => B[n]?.rotation.set(x, y, z), gal = Math.sin(ph) * run * go, tl = clamp(b.turn, -1.5, 1.5);
    B.root.position.y = b.bind.root.y * (1 - .13 * b.crouch) + Math.abs(Math.sin(ph)) * .03 * go + gal * .05 + Math.sin(T * 1.6) * .006; r('root', gal * .10 - b.rear * .62 + b.crouch * -.05 - leap * .16, 0, 0);
    r('spine', gal * .12 - b.rear * .16 + Math.sin(T * 1.6) * .012, tl * .10); r('chest', -gal * .10 + b.crouch * .10 - b.rear * .10, tl * .12);
    r('neck', -gal * .12 + b.crouch * (b.kind === 'stag' ? .75 : .18) + leap * (b.kind === 'stag' ? .8 : -.1) + b.rear * .35 + b.headY * .22 + Math.sin(T * .9) * .03, tl * .16 + Math.sin(T * .5) * .08 * (1 - go)); r('head', gal * .06 + b.crouch * (b.kind === 'stag' ? .35 : -.12) + b.rear * .45 - b.headY * .12 + run * -.05, tl * .14); r('jaw', b.jaw * .48);
    r('tail1', -run * .55 + Math.sin(T * 1.3) * .05, Math.sin(T * 2 + ph) * .14); r('tail2', -run * .35, Math.sin(T * 2 + ph - .8) * .18); r('tail3', -run * .2, Math.sin(T * 2 + ph - 1.6) * .2);
    // walk: diagonal pairs; run: front and hind pairs gather and stretch
    const off = { fuL: lerp(0, 0, run), fuR: lerp(.5, .13, run), huL: lerp(.55, .52, run), huR: lerp(.05, .64, run) };
    for (const s of ['L', 'R']) {
      let p = ph + off['fu' + s] * Math.PI * 2, sw = Math.max(0, Math.cos(p)); const bodyF = -(B.root.rotation.x + B.spine.rotation.x + B.chest.rotation.x); const claw = b.rear * (s === 'L' ? 1 : .8);
      r('fu' + s, -Math.sin(p) * A + bodyF * .9 + b.crouch * -.30 - claw * .75 - leap * .7); r('fl' + s, sw * A * 1.7 + b.crouch * .55 + claw * .5 + leap * .25); r('ff' + s, sw * A * .9 - b.crouch * .22 + claw * .4);
      p = ph + off['hu' + s] * Math.PI * 2; sw = Math.max(0, Math.cos(p)); const bodyH = -B.root.rotation.x; r('hu' + s, -Math.sin(p) * A * .95 + bodyH - b.crouch * .28 + leap * .5); r('hl' + s, sw * A * .9 + b.crouch * .50); r('hf' + s, -sw * A * 1.15 - b.crouch * .28 + leap * .35);
    }
    b.eye.color.setRGB(9, 3.2, .9).multiplyScalar(b.state === 'form' ? clamp(b.t - .3, 0, 1) : .55 + b.crouch * 1.6);
  }
}
