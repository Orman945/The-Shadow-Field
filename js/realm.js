// The rules of the land: the safe castle, the packs in the grassland, gold, the armory, what is remembered, and the king in his hall.
import * as THREE from 'three';
import { heightAt } from './world.js';
import { Places } from './castle.js';
import { Forged } from './forged.js';
import * as L from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = i => document.getElementById(i), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

// ---------- the numbers to play with ----------
export const GOLD = { wolf: 5, boar: 8, stag: 10, bear: 20, pack: 10, king: 150 };
const PRICE = { armor: [0, 0, 30, 60, 120], sword: [0, 0, 30, 60, 120], repair: 15 };  // what the step up to each level costs
const TAKEN = [0, 1, .8, .6, .4], BROKEN = 1.3;                                       // share of a blow that gets through at each level of armor, and once it is broken
const POWER = [0, 1, 1.25, 1.5, 1.8];                                                 // what the sword does to the king at each level
const HEAL = 25, REST = 3, MELT = 1.2;                                               // strength back each second in the castle; packs until the king is back; seconds outside the grassland before a pack gives up
const LOOK = { armor: [0, .5, .40, .30, .17] };             // each level of armor is a darker steel, with more fire in its cracks
const KEY = 'sf-castle', fresh = () => ({ gold: 0, armor: 1, sword: 1, broken: false, wave: 0, kills: 0, away: 0 });

