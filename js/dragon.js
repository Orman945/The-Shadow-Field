// The dragon: ground gait with planted feet, wing beats and glides, take-off and landing, aimed neck, and the fire he breathes.
import * as THREE from 'three';
import { shared, heightAt, SUN, LIMIT } from './world.js';
import { CASTLE } from './layout.js';
import { near as inCastle, floor, foot, slope, squeeze, crowded, inside, direct, lowest as ceiling, STEP } from './roost.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, D2R = Math.PI / 180;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (r, dt) => 1 - Math.exp(-r * dt);
const Y = V(0, 1, 0), X = V(1, 0, 0);

// Poses in degrees, x nose down, y turn, z roll. A star means both sides, mirrored.
const both = P => { const o = {}; for (const k in P) if (k.endsWith('*')) { const n = k.slice(0, -1), [x, y, z] = P[k]; o[n + 'L'] = [x, y, z]; o[n + 'R'] = [x, -y, -z]; } else o[k] = P[k]; return o; };
const FOLDED = both({ 'wa*': [0, 44, 16], 'wb*': [0, -88, 10], 'wc*': [0, 116, 0], 'f1a*': [0, 0, 0], 'f2a*': [0, -34, 0], 'f3a*': [0, -54, 0], 'f4a*': [0, -74, 0], 'f1b*': [0, -12, 0], 'f2b*': [0, -6, 0], 'f3b*': [0, 0, 0], 'f4b*': [0, 0, 0] });
const LEGS = both({ 'fu*': [62, 0, 0], 'fl*': [-58, 0, 0], 'ff*': [38, 0, 0], 'ft*': [38, 0, 0], 'hu*': [72, 0, 0], 'hl*': [-20, 0, 0], 'hf*': [48, 0, 0], 'ht*': [45, 0, 0] });
const FOOT = { fL: ['fuL', 'flL', 'ffL', 'ftL'], fR: ['fuR', 'flR', 'ffR', 'ftR'], hL: ['huL', 'hlL', 'hfL', 'htL'], hR: ['huR', 'hlR', 'hfR', 'htR'] };
const WALK = { hL: 0, fL: .25, hR: .5, fR: .75 }, RUN = { hL: 0, hR: .14, fL: .50, fR: .64 };
const SEAT = V(0, 1.613, .33), STIRRUP = V(.505, 1.128, .46), HORN = V(0, 1.86, .62), MOUTH = V(0, -.10, .47);
const CEILING = 95;

