// Plays the recorded sounds in assets/sounds. Their timing and evened-out loudness are in sounds.js; how loud each one is in the game is set here.
import { SOUNDS } from './sounds.js';

const MIX = { // decibels, all measured from the same loudness: 0 is the loudest anything should be
  wind: -12, birds: -12, walk: -13, run: -11, swing: -7, heavy: -3, slash: -4, blade: -23, dodge: -9, hurt: -1, fall: -2,
  form: -8, hit: 0, dissolve: -6, 'wolf-growl': -3, 'wolf-bite': -1, 'boar-growl': -3, 'boar-bite': -1, 'stag-growl': -3, 'stag-bite': -1, 'bear-growl': -1, 'bear-bite': 1, hoof: -9,
  ignite: -3, trees: -5, roar: 3, paw: -8, flap: -4, land: 0, breath: -1, flame: 0, rush: -5, calm: -13, saddle: -7, horn: -3, defeat: -2, click: -12, fist: 1, gust: -4, growl: -5, leap: -3, crash: -1, quake: 3
};
const LOOPS = Object.keys(SOUNDS).filter(n => SOUNDS[n].loop), FILES = Object.keys(SOUNDS).filter(n => !SOUNDS[n].takes);
const db = v => 10 ** (v / 20), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

async function file(name) {
  const inline = globalThis.__ASSETS?.['sounds/' + name]; if (inline) return Uint8Array.from(atob(inline), c => c.charCodeAt(0)).buffer;
  const r = await fetch(`./assets/sounds/${name}.mp3`); if (!r.ok) throw new Error(`sound ${name} did not load (${r.status})`); return r.arrayBuffer();
}

