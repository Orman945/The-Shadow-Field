// Game loop: input, camera, waves, hits, menus.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Picture } from './picture.js';
import { World, heightAt, LIMIT } from './world.js';
import { Knight } from './knight.js';
import { Beasts, KINDS } from './beasts.js';
import { FX } from './fx.js';
import { Dragon, Flame } from './dragon.js';
import { Riding } from './ride.js';
import { Blaze } from './blaze.js';
import { Audio } from './audio.js';
import { Wealdgrim } from './giant.js';
import { King } from './king.js';

const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, TEST = location.search.includes('test');
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const WAVES = [['wolf', 'wolf', 'wolf'], ['wolf', 'wolf', 'boar', 'boar'], ['stag', 'wolf', 'wolf', 'boar', 'wolf'], ['king'], ['bear', 'wolf', 'wolf', 'stag'], ['stag', 'stag', 'boar', 'boar', 'boar', 'wolf', 'wolf'], ['bear', 'bear', 'stag', 'wolf', 'wolf', 'wolf', 'boar', 'boar']], KING = 3; // the king comes after the third pack, and again after every sixth pack from there on
const waveOf = n => WAVES[n] ?? ((n - KING) % 7 === 0 ? ['king'] : Array.from({ length: Math.min(12, 6 + n - WAVES.length + 2) }, () => ['wolf', 'wolf', 'boar', 'stag', 'bear'][Math.random() * 5 | 0]));
function blade(c, x, y, s) { // a small sword, point down
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#ffc766'; c.beginPath(); c.moveTo(0, 24); c.lineTo(-3.2, 17); c.lineTo(-3.2, -7); c.lineTo(-11, -7); c.lineTo(-11, -11); c.lineTo(-2, -11); c.lineTo(-2, -20); c.lineTo(2, -20); c.lineTo(2, -11); c.lineTo(11, -11); c.lineTo(11, -7); c.lineTo(3.2, -7); c.lineTo(3.2, 17); c.closePath(); c.fill(); c.beginPath(); c.arc(0, -21.5, 3.4, 0, 7); c.fill(); c.restore();
}
const packNo = n => n - Math.floor((n - KING - 1) / 7 + 1); // which pack this is, not counting the king
const RUNGS = [[3, 1], [3, .84], [2, 1], [2, .84], [1, 1], [1, .84], [0, 1], [0, .8]]; // steps of the automatic quality: level, sharpness
const NUM = ['first', 'second', 'third', 'fourth', 'fifth', 'last'];

async function bytes(name, tick) {
  const inline = globalThis.__ASSETS?.[name]; if (inline) { const s = atob(inline), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); tick(u.length); return u.buffer; }
  const r = await fetch(`./assets/${name}.glb`); if (!r.ok) throw new Error(`${name} did not load (${r.status})`); if (!r.body) { const b = await r.arrayBuffer(); tick(b.byteLength); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; tick(value.length); } const u = new Uint8Array(n); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } return u.buffer;
}
async function boot() {
  const names = ['knight', 'sword', 'trees', 'wolf', 'bear', 'stag', 'boar', 'dragon', 'wealdgrim', 'oldman', 'king'], total = 34e6; let got = 0; const L = new GLTFLoader(), models = {};
  await Promise.all(names.map(async n => { models[n] = await L.parseAsync(await bytes(n, b => { got += b; $('bar').style.width = Math.min(92, got / total * 92) + '%'; }), ''); }));
  $('msg').textContent = 'Raising the sun'; await new Promise(r => setTimeout(r, 30)); new Game(models);
}