const TAIL = [.60, .52, .42, .34, .26, .20, .15]; // how high the middle of the tail stays above the ground, joint by joint
export class Dragon {
  constructor(scene, gltf, audio) {
    this.scene = scene; this.audio = audio; this.root = new THREE.Group(); scene.add(this.root); this.root.add(gltf.scene); this.b = {}; this.bind = {}; this.glow = { value: .16 };
    gltf.scene.traverse(o => { if (o.isBone) this.b[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const m = o.material; m.envMapIntensity = .9; if (m.name === 'dragon_skin') { m.normalScale.set(1.35, 1.35); m.roughness *= .92; m.color.setScalar(.82); } if (m.name === 'dragon_horn') m.color.setScalar(.95); if (m.name === 'dragon_wing') { this.wing(m); m.envMapIntensity = .45; m.color.setRGB(.42, .38, .38); } if (m.name === 'dragon_eye') { m.emissive = new THREE.Color(1, .16, .02); m.emissiveIntensity = .9; m.roughness = .22; } } });
    this.root.updateMatrixWorld(true); for (const n in this.b) this.bind[n] = this.b[n].getWorldPosition(V()); // bind positions: every bone's bind rotation is the identity
    this.rest = {}; for (const n in this.b) this.rest[n] = this.b[n].position.clone();
    this.pos = V(); this.vel = V(); this.up = V(0, 1, 0); this.mouth = V(); this.aimDir = V(0, 0, 1); this.reset(0, 0, 0);
  }
  wing(m) { // thin skin lets the sun through, and the veins hold embers
    m.side = THREE.DoubleSide; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 1; m.metalness = 0;
    m.onBeforeCompile = s => {
      s.uniforms.uGlow = this.glow; s.uniforms.uSun = { value: SUN }; s.uniforms.uTime = shared.uTime;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow,uTime; uniform vec3 uSun;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=uGlow*(.82+.18*sin(uTime*2.1+vEmissiveMapUv.x*9.));')
        .replace('#include <opaque_fragment>', `{ float thin=texture2D(roughnessMap,vRoughnessMapUv).r; vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); float back=max(0.,-dot(normal,sv)); outgoingLight+=pow(diffuseColor.rgb,vec3(.75))*vec3(1.,.55,.34)*thin*back*1.05; }
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'dragonwing';
  }
  reset(x, z, yaw) {
    this.pos.set(x, heightAt(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw; this.speed = 0; this.vy = 0; this.h = 0; this.air = false; this.crouch = 0; this.fly = 0; this.turn = 0; this.pitch = 0; this.roll = 0; this.phase = 0; this.beat = 0; this.power = 0; this.t = 0; this.fire = 0; this.jaw = 0; this.ay = 0; this.ap = 0; this.spread = 0; this.tail = Array(8).fill(0); this.tailP = Array(8).fill(0); this.tailG = Array(8).fill(0); this.sway = 0;
    this.ctl = { yaw, speed: 0, lift: 0, fire: false, aim: null }; this.goal = null; this.launch = 0; this.ridden = false; this.fold = 1; this.gp = 0; this.gr = 0; this.tight = 0;
  }
  // ---- where things on his back are now (point given in the model's own rest pose)
  onBack(p, out = V()) { return out.copy(p).sub(this.bind.chest).applyMatrix4(this.b.chest.matrixWorld); }
  get backQ() { return this.b.chest.getWorldQuaternion(Q()); }
  get grounded() { return !this.air && this.launch <= 0; }
  call(p) { this.goal = p; }
  // ---- autopilot: fly or walk to the knight when called
  pilot() {
    const c = this.ctl; c.fire = false; c.aim = null; if (!this.goal) { c.speed = 0; c.lift = this.air ? -1 : 0; c.yaw = this.yaw; return; }
    const g = this.goal, dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz); c.yaw = Math.atan2(dx, dz); const off = Math.abs(wrap(c.yaw - this.yaw)); if (g.exact) return void this.settle(g, d, off);
    if (!this.air) { if (d > 26) { c.lift = off < .6 ? 1 : 0; c.speed = 3; } else { c.lift = 0; c.speed = d > 4.6 ? Math.min(6.5, (d - 3.6) * 1.2) * (off > 1 ? .35 : 1) : 0; if (d <= 4.6) this.goal = null; } return; }
    c.speed = clamp((d - 7) * .75, 0, 22) * (off > 1.1 && d < 30 ? .4 : 1); if (d < 14) { c.lift = -1; } else c.lift = this.blocked || this.h < Math.min(14, d * .28) ? 1 : this.h > d * .45 + 4 ? -.7 : 0;
  }
  settle(g, d, off) { // come down on one exact place between the houses: over the roofs first, then straight down
    const c = this.ctl, up = this.pos.y - g.y; if (!this.air) { if (d < 2) { c.speed = c.lift = 0; this.goal = null; } else if (d < 34 && direct(this.pos, g)) { c.lift = 0; c.speed = Math.min(6.5, d * .9) * (off > .8 ? .2 : 1); } else { c.lift = 1; c.speed = 0; } return; }
    const close = d < (this.sink ? 3 : 1.3); this.sink = close; if (close) { c.lift = -1; c.speed = d > 1 && off < .8 ? .8 : 0; if (d < 1.5) c.yaw = CASTLE.yaw; return; }
    const walls = inCastle(this.pos.x, this.pos.z); c.speed = (walls && up < 12) || (off > .8 && d < 25) ? 0 : clamp(d * .7, 0, 22); c.lift = this.blocked || (d < 90 && up < 16) || this.h < 8 ? 1 : up > d * .45 + 20 ? -.7 : 0;
  }
  move(dt, world) {
    const c = this.ctl; if (!this.ridden) this.pilot(); this.t += dt; const ground = floor(this.pos.x, this.pos.z, this.pos.y);
    // take-off: gather, then spring
    if (!this.air && c.lift > 0 && this.launch <= 0) { this.launch = .001; this.beat = 0; this.power = .1; } // wings lift as they open, so the first stroke is a full one
    if (this.launch > 0) { this.launch += dt; if (this.launch > .42) { this.launch = 0; this.air = true; this.vy = 6.2; this.pos.y = ground + .02; this.audio.flap(1.2, this.pos); } }
    const top = this.air ? 1.5 : lerp(2.0, 1.25, clamp(this.speed / 8, 0, 1)), dy = wrap(c.yaw - this.yaw), wantTurn = c.hold ? 0 : clamp(dy * (this.air ? 1.9 : 2.6), -top, top) * (!this.air && Math.abs(c.speed) < .1 && !c.face ? 0 : 1);
    this.turn = lerp(this.turn, wantTurn, damp(this.air ? 3.2 : 5, dt)); this.yaw += this.turn * dt;
    const slow = this.air ? 1 : lerp(1, .55, clamp(Math.abs(dy) - .5, 0, 1)), near = this.air && c.lift < 0 ? lerp(.30, 1, smooth(1, 14, this.h)) : 1; let want = this.launch > 0 ? this.speed * .6 : c.speed * slow * near;
    this.speed = lerp(this.speed, want, damp(this.air ? (want > this.speed ? .75 : 1.0) : 2.4, dt)); if (!this.air && Math.abs(this.speed) < .03 && !want) this.speed = 0;
    const f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), ox = this.pos.x, oz = this.pos.z; this.pos.x += f.x * this.speed * dt; this.pos.z += f.z * this.speed * dt; this.edge = false;
    const C = inCastle(this.pos.x, this.pos.z); this.blocked = C && squeeze(this.pos, ox, oz, this.yaw, !this.air); if (this.blocked) this.speed *= Math.exp(-dt * 3); if (this.h < 11) this.edge = world.collide(this.pos, .95, this.air || C); else { const r = Math.hypot(this.pos.x, this.pos.z); if (r > LIMIT) { this.pos.x *= LIMIT / r; this.pos.z *= LIMIT / r; this.edge = true; } }
    // over roofs, water and the mountain there is a lowest height for him; if he is far below it, he may not go there at all
    let low = ceiling(this.pos.x, this.pos.z); if (low !== null && this.pos.y < low - .8 && low >= (ceiling(ox, oz) ?? -1e9)) { this.pos.x = ox; this.pos.z = oz; low = ceiling(ox, oz); this.blocked = true; this.speed *= Math.exp(-dt * 6); }
    const g = floor(this.pos.x, this.pos.z, this.pos.y); this.landed = false; if (!this.air && this.launch <= 0 && C && this.pos.y - g > STEP + .1) { this.air = true; this.vy = 0; this.power = .6; this.beat = 0; } // he walked off an edge: the wings catch him
    { let n = 0; if (this.air && C) { const x = Math.cos(this.yaw), z = -Math.sin(this.yaw); for (const m of [-1, 1]) for (const r of [2.6, 4.4]) if (inside(this.pos.x + x * r * m, this.pos.y + 1.5, this.pos.z + z * r * m)) n += r < 3 ? 1 : .6; } this.tight = lerp(this.tight, Math.min(1, n), damp(n ? 7 : 2, dt)); } // no room for the wings: he draws them in
    if (this.air) {
      let v = c.lift > 0 ? 7.2 * c.lift : c.lift < 0 ? 9.5 * c.lift : 0; const h = this.pos.y - g;
      if (c.lift < 0) v = Math.max(v, -(.9 + h * .95)); else if (c.lift === 0) v += clamp((2.4 - h) * 1.6, 0, 4); if (h > CEILING - 12) v = Math.min(v, (CEILING - h) * .6); // flare near the ground, hold height over hills, stop at the ceiling
      this.vy = lerp(this.vy, v, damp(c.lift > 0 ? 2.0 : 1.7, dt)); { const y = this.pos.y; this.pos.y += this.vy * dt; if (C && this.vy > 0 && crowded(this.pos.x, this.pos.z, this.pos.y, this.yaw) > crowded(this.pos.x, this.pos.z, y, this.yaw)) { this.pos.y = y; this.vy = 0; } } if (C && c.lift >= 0 && this.pos.y < g + .6) { this.pos.y = Math.min(g + .6, this.pos.y + dt * 14); this.vy = Math.max(this.vy, .2); } const wasH = this.pos.y - g; if (c.lift === 0 && wasH < 1.4) this.pos.y = Math.max(this.pos.y, lerp(this.pos.y, g + 1.4, damp(5, dt)));
      if (this.pos.y <= g + .03) { if (this.vy <= .1) { this.air = false; this.landed = true; this.thump = Math.min(1, .35 + Math.abs(this.vy) * .25); this.vy = 0; this.audio.thud(this.pos); if (g > heightAt(this.pos.x, this.pos.z) + 1) this.speed *= .4; } this.pos.y = Math.max(this.pos.y, g); }
      if (low !== null && this.pos.y < low) { if (c.lift < 0 && low - this.pos.y < .5) this.blocked = true; this.pos.y = Math.min(low, this.pos.y + dt * 9); this.vy = Math.max(this.vy, 0); }
      this.h = this.pos.y - g;
    } else { this.pos.y = C ? lerp(this.pos.y, g, damp(14, dt)) : g; this.h = 0; this.vy = 0; }
    this.vel.set(f.x * this.speed, this.vy, f.z * this.speed);
    this.pose(dt);
  }
  set(n, x, y = 0, z = 0) { this.b[n]?.rotation.set(x * D2R, y * D2R, z * D2R); }
  pose(dt) {
    const B = this.b, c = this.ctl, T = this.t, sp = Math.abs(this.speed), go = clamp(sp / 1.6, 0, 1), run = this.run = lerp(this.run || 0, clamp((sp - 3.2) / 3, 0, 1), damp(4, dt));
    this.fly = lerp(this.fly, this.air ? smooth(.1, 2.0, this.h + Math.max(0, this.vy) * .25) : 0, damp(5, dt)); const fly = this.fly, gd = 1 - fly;
    this.crouch = lerp(this.crouch, this.launch > 0 ? 1 : 0, damp(9, dt)); this.thump = Math.max(0, (this.thump || 0) - dt * 2.2);
    this.fold = lerp(this.fold, this.air || this.launch > 0 ? 0 : 1, damp(this.air || this.launch > 0 ? 7 : 2.6, dt)); // wings open fast, fold slowly
    // ---- wing beat: how hard he must work decides how deep and how fast
    const hover = 1 - smooth(4, 14, sp), acc = clamp((c.speed - this.speed) * .06, 0, .4), glide = .5 + .5 * Math.sin(T * .55 + Math.sin(T * .23) * 2), need = this.air ? clamp(.30 * hover + .16 + this.vy * .105 + acc + (glide > .45 ? .16 : -.12) * (1 - hover) + (this.h < 5 && this.vy < -.3 ? .35 : 0), .03, 1) : this.launch > 0 ? 1 : 0;
    this.power = lerp(this.power, need, damp(this.launch > 0 ? 5 : 2.6, dt)); const P = this.power, old = this.beat; if (this.air) { this.beat += dt * lerp(.62, 1.28, P); if (Math.floor(this.beat) !== Math.floor(old) && P > .14) this.audio.flap(P, this.pos); }
    const ph = (this.beat % 1) * Math.PI * 2, sw = (o = 0) => { const a = ph - o; return Math.cos(a - .32 * Math.sin(a)); }, amp = smooth(.05, .9, P) * 44 + 2, down = clamp(Math.sin(ph), -1, 1), upst = Math.max(0, -Math.sin(ph)) * smooth(.12, .8, P), load = Math.max(0, down) * P; // cos: +1 wings high, -1 wings low
    const open = 1 - this.fold, tuck = Math.max(clamp((-this.vy - 4) / 6, 0, 1), this.tight) * open; // half-closed wings in a dive, and between walls
    for (const [s, m] of [['L', 1], ['R', -1]]) {
      const bank = this.turn * m * -5, W = { wa: [-6 * sw(.9) * P, 4 + tuck * 16 + upst * 7, 12 + amp * sw() + bank + (1 - P) * 5], wb: [0, 2 - upst * 30 - tuck * 34, 2 + amp * .34 * sw(.75)], wc: [0, upst * 26 + tuck * 42, amp * .26 * sw(1.25)], f1a: [0, 0, amp * .10 * sw(1.5)], f1b: [0, 0, -9 + load * 24 + amp * .16 * sw(1.9)], f2a: [0, -upst * 6 - tuck * 14, amp * .10 * sw(1.6)], f2b: [0, 0, -11 + load * 26 + amp * .20 * sw(2.0)], f3a: [0, -upst * 9 - tuck * 20, amp * .08 * sw(1.7)], f3b: [load * -12, 0, -9 + load * 18 + amp * .16 * sw(2.1)], f4a: [0, -upst * 8 - tuck * 22, 0], f4b: [load * -14 + 5 * sw(2.2) * P, 0, 0] };
      const br = Math.sin(T * 1.25) * 1.1; for (const k in W) { const F = FOLDED[k + s], w = W[k], q = Q().setFromEuler(new THREE.Euler(w[0] * D2R, w[1] * m * D2R, w[2] * m * D2R)), e = F ? Q().setFromEuler(new THREE.Euler(F[0] * D2R, F[1] * D2R, (F[2] + (k === 'wa' ? br * m : 0)) * D2R)) : Q(); const late = k[0] === 'f' ? smooth(0, .8, open) : k === 'wc' ? smooth(0, .9, open) : smooth(.0, 1, open); B[k + s].quaternion.copy(e.slerp(q, late)); }
    }
    // ---- body
    slope(this.pos.x, this.pos.z, this.pos.y, this.up); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), gp = Math.atan2(this.up.x * sy + this.up.z * cy, this.up.y), gr = Math.atan2(this.up.x * cy - this.up.z * sy, this.up.y); this.gp = lerp(this.gp, gp, damp(7, dt)); this.gr = lerp(this.gr, gr, damp(7, dt));
    const wantP = this.air ? clamp(-Math.atan2(this.vy, Math.max(7, sp)) * .72 - hover * .16 * smooth(.5, 3, this.h), -.62, .75) : 0, wantR = this.air ? clamp(this.turn * -sp * .036, -.72, .72) : clamp(this.turn * sp * -.012, -.1, .1);
    this.pitch = lerp(this.pitch, wantP, damp(2.6, dt)); this.roll = lerp(this.roll, wantR, damp(2.8, dt));
    const L = this.root; L.position.copy(this.pos); L.quaternion.setFromEuler(new THREE.Euler(lerp(this.gp, 0, fly) + this.pitch, this.yaw, -lerp(this.gr, 0, fly) + this.roll, 'YXZ'));
    const sEff = Math.max(sp, Math.abs(this.turn) * 1.3), stride = lerp(2.3, 5.2, run), st = lerp(.64, .40, run); if (!this.air) this.phase = (this.phase + dt * sEff / stride * Math.sign(this.speed || 1) + 1) % 1; const gph = this.phase * Math.PI * 2, gal = Math.sin(gph + .6) * run * go * gd, stp = Math.sin(gph * 2) * go * gd * (1 - run);
    const br = Math.sin(T * 1.25), wave = -Math.sin(ph) * P * fly;
    B.root.position.y = this.rest.root.y + br * .008 * gd - this.crouch * .34 - Math.sin(this.thump * Math.PI) * .20 + gal * .10 + stp * .018 + wave * -.16;
    this.set('root', gal * 7 + this.crouch * -5 + wave * 3, 0, Math.sin(gph) * 2.2 * go * gd); this.set('spine', -gal * 6 + wave * -3, this.turn * 5 * gd + Math.sin(gph) * 2.5 * go * gd * (1 - run)); this.set('chest', -gal * 4 + br * .5 + this.crouch * 6, this.turn * 6 * gd, -Math.sin(gph) * 1.8 * go * gd); L.updateMatrixWorld(true);
    // ---- neck and head: look along the aim, with an S-curve on the ground and a long line in the air
    const breath = c.fire && this.ridden ? 1 : 0; this.fire = lerp(this.fire, breath, damp(breath ? 5.5 : 4, dt)); this.jaw = lerp(this.jaw, breath ? 1 : this.roar > 0 ? .8 : 0, damp(breath ? 12 : 6, dt)); this.roar = Math.max(0, (this.roar || 0) - dt);
    let ay = clamp(this.turn * .45, -.6, .6) + (this.ridden ? 0 : Math.sin(T * .31) * .22 * gd + Math.sin(T * .13) * .2 * gd), ap = (this.air ? 0 : .02); if (this.look && !this.ridden) { const d = V().subVectors(this.look, this.b.neck1.getWorldPosition(V())); ay = clamp(wrap(Math.atan2(d.x, d.z) - this.yaw), -1.35, 1.35); ap = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.6, .8); }
    if (c.aim) { const d = V().subVectors(c.aim, this.mouth), w = Math.max(this.fire, breath * .5, .35); this.lock = lerp(this.lock || 0, w, damp(8, dt)); ay = lerp(ay, clamp(wrap(Math.atan2(d.x, d.z) - this.yaw), -1.3, 1.3), w); ap = lerp(ap, clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.75, 1.25), w); } else this.lock = lerp(this.lock || 0, 0, damp(4, dt));
    this.ay = lerp(this.ay, ay, damp(c.aim ? 9 : 5, dt)); this.ap = lerp(this.ap, ap, damp(c.aim ? 9 : 5, dt)); const a = this.ay / D2R, p = this.ap / D2R, idle = Math.sin(T * .8) * 1.6, mix = (g, f) => lerp(g, f, fly), kick = this.fire * Math.sin(T * 23) * .5;
    this.set('neck1', mix(-3 - run * -10 + gal * 4, 15) + p * .10 + idle * .5 - wave * 4, a * .12); this.set('neck2', mix(run * 9, 15) + p * .14 - gal * 3, a * .16); this.set('neck3', mix(3 + run * 4, 8) + p * .16 + idle * .4, a * .19); this.set('neck4', mix(0, -8) + p * .16 - wave * -4, a * .19); this.set('neck5', mix(3 - run * 6, -16) + p * .14, a * .17); this.set('head', 0); L.updateMatrixWorld(true);
    { const want = L.quaternion.clone(); const e = new THREE.Euler().setFromQuaternion(want, 'YXZ'); const lvl = Q().setFromEuler(new THREE.Euler((e.x * .35 + .05 + idle * .01) * (1 - this.lock) + this.ap + kick * .01, this.yaw + this.ay, e.z * .35, 'YXZ')); B.head.quaternion.copy(B.neck5.getWorldQuaternion(Q()).invert().multiply(lvl)); } this.set('jaw', -22 + this.jaw * 33 + kick * 2 + (1 - this.jaw) * Math.max(0, br) * 1.5);
    // ---- tail: every joint follows the one before it, a little later
    this.sway += dt * lerp(1.0, 1.9, go); let py = clamp(-this.turn * 13, -20, 20), pp = clamp(this.vy * 1.4, -9, 9) * fly; for (let i = 0; i < 8; i++) { const k = damp(9 - i * .75, dt); this.tail[i] = lerp(this.tail[i], py, k); this.tailP[i] = lerp(this.tailP[i], pp, k); py = this.tail[i]; pp = this.tailP[i]; const q = Math.sin(this.sway - i * .62) * (gd * lerp(3.4, 4.5, go) + fly * 2.2) * (.4 + i * .12), w = Math.sin(ph - .8 - i * .55) * P * fly * 5; this.set('tail' + (i + 1), [-1, -6, -3, 0, 2, 2, 0, 0][i] * fly + this.tailP[i] + w - run * gd * [6, 4, 1, 0, -2, -3, -2, 0][i], this.tail[i] * .75 + q); }
    L.updateMatrixWorld(true);
    // it lies along the ground and never sinks into it: a joint whose next one would be too low is bent up, the ones after it bend back
    if (this.h < 4) { const c = V(); for (let i = 1; i < 8; i++) { const j = this.b['tail' + i]; this.b['tail' + (i + 1)].getWorldPosition(c); const need = foot(c.x, c.z, this.pos.y) + TAIL[i - 1] - c.y, up = clamp(Math.atan2(need, .55) / D2R, -16, 26); this.tailG[i] = lerp(this.tailG[i], Math.max(0, (this.tailG[i]) + up * .3), damp(11, dt)); if (this.tailG[i] > .01) { j.rotation.x += this.tailG[i] * D2R; j.updateMatrixWorld(true); } } } else this.tailG.fill(0);
    // ---- legs: tucked in flight; on the ground the feet stay where they step
    this.step = null; const trail = smooth(0, 1, fly), lag = -wave * 5; for (const k in FOOT) { const n = FOOT[k]; for (const j of n) { const e = LEGS[j]; this.set(j, e[0] * trail + (j[1] === 'u' || j[1] === 'l' ? lag : 0), 0, 0); } }
    const gw = this.air ? 1 - smooth(.05, 1.5, this.h) : 1; if (gw > .002) {
      const inv = L.matrixWorld.clone().invert();
      for (const k in FOOT) {
        const [u, l, f, t] = FOOT[k], b0 = this.bind[t], front = k[0] === 'f', off = lerp(WALK[k], RUN[k], run); let w = (this.phase + off) % 1, s, lift = 0, curl = 0;
        if (w < st) { s = .5 - w / st; const F = (this.feet ??= {}); if (!F[k] && sEff > .5 && !this.air) this.step = k; F[k] = true; curl = smooth(.7, 1, w / st) * .5; } else { const q = (w - st) / (1 - st); (this.feet ??= {})[k] = false; s = -.5 + q * q * (3 - 2 * q); lift = Math.sin(q * Math.PI) * lerp(.17, .34, run); curl = Math.sin(Math.min(1, q * 1.25) * Math.PI) * .9 + (1 - q) * .3; }
        const act = clamp(sEff / .7, 0, 1), vx = this.turn * b0.z, vz = Math.abs(this.speed) * Math.sign(this.speed || 1) - this.turn * b0.x, per = stride / Math.max(sEff, .4) * st * Math.sign(this.speed || 1), P0 = V(b0.x + vx * per * s * act, 0, b0.z + vz * per * s * act).applyAxisAngle(Y, this.yaw).add(this.pos);
        const hg = foot(P0.x, P0.z, this.pos.y); P0.y = Math.max(hg, this.air ? this.pos.y - .3 : -1e9) + b0.y + lift * act; const tl = P0.applyMatrix4(inv), cu = curl * act * .8, heel = V().subVectors(this.bind[f], b0).applyAxisAngle(X, cu); heel.add(tl);
        const keep = [u, l, f, t].map(j => B[j].quaternion.clone()); this.leg(u, l, f, heel); this.rigRot(f, Q().setFromAxisAngle(X, cu)); this.rigRot(t, Q().setFromAxisAngle(X, lift ? cu * 1.5 : -0 * cu)); if (gw < 1)[u, l, f, t].forEach((j, i) => { B[j].quaternion.copy(keep[i].slerp(B[j].quaternion, gw)); B[j].updateMatrixWorld(true); });
      }
    }
    // ---- embers in the wings, and where the fire leaves
    this.glow.value = .16 + this.fire * 2.1 + Math.sin(T * 1.7) * .03; L.updateMatrixWorld(true); this.mouth.copy(MOUTH).applyMatrix4(B.head.matrixWorld); this.aimDir.set(0, 0, 1).applyQuaternion(B.head.getWorldQuaternion(Q())).normalize();
  }
  rigPos(n) { return this.b[n].getWorldPosition(V()).applyMatrix4(this._inv ?? this.root.matrixWorld.clone().invert()); }
  rigRot(n, q) { const o = this.b[n]; o.quaternion.copy(o.parent.getWorldQuaternion(Q()).invert().multiply(this.root.quaternion).multiply(q)); o.updateMatrixWorld(true); }
  leg(u, l, f, target) { // two-bone reach that keeps the knee on the side it was built
    const b = this.bind, A = this.rigPos(u), l1 = b[u].distanceTo(b[l]), l2 = b[l].distanceTo(b[f]), d = V().subVectors(target, A), L = clamp(d.length(), Math.abs(l1 - l2) * 1.02 + .01, (l1 + l2) * .995); d.normalize();
    const d0 = V().subVectors(b[f], b[u]).normalize(), k0 = V().subVectors(b[l], b[u]), p0 = k0.clone().addScaledVector(d0, -k0.dot(d0)).normalize(), p = p0.clone().applyQuaternion(Q().setFromUnitVectors(d0, d)), ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca), K = A.clone().addScaledVector(d, ca * l1).addScaledVector(p, sa * l1), E = A.clone().addScaledVector(d, L);
    const n0 = V().crossVectors(d0, p0), n = V().crossVectors(d, p), fr = (y, z) => new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z), rot = (from, to) => Q().setFromRotationMatrix(fr(to, n).multiply(fr(from, n0).transpose()));
    this.rigRot(u, rot(k0.clone().normalize(), K.clone().sub(A).normalize())); this.rigRot(l, rot(V().subVectors(b[f], b[l]).normalize(), E.sub(K).normalize()));
  }
  // keep others out of his body while he stands
  push(p, rad) { if (this.h > 1.2) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const [z, r] of [[1.0, .62], [.2, .78], [-.7, .78], [-1.7, .42]]) { const x0 = this.pos.x + s * z, z0 = this.pos.z + c * z, dx = p.x - x0, dz = p.z - z0, d = Math.hypot(dx, dz), m = r + rad; if (d < m && d > 1e-4) { p.x = x0 + dx / d * m; p.z = z0 + dz / d * m; } } }
}
export { SEAT, STIRRUP, HORN };

// ---------------------------------------------------------------- fire
const N = 760, vsh = 'attribute vec4 a,b; varying vec2 u; varying vec4 vb; void main(){ u=position.xy; vb=b; float c=cos(b.y),s=sin(b.y); vec4 p=viewMatrix*vec4(a.xyz,1.); p.xy+=mat2(c,s,-s,c)*position.xy*a.w; p.z+=a.w*.4; gl_Position=projectionMatrix*p; }';
export class Flame {
  constructor(scene) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: vsh, fragmentShader: `varying vec2 u; varying vec4 vb; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ float r=length(u); if(r>1.) discard; float t=vb.x; vec2 q=u*1.7+vb.z*19.; q+=vec2(n(q*1.3+t*3.),n(q*1.3+7.-t*3.))*1.1; float f=n(q)*.5+n(q*2.4+3.)*.32+n(q*5.3)*.18;
 float body=smoothstep(1.,.05,r+(.52-f)*(1.1+t*1.1)); float heat=clamp(body*(1.25-t*1.15)+(f-.5)*.5,0.,1.); 
 vec3 c=mix(vec3(.45,.03,.004),vec3(3.2,.62,.06),smoothstep(.08,.45,heat)); c=mix(c,vec3(7.5,3.4,.75),smoothstep(.42,.82,heat)); c=mix(c,vec3(11.,8.,4.2),smoothstep(.85,1.,heat)*(1.-t));
 float fl=body*(1.-smoothstep(.55,1.,t))*vb.w; float sm=body*smoothstep(.45,.75,t)*(1.-smoothstep(.75,1.,t))*.30*vb.w; gl_FragColor=vec4(c*fl*.40+vec3(.02,.017,.015)*sm,clamp(fl*.55+sm,0.,1.)); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh); this.p = []; this.emit = 0; this.lights = [new THREE.PointLight(0xff7a26, 0, 16, 1.7), new THREE.PointLight(0xff6a1c, 0, 22, 1.6)]; scene.add(...this.lights); this.hot = 0; this.land = V();
  }
  add(x, y, z, vx, vy, vz, s0, s1, life, al = 1) { if (this.p.length >= N) this.p.shift(); this.p.push({ x, y, z, vx, vy, vz, s0, s1, life, t: 0, r: Math.random() * 6.28, w: (Math.random() - .5) * 3, s: Math.random(), al, hit: false }); }
  stream(dt, from, dir, vel, power) { // vel: his own speed is carried by the flame
    this.emit += dt * 330 * power; const sd = V().crossVectors(dir, Y).normalize(), up = V().crossVectors(sd, dir); while (this.emit > 1) { this.emit--; const sub = Math.random() * dt, sp = 25 + Math.random() * 7, a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.7, k = sp * sub; this.add(from.x + dir.x * k, from.y + dir.y * k, from.z + dir.z * k, dir.x * sp + (sd.x * Math.cos(a) + up.x * Math.sin(a)) * r + vel.x, dir.y * sp + (sd.y * Math.cos(a) + up.y * Math.sin(a)) * r + vel.y, dir.z * sp + (sd.z * Math.cos(a) + up.z * Math.sin(a)) * r + vel.z, .07 + Math.random() * .06, .9 + Math.random() * 1.0, .72 + Math.random() * .42); }
  }
  burst(p, n, size) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 2.6; this.add(p.x + Math.cos(a) * .3, p.y + Math.random() * .6, p.z + Math.sin(a) * .3, Math.cos(a) * s, 1.4 + Math.random() * 3, Math.sin(a) * s, .2 * size, (.6 + Math.random() * .6) * size, .45 + Math.random() * .6); } }
  update(dt, cam, from, dir, power, air) {
    const P = this.p; let lit = 0; for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]; q.t += dt; if (q.t > q.life) { P.splice(i, 1); continue; } const d = Math.exp(-dt * (q.hit ? 3.2 : 1.15)); q.vx *= d; q.vz *= d; q.vy = q.vy * d + dt * (q.hit ? 4.5 : 1.6); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt;
      if (!q.hit && inside(q.x, q.y, q.z)) { q.hit = true; q.x -= q.vx * dt; q.z -= q.vz * dt; q.vx *= -.08; q.vz *= -.08; q.vy = 1 + Math.random() * 2; } const g = floor(q.x, q.z, q.y, .5) + .12; if (q.y < g) { q.y = g; if (!q.hit) { q.hit = true; const a = Math.random() * 6.28, s = 1.5 + Math.random() * 3.5; q.vx = q.vx * .22 + Math.cos(a) * s; q.vz = q.vz * .22 + Math.sin(a) * s; q.vy = .4 + Math.random() * 1.8; q.life += .35 * Math.random(); this.land.lerp(V(q.x, g + .6, q.z), .12); } } if (q.hit) lit++; q.d = (q.x - cam.x) ** 2 + (q.y - cam.y) ** 2 + (q.z - cam.z) ** 2;
    }
    P.sort((a, b) => b.d - a.d); P.forEach((q, i) => { const u = q.t / q.life; this.a.setXYZW(i, q.x, q.y, q.z, lerp(q.s0, q.s1, Math.pow(u, .75))); this.b.setXYZW(i, u, q.r, q.s, q.al); }); this.g.instanceCount = P.length; this.a.needsUpdate = this.b.needsUpdate = true;
    const fl = .8 + Math.random() * .4, [A, B] = this.lights; A.position.copy(from).addScaledVector(dir, 2.4); A.intensity = lerp(A.intensity, power * 90 * fl, damp(18, dt)); this.hot = lerp(this.hot, clamp(lit / 40, 0, 1), damp(8, dt)); B.position.copy(this.land); B.position.y += .8; B.intensity = this.hot * 190 * fl;
  }
}