export class Audio {
  constructor() {
    this.on = true; this.ear = { x: 0, z: 0, yaw: 0 }; this.buf = {}; this.loops = {}; this.last = {}; this.want = {}; this.tense = false; this.heat = 0;
    const C = window.OfflineAudioContext; if (!C) return; const c = new C(1, 1, 44100); // decodes before the first click, when real sound is not allowed yet
    this.ready = Promise.all(FILES.map(async n => { try { this.buf[n] = await c.decodeAudioData(await file(n)); if (this.c && n in this.want) this.loop(n, ...this.want[n]); } catch (e) { console.warn(String(e)); } }));
  }
  start(c) {
    if (this.c) return void this.c.resume(); const C = window.AudioContext || window.webkitAudioContext; if (!c && !C) return; c = this.c = c || new C();
    this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; const k = c.createDynamicsCompressor(); k.threshold.value = -12; k.knee.value = 8; k.ratio.value = 10; k.attack.value = .002; k.release.value = .18; this.out.connect(k).connect(c.destination);
    this.loop('wind', 1); this.birds();
  }
  setOn(v) { this.on = v; this.out?.gain.setTargetAtTime(v ? 1 : 0, this.c.currentTime, .05); }
  // where a sound comes from, as seen by the player: [left to right, how loud]
  at(pos) { if (!pos) return [0, 1]; const dx = pos.x - this.ear.x, dz = pos.z - this.ear.z, d = Math.hypot(dx, dz) || 1; return [-(dx * Math.cos(this.ear.yaw) - dz * Math.sin(this.ear.yaw)) / d * .8 * Math.min(1, d / 2), 1 / (1 + d * .09)]; }
  // one sound, once. v: loudness, vary: random change of pitch, wait: seconds from now, land: seconds from now at which its loudest moment falls, gap: shortest time between two of them
  play(name, { pos, v = 1, vary = 0, rate = 1, wait = 0, land, gap = 0 } = {}) {
    const c = this.c; if (!c) return null; const t = c.currentTime; if (gap && t - (this.last[name] ?? -99) < gap) return null; this.last[name] = t;
    let file = name, skip = 0; const n = SOUNDS[name].takes; if (n) { const was = this.last[name + '#'] ?? -1; let i = Math.random() * (n - 1) | 0; if (i >= was && was >= 0) i++; this.last[name + '#'] = i; file = name + (i + 1); } if (!this.buf[file]) return null;
    if (land !== undefined) { wait = land - SOUNDS[file].peak; if (wait < 0) { skip = -wait; wait = 0; } }
    const s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(), [pan, near] = this.at(pos), g = SOUNDS[file].g * db(MIX[name]) * v * near; s.buffer = this.buf[file]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); p.pan.value = clamp(pan, -1, 1);
    if (skip) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .015); } else a.gain.value = g; s.connect(a).connect(p).connect(this.out); s.start(t + wait, skip);
    return { name, stop(time = .08) { a.gain.cancelScheduledValues(c.currentTime); a.gain.setTargetAtTime(0, c.currentTime, time); s.stop(c.currentTime + time * 6); } };
  }
  // one of the sounds that never end; v is how loud it is now
  loop(name, v, pan = 0, ease = .15) {
    this.want[name] = [v, pan, ease]; const c = this.c; if (!c) return; let l = this.loops[name];
    if (!l) { if (v < .002 || !this.buf[name]) return; const s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(), [from, to] = SOUNDS[name].loop; s.buffer = this.buf[name]; s.loop = true; s.loopStart = from; s.loopEnd = to; a.gain.value = 0; s.connect(a).connect(p).connect(this.out); s.start(0, SOUNDS[name].hold ? 0 : from + Math.random() * (to - from)); l = this.loops[name] = { s, a, p, v: 0 }; }
    if (Math.abs(l.v - v) < .002 && (v || !l.v)) return; l.v = v; const t = c.currentTime; l.a.gain.setTargetAtTime(v * SOUNDS[name].g * db(MIX[name]), t, ease); l.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, .1);
  }
  hush() { for (const n of LOOPS) if (n !== 'wind' && n !== 'birds') this.loop(n, 0); }

  // ---- the field
  birds() { this.loop('birds', this.tense ? 0 : 1, 0, this.tense ? .5 : 2.5); }
  // ---- the knight
  step(run) { this.play(run ? 'run' : 'walk', { vary: .05, v: .85 + Math.random() * .3 }); }
  swing(third) { this.play(third ? 'heavy' : 'swing', { land: third ? .44 : .33, vary: .05 }); }
  flare() { this.play('slash', { vary: .05 }); }
  blade(v) { this.loop('blade', v, 0, .06); }
  dash() { this.play('dodge', { vary: .05 }); }
  hurt() { this.play('hurt', { vary: .04 }); }
  fall() { this.play('fall', { wait: .1 }); }
  // ---- the shadows
  form(pos) { this.play('form', { pos, vary: .06, gap: .3 }); }
  growl(b) { b.voice?.stop(); b.voice = this.play(b.kind + '-growl', { pos: b.pos, vary: .05 }); }
  bite(b) { b.voice?.stop(); b.voice = this.play(b.kind + '-bite', { pos: b.pos, vary: .05 }); }
  hoof(b, run) { const size = { wolf: .45, boar: .7, stag: .8, bear: 1 }[b.kind]; this.play('hoof', { pos: b.pos, vary: .08, v: size * (.35 + run * .65), gap: .03 }); }
  hit() { this.play('hit', { vary: .04, gap: .05 }); }
  dissolve(b) { b.voice?.stop(); b.voice = null; this.play('dissolve', { pos: b.pos, vary: .06, gap: .08 }); }
  // ---- fire on the trees
  ignite(pos) { this.play('ignite', { pos, vary: .06, gap: .15 }); }
  blaze(v) { this.loop('trees', v, 0, .25); }
  // ---- the dragon
  roar(pos) { this.play('roar', { pos, v: 1.3 }); }
  paw(pos, run) { this.play('paw', { pos, v: .7 + run * .5, vary: .05 }); }
  flap(power, pos) { this.play('flap', { pos, v: .5 + power * .5, vary: .06 }); }
  thud(pos) { this.play('land', { pos, vary: .04 }); }
  saddle() { this.play('saddle', { vary: .03 }); }
  fire(v) { if (v > .06 && this.heat <= .06) { this.play('flame', { gap: .6 }); const l = this.loops.breath; if (l) { l.a.gain.setTargetAtTime(0, this.c.currentTime, .04); l.s.stop(this.c.currentTime + .3); delete this.loops.breath; } } // every breath starts from its beginning
    this.heat = v; this.loop('breath', v, 0, .08); }
  rush(v) { this.loop('rush', v, 0, .25); }
  calm(v, pos) { this.loop('calm', v, this.at(pos)[0], .4); }
  // ---- Wealdgrim
  blow(land) { this.play('gust', { land, vary: .05 }); this.play('growl', { vary: .04, wait: .06 }); }
  fist() { this.play('fist', { vary: .04, gap: .05 }); }
  leap() { this.air?.stop(.05); this.play('gust', { v: 1.2, rate: .85 }); this.air = this.play('leap', { vary: .03 }); }
  slam(small) { this.air?.stop(.05); this.air = null; this.play('quake', { v: small ? .6 : 1, vary: .04 }); if (!small) this.play('crash', { vary: .03, wait: .04 }); }
  // for now the field's own sounds, played lower
  giant(what, pos, v = 1) { const S = { step: ['paw', .62, 1.5], thud: ['land', .95, .8], crack: ['hit', .72, .5], grow: ['bear-growl', .62, 1.2], roar: ['bear-bite', .55, 1.5], shrink: ['bear-growl', .8, .8] }[what]; return this.play(S[0], { pos, rate: S[1], v: S[2] * v, vary: .05, gap: what === 'crack' ? .05 : 0 }); }
  // ---- the Smoked King: for now the field's own sounds, played lower
  king(what, pos) { const S = { come: ['roar', .62, 1], roar: ['roar', .55, 1.5], hurt: ['growl', .72, .8], crack: ['crash', 1.25, .7], wind: ['bear-growl', .52, 1.3], swing: ['heavy', .7, 1.3], spit: ['bear-bite', .8, .8], splash: ['paw', .8, .9], gulp: ['growl', .5, 1.3], spew: ['bear-bite', .5, 1.5], thud: ['land', 1.3, .35], crown: ['blade-ring', 1, 1], end: ['bear-bite', .42, 1.7] }[what]; if (!SOUNDS[S[0]]) return null; return this.play(S[0], { pos, rate: S[1], v: S[2], vary: .05, gap: what === 'thud' || what === 'splash' ? .12 : what === 'hurt' ? .35 : 0 }); }
  // ---- the game itself
  horn() { if (this.c?.currentTime - this.last.horn < 6) return; this.tune?.stop(.2); this.tune = this.play('horn'); }
  defeat() { this.tune?.stop(.2); this.tune = this.play('defeat', { wait: 1.1 }); }
  click() { this.play('click'); }
}