export class Realm {
  constructor(game, models) {
    this.g = game; this.forged = new Forged(game, models.forged, models.firesword); this.places = new Places(game.scene, models); this.zone = 'castle'; this.out = 0; this.dark = 0; this.shopping = false; this.read();
    this.steel = new Set(); game.k.root.traverse(o => { if (o.isMesh && ['steel', 'trim'].includes(o.material.name)) this.steel.add(o.material); }); for (const m of this.steel) m.userData.was = m.color.clone();
    $('shop').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'leave') this.close(); else if (b.dataset.buy) this.buy(b.dataset.buy); });
    addEventListener('keydown', e => { if (this.shopping && (e.code === 'Escape' || e.code === 'KeyE') && !e.repeat && performance.now() - this.opened > 250) { e.preventDefault(); this.close(); } });
    this.look();
  }
  // ---------- what is remembered between visits ----------
  read() { this.s = fresh(); try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) for (const k in this.s) if (typeof o[k] === typeof this.s[k]) this.s[k] = o[k]; this.s.armor = clamp(this.s.armor | 0, 1, 4); this.s.sword = clamp(this.s.sword | 0, 1, 4); } catch { /* private mode, or nothing saved */ } }
  save() { const g = this.g; this.s.wave = g.wave; this.s.kills = g.kills; this.s.broken = g.k.broken; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* private mode */ } }
  forget() { this.s = fresh(); try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

  // ---------- where the story starts, and starts again after a fall ----------
  start() {
    const g = this.g, k = g.k, [x, z] = L.CASTLE.at(8, 0), [dx, dz] = L.CASTLE.at(L.COURT.s, 0); this.zone = 'castle'; this.out = 0; this.dark = 0; this.won = 0; this.shopping = false; $('shop').hidden = true;
    k.reset(x, z); k.broken = this.s.broken; k.yaw = L.CASTLE.yaw; g.yaw = L.CASTLE.yaw; g.camP.copy(k.pos).y += 1.5; g.ride.reset(dx, dz, L.CASTLE.yaw + .5); this.look(); this.throne();
  }
  menu() { const g = this.g, [x, z] = L.CASTLE.at(131, 2), [dx, dz] = L.CASTLE.at(128.5, -4.5); g.k.reset(x, z); g.k.yaw = L.CASTLE.yaw - .15; g.k.planted = 1; g.ride.reset(dx, dz, L.CASTLE.yaw + .9); this.throne(); }

  // ---------- armor, sword, gold ----------
  get taken() { return this.g.k.broken ? BROKEN : TAKEN[this.s.armor]; }
  get power() { return POWER[this.s.sword]; }
  loot(kind) { const n = GOLD[kind] || 0; if (!n) return; this.s.gold += n; this.flash(n); this.save(); this.g.hud(); }
  flash(n) { const e = $('gain'); e.textContent = `+${n}`; e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); this.g.audio.play('click', { v: 1.6, rate: 1.5, vary: .08, gap: .1 }); }
  packDone() { this.s.gold += GOLD.pack; this.flash(GOLD.pack); if (this.s.away > 0 && --this.s.away === 0) { this.g.say('Smoke over the mountain', 'Bratwrath is back on his throne.', 4); this.throne(); } this.g.hud(); this.save(); }
  look() { for (const m of this.steel) m.color.copy(m.userData.was).multiplyScalar(LOOK.armor[this.s.armor] * 2); this.forged.set(this.s.armor, this.s.sword); this.g.blaze.level = this.s.sword; }

  // ---------- the armory ----------
  get atForge() { const k = this.g.k; if (this.zone !== 'castle' || this.g.ride.on || k.dead) return false; const [s, l] = L.CASTLE.to(k.pos.x, k.pos.z); return Math.abs(s - L.FORGE.s) < 5.4 && l > 3.2 && l < 12.6; }
  key() { if (!this.atForge) return false; this.show(); return true; } // E: true if it was meant for the smith
  show() { const g = this.g; this.shopping = true; this.opened = performance.now(); g.state = 'shop'; g.keys.clear(); g.ride.trigger = false; $('hint').textContent = ''; $('shop').hidden = false; $('hud').hidden = true; this.list(); $('leave').focus(); if (document.pointerLockElement) document.exitPointerLock(); }
  close() { const g = this.g; this.shopping = false; $('shop').hidden = true; $('hud').hidden = false; g.state = 'play'; g.last = performance.now(); g.lock(); }
  offers() {
    const s = this.s, broken = this.g.k.broken, pct = n => Math.round(TAKEN[n] * 100), up = n => Math.round(POWER[n] * 100 - 100);
    return [
      { id: 'repair', name: 'Repair the armor', text: broken ? `Your armor is broken. Every blow does ${Math.round(BROKEN * 100)}% of its damage. Repairing brings level ${s.armor} back.` : 'Your armor is whole. It breaks when you become Wealdgrim.', price: broken ? PRICE.repair : null, done: 'Whole' },
      { id: 'armor', name: `Armor, level ${s.armor} of 4`, text: s.armor < 4 ? `Blows do ${pct(s.armor)}% of their damage now, and ${pct(s.armor + 1)}% at level ${s.armor + 1}. New armor comes whole.` : `Blows do ${pct(4)}% of their damage. Nothing stronger can be forged.`, price: s.armor < 4 ? PRICE.armor[s.armor + 1] : null, done: 'Finished' },
      { id: 'sword', name: `Dragon sword, level ${s.sword} of 4`, text: s.sword < 4 ? `Level ${s.sword + 1} does ${up(s.sword + 1)}% more damage to Bratwrath than the first sword${s.sword > 1 ? `, against ${up(s.sword)}% now` : ''}, and throws a bigger fire wave.` : `${up(4)}% more damage to Bratwrath, and the biggest fire wave.`, price: s.sword < 4 ? PRICE.sword[s.sword + 1] : null, done: 'Finished' }];
  }
  list(note = '') { $('purse').textContent = `You have ${this.s.gold} gold.`; $('note').textContent = note; $('wares').replaceChildren(...this.offers().map(o => { const d = document.createElement('div'), t = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p'), b = document.createElement('button'); d.className = 'ware'; h.textContent = o.name; p.textContent = o.text; t.append(h, p); b.dataset.buy = o.id; b.textContent = o.price === null ? o.done : `${o.price} gold`; b.disabled = o.price === null || o.price > this.s.gold; d.append(t, b); return d; })); }
  buy(id) {
    const o = this.offers().find(o => o.id === id), s = this.s, g = this.g; if (!o || o.price === null || o.price > s.gold) return; s.gold -= o.price;
    if (id === 'repair') g.k.broken = false; else s[id]++; if (id === 'armor') g.k.broken = false; g.k.crack.value = 0; for (const c of [g.k.cape, g.k.front, g.k.back]) { c.fresh = true; c.loose = false; c.mesh.visible = true; }
    g.audio.play('hit', { v: .5, rate: 1.5 }); g.audio.play('hit', { v: .4, rate: 1.7, wait: .32 }); this.look(); g.hud(); this.save(); this.list(id === 'repair' ? 'As good as new.' : id === 'armor' ? `Armor of level ${s.armor}. It suits you.` : `The sword is now level ${s.sword}.`);
  }

  // ---------- the dragon ----------
  perch(call) { // where he comes down when he is called
    const p = this.g.k.pos; if (this.zone === 'castle') { const [s, l] = L.CASTLE.to(p.x, p.z); if (Math.hypot(s - L.COURT.s, l) < L.COURT.r) return p.clone(); if (s < 119 && Math.abs(l) < 60) { const q = L.CASTLE.at(L.COURT.s, 0); if (call) this.g.ride.say(L.CASTLE.to(this.g.d.pos.x, this.g.d.pos.z)[0] < 0 && this.g.d.grounded ? 'He is waiting in the courtyard, at the end of the street.' : 'He heard you. He will land in the courtyard.', 4); return V(q[0], 0, q[1]); } }
    if (this.zone === 'cave') { const q = L.MOUNT.at(72, 6); if (call) this.g.ride.say('He cannot come in here. He will wait outside.', 3.5); return V(q[0], 0, q[1]); } return p.clone();
  }

  // ---------- the king ----------
  throne() { const g = this.g, K = g.king; K.leave(); this.places.home = this.s.away === 0; if (this.places.home) { const [x, z] = L.MOUNT.at(L.THRONE.s - .5, 0); K.sit(x, z, L.MOUNT.yaw); } }
  kingDown() { const g = this.g; this.s.away = REST; this.s.gold += GOLD.king; this.flash(GOLD.king); this.places.home = false; g.cleared = false; g.queue = []; this.won = 6.5; this.save(); g.hud(); }

  // ---------- every frame ----------
  update(dt, on) {
    const g = this.g, k = g.k, K = g.king, now = L.zone(k.pos.x, k.pos.z), was = this.zone; this.out = now === was ? 0 : this.out + dt;
    if (now !== was && (now !== 'field' || was !== 'field') && this.out > (was === 'field' ? MELT : .25)) { this.zone = now; this.out = 0; this.crossed(was, now); }
    if (on && this.zone === 'castle' && !k.dead && g.hp < 100) { g.hp = Math.min(100, g.hp + HEAL * dt); g.hud(); }
    // the king: he sits until someone steps onto his floor
    if (K.state === 'sit' && !K.gone) { const d = Math.hypot(k.pos.x - L.MOUNT.x, k.pos.z - L.MOUNT.z); K.root.visible = d < 130; if (K.root.visible) K.update(dt, k); if (on && this.zone === 'cave' && !k.dead && L.fromHall(k.pos) < L.HALL - 2.5) K.wake(); }
    if (this.won > 0 && on && (this.won -= dt) <= 0) g.finish('win');
    this.dark = lerp(this.dark, now === 'cave' ? 1 : 0, 1 - Math.exp(-dt * 2.2)); g.scene.environmentIntensity = lerp(1.5, .75, this.dark); { const c = g.world.sun.shadow.camera, w = this.dark > .5 ? 64 : 42; if (c.right !== w) { c.left = c.bottom = -w; c.right = c.top = w; c.updateProjectionMatrix(); } }
    if (this.dark > .02 && g.ride.fl.hot < .06) { const B = g.ride.fl.lights[1], f = L.fromHall(k.pos), t = clamp((f - 20) / 14, 0, 1), [x, z] = L.MOUNT.at(lerp(2, 34, t), 0); B.position.set(x, L.ROCK + lerp(9, 6, t), z); B.distance = 48; B.intensity = this.dark * 95 * (.93 + Math.random() * .1); } else g.ride.fl.lights[1].distance = 22;
    this.places.update(dt, g, now); this.forged.update(dt);
    if (on && !(g.hint > 0)) { const t = this.atForge ? 'Press E to speak to the smith.' : ''; if (t !== this.tip) { this.tip = t; $('hint').textContent = t; } } return !!this.tip;
  }
  crossed(was, now) {
    const g = this.g; if (was === 'field') { let n = 0; for (const b of [...g.beasts.list]) if (!b.king && !b.dead) { g.beasts.kill(b, V()); n++; } if (n || g.queue.length) g.ride.say('The shadows melt away. They will be back when you return.', 4); g.queue = []; g.cleared = false; }
    if (was === 'cave') { for (const b of [...g.beasts.list]) if (!b.king && !b.dead) g.beasts.kill(b, V()); if (g.king.state !== 'sit' && !g.king.dead && !g.king.gone) { g.beasts.list = g.beasts.list.filter(b => !b.king); this.throne(); } }
    if (now === 'field') g.gap = Math.max(g.gap, 3); if (now === 'castle') { g.say('The castle', 'You are safe here.', 2.6); this.save(); } g.hud();
  }
  where() { const g = this.g; return this.zone === 'castle' ? 'Safe in the castle' : this.zone === 'cave' ? (g.king.gone || g.king.dead ? 'The throne is empty' : 'The hall of the king') : null; }
  signs() { const [x, z] = L.CASTLE.at(60, 0), [a, b] = L.MOUNT.at(48, 0), c = L.CASTLE, m = L.MOUNT; return [{ name: 'The castle', kind: 'castle', p: V(x, 0, z), top: V(c.x, L.YARD + 24, c.z), hide: this.zone === 'castle' }, { name: 'The mountain', kind: 'cave', p: V(a, 0, b), top: V(m.x, L.ROCK + 46, m.z), hide: this.zone === 'cave' }]; }
  // A spot for a shadow, near the player and inside the grassland
  spot(yaw, near, far, wide, limit) { const p = this.g.k.pos; let q = null; for (let i = 0; i < 24; i++) { const a = yaw + (Math.random() - .5) * (wide + i * .25), d = near + Math.random() * (far - near), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; q = [x, z]; if (L.open(x, z) && Math.hypot(x, z) < limit - 5) return q; } const r = Math.hypot(...q); return L.open(...q) ? q.map(v => v * Math.min(1, (limit - 5) / r)) : null; }
}
