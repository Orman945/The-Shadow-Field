// Riding: calling him, getting on and off, steering, and what his fire does to the shadows.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { WATER } from './layout.js';
import { inside, walkable } from './roost.js';
import { SEAT, STIRRUP, HORN } from './dragon.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const RANGE = 27;
export class Riding {
  constructor(game, dragon, flame) { this.g = game; this.d = dragon; this.fl = flame; this.r = null; this.view = 0; this.trigger = false; this.tip = ''; }
  get on() { return !!this.r; }
  get seated() { return !!this.r && this.r.dir > 0; }
  get moving() { return !!this.r && (this.r.dir < 0 || this.r.u < 1); }
  reset(x, z, yaw) { this.r = null; this.g.k.ride = null; this.g.k.girth = 0; this.g.k.high = 0; this.trigger = false; this.d.reset(x, z, yaw); this.fl.p.length = 0; }
  distance() { return Math.hypot(this.d.pos.x - this.g.k.pos.x, this.d.pos.z - this.g.k.pos.z); }
  key() { // E: climb on, get off, or call him over
    const g = this.g, k = g.k, d = this.d; if (g.airOn || k.dead) return; const G = g.giant; if (G.on && (G.state !== 'free' || G.act)) return; // not in the middle of the change or a blow
    if (this.r) { if (this.r.u < 1 || this.r.dir < 0) return; if (d.air || d.launch > 0) { this.say('Hold C to come down first.', 2.5); return; } if (d.pos.y > heightAt(d.pos.x, d.pos.z) + 1 || !this.spot(true)) { this.say('No way down from here. Land in the street, the courtyard or on the bridge.', 3.5); return; } this.off(); return; }
    if (G.near) { G.take(); return; } if (this.distance() < 4.8 && d.grounded && d.speed < 2.5) { this.up(); return; } this.say('He heard you.', 2.5); d.call(g.realm.perch(true)); d.roar = .9; g.audio.roar(d.pos);
  }
  say(t, s) { this.g.hint = s; document.getElementById('hint').textContent = t; }
  up() { const k = this.g.k, d = this.d, B = this.g.giant.on ? this.g.giant : k; k.attack = null; k.queue = false; k.dodge = 0; k.planted = 0; d.goal = null; d.ridden = true; Object.assign(d.ctl, { speed: 0, lift: 0, fire: false, aim: null, yaw: d.yaw }); this.r = k.ride = { u: 0, dir: 1, p0: B.root.position.clone(), q0: B.root.quaternion.clone(), f0L: B.n.footL.getWorldPosition(V()), f0R: B.n.footR.getWorldPosition(V()), seat: V(), q: new THREE.Quaternion(), footL: V(), footR: V(), horn: V(), lean: V() }; this.g.audio.saddle(); this.say('Space to rise, C to descend. Hold left click to breathe fire. E to get off.', 9); }
  spot(ask) { // where the rider's feet come down: on his left, or on the side that has room. ask: null if there is none
    const d = this.d, G = this.g.giant, big = G.on, w = big ? 2.15 : 1.75, rad = big ? G.rad : .35; let p; for (const [x, z] of [[w, .35], [-w, .35], [w, -1.6], [-w, -1.6], [0, 3.4], [0, -3.6]]) { p = V(x, 0, z).applyAxisAngle(Y, d.yaw).add(d.pos); if (!walkable(p.x, p.z)) continue; this.g.world.collide(p, rad); p.y = heightAt(p.x, p.z); return p; } if (ask) return null;
    p = V(w, 0, .35).applyAxisAngle(Y, d.yaw).add(d.pos); this.g.world.collide(p, rad); p.y = heightAt(p.x, p.z); return p;
  }
  off() { const k = this.g.k, d = this.d, r = this.r, p = this.spot(), G = this.g.giant, [w, a] = G.on ? G.stand : [.12, .092]; r.dir = -1; r.p0.copy(p); r.q0.setFromAxisAngle(Y, d.yaw); for (const [n, s] of [['f0L', 1], ['f0R', -1]]) { r[n].set(s * w, 0, 0).applyAxisAngle(Y, d.yaw).add(p); r[n].y = heightAt(r[n].x, r[n].z) + a; } d.ctl.speed = 0; d.ctl.lift = 0; d.ctl.fire = false; d.ctl.aim = null; this.trigger = false; this.g.audio.saddle(); }
  finish(at) { const k = this.g.k, d = this.d; k.pos.copy(at); k.vel.set(0, 0, 0); k.yaw = d.yaw; k.ride = this.r = null; k.girth = k.high = 0; d.ridden = false; d.ctl.aim = null; d.ctl.fire = false; }
  thrown() { this.finish(this.spot()); }
  aimPoint() { // what the middle of the screen points at, with a little help toward a shadow close to it
    const g = this.g, o = g.cam.position, f = g.cam.getWorldDirection(V()); let best = null, ba = .13; for (const b of g.beasts.list) { if (b.dead) continue; const p = b.pos.clone().add(V(b.vel.x * .3, b.k.mid ?? .6, b.vel.z * .3)); if (p.distanceTo(this.d.pos) > 42) continue; const a = p.clone().sub(o).angleTo(f); if (a < ba) { ba = a; best = p; } } if (best) return best;
    const p = V(); for (let s = 6; s < 75; s += 1.5) { p.copy(o).addScaledVector(f, s); if (p.y < heightAt(p.x, p.z) + .1 || (s > 14 && inside(p.x, p.y, p.z))) return p; } return p.copy(o).addScaledVector(f, 45);
  }
  steer(K, held) {
    const d = this.d, c = d.ctl, g = this.g, w = K.has('KeyW') || K.has('ArrowUp'), s = K.has('KeyS') || K.has('ArrowDown'), side = (K.has('KeyA') ? 1 : 0) - (K.has('KeyD') ? 1 : 0), fast = K.has('ShiftLeft') || K.has('ShiftRight'); c.face = false;
    if (held) { c.speed = d.air ? 6 : 0; c.lift = 0; c.fire = false; c.aim = null; c.yaw = d.yaw; return; }
    c.lift = K.has('Space') ? 1 : K.has('KeyC') ? -1 : 0; c.fire = this.trigger || K.has('KeyF') || K.has('KeyJ'); c.aim = c.fire ? this.aimPoint() : null;
    if (d.air || d.launch > 0) { c.speed = s ? 0 : w ? (fast ? 25 : 15) : side ? 9 : 0; c.yaw = g.yaw + side * (w ? .75 : 1.2); }
    else if (w || side) { c.speed = fast ? 8.6 : 3.1; c.yaw = g.yaw + (w ? side * .8 : s ? side * 2.3 : side * Math.PI / 2); } else if (s) { c.speed = -1.5; c.yaw = d.yaw; } else { c.speed = 0; c.yaw = c.fire ? g.yaw : d.yaw; c.face = c.fire; }
  }
  // moves the dragon, and the knight with him; runs every frame
  update(dt, on, held) {
    const g = this.g, k = g.k, d = this.d, r = this.r; d.look = !r && !k.dead && this.distance() < 24 ? k.pos.clone().add(V(0, 1.5, 0)) : null;
    if (r) { if (r.dir > 0 && r.u >= 1 && on) this.steer(g.keys, held); else { d.ctl.speed = 0; d.ctl.lift = 0; d.ctl.yaw = d.yaw; } } else if (d.goal) d.goal = g.realm.perch();
    d.move(dt, g.world); this.stuck = r && d.blocked && (g.keys.size || !d.air) ? (this.stuck || 0) + dt : 0; if (this.stuck > .6 && !(g.hint > 0)) this.say(g.keys.has('KeyC') && d.pos.y < WATER + 4 ? 'He will not land on the water.' : 'He does not fit through there. Rise above it.', 2); if (d.step) g.audio.paw(d.pos, d.run); if (d.landed) g.shake = Math.max(g.shake, r ? .3 : .12);
    if (r) {
      r.u = clamp(r.u + r.dir * dt / (r.dir > 0 ? 1.05 : .85), 0, 1); d.onBack(SEAT, r.seat); d.onBack(STIRRUP, r.footL); d.onBack(V(-STIRRUP.x, STIRRUP.y, STIRRUP.z), r.footR); d.onBack(HORN, r.horn); r.q.copy(d.backQ);
      const ax = clamp((d.speed - (this.ls ?? d.speed)) / Math.max(dt, .001) * .018, -.1, .1), lx = clamp(.02 + d.speed * .009 + ax + d.pitch * -.35, -.22, .42), kz = 1 - Math.exp(-dt * 4); this.ls = d.speed; r.lean.x = lerp(r.lean.x, lx, kz); r.lean.z = lerp(r.lean.z, -d.roll * .35, kz);
      if (r.dir < 0 && r.u <= 0) this.finish(r.p0); else { k.pos.copy(d.pos); k.vel.copy(d.vel); k.yaw = d.yaw; k.girth = 1.7; k.high = d.h; }
    } else d.push(k.pos, g.giant.on ? g.giant.rad : .35);
    if (!r || d.h > 2.6) for (const b of g.beasts.list) if (!b.dead) d.push(b.pos, .45);
    this.view = lerp(this.view, r && r.dir > 0 ? 1 : 0, 1 - Math.exp(-dt * 3.2)); g.audio.rush(r ? clamp(d.vel.length() / 25, 0, 1) ** 1.6 * (d.air ? 1 : .3) : 0); g.audio.fire(d.fire); { const n = this.distance(); g.audio.calm(on && !d.air && d.fire < .05 && d.roar <= 0 ? (r ? .5 : clamp((11 - n) / 8, 0, 1)) : 0, d.pos); }
    if (d.fire > .22) { this.fl.stream(dt, d.mouth, d.aimDir, d.vel, d.fire); this.burn(dt); }
    this.fl.update(dt, g.cam.position, d.mouth, d.aimDir, d.fire); this.prompt(on);
  }
  burn(dt) {
    const d = this.d, m = d.mouth, f = d.aimDir; for (let a = 2; a < RANGE; a += 1.5) this.g.blaze.touch(m.clone().addScaledVector(f, a), .3 + a * .05); for (const b of this.g.beasts.list) {
      if (b.dead || (b.state === 'form' && b.t < .6)) continue; const p = b.pos.clone().add(V(0, b.k.mid ?? .6 * b.k.size, 0)).sub(m), a = p.dot(f), lat = p.addScaledVector(f, -a).length(), pool = this.fl.hot > .3 && b.pos.distanceTo(this.fl.land) < 2.7; if ((a > 0 && a < RANGE && lat < 1.0 + a * .10 + (b.k.fat ?? 0)) || pool) { b.burn = (b.burn || 0) + dt; if (b.burn > .12 + Math.max(0, a) / 32) { b.burn = 0; this.fl.burst(b.pos, 26, 1.2 * b.k.size); this.g.banish(b, f, false, 'fire'); } } else b.burn = Math.max(0, (b.burn || 0) - dt);
    }
  }
  prompt(on) { if (!on || this.g.hint > 0) return; const near = !this.r && !this.g.k.dead && this.distance() < 4.8 && this.d.grounded && !this.g.k.attack && (!this.g.giant.on || (this.g.giant.state === 'free' && !this.g.giant.act)), t = this.g.giant.near ? 'Press E to take your sword.' : near ? 'Press E to climb onto your dragon.' : this.g.giant.ready && this.g.realm.zone !== 'castle' ? 'Your mana is full. Press Q to become Wealdgrim.' : ''; if (t !== this.tip) { this.tip = t; document.getElementById('hint').textContent = t; } }
}