class Game {
  constructor(models) {
    const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.42; r.shadowMap.enabled = true; $('view').append(r.domElement);
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(56, 1, .12, 12000); this.world = new World(r, s, models.trees); this.k = new Knight(s, models.knight, models.sword, models.oldman); this.fx = new FX(s); this.audio = new Audio(); this.beasts = new Beasts(s, models, this.fx, this.audio); this.beasts.world = this.world; this.d = new Dragon(s, models.dragon, this.audio); this.ride = new Riding(this, this.d, new Flame(s)); this.level = 3; this.rung = 0; this.fine = 1; this.blaze = new Blaze(this); this.giant = new Wealdgrim(this, models.wealdgrim); this.king = this.beasts.king = new King(this, models.king);
    this.pic = new Picture(r, s, this.cam); this.world.eye = this.cam;
    this.keys = new Set(); this.yaw = Math.PI * .22; this.pitch = .16; this.dist = 3.4; this.shake = 0; this.stop = 0; this.slow = 0; this.air = 0; this.airOn = false; this.state = 'menu'; this.hp = 100; this.kills = 0; this.wave = 0; this.fwd = V(0, 0, 1); this.camP = V(); this.t = 0; this.calm = 0;
    this.k.reset(0, 0); this.ride.reset(-4.9, -4.6, .75 + 1.15); this.k.yaw = .75; this.k.planted = 1; this.level = +(store.get('sf-quality') ?? 3); this.auto = store.get('sf-quality') === null; if (!this.auto) $('quality').value = this.level; this.applyQuality(); this.input(); addEventListener('resize', () => this.size());
    for (let i = 0; i < 30; i++) this.k.update(1 / 60); this.update(1 / 60); // warm every shader before the first fight
    const all = Object.keys(KINDS).map((k, i) => this.beasts.spawn(k, 3 + i, 6)); this.giant.show(true); this.king.show(true); this.k.man.visible = true; r.compile(s, this.cam); this.draw(); this.giant.show(false); this.king.show(false); this.k.man.visible = false; all.forEach(b => b); this.beasts.clear(); this.fx.p.length = 0; this.blaze.reset();
    $('bar').style.width = '100%'; $('load').hidden = true; $('menu').hidden = false; $('play').focus(); this.last = performance.now(); this.frames = []; if (!TEST) r.setAnimationLoop(t => this.loop(t));
    globalThis.game = this; window.claude?.hot?.snapshot(() => ({ wave: this.wave, kills: this.kills, playing: this.state !== 'menu' })); const back = d => { if (d?.playing) { this.resume = d; $('play').textContent = 'Return to the fight'; } }; window.claude?.hot?.ready ? window.claude.hot.ready(back) : back(window.claude?.hot?.data);
  }
  // ---- picture
  applyQuality() { // grass, sharpness, shadow map, edge smoothing, corner shade (samples), sunbeams, glow
    const [grass, sharp, map, samples, taps, rays, glow] = [[.26, .72, 1024, 0, 0, 0, 0], [.45, 1, 1024, 2, 0, 0, 1], [.7, 1.15, 2048, 4, 8, 1, 1], [1, 1.5, 2048, 4, 10, 1, 1]][this.level], P = this.pic, dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.world.setQuality(grass); this.world.smoothLeaves(samples > 0); this.r.setPixelRatio(this.level ? dpr : Math.min(dpr, 1)); P.scale = Math.min(1, sharp / this.r.getPixelRatio()) * this.fine; P.samples = samples; P.taps = taps || P.taps; P.on = { shade: !!taps, rays: !!rays, glow: !!glow };
    const sh = this.world.sun.shadow; if (sh.mapSize.x !== map) { sh.mapSize.set(map, map); sh.map?.dispose(); sh.map = null; } this.size();
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h); this.cam.aspect = w / h; this.fov = this.cam.fov = w < h ? 72 : 56; this.cam.updateProjectionMatrix(); const m = $('marks'); m.width = w; m.height = h; }
  // Automatic quality: a slow computer first loses a little sharpness, which is hard to see, and only then grass, shade and smooth edges.
  watchSpeed(ms) {
    if (!this.auto || this.state !== 'play' || document.hidden) return; this.frames.push(ms); if (this.frames.length < 100) return; const f = this.frames.slice(20).sort((a, b) => a - b)[48]; this.frames = []; if (f < 20.5 || this.rung >= RUNGS.length - 1) return;
    this.rung = Math.min(RUNGS.length - 1, this.rung + (f > 40 ? 3 : f > 28 ? 2 : 1)); [this.level, this.fine] = RUNGS[this.rung]; this.applyQuality();
  }
  draw() { this.pic.render(); }
  // ---- input
  input() {
    const el = this.r.domElement;
    addEventListener('keydown', e => { if (e.target.tagName === 'SELECT') return; if (this.state === 'play' && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (this.state !== 'play') return; if (e.code === 'KeyE') this.ride.key(); if (e.code === 'KeyQ') this.giant.key(); if (e.code === 'Space') this.dodge(); if (e.code === 'KeyM' || e.code === 'Tab') this.toggleAir(); if (e.code === 'KeyF' || e.code === 'KeyJ') this.swing(); if (e.code === 'Escape' || e.code === 'KeyP') this.pause(); });
    addEventListener('click', e => { if (e.target.closest?.('button')) this.audio.click(); }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('mouseup', e => { if (e.button === 0) this.ride.trigger = false; }); addEventListener('blur', () => { this.keys.clear(); this.ride.trigger = false; if (this.state === 'play' && !TEST) this.pause(); });
    el.addEventListener('mousedown', e => { if (this.state !== 'play') return; if (!this.locked) this.lock(); if (e.button === 0) { if (this.ride.seated) this.ride.trigger = true; else this.swing(); } if (e.button === 2) this.dodge(); }); addEventListener('contextmenu', e => { if (this.state === 'play') e.preventDefault(); });
    addEventListener('mousemove', e => { if (this.state !== 'play') return; this.mx = e.clientX / innerWidth * 2 - 1; this.yaw -= clamp(e.movementX, -150, 150) * .0024; this.pitch = clamp(this.pitch + clamp(e.movementY, -150, 150) * .0018, this.ride.on ? -.75 : -.42, this.ride.on ? 1.3 : 1.05); });
    addEventListener('wheel', e => { if (this.state === 'play') { const z = 1 + Math.sign(e.deltaY) * .09; if (this.ride.on) this.rdist = clamp((this.rdist ?? 10.5) * z, 6.5, 20); else this.dist = clamp(this.dist * z, 2.2, 8); } }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.state === 'play') this.pause(); });
    $('play').onclick = () => { this.audio.start(); this.begin(this.resume?.wave ?? (globalThis.__BOSS || location.search.includes('boss') ? KING : 0), this.resume?.kills ?? 0); this.resume = null; }; $('resume').onclick = () => { this.audio.start(); if (this.ended) this.next(); else this.unpause(); }; $('restart').onclick = () => { this.audio.start(); this.begin(0, 0); };
    $('sound').onclick = () => { this.audio.setOn(!this.audio.on); $('sound').textContent = 'Sound: ' + (this.audio.on ? 'on' : 'off'); };
    $('quality').onchange = e => { this.auto = e.target.value === 'auto'; this.rung = 0; this.fine = 1; if (this.auto) { this.level = 3; try { localStorage.removeItem('sf-quality'); } catch { /* private mode */ } } else { this.level = +e.target.value; store.set('sf-quality', this.level); } this.applyQuality(); };
  }
  lock() { try { const p = this.r.domElement.requestPointerLock?.(); p?.catch?.(() => { }); } catch { /* the frame forbids it: the mouse still steers, and the screen edge keeps turning */ } }
  // ---- flow
  begin(wave, kills) { this.beasts.clear(); this.king.leave(); this.blaze.reset(); this.giant.reset(); this.k.reset(0, 0); this.k.planted = 0; { const a = 2.45 + .62; this.ride.reset(Math.sin(a) * 7.5, Math.cos(a) * 7.5, 2.45 - 1.2); } this.yaw = 2.45; this.k.yaw = 2.45; this.pitch = .16; this.hp = 100; this.kills = kills; this.wave = wave; this.ended = null; this.airOn = false; this.queue = []; this.gap = 3.2; $('menu').hidden = $('pause').hidden = true; $('hud').hidden = false; this.state = 'play'; this.lock(); this.hud(); this.audio.horn(); this.hint = 9; $('hint').textContent = 'Left click to swing. Space to dodge. Press E to call your dragon. Press Q to become Wealdgrim.'; }
  pause() { this.state = 'pause'; this.ride.trigger = false; this.audio.hush(); this.ended = null; $('ptitle').textContent = 'Paused'; $('ptext').textContent = 'The wind holds its breath.'; $('resume').textContent = 'Continue'; $('pause').hidden = false; $('resume').focus(); if (document.pointerLockElement) document.exitPointerLock(); }
  unpause() { $('pause').hidden = true; this.state = 'play'; this.last = performance.now(); this.lock(); }
  next() { $('pause').hidden = true; if (this.ended === 'dead') { this.begin(this.wave, this.kills); return; } this.ended = null; this.state = 'play'; this.k.planted = 0; this.gap = 2; this.lock(); }
  finish(kind) { this.state = 'over'; this.ride.trigger = false; this.audio.hush(); this.ended = kind; const best = Math.max(+(store.get('sf-best') || 0), this.kills); store.set('sf-best', best); $('ptitle').textContent = kind === 'dead' ? 'The knight has fallen' : 'The field is quiet'; $('ptext').textContent = `${this.kills} shadows banished. Your best is ${best}.` + (kind === 'win' ? ' More will come if you stay.' : ''); $('resume').textContent = kind === 'dead' ? 'Rise again' : 'Keep watch'; $('pause').hidden = false; $('resume').focus(); if (document.pointerLockElement) document.exitPointerLock(); }
  say(t, sub = '', time = 3) { const b = $('banner'); b.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.append(s); } b.classList.add('on'); this.bannerT = time; }
  hud() { $('hp').style.width = this.hp + '%'; $('kills').textContent = this.kills; const n = this.beasts.alive + (this.queue?.length || 0); $('left').textContent = this.beasts.list.some(b => b.king && !b.dead) ? 'The king is in the field' : n ? `${n} left in the field` : 'The field is still'; }
  toggleAir() { this.airOn = !this.airOn; if (this.airOn) { this.hint = 4; $('hint').textContent = 'The whole land. Press M to come back down.'; } }
  banish(b, dir, steel, how = 'wave') { if (b.king) return void b.struck(dir, steel === 'fist' ? 'fist' : steel ? 'steel' : how); this.beasts.kill(b, dir); this.kills++; this.giant.gain(); if (steel) { if (steel === 'fist') this.audio.fist(); else this.audio.hit(); this.stop = .075; this.shake = Math.max(this.shake, .28); } this.hud(); if (!this.beasts.alive && !this.queue.length) { this.slow = steel ? .9 : .35; this.gap = 4.5; this.cleared = true; } }
  swing() {
    if (this.airOn || this.ride.on) return; if (this.giant.on) return void this.giant.strike(); const k = this.k; if (!k.armed) return void this.giant.say('Your hands are empty. Follow the mark to your sword.', 2.5); if (!k.startAttack()) return; let best = null, bd = 5.2, bl = 0; this.mark = null; const f = this.wish?.lengthSq() ? this.wish.clone().normalize() : this.fwd; for (const b of this.beasts.list) { if (b.dead) continue; const d = V(b.pos.x - k.pos.x, 0, b.pos.z - k.pos.z), L = d.length(); if (d.normalize().dot(f) > .05 || L < 2) { const s = L - d.dot(f); if (s < bd) { bd = s; best = d; bl = L; this.mark = b; } } }
    this.aim = Math.atan2((best || f).x, (best || f).z); this.lungeV = best && bl < 5 ? clamp((bl - 1.25) / .34, .4, 9) : k.attack.def.step;
  }
  dodge() { const k = this.k; if (this.giant.on) return void (this.airOn || this.ride.on || this.giant.leap()); if (this.airOn || this.ride.on || k.dodge > 0 || k.dead || (this.dodgeCool || 0) > 0) return; k.attack = null; k.queue = false; k.dodge = .5; this.dodgeCool = .75; this.dir = this.wish?.lengthSq() ? this.wish.clone().normalize() : V(-Math.sin(k.yaw), 0, -Math.cos(k.yaw)); this.audio.dash(); }
  bite(b, dir) {
    const k = this.k; if (this.giant.on) return void this.giant.bitten(b); if (k.dead || k.dodge > .08 || k.hurt > .1) return; const up = this.ride.on; this.hp = Math.max(0, this.hp - b.k.dmg * (up ? .5 : 1)); this.calm = 0; k.hurt = .35; this.shake = .5; this.blood = 1; this.stop = .05; this.push = up ? null : dir.clone().multiplyScalar(4.5); if (k.attack && k.attack.t < k.attack.def.from) k.attack = null; this.audio.hurt(); this.hud(); if (this.hp <= 0) { if (up) this.ride.thrown(); k.dead = .001; k.attack = null; this.overT = 2.6; this.audio.fall(); this.audio.defeat(); }
  }
  // ---- simulation
  update(dt) {
    const k = this.k, W = this.world, on = this.state === 'play'; this.t += dt; const real = dt; if (this.stop > 0) { this.stop -= dt; dt *= .08; } else if (this.slow > 0) { this.slow -= dt; dt *= .3; }
    this.air = lerp(this.air, this.airOn ? 1 : 0, 1 - Math.exp(-real * 2.2)); const held = this.airOn;
    if (on && !this.locked && this.mx !== undefined && Math.abs(this.mx) > .86) this.yaw -= Math.sign(this.mx) * (Math.abs(this.mx) - .86) * 14 * real;
    if (on) { const K = this.keys; if (K.has('ArrowLeft')) this.yaw += real * 2; if (K.has('ArrowRight')) this.yaw -= real * 2; }
    this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const K = this.keys, mz = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), mx = (K.has('KeyA') ? 1 : 0) - (K.has('KeyD') ? 1 : 0); this.wish = V();
    if (on && !held && !k.dead) this.wish.addScaledVector(this.fwd, mz).add(V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(mx)); if (this.wish.lengthSq()) this.wish.normalize();
    const run = K.has('ShiftLeft') || K.has('ShiftRight'); let vel = this.wish.clone().multiplyScalar((run ? 6.1 : 3.1) * (k.mired && !this.giant.on ? .48 : 1)), rate = 9, face = this.wish.lengthSq() ? Math.atan2(this.wish.x, this.wish.z) : null; this.dodgeCool = Math.max(0, (this.dodgeCool || 0) - dt);
    if (k.dodge > 0) { vel = this.dir.clone().multiplyScalar(9.5 * Math.pow(k.dodge / .5, .7)); rate = 30; face = null; } else if (k.attack) { const a = k.attack, m = this.mark; vel.multiplyScalar(.22); if (m && !m.dead && a.t < a.def.to - .08) { const d = V(m.pos.x + m.vel.x * .1 - k.pos.x, 0, m.pos.z + m.vel.z * .1 - k.pos.z), L = d.length(); if (L < 6) { this.aim = Math.atan2(d.x, d.z); this.lungeV = clamp((L - 1.35) / Math.max(.09, a.def.to - .1 - a.t), .3, 9.5); } } if (a.t > a.def.from - .1 && a.t < a.def.to) vel.add(V(Math.sin(this.aim), 0, Math.cos(this.aim)).multiplyScalar(this.lungeV)); face = this.aim; rate = 14; }
    const G = this.giant; if (G.on) { this.push = null; ({ vel, rate, face } = G.move(dt, run, on && !held)); }
    if (this.ride.on) this.push = null; if (this.push) { vel.add(this.push); this.push.multiplyScalar(Math.exp(-dt * 9)); if (this.push.length() < .1) this.push = null; } k.vel.lerp(vel, 1 - Math.exp(-dt * rate)); if (k.dead) k.vel.multiplyScalar(Math.exp(-dt * 6));
    const R = this.ride; if (R.on) face = null; else if (on || k.dead) { k.pos.addScaledVector(k.vel, dt); if (W.collide(k.pos, G.on ? G.rad : .35) && !(this.edge > 0)) { this.edge = 6; this.say('No further', 'The shadows are in the field behind you.', 2.4); } } this.edge = (this.edge || 0) - dt; if (!R.on) k.pos.y = heightAt(k.pos.x, k.pos.z) + (G.on ? G.h : 0); R.update(dt, on, held); if (R.on && this.d.edge && !(this.edge > 0)) { this.edge = 6; this.say('No further', 'The shadows are in the field behind you.', 2.4); }
    const near = this.beasts.list.reduce((m, b) => b.dead ? m : Math.min(m, b.pos.distanceTo(k.pos)), 99); k.combat = lerp(k.combat, near < 13 && on ? 1 : 0, 1 - Math.exp(-dt * 4)); this.audio.tense = near < 25; this.audio.birds(); this.audio.blade(on && !k.dead && !R.on && !G.on && k.armed ? .6 + this.blaze.stoke * 2 : 0); if (face !== null) { const d = Math.atan2(Math.sin(face - k.yaw), Math.cos(face - k.yaw)); k.yaw += d * (1 - Math.exp(-dt * (G.on ? G.turn : k.attack ? 18 : 10))); }
    k.look = clamp(Math.atan2(Math.sin(this.yaw - k.yaw), Math.cos(this.yaw - k.yaw)), -.9, .9) * (this.state === 'menu' ? 0 : 1); if (k.dead) { k.dead += dt; if (this.overT > 0 && (this.overT -= real) <= 0) this.finish('dead'); }
    const b0 = k.base.clone(), t0 = (k.reach || k.tip).clone(); if (G.on) G.update(dt, on); else k.update(dt); G.settle(dt); this.king.settle(dt); if (k.attack && k.attack !== this.blow) this.audio.swing((k.combo - 1) % 3 === 2); this.blow = k.attack; if (k.footfall && on && !G.on) this.audio.step(run);
    if (k.striking && !R.on) for (const b of this.beasts.list) { if (b.dead || (b.state === 'form' && b.t < .6)) continue; const hit = this.beasts.touched(b, b0, t0, k.base, k.reach); if (hit) this.banish(b, V(b.pos.x - k.pos.x, 0, b.pos.z - k.pos.z).normalize(), true); }
    if (!held) this.beasts.update(dt, k, (b, d) => this.bite(b, d)); this.fx.update(dt, this.cam.position, k.base, k.tip, false); this.blaze.update(dt, k.striking && !R.on);
    if (on && !held && !k.dead) this.waves(dt); this.camera(real); W.update(dt, k.pos, this.cam.position, this.camDir ??= V()); this.scene.fog.density = lerp(.00022, .00016, this.air);
    this.blood = Math.max(0, (this.blood || 0) - real * 1.6); const low = this.hp < 30 && this.state !== 'menu' ? .35 + Math.sin(this.t * 4) * .1 : 0; $('blood').style.opacity = Math.max(this.blood * .9, low); this.pic.hurt.value = Math.max(this.blood * .5, k.dead ? .8 : low);
    if (this.bannerT > 0 && (this.bannerT -= real) <= 0) $('banner').classList.remove('on'); if (this.hint > 0 && (this.hint -= real) <= 0) $('hint').textContent = ''; this.marks(); this.audio.ear = { x: k.pos.x, z: k.pos.z, yaw: this.yaw };
  }
  waves(dt) {
    this.calm += dt; if (this.calm > 7 && this.hp < 100) { this.hp = Math.min(100, this.hp + dt * 3); $('hp').style.width = this.hp + '%'; }
    if (this.queue.length) { this.spawnT -= dt; if (this.spawnT <= 0 && this.beasts.alive < 8) { this.spawnT = .7; const a = this.yaw + (Math.random() - .5) * (this.first ? 1.0 : 3.6), d = this.first ? 15 : 17 + Math.random() * 9; this.first = false; const x = this.k.pos.x + Math.sin(a) * d, z = this.k.pos.z + Math.cos(a) * d, r = Math.hypot(x, z), s = r > LIMIT - 5 ? (LIMIT - 5) / r : 1; this.audio.form(this.beasts.spawn(this.queue.shift(), x * s, z * s).pos); this.hud(); } return; }
    if (this.beasts.alive) return; if (this.cleared) { this.cleared = false; this.wave++; this.hp = Math.min(100, this.hp + 30); this.hud(); if (this.wave === WAVES.length) this.winT = 2.4; } if (this.winT > 0) { if ((this.winT -= dt) <= 0) { this.k.planted = this.k.armed ? 1 : 0; this.finish('win'); } return; }
    this.gap -= dt; if (this.gap <= 0) { this.queue = [...waveOf(this.wave)]; this.spawnT = .2; this.first = true; this.gap = 4; this.audio.horn(); if (this.queue[0] === 'king') { this.hud(); return; } const no = packNo(this.wave), names = [...new Set(this.queue)].map(n => this.queue.filter(q => q === n).length > 1 ? { wolf: 'wolves', boar: 'boars', stag: 'stags', bear: 'bears' }[n] : 'a ' + n); this.say(NUM[no] ? `The ${NUM[no]} pack` : `Pack ${no + 1}`, names.join(', ').replace(/, ([^,]*)$/, ' and $1').replace(/^./, c => c.toUpperCase())); this.hud(); }
  }
  camera(dt) {
    const k = this.k, c = this.cam, f = this.fwd; let P, T;
    if (this.state === 'menu') { const a = k.yaw + .62 + Math.sin(this.t * .09) * .5; T = k.pos.clone().add(V(0, 1.18, 0)); P = T.clone().add(V(Math.sin(a) * 3.3, .22, Math.cos(a) * 3.3)); T.addScaledVector(V(Math.cos(a), 0, -Math.sin(a)), innerWidth > innerHeight ? -.95 : 0); P.y = Math.max(P.y, heightAt(P.x, P.z) + .5); this.camP.copy(k.pos).y += 1.5; }
    else {
      const rv = this.ride.view, big = this.giant.big, over = this.giant.over || 0, tgt = k.pos.clone().add(V(0, lerp(1.5 - (k.dead ? .5 : 0), 2.45, big), 0)); if (this.ride.on) tgt.lerp(this.ride.r.seat.clone().add(V(0, 2.3 + big * .7, 0)), Math.min(1, rv * 1.3)); { const v = this.fov + rv * 4 + clamp(this.d.speed / 25, 0, 1) * 9 * (this.ride.on ? 1 : 0); this.cam.fov = lerp(this.cam.fov, v, 1 - Math.exp(-dt * 2.5)); this.cam.updateProjectionMatrix(); } $('aim').style.opacity = this.ride.seated && this.state === 'play' ? .85 * (1 - this.air) : 0; this.camP.lerp(tgt, 1 - Math.exp(-dt * 14)); const cp = Math.cos(this.pitch), dir = V(f.x * cp, -Math.sin(this.pitch), f.z * cp), side = V(-f.z, 0, f.x); T = this.camP.clone().addScaledVector(side, lerp(.80, 1.30, big) * (1 - rv)).add(V(0, .12, 0)); P = T.clone().addScaledVector(dir, -lerp(this.dist * lerp(1, 1.6, big) * (1 + this.king.near * .45) + over * 1.8, this.rdist ?? 10.5, rv)); P.y += over * 2.6; // he leaps: look down on where he lands
      const g = heightAt(P.x, P.z) + .35; if (P.y < g) P.y = g; T.addScaledVector(dir, 6);
      if (this.air > .002) { const a = this.yaw + this.t * .03, R = 175, u = this.air * this.air * (3 - 2 * this.air), AP = k.pos.clone().add(V(-Math.sin(a) * R, 105, -Math.cos(a) * R)), AT = k.pos.clone().add(V(Math.sin(a) * 95, 14, Math.cos(a) * 95)); P.lerp(AP, u); T.lerp(AT, Math.min(1, u * 1.6)); P.y = Math.max(P.y, heightAt(P.x, P.z) + 1); }
      if (this.quake > .004) { this.quake *= Math.exp(-dt * 3.4); const s = this.quake, q = this.t; P.x += Math.sin(q * 71) * s * .13 + (Math.random() - .5) * s * .06; P.y += Math.sin(q * 83 + 1) * s * .17; T.x += Math.sin(q * 59 + 2) * s * .16; T.y += Math.sin(q * 77 + 4) * s * .22; }
      if (this.shake > .002) { this.shake *= Math.exp(-dt * 8); const s = this.shake * .14; P.x += (Math.random() - .5) * s; P.y += (Math.random() - .5) * s; T.y += (Math.random() - .5) * s * 2; }
    }
    c.position.copy(P); c.lookAt(T); c.updateMatrixWorld(); (this.camDir ??= V()); c.getWorldDirection(this.camDir); this.camDir.y = 0; this.camDir.normalize();
  }
  marks() { // compass strip, and markers over the land in the world view
    const c = $('compass'), g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h); if (this.state === 'menu') return; const bg = g.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, 'rgba(8,7,6,0)'); bg.addColorStop(.25, 'rgba(8,7,6,.55)'); bg.addColorStop(.75, 'rgba(8,7,6,.55)'); bg.addColorStop(1, 'rgba(8,7,6,0)'); g.shadowBlur = 0; g.fillStyle = bg; g.fillRect(0, 0, w, h); const span = 1.9, at = a => { const d = Math.atan2(Math.sin(this.yaw - a), Math.cos(this.yaw - a)); return Math.abs(d) < span / 2 ? w / 2 + d / span * w : null; }; g.textAlign = 'center'; g.font = '30px "IM Fell English SC",Georgia,serif'; g.shadowColor = '#000'; g.shadowBlur = 6;
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = at(a); if (x === null) continue; g.globalAlpha = 1 - Math.abs(x / w * 2 - 1) ** 2; g.fillStyle = '#efe6d2'; if (i % 4 === 0) g.fillText('NWSE'[i / 4], x, 32); else g.fillRect(x - 1, i % 2 ? 18 : 12, 2, i % 2 ? 8 : 18); }
    g.globalAlpha = 1; for (const b of this.beasts.list) { if (b.dead) continue; const a = Math.atan2(b.pos.x - this.k.pos.x, b.pos.z - this.k.pos.z), d = Math.atan2(Math.sin(this.yaw - a), Math.cos(this.yaw - a)), x = w / 2 + clamp(d / span, -.485, .485) * w, s = clamp(15 - b.pos.distanceTo(this.k.pos) * .25, 7, 13); g.fillStyle = '#e8843a'; g.beginPath(); g.moveTo(x, 64); g.lineTo(x - s * .8, 64 - s * 1.3); g.lineTo(x + s * .8, 64 - s * 1.3); g.fill(); }
    if (!this.ride.on) { const a = Math.atan2(this.d.pos.x - this.k.pos.x, this.d.pos.z - this.k.pos.z), d = Math.atan2(Math.sin(this.yaw - a), Math.cos(this.yaw - a)), x = w / 2 + clamp(d / span, -.485, .485) * w; g.fillStyle = '#efe6d2'; g.beginPath(); g.moveTo(x, 66); g.lineTo(x - 7, 57); g.lineTo(x, 48); g.lineTo(x + 7, 57); g.fill(); }
    const m = $('marks'), q = m.getContext('2d'), G = this.giant; q.clearRect(0, 0, m.width, m.height); if (G.lost) { const p = G.blade.p, a = Math.atan2(p.x - this.k.pos.x, p.z - this.k.pos.z), d = Math.atan2(Math.sin(this.yaw - a), Math.cos(this.yaw - a)); blade(g, w / 2 + clamp(d / span, -.47, .47) * w, 40, 1); if (this.air < .5 && this.state === 'play') this.lead(q, m, p, d); }
    if (this.air < .5) return; q.globalAlpha = (this.air - .5) * 2; q.font = '18px "IM Fell English",Georgia,serif'; q.textAlign = 'center'; q.shadowColor = '#000'; q.shadowBlur = 6; const put = (p, t, col) => { const v = p.clone().add(V(0, 3, 0)).project(this.cam); if (v.z > 1) return; const x = (v.x + 1) / 2 * m.width, y = (1 - v.y) / 2 * m.height; q.fillStyle = col; q.beginPath(); q.moveTo(x, y); q.lineTo(x - 7, y - 13); q.lineTo(x + 7, y - 13); q.fill(); if (t) q.fillText(t, x, y - 20); }; put(this.k.pos, this.giant.on ? 'Wealdgrim' : 'The knight', '#fff3d6'); if (!this.ride.on) put(this.d.pos, 'Your dragon', '#fff3d6'); if (G.lost) put(G.blade.p, 'Your sword', '#ffc766'); for (const b of this.beasts.list) if (!b.dead) put(b.pos, b.king ? b.k.name : '', '#e8843a');
  }
  lead(q, m, p, d) { // the mark over his sword, or at the edge of the screen on the side where it is
    const W = m.width, H = m.height, v = p.clone().add(V(0, .75, 0)), away = this.giant.away, front = v.clone().sub(this.cam.position).dot(this.cam.getWorldDirection(V())) > .3; v.project(this.cam); let x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; const seen = front && x > 60 && x < W - 60 && y > 110 && y < H - 150, wide = Math.min(W * .5 - 70, 620);
    q.save(); q.globalAlpha = seen ? clamp((away - 1.2) / 1.5, 0, 1) * .95 : .95; q.font = '19px "IM Fell English",Georgia,serif'; q.textAlign = 'center'; q.shadowColor = '#000'; q.shadowBlur = 7; q.fillStyle = q.strokeStyle = '#ffc766'; const bob = Math.sin(this.t * 3.2) * 4, tri = a => { q.save(); q.rotate(a); q.beginPath(); q.moveTo(0, 13); q.lineTo(-9, 0); q.lineTo(9, 0); q.fill(); q.restore(); }, far = `${Math.max(1, Math.round(away))} m`;
    if (seen) { y -= 26 + bob; q.translate(x, y); tri(0); q.fillText(far, 0, -10); blade(q, 0, -48, 1.15); }
    else { const b = front && Math.abs(d) < .9 ? (y <= 110 ? Math.PI : y >= H - 150 ? 0 : Math.sign(d) * -Math.PI / 2) : Math.abs(d) > 2.5 ? 0 : Math.sign(d) * -Math.PI / 2; x = Math.abs(b) === Math.PI / 2 ? W / 2 + Math.sign(d) * wide : clamp(front ? x : W / 2 + Math.sin(d) * wide, 90, W - 90); y = b === 0 ? H - 190 : b === Math.PI ? 150 : H * .46; q.translate(x, y); q.save(); q.translate(Math.sin(-b) * (34 + bob), Math.cos(b) * (Math.abs(b) === Math.PI / 2 ? 0 : 42 + bob)); tri(b); q.restore(); blade(q, 0, 0, 1.15); q.fillText(far, 0, b === 0 ? -34 : 44); }
    q.restore();
  }
  loop(t) { const ms = t - this.last; this.last = t; if (ms <= 0) return; this.watchSpeed(ms); const dt = Math.min(ms / 1000, .05); if (this.state !== 'pause') this.update(dt); this.draw(); }
}
boot().catch(e => { console.error(e); $('msg').textContent = 'The game could not start: ' + e.message + '. It needs a browser with WebGL 2 and hardware acceleration turned on.'; });
