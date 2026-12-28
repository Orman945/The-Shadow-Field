// Wealdgrim: the old knight, grown into a moss giant for a minute. The change both ways, how he moves and strikes, and the ground he breaks.
import * as THREE from 'three';
import { shared, heightAt, normalAt, LAND } from './world.js';
import { Knight, armour, GAIT, blendGait, footAt } from './knight.js';
import { Debris, Cracks } from './rubble.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, $ = i => document.getElementById(i), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- the numbers to play with ----------
const CHANGE = 3, FREE = 60, COST = 8;           // seconds the change takes each way, seconds of play as the giant, shadows to banish for full mana
const WALK = 3.4, RUN = 8.2, TOUGH = .3;          // metres a second; how much of a bite gets through
const SIT = .20, FOOT = [.66, -.86, .30];          // on the dragon: how far his hips are above the knight's seat; his feet from the seat, outward, up, forward
const LEAP = { wind: .36, air: .98, far: 11, high: 4.3, kill: 6.2, shove: 11, rest: .75, cool: .5 };
const REACH = 2.1, DASH = 15;                     // how far in front of him a blow lands, metres; how fast he throws himself at what he hits
const BIG = .685;                                // his size: 1 is as modelled, 4.8 m to the top of the helmet; this makes him 1.75 times the knight
const UNIT = 5.2, SMALL = .39, LEGS = 2.05;       // scale of the mesh's numbers; the knight's size and stride against his, as modelled

// ---------- his body at the knight's size ----------
// Joint to joint offsets (null: his own direction, with the length given), then how long and how thick each part is against the full giant.
const LIMB = {
  hips: [[0, .98, 0], .40, .20], spine: [[0, .12, 0], .40, .20], chest: [[0, .16, 0], .26, .21], neck: [[0, .27, -.01], .30, .22], head: [[0, .09, .01], .40, .40], jaw: [.42, .40, .40],
  clav: [[.04, .21, 0], .18, .18], arm: [[.155, -.01, -.01], .29, .15], fore: [-.29, .26, .15], hand: [-.27, .28, .24], thigh: [[.105, -.03, 0], .40, .17], shin: [-.43, .46, .18], foot: [-.43, .30, .26], toe: [.30, .30, .26], f: [.28, .28, .24],
};
// The order his armour gives way in, in seconds from the start of the change: the knight's plates, and which of the giant's broken pieces take their place.
const BREAK = { foreL: .78, foreR: .98, legR: 1.12, shoulderL: 1.30, legL: 1.42, shoulderR: 1.56, hips: 1.22, chest: 1.95, head: 2.25 };
const PLATES = { foreL: ['foreL', 'handL'], foreR: ['foreR', 'handR'], shoulderL: ['armL', 'pauldL'], shoulderR: ['armR', 'pauldR'], legL: ['shinL', 'footL'], legR: ['shinR', 'footR'], hips: ['hips', 'thighL', 'thighR'], chest: ['chest', 'spine', 'neck'], head: ['head'] };
const PIECE = b => { const s = b.endsWith('L') ? 'L' : 'R'; return b === 'head' || b === 'jaw' || b === 'neck' ? 'head' : /^(arm|clav)/.test(b) ? 'shoulder' + s : /^(fore|hand|f\d)/.test(b) ? 'fore' + s : /^(shin|foot|toe)/.test(b) ? 'leg' + s : /^(hips|thigh)/.test(b) ? 'hips' : 'chest'; };

// ---------- poses: hands are [outward, up, forward] from the ground under him, in metres at full size ----------
// ht: hips turned ahead of the chest; sx, ln: weight to his left, trunk tipped to his right; wrist: 1 is a straight fist; sL, sR: shoulder pushed forward; eL, eR: where the elbow points [outward, up, forward].
const elbow = (u = 0) => [lerp(.70, 1, u), lerp(-.45, .05, u), lerp(-.95, -.15, u)];
const P = o => ({ drop: .05, fwd: 0, hp: -.02, sp: -.03, cp: .0, tw: 0, nk: -.02, L: [1.56, 1.88, .22], R: [1.56, 1.88, .22], fist: .7, up: 0, wide: .06, step: .22, jaw: 0, ht: 0, sx: 0, ln: 0, wrist: 0, sL: 0, sR: 0, eL: elbow(o.up), eR: elbow(o.up), ...o });
const mix = (a, b, u) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], u)) : lerp(a[k], b[k], u); return o; };
const POSE = {
  idle: P({}), ready: P({ drop: .15, sp: .03, cp: .08, nk: -.12, L: [1.35, 2.15, .95], R: [1.40, 2.05, .75], fist: 1, wide: .16, step: .42 }),
  brace: P({ drop: .62, fwd: -.10, hp: .12, sp: .30, cp: .42, nk: .22, L: [.95, 2.05, 1.05], R: [.95, 2.05, 1.05], fist: 1, wide: .14, step: .25 }),
  strain: P({ drop: .42, fwd: -.05, hp: .06, sp: .20, cp: .24, nk: .05, L: [1.75, 2.05, .75], R: [1.75, 2.05, .75], fist: 1, wide: .22, step: .30, jaw: .3 }),
  roar: P({ drop: .20, hp: -.05, sp: -.14, cp: -.28, nk: -.34, L: [2.25, 2.75, .30], R: [2.25, 2.75, .30], fist: .55, up: .35, wide: .28, step: .34, jaw: 1 }),
  crouch: P({ drop: .78, fwd: -.18, hp: .22, sp: .26, cp: .28, nk: -.42, L: [1.55, 1.55, -.95], R: [1.55, 1.55, -.95], fist: 1, wide: .12, step: .10 }),
  fly: P({ drop: 0, sp: -.10, cp: -.22, nk: .06, L: [.80, 5.50, -.15], R: [.80, 5.50, -.15], fist: 1, up: 1, jaw: .7 }),
  ride: P({ drop: 0, hp: 0, sp: .06, cp: .05, nk: -.10, fist: 1 }),
  slam: P({ drop: 1.02, fwd: -.10, hp: .28, sp: .34, cp: .42, nk: -.62, L: [.62, .52, 1.62], R: [.62, .52, 1.62], fist: 1, up: .35, wide: .22, step: .36, jaw: .4 }),
};
const key = (t, o) => ({ t, pose: P(o) });
const flip = p => ({ ...p, tw: -p.tw, ht: -p.ht, sx: -p.sx, ln: -p.ln, step: -p.step, L: p.R, R: p.L, sL: p.sR, sR: p.sL, eL: p.eR, eR: p.eL }); // the same pose seen in a mirror
const hold = true, B = o => ({ fist: 1, wrist: 1, ...o });
// Every blow: he coils, his front foot comes down, hips turn, then chest, then the arm whips round at full length, and its weight carries him past the target.
// from, to: when the fist can hit; hit: the moment it lands; move: when his body travels; feet: when each foot is in the air; chain: from when the next blow may follow.
const BLOWS = [
  { dur: 1.12, from: .41, hit: .47, to: .60, chain: .70, hand: 'R', step: 2.6, move: [.20, .46], feet: { L: [.16, .40], R: [.40, .64] }, toss: [1, 3.2], keys: [ // a haymaker, from high behind the right shoulder down across to the left hip
    { ...key(.27, B({ tw: -1.10, ht: -.35, sx: -.20, ln: .16, drop: .34, sp: -.04, cp: -.06, nk: .02, R: [1.62, 4.15, -1.75], L: [.75, 3.05, 1.95], eR: [1, .25, -.4], eL: [1, -.6, 0], sR: -.35, sL: .35, up: .4, step: .75, wide: .14 })), hold },
    key(.38, B({ tw: -.62, ht: .30, sx: .05, ln: .10, drop: .42, sp: .04, cp: .06, nk: -.08, R: [2.75, 3.85, -.55], L: [1.05, 2.80, 1.30], eR: [.6, .5, -1], eL: [1, -.6, -.4], sR: -.20, sL: .1, up: .4, step: .75, wide: .18, jaw: .4 })),
    key(.47, B({ tw: .52, ht: .50, sx: .22, ln: -.10, drop: .56, sp: .16, cp: .20, nk: -.26, R: [.45, 1.95, 3.25], L: [1.55, 2.55, -.35], eR: [1, .35, -.3], eL: [.7, -.2, -1], sR: .50, sL: -.3, up: .3, step: .75, wide: .20, jaw: .8 })),
    key(.57, B({ tw: 1.12, ht: .50, sx: .28, ln: -.22, drop: .66, sp: .20, cp: .24, nk: -.24, R: [-1.35, 1.40, 2.15], L: [1.75, 2.30, -1.00], eR: [1, .5, .2], eL: [.7, -.2, -1], sR: .55, sL: -.35, up: .2, step: .70, wide: .20, jaw: .6 })),
    { ...key(.72, B({ tw: 1.20, ht: .42, sx: .24, ln: -.20, drop: .60, sp: .16, cp: .20, nk: -.20, R: [-1.30, 1.55, 1.75], L: [1.80, 2.05, -1.10], eR: [1, .4, .2], eL: [.7, -.2, -1], sR: .45, sL: -.3, up: .1, step: .60, wide: .18, jaw: .2 })), hold }] },
  { dur: 1.14, from: .38, hit: .45, to: .60, chain: .74, hand: 'L', step: 2.4, move: [.16, .43], feet: { R: [.12, .36], L: [.38, .62] }, toss: [.35, 7.5], keys: [ // an uppercut from the ground, written for the right hand and mirrored below
    { ...key(.24, B({ tw: -1.12, ht: -.30, sx: -.24, ln: .30, drop: .86, sp: .22, cp: .16, nk: -.24, R: [1.75, .95, -1.35], L: [.85, 2.55, 1.75], eR: [1, .3, -.8], eL: [1, -.6, 0], sR: -.35, sL: .3, step: .70, wide: .16 })), hold },
    key(.35, B({ tw: -.45, ht: .32, sx: 0, ln: .22, drop: .74, sp: .18, cp: .14, nk: -.24, R: [1.65, .75, .65], L: [1.15, 2.45, 1.05], eR: [1, .1, -1], eL: [1, -.6, -.4], sR: 0, sL: .1, step: .74, wide: .18, jaw: .5 })),
    key(.45, B({ tw: .42, ht: .50, sx: .18, ln: .02, drop: .34, sp: .04, cp: .02, nk: -.18, R: [.55, 1.95, 2.75], L: [1.60, 2.40, -.40], eR: [.8, -.8, -.4], eL: [.7, -.2, -1], sR: .4, sL: -.3, up: .4, step: .75, wide: .18, jaw: .9 })),
    key(.55, B({ tw: .92, ht: .46, sx: .20, ln: -.16, drop: .06, sp: -.12, cp: -.18, nk: -.14, R: [.05, 4.70, 1.85], L: [1.75, 2.10, -.90], eR: [1, -.3, .5], eL: [.7, -.2, -1], sR: .45, sL: -.35, up: .9, step: .66, wide: .16, jaw: .9 })),
    { ...key(.70, B({ tw: 1.02, ht: .38, sx: .16, ln: -.16, drop: .12, sp: -.12, cp: -.18, nk: -.10, R: [-.25, 4.95, 1.20], L: [1.75, 2.00, -.95], eR: [1, -.2, .5], eL: [.7, -.2, -1], sR: .4, sL: -.3, up: .9, step: .58, wide: .16, jaw: .4 })), hold }] },
  { dur: 1.45, from: .58, hit: .58, to: .60, chain: 1.12, hand: 'both', step: 2.2, move: [.30, .56], feet: { L: [.24, .50], R: [.50, .66] }, keys: [ // both arms thrown up at full length, then the whole of him comes down
    key(.16, B({ drop: .50, sp: .10, cp: .10, nk: -.10, L: [1.75, 1.65, .60], R: [1.75, 1.65, .60], eL: [1, .3, -.6], eR: [1, .3, -.6], step: .35, wide: .18 })),
    { ...key(.40, B({ drop: -.06, fwd: -.10, hp: -.10, sp: -.24, cp: -.34, nk: .12, L: [.62, 5.70, -.85], R: [.62, 5.70, -.85], eL: [1, .2, .6], eR: [1, .2, .6], up: 1, step: .60, wide: .16, jaw: 1 })), hold },
    key(.50, B({ drop: .30, fwd: .05, hp: .06, sp: .04, cp: .02, nk: -.16, L: [.55, 4.75, 2.05], R: [.55, 4.75, 2.05], eL: [1, 0, .3], eR: [1, 0, .3], sL: .3, sR: .3, up: .8, step: .62, wide: .20, jaw: 1 })),
    key(.58, B({ drop: 1.04, fwd: .05, hp: .32, sp: .36, cp: .44, nk: -.60, L: [.42, .74, 2.25], R: [.42, .74, 2.25], eL: [1, .3, -.2], eR: [1, .3, -.2], sL: .45, sR: .45, up: .2, wide: .24, step: .60, jaw: .8 })),
    { ...key(.68, B({ drop: 1.14, fwd: .05, hp: .34, sp: .38, cp: .46, nk: -.58, L: [.46, .70, 2.15], R: [.46, .70, 2.15], eL: [1, .5, -.2], eR: [1, .5, -.2], sL: .4, sR: .4, up: .1, wide: .24, step: .60, jaw: .5 })), hold },
    { ...key(.96, B({ drop: 1.02, fwd: 0, hp: .30, sp: .34, cp: .42, nk: -.56, L: [.50, .72, 2.05], R: [.50, .72, 2.05], eL: [1, .5, -.2], eR: [1, .5, -.2], sL: .3, sR: .3, wide: .24, step: .55, jaw: .3 })), hold }] },
];
for (const k of BLOWS[1].keys) k.pose = flip(k.pose);
const each = (a, f) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((_, i) => f(p => p[k][i])) : f(p => p[k]); return o; };

export class Wealdgrim {
  constructor(game, gltf) {
    this.g = game; const s = game.scene; this.n = {}; this.bind = {}; this.full = {}; this.skins = []; this.pieces = {}; this.state = ''; this.u = 0; this.h = 0; this.rad = .35; this.big = 0; this.turn = 8; this.mana = 1; this.phase = 0; this.time = 0; this.act = null; this.feet = {};
    this.root = new THREE.Group(); s.add(this.root); const skins = []; gltf.scene.traverse(o => { if (o.isBone) { this.n[o.name] = o; this.full[o.name] = o.position.clone().multiplyScalar(BIG); this.bind[o.name] = o.position; } if (o.isSkinnedMesh) skins.push(o); });
    const sk = this.skeleton = skins[0].skeleton; this.shape = sk.bones.map(() => M4()); const t = M4(); sk.update = () => { sk.bones.forEach((b, i) => t.multiplyMatrices(b.matrixWorld, this.shape[i]).multiply(sk.boneInverses[i]).toArray(sk.boneMatrices, i * 16)); if (sk.boneTexture) sk.boneTexture.needsUpdate = true; };
    this.root.add(this.n.hips); this.dirs = {}; for (const b of sk.bones) this.dirs[b.name] = V(...(b.userData.tail || [0, 1, 0])).normalize(); // every joint is aligned with the world at rest
    const vc = (rough, side) => new THREE.MeshStandardMaterial({ color: new THREE.Color(.5, .5, .5), vertexColors: true, roughness: rough, side, envMapIntensity: .7 }), own = {}; // vertex paint is stored doubled
    const mat = m => own[m.name] ??= ['steel', 'trim', 'mail', 'leather'].includes(m.name) ? Object.assign(armour(m.name, { value: 0 }, UNIT), { side: THREE.DoubleSide }) : m.name === 'moss_leaf' ? vc(.85, THREE.DoubleSide) : m.name === 'bark' ? vc(.9, THREE.DoubleSide) : Object.assign(m, { envMapIntensity: .7, side: m.name === 'hide' ? THREE.FrontSide : THREE.DoubleSide, alphaTest: /tabard|cape/.test(m.name) ? .5 : 0 }, m.name === 'amber_eye' ? { emissive: new THREE.Color(.55, .20, .03), emissiveMap: m.map, emissiveIntensity: .8 } : m.name === 'hide' ? { color: new THREE.Color(.84, .87, .62) } : {});
    this.melt = { value: 1 }; for (const o of skins) if (o.material.name === 'hide') { // his skin gives way in patches to the old man under it
      o.material.onBeforeCompile = q => { q.uniforms.uMelt = this.melt; q.uniforms.uNoise = shared.uNoise; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position*5.2;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uMelt; uniform sampler2D uNoise;').replace('#include <color_fragment>', '#include <color_fragment>\nif(uMelt<.999){ float q=texture2D(uNoise,vAt.xy*.45+vAt.z*.31).g*.65+texture2D(uNoise,vAt.zy*1.4).r*.35, l=mix(.22,.80,uMelt)-q; if(l<0.) discard; diffuseColor.rgb*=smoothstep(0.,.05,l)*.8+.2; }'); };
    }
    this.body = new THREE.Group(); s.add(this.body); this.body.visible = false; const add = (geo, m, piece) => { const o = new THREE.SkinnedMesh(geo, m); o.bindMode = 'detached'; o.bind(sk, M4()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.body.add(o); (this.pieces[piece] ??= []).push(o); return o; };
    for (const o of skins) {
      const name = o.material.name, m = mat(o.material), g = o.geometry;
      if (['steel', 'trim', 'mail', 'leather'].includes(name)) { // cut into the pieces that take the place of the knight's plates one by one
        const by = {}, I = g.index, J = g.attributes.skinIndex; for (let i = 0; i < I.count; i += 3) (by[PIECE(sk.bones[J.getX(I.getX(i))].name)] ??= []).push(I.getX(i), I.getX(i + 1), I.getX(i + 2));
        for (const k in by) { const q = new THREE.BufferGeometry(); for (const a in g.attributes) q.setAttribute(a, g.attributes[a]); q.setIndex(by[k]); add(q, m, k); }
      } else { const q = add(g, m, { tabard: 'hips', cape: 'chest', moss_leaf: 'moss', bark: 'wood' }[name] || 'flesh'); if (name === 'moss_leaf') { this.moss = q; this.blades = g.index.count; } if (name === 'bark') this.horns(q); }
    }
    this.elbow = {}; for (const s of ['L', 'R']) for (const [a, b, c] of [['arm', 'fore', 'hand'], ['thigh', 'shin', 'foot']]) { const p = this.full[b + s], q = this.full[c + s], d = p.clone().add(q).normalize(); this.elbow[a + s] = p.clone().addScaledVector(d, -p.dot(d)).normalize(); } // which way each joint bends
    this.at = { L: V(), R: V() }; this.slip = { L: V(), R: V() }; this.fist = {}; for (const s of ['L', 'R']) this.fist[s] = Q().setFromUnitVectors(this.full['f3a' + s].clone().normalize(), this.full['hand' + s].clone().normalize()); // turns the knuckles into line with the forearm
    this.curl = []; this.thumb = []; for (const s of ['L', 'R']) { const e = s === 'L' ? 1 : -1, w = this.full['f5a' + s].clone().sub(this.full['f2a' + s]).normalize(); for (let f = 2; f < 6; f++) for (const [q, a] of [['a', 66], ['b', 96]]) { const d = this.dirs[`f${f}${q}${s}`]; this.curl.push([this.n[`f${f}${q}${s}`], w.clone().addScaledVector(d, -w.dot(d)).normalize(), a * e * Math.PI / 180]); } for (const [q, a] of [['a', 18], ['b', 32]]) this.curl.push([this.n[`f1${q}${s}`], w, a * 1.5 * e * Math.PI / 180]);
      const d = this.dirs['f3a' + s], palm = V().crossVectors(w, d).multiplyScalar(e).normalize(), to = (o, x, y, z) => Q().setFromUnitVectors(this.dirs[o], V().addScaledVector(d, x).addScaledVector(palm, y).addScaledVector(w, z).normalize()), t1 = to('f1a' + s, .80, .50, .50), t2 = to('f1b' + s, 0, 0, 1); this.thumb.push([this.n['f1a' + s], t1], [this.n['f1b' + s], t1.clone().invert().multiply(t2)]); } // a clenched fist: the thumb lies across the fingers
    this.dress = this.pairs(game.k); this.hair = []; game.k.root.traverse(o => { if (o.isMesh && /hair|void/.test(o.material.name)) this.hair.push(o); }); this.rubble = new Debris(s, 110, 'plate'); this.clods = new Debris(s, 260, 'earth'); this.cracks = new Cracks(s); this.cur = POSE.idle; this.size(1); this.pose(this.cur, 0);
  }
  // Antlers push out from the helmet: every branch is drawn in toward its root and let out again.
  horns(o) { const g = o.geometry, p = g.attributes.position, n = p.count, full = new Float32Array(n * 3); for (let i = 0; i < n; i++) full.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); const root = [1, -1].map(s => { let b = 0, low = 1e9; for (let i = 0; i < n; i++) if (full[i * 3] * s > 0) { const d = Math.abs(full[i * 3]) + full[i * 3 + 1] * .8; if (d < low) { low = d; b = i; } } return full.slice(b * 3, b * 3 + 3); }); const a = new THREE.BufferAttribute(full.slice(), 3); g.setAttribute('position', a); this.antler = { a, full, root, at: 1 }; }
  sprout(v) { const h = this.antler; if (Math.abs(h.at - v) < .002) return; h.at = v; for (let i = 0; i < h.full.length; i++) { const r = h.root[h.full[i - i % 3] > 0 ? 0 : 1][i % 3]; h.a.array[i] = r + (h.full[i] - r) * v; } h.a.needsUpdate = true; }
  // Which of his joints carries each of the knight's plates, and the turn between the two rest poses.
  pairs(k) { const dir = { arm: 'fore', fore: 'hand', thigh: 'shin', shin: 'foot' }, L = []; for (const b of ['hips', 'spine', 'chest', 'neck', 'head']) L.push([b, b, Q()]); for (const s of ['L', 'R']) for (const b of ['pauld', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) { const h = b === 'pauld' ? 'arm' : b, a = Q(); if (dir[h]) a.setFromUnitVectors(k.bind[dir[h] + s].clone().normalize(), this.full[dir[h] + s].clone().normalize()); else if (b === 'hand') a.setFromUnitVectors(V(0, -1, 0), this.dirs[b + s]); L.push([b + s, h + s, a]); } return L; }
  show(v) { this.body.visible = v; }

  // ---------- size ----------
  size(u) { // 0: the knight's own height and build, 1: the giant
    this.u = u; const I = M4().makeScale(BIG, BIG, BIG);
    this.skeleton.bones.forEach((b, i) => {
      const f = this.full[b.name], name = b.name.replace(/[LR]$/, ''), [off, long, thick] = LIMB[/^f\d/.test(name) ? 'f' : name], s = b.name.endsWith('R') ? -1 : 1;
      if (Array.isArray(off)) b.position.set(lerp(off[0] * (/[LR]$/.test(b.name) ? s : 1), f.x, u), lerp(off[1], f.y, u), lerp(off[2], f.z, u)); else b.position.copy(f).multiplyScalar(lerp(off < 0 ? -off / f.length() : off / BIG, 1, u));
      if (u >= 1) { this.shape[i].copy(I); return; } const a = lerp(long, BIG, u), r = lerp(thick, BIG, u), d = this.dirs[b.name], k = a - r; this.shape[i].set(r + k * d.x * d.x, k * d.x * d.y, k * d.x * d.z, 0, k * d.x * d.y, r + k * d.y * d.y, k * d.y * d.z, 0, k * d.x * d.z, k * d.y * d.z, r + k * d.z * d.z, 0, 0, 0, 0, 1);
    });
  }
  get stand() { return [.66 * BIG, this.full.hips.y + this.full.thighL.y + this.full.shinL.y + this.full.footL.y]; } // his feet when he stands: out to the side, ankle above the ground
  get on() { return !!this.state; }
  get ready() { return !this.on && this.mana >= 1; }
  gain() { if (this.on || this.mana >= 1) return; this.mana = Math.min(1, this.mana + 1 / COST); if (this.mana > .999) { this.mana = 1; this.say('Your mana is full. Press Q to become Wealdgrim.', 6); } }
  say(t, s) { this.g.hint = s; $('hint').textContent = t; }

  // ---------- turning ----------
  key() {
    const g = this.g, k = g.k; if (k.dead || g.airOn) return;
    if (this.state === 'free') { if (!this.act && !g.ride.moving) this.back(); return; } if (this.on) return;
    if (g.ride.on) { this.say('Climb down from the dragon first.', 2.5); return; } if (this.mana < 1) { const n = Math.ceil((1 - this.mana) * COST - .01); this.say(`Your mana is not full. Banish ${n} more ${n === 1 ? 'shadow' : 'shadows'}.`, 3); return; }
    this.state = 'grow'; this.t = 0; this.left = FREE; this.act = null; this.next = false; this.combo = 0; this.done = {}; this.cur = POSE.brace; this.wear = 0; this.phase = 0; k.attack = null; k.queue = false; k.dodge = 0; k.planted = 0; k.vel.set(0, 0, 0); for (const f of ['L', 'R']) this.feet[f] = true;
    if (k.armed) { const a = k.yaw - .85, p = V(Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1).add(k.pos); g.world.collide(p, .6); p.y = heightAt(p.x, p.z) + .98; const D = V(.06, -1, .05).normalize(), E = V(Math.cos(k.yaw), 0, -Math.sin(k.yaw)); E.addScaledVector(D, -E.dot(D)).normalize(); this.blade = { p0: k.sword.position.clone(), q0: k.sword.quaternion.clone(), p, q: Q().setFromRotationMatrix(M4().makeBasis(E, D, V().crossVectors(E, D))), t: 0 }; k.armed = false; k.fetch = null; }
    g.audio.giant('grow'); g.say('Wealdgrim', '', 2.6); $('who').textContent = 'Wealdgrim'; g.hint = 0; $('hint').textContent = '';
  }
  back() { this.g.k.broken = true; this.state = 'shrink'; this.t = 0; this.act = null; this.next = false; this.g.k.vel.set(0, 0, 0); this.g.audio.giant('shrink'); this.wear = 1; }
  end() { // the knight again: what broke stays broken, and his sword still stands where he left it
    const g = this.g, k = g.k; this.state = ''; this.h = 0; k.high = 0; k.girth = 0; this.body.visible = false; this.undress(); k.crack.value = 1; for (const s in PLATES) this.plates(s, true); for (const o of this.hair) o.visible = true; this.rad = .35; $('who').textContent = 'The old knight'; k.man.visible = k.broken; this.melt.value = 1;
  }
  reset() { const g = this.g, k = g.k; if (this.on) this.end(); this.mana = 1; this.big = 0; this.act = null; k.crack.value = 0; this.rubble.clear(); this.clods.clear(); this.cracks.clear(); shared.uShock.value.set(0, 0, 9, 0); g.quake = 0; shared.uStep.value = 1; $('who').textContent = 'The old knight'; }
  // ---------- the sword he left behind ----------
  get lost() { return !this.on && !this.g.k.armed; }
  get away() { const p = this.blade.p, k = this.g.k.pos; return Math.hypot(p.x - k.x, p.z - k.z); }
  get near() { return this.lost && !this.g.ride.on && !this.g.k.dead && this.away < 2.3; }
  take() { const g = this.g, k = g.k; k.armed = true; k.fetch = { p: k.sword.position.clone(), q: k.sword.quaternion.clone(), t: 0 }; k.dodge = 0; const to = Math.atan2(this.blade.p.x - k.pos.x, this.blade.p.z - k.pos.z); if (!g.wish?.lengthSq()) k.yaw += wrap(to - k.yaw) * .6; g.blaze.burst(k.base, 10, .6); g.fx.dust(this.blade.p.clone().setY(this.blade.p.y - .95), 6, 1.2, .3, .4); g.audio.flare(); this.say('', 0); }
  plates(s, v) { for (const n of PLATES[s]) { const m = this.g.k.n['m_' + n]; if (m) m.visible = v; } }
  undress() { const k = this.g.k; for (const [n] of this.dress) { k.n[n].position.copy(k.bind[n]); k.n[n].scale.setScalar(1); } }
  // Carry the knight's plates on the giant's joints. w 0: they follow the knight's own pose, 1: they follow the giant.
  carry(w) {
    const k = this.g.k, s = (lerp(SMALL, BIG, this.u) / SMALL - 1) * .92 + 1, inv = M4(), one = V(1, 1, 1); if (w < 1) { this.undress(); k.root.updateMatrixWorld(true); }
    const want = this.dress.map(([n, b, a]) => { const o = k.n[n], p = V(), q = Q(), z = V(); if (w < 1) o.matrixWorld.decompose(p, q, z); const P1 = this.n[b].getWorldPosition(V()), q1 = this.n[b].getWorldQuaternion(Q()).multiply(a); if (n.startsWith('pauld')) q1.copy(this.n.chest.getWorldQuaternion(Q()).slerp(q1, .42)); return w < 1 ? [p.lerp(P1, w), q.slerp(q1, w)] : [P1, q1]; });
    this.dress.forEach(([n], i) => { const o = k.n[n], m = M4().compose(want[i][0], want[i][1], one.setScalar(lerp(1, s, w))); inv.copy(o.parent.matrixWorld).invert().multiply(m).decompose(o.position, o.quaternion, o.scale); o.matrixWorld.copy(m); });
  }
  // One moment of the change, `te` seconds into it. Shrinking runs the same road the other way.
  change(te, grow) {
    const g = this.g, k = g.k, p = clamp((te - .2) / (CHANGE - .25), 0, 1), u = p - Math.sin(p * Math.PI * 6) / (Math.PI * 6) * .72; this.size(u); // it comes in three surges
    if (grow) k.crack.value = Math.max(k.crack.value, ease((te - .1) / 1.3)); this.body.visible = te > .3; { const w = k.broken; this.melt.value = w ? ease((te - .3) / .75) : 1; k.man.visible = w && te < 1.05; } this.moss.geometry.setDrawRange(0, Math.floor(this.blades / 3 * ease((te - .7) / 2.1)) * 3); this.sprout(ease((te - 2.0) / .95)); for (const o of this.pieces.wood) o.visible = te > 2;
    for (const s in BREAK) { const broken = te >= BREAK[s]; for (const o of this.pieces[s] || []) o.visible = broken; this.plates(s, !broken); if (this.done[s] !== broken) { const first = this.done[s] === undefined && !broken; this.done[s] = broken; if (!first && grow) this.burst(s); } }
    for (const o of this.hair) o.visible = te < .85;
    for (const [c, at] of [[k.front, 1.22], [k.back, 1.22], [k.cape, 1.75]]) { const off = te > at; if (off && !c.loose && grow) { c.loose = true; c.gone = 0; } if (!off && c.loose) { c.loose = false; c.fresh = true; c.mesh.visible = true; } if (!off && !grow) c.mesh.visible = c !== k.back; }
  }
  burst(s) { // a plate gives way
    const g = this.g, k = g.k, sc = lerp(1, BIG / SMALL, this.u); if (!k.broken) for (const n of PLATES[s]) { if (n === 'handL' || n === 'handR' || n === 'neck') continue; const c = k.n[n].getWorldPosition(V()), m = { chest: 9, head: 8, hips: 6 }[n] || 4; for (let i = 0; i < m; i++) { const a = Math.random() * 6.28, r = .16 * sc * (.6 + Math.random() * .7), d = V(Math.cos(a), (Math.random() - .3) * .9, Math.sin(a)), at = c.clone().addScaledVector(d, r); if (n === 'chest') at.y += .1 * sc; this.rubble.throw(at, d.multiplyScalar(2.4 + Math.random() * 3.4).add(V(0, 1.6 + Math.random() * 2, 0)), .55 + Math.random() * .75, 7); } }
    g.audio.giant('crack', undefined, .6 + Math.random() * .5); g.shake = Math.max(g.shake, .22); g.quake = Math.max(g.quake || 0, .16);
  }
  shove(R, power) { const g = this.g, k = g.k; for (const b of g.beasts.list) { if (b.dead || b.king) continue; const d = V(b.pos.x - k.pos.x, 0, b.pos.z - k.pos.z), L = d.length() || .1; if (L < R) { b.vel.copy(d.multiplyScalar(power * (1 - L / R * .6) / L)); g.beasts.go(b, 'back'); } } }

  // ---------- what he does ----------
  strike() {
    if (this.state !== 'free') return; if (this.act) { if (this.act.def && this.act.t > .2) this.next = true; return; }
    if (this.time - (this.lastBlow ?? -9) > 1.2) this.combo = 0; const def = BLOWS[this.combo % 3], g = this.g, k = g.k; this.combo++; this.act = { def, t: 0, from: this.cur, hit: new Set(), lock: { L: this.at.L.clone(), R: this.at.R.clone() }, down: {} }; g.audio.blow(def.hit - .02);
    const f = g.wish?.lengthSq() ? g.wish.clone().normalize() : g.fwd; let best = f, bd = 9, bl = 0; this.mark = null; for (const b of g.beasts.list) { if (b.dead) continue; const d = V(b.pos.x - k.pos.x, 0, b.pos.z - k.pos.z), L = d.length(); if (L < 9 && (d.normalize().dot(f) > .1 || L < 3)) { const s = L * (1.6 - d.dot(f)); if (s < bd) { bd = s; best = d; bl = L; this.mark = b; } } } this.aim = Math.atan2(best.x, best.z); this.lunge = bl ? clamp((bl - REACH) / (def.move[1] - def.move[0]), 0, DASH) : def.step;
  }
  leap() {
    if (this.state !== 'free' || this.act || (this.wait || 0) > 0) return; const g = this.g, k = g.k, f = g.wish?.lengthSq() ? g.wish.clone().normalize() : g.fwd.clone(); let to = null, bs = .5; for (const b of g.beasts.list) { if (b.dead) continue; const d = V(b.pos.x - k.pos.x, 0, b.pos.z - k.pos.z), L = d.length(), a = d.normalize().dot(f); if (L > 3 && L < 17 && 1 - a < bs * (1 - L / 40)) { bs = 1 - a; to = d.multiplyScalar(Math.max(2, L - 1.15)); } } // he comes down on whatever he looks at
    to ??= f.multiplyScalar(LEAP.far); const p = to.add(k.pos); g.world.collide(p, 1); p.y = heightAt(p.x, p.z); this.act = { leap: true, t: 0, from: this.cur, a: null, to: p }; this.aim = Math.atan2(p.x - k.pos.x, p.z - k.pos.z);
  }
  slam(small) { // both fists on the ground
    const g = this.g, k = g.k, f = V(Math.sin(k.yaw), 0, Math.cos(k.yaw)), c = k.pos.clone().addScaledVector(f, 1.7 * BIG); c.y = heightAt(c.x, c.z); const S = small ? .55 : 1;
    this.cracks.open(c, small ? 1.5 : 2.9, k.yaw); shared.uShock.value.set(c.x, c.z, 0, S); g.quake = Math.max(g.quake || 0, small ? .7 : 1.5); g.stop = small ? .05 : .09; g.audio.slam(small); g.fx.dust(c, small ? 18 : 60, small ? 4 : 11, small ? .6 : .95, .55); g.fx.dust(c, small ? 8 : 22, small ? 1.5 : 3, small ? .7 : 1.2, .6);
    for (let i = 0; i < (small ? 16 : 46); i++) { const a = Math.random() * 6.28, r = .3 + Math.random() * 1.5 * S, p = V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); p.y = heightAt(p.x, p.z) + .1; this.clods.throw(p, V(Math.cos(a) * (1.2 + Math.random() * 4.5) * S, (2.2 + Math.random() * 5.5) * S, Math.sin(a) * (1.2 + Math.random() * 4.5) * S), .35 + Math.random() ** 2 * 1.35, 60); }
    const R = small ? 3.4 : LEAP.kill; for (const b of [...g.beasts.list]) { if (b.dead) continue; const d = V(b.pos.x - c.x, 0, b.pos.z - c.z), L = d.length() || .1; if (L < R) g.banish(b, d.divideScalar(L), false, 'slam'); } g.slow = 0; this.shove(small ? 6 : LEAP.shove, small ? 7 : 11);
  }
  bitten(b) { const g = this.g; if (this.state !== 'free' || this.h > .5) return; g.hp = Math.max(0, g.hp - b.k.dmg * TOUGH * g.realm.taken); g.calm = 0; g.shake = Math.max(g.shake, .25); g.blood = .45; this.flinch = .3; g.audio.hurt(); g.hud(); if (g.hp <= 0) { g.hp = 12; g.hud(); this.say('Wealdgrim gives way.', 3); this.back(); } }

  // ---------- movement: called by the game before he is moved ----------
  move(dt, run, live) {
    const g = this.g, k = g.k; let vel = V(), rate = 7, face = null; this.turn = 6; this.wait = Math.max(0, (this.wait || 0) - dt); if (this.state !== 'free') return { vel, rate: 12, face };
    const a = this.act; if (!a) { vel.copy(g.wish).multiplyScalar(run ? RUN : WALK); rate = 4.5; if (g.wish.lengthSq()) face = Math.atan2(g.wish.x, g.wish.z); }
    else if (a.def) { vel.copy(g.wish).multiplyScalar(.8); const [m0, m1] = a.def.move, m = this.mark; if (m && !m.dead && a.t < m1 - .05) { const d = V(m.pos.x - k.pos.x, 0, m.pos.z - k.pos.z), L = d.length(); if (L < 9 && L > .5) { this.aim = Math.atan2(d.x, d.z); if (a.t > m0 - .05) this.lunge = clamp((L - REACH) / Math.max(.07, m1 - Math.max(a.t, m0)), 0, DASH); } } vel.multiplyScalar(a.t < m0 || a.t > a.def.chain ? 1 : 0); if (a.t > m0 && a.t < m1) vel.set(Math.sin(this.aim), 0, Math.cos(this.aim)).multiplyScalar(this.lunge); face = this.aim; rate = a.t > m0 && a.t < m1 ? 26 : 13; this.turn = 13; }
    else { face = this.aim; this.turn = 12; rate = 12; if (a.a && a.t < LEAP.wind + LEAP.air) { vel.set(a.to.x - a.a.x, 0, a.to.z - a.a.z).multiplyScalar(1 / LEAP.air); rate = 90; } }
    return { vel, rate, face };
  }
  frame(a) { // the pose of a blow at its time: one smooth curve through all its keys, at rest where a key holds
    const ks = a.keys ??= [{ t: 0, pose: a.from, hold }, ...a.def.keys, { t: a.def.dur, pose: POSE.ready, hold }], t = Math.min(a.t, a.def.dur); let i = 1; while (i < ks.length - 1 && ks[i].t < t) i++;
    const p = ks[i - 1], q = ks[i], h = q.t - p.t, u = (t - p.t) / h, u2 = u * u, u3 = u2 * u, slope = (n, f) => { if (ks[n].hold) return 0; const A = ks[n - 1], M = ks[n], C = ks[n + 1], a1 = (f(M.pose) - f(A.pose)) / (M.t - A.t), a2 = (f(C.pose) - f(M.pose)) / (C.t - M.t); return (a1 * (C.t - M.t) + a2 * (M.t - A.t)) / (C.t - A.t); };
    return each(p.pose, f => (2 * u3 - 3 * u2 + 1) * f(p.pose) + (u3 - 2 * u2 + u) * h * slope(i - 1, f) + (3 * u2 - 2 * u3) * f(q.pose) + (u3 - u2) * h * slope(i, f));
  }
  update(dt, live) {
    const g = this.g, k = g.k; this.time += dt; k.time += dt; if (!g.ride.on) k.girth = lerp(.1, .75, this.u); this.rad = lerp(.35, .70, this.u); this.flinch = Math.max(0, (this.flinch || 0) - dt); const R = k.ride, sp = R ? 0 : Math.hypot(k.vel.x, k.vel.z); let want, sharp = 9;
    if (this.state === 'grow') {
      const was = this.t; this.t += dt; const t = this.t; want = t < 2.0 ? mix(POSE.brace, POSE.strain, ease((t - .5) / 1.4)) : POSE.roar; sharp = t < 2 ? 9 : 7; this.change(t, true); if (was < 2.25 && t >= 2.25) { g.audio.giant('roar'); this.shove(8.5, 9); g.quake = .8; g.fx.dust(k.pos, 26, 5, .8, .42); shared.uShock.value.set(k.pos.x, k.pos.z, 0, .5); }
      if (Math.random() < dt * 14) g.fx.dust(k.pos, 1, 1.2 + this.u * 1.5, .4, .35); const beat = Math.abs(Math.sin(clamp((t - .2) / 2.75, 0, 1) * Math.PI * 3)); g.quake = Math.max(g.quake || 0, beat * .10); if (t >= CHANGE) { this.change(CHANGE, true); this.size(1); this.state = 'free'; this.t = 0; k.root.visible = false; this.say('Left click to strike. Space to leap and break the ground.', 7); }
    } else if (this.state === 'shrink') { this.t += dt; want = R ? POSE.ride : POSE.brace; sharp = 7; this.change(CHANGE - this.t, false); if (Math.random() < dt * 10) g.fx.dust(k.pos, 1, 1.2, .35, .3); }
    else {
      if (live) { this.left -= dt; if (this.left <= 10 && !this.warned) { this.warned = true; this.say('Ten seconds left.', 2.5); } if (this.left > 10) this.warned = false; if (this.left <= 0 && !this.act && !g.ride.moving) { this.back(); want = POSE.brace; } } this.mana = clamp(this.left / FREE, 0, 1);
      const near = k.combat || 0; want ??= R ? POSE.ride : mix(POSE.idle, POSE.ready, near * (1 - clamp(sp / 5, 0, 1) * .6)); const a = this.act;
      if (a) {
        const was = a.t; a.t += dt;
        if (a.def) {
          want = this.frame(a); sharp = 0; const d = a.def; if (d.hand !== 'both' && a.t > d.from && a.t < d.to) this.sweep(a); if (d.hand === 'both' && was < d.hit && a.t >= d.hit) this.slam(true);
          if (a.t >= d.dur || (this.next && a.t >= d.chain)) { this.act = null; this.lastBlow = this.time; if (this.next) { this.next = false; this.strike(); } }
        } else {
          const { wind, air, rest } = LEAP, t = a.t - wind; if (t < 0) { want = mix(a.from, POSE.crouch, ease(a.t / wind * 1.15)); sharp = 0; }
          else if (t < air) { if (!a.a) { a.a = k.pos.clone(); g.audio.leap(); g.fx.dust(k.pos, 16, 3.5, .7, .45); g.quake = .35; } const u = t / air, line = lerp(a.a.y, a.to.y, u) + 4 * LEAP.high * u * (1 - u); this.h = Math.max(0, line - heightAt(k.pos.x, k.pos.z)); want = u < .30 ? mix(POSE.crouch, POSE.fly, ease(u / .30)) : u < .74 ? POSE.fly : mix(POSE.fly, POSE.slam, ease((u - .74) / .26)); sharp = 0; }
          else { if (!a.down) { a.down = true; this.h = 0; k.vel.set(0, 0, 0); this.slam(false); } want = t < air + .28 ? POSE.slam : mix(POSE.slam, POSE.ready, ease((t - air - .28) / (rest - .28))); sharp = 0; if (t > air + rest) { this.act = null; this.wait = LEAP.cool; } }
        }
      }
    }
    this.cur = sharp ? mix(this.cur, want, 1 - Math.exp(-dt * sharp)) : want; if (!R) k.high = this.h > .4 ? Math.max(this.h, 2.7) : 0; this.pose(this.cur, dt, sp);
    if (this.state === 'grow' || this.state === 'shrink') { // the knight's plates, still on him or back on him
      const te = this.state === 'grow' ? this.t : CHANGE - this.t, w = ease(te / .42), at = k.root.position.clone(); if (w < 1) { this.undress(); k.update(dt); } else { k.root.position.copy(k.pos); k.root.rotation.set(0, k.yaw, 0); k.root.updateMatrixWorld(true); k.drape(dt, at); } this.carry(w); if (this.state === 'shrink' && te <= 0) { this.end(); this.say('Your sword stands where you left it. Follow the mark and press E to take it.', 7); }
    } else if (k.cape.loose && k.cape.mesh.visible) k.drape(dt, k.root.position);
    if (this.on) this.plant(dt);
  }
  // the sword waits in the ground where he let go of it, still burning
  plant(dt) { const b = this.blade, k = this.g.k, was = b.t; b.t = Math.min(1, b.t + dt / .42); const u = b.t * b.t; k.sword.position.lerpVectors(b.p0, b.p, u); k.sword.position.y += Math.sin(u * Math.PI) * .55; k.sword.quaternion.copy(b.q0).slerp(b.q, ease(b.t * 1.25)); k.sword.updateMatrixWorld(true); const D = V(0, 1, 0).applyQuaternion(k.sword.quaternion); k.grip.copy(k.sword.position); k.base.copy(k.grip).addScaledVector(D, .12); k.tip.copy(k.grip).addScaledVector(D, .955); k.reach = k.grip.clone().addScaledVector(D, 1.22); if (was < 1 && b.t >= 1) { this.g.audio.giant('thud', undefined, .5); this.g.blaze.burst(k.tip, 8, .5); this.g.fx.dust(b.p.clone().setY(b.p.y - .95), 5, 1.2, .3, .4); } }
  // The fist meets what is in front of him: the shadow is thrown the way the arm was travelling.
  sweep(a) {
    const g = this.g, { hand: s, hit, toss } = a.def, F = this.n['f3a' + s].getWorldPosition(V()), E = this.n['fore' + s].getWorldPosition(V()), k = g.k, fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    for (const b of g.beasts.list) {
      if (b.dead || a.hit.has(b) || (b.state === 'form' && b.t < .6)) continue; const r = .95 + .45 * b.k.size + (b.kind === 'bear' ? .35 : 0), dx = b.pos.x - k.pos.x, dz = b.pos.z - k.pos.z;
      if (Math.hypot(b.pos.x - F.x, b.pos.z - F.z) < r * .75 || Math.hypot(b.pos.x - E.x, b.pos.z - E.z) < r * .6 || (a.t >= hit - .02 && Math.hypot(dx, dz) < 2.7 && dx * fx + dz * fz > 0)) {
        a.hit.add(b); const y = k.yaw + (s === 'R' ? 1 : -1) * .75 * toss[0]; g.banish(b, V(Math.sin(y), 0, Math.cos(y)).multiplyScalar(4), 'fist'); if (!b.king) b.vy = toss[1]; g.stop = Math.max(g.stop, .12); g.quake = Math.max(g.quake || 0, .55); g.cam.fov -= 3.5; g.fx.dust(F, 7, 5, .34, .4);
      }
    }
  }

  // the streak his fist leaves in the air, from the forearm to the knuckles
  get streak() { const a = this.act, s = a?.def?.hand === 'L' ? 'L' : 'R', p = this.n['fore' + s].getWorldPosition(V()), q = this.n['f3a' + s].getWorldPosition(V()); return [p.lerp(q, .45), q.clone().addScaledVector(q.clone().sub(p), .12), !!a?.def && a.t > a.def.from - .12 && a.t < a.def.to]; }

  // ---------- his body ----------
  pose(c, dt, sp = 0) {
    const g = this.g, k = g.k, n = this.n, u = this.u, S = lerp(SMALL, BIG, u), T = this.time, kf = 1 - Math.exp(-dt * 7), R = k.ride, ru = R ? ease(R.u) : 0, e = (o, x, y, z) => o.rotation.set(x, y, z, 'YXZ');
    this.root.position.copy(k.pos); this.root.rotation.set(0, k.yaw, 0); this.speed = lerp(this.speed || 0, sp, kf); this.walk = lerp(this.walk || 0, this.state === 'free' && !this.act && !R ? clamp(sp / 1.6, 0, 1) : 0, kf);
    const v = this.speed / LEGS / BIG, W = this.walk, J = ease((v - 1.9) / 1.2), fast = ease((v - 2.6) / 1.6), G = blendGait(blendGait(GAIT.walk, GAIT.jog, J), GAIT.run, fast * J * .7); G.stride *= clamp(v / lerp(1.7, 3.6, J), .75, 1.4); if (sp > .2) this.phase = (this.phase + dt * sp / LEGS / BIG / G.stride) % 1;
    const ph = this.phase * Math.PI * 2, swing = Math.cos(ph + .25) * W, load = Math.cos(ph - G.duty * Math.PI) * W, bob = Math.cos((this.phase - G.duty / 2) * Math.PI * 4) * G.bob * LEGS * W, breath = Math.sin(T * 1.35) * .012, hit = Math.sin(clamp(this.flinch / .3 || 0, 0, 1) * Math.PI), shiver = this.state === 'free' || !this.state ? 0 : Math.sin(T * 47) * .012 * clamp(u * 3, 0, 1);
    const air = clamp(this.h / 1.2, 0, 1), lean = W * lerp(.02, .15, J), look = clamp(wrap(g.yaw - k.yaw), -.9, .9) * (this.state === 'free' && !this.act ? 1 : 0); this.look = lerp(this.look || 0, look, kf);
    n.hips.position.set(load * .05 * S, lerp(.98, this.full.hips.y, u) - (c.drop + W * lerp(.04, .12, J)) * S + bob * S, (this.full.hips.z * u + c.fwd * S)); n.hips.position.x += c.sx * S; const tw = c.tw;
    e(n.hips, c.hp + lean * .3, tw * .28 + c.ht - swing * .10, load * .045); e(n.spine, c.sp + lean * .35 + breath - hit * .10, tw * .30 - c.ht * .5 + swing * .10, -load * .03 + shiver - c.ln * .5); e(n.chest, c.cp + lean * .35 + breath * 1.6 - hit * .10, tw * .42 - c.ht * .5 + swing * .16, -load * .02 - c.ln * .5); e(n.neck, c.nk * .5 - lean * .4, -tw * .42 - swing * .12 + this.look * .35, c.ln * .4); e(n.head, c.nk * .5 - lean * .45 + hit * .2, -tw * .40 - swing * .08 + this.look * .5 + Math.sin(T * .4) * .04, shiver * 1.5); e(n.jaw, c.jaw * .34, 0, 0); for (const s of ['L', 'R']) e(n['clav' + s], 0, (s === 'L' ? -1 : 1) * c['s' + s], (s === 'L' ? 1 : -1) * c.up * .22); 
    if (R) { // in the saddle: the way the knight sits, but broader and higher
      const H = lerp(.98, this.full.hips.y, u), g1 = R.lean; this.root.quaternion.copy(R.q0).slerp(R.q, ru); this.root.position.copy(R.p0).lerp(V(0, SIT * u - H, -.10 * u).applyQuaternion(R.q).add(R.seat), ru); this.root.position.y += Math.sin(ru * Math.PI) * lerp(.75, .95, u);
      n.hips.position.lerp(V(0, H, 0), ru); for (const [o, x, y, z] of [[n.hips, 0, 0, 0], [n.spine, .06 + g1.x * .5 + breath - hit * .1, 0, g1.z * .5], [n.chest, .05 + g1.x * .5 + breath * 1.6, this.look * .12, g1.z * .4], [n.neck, -.06 - g1.x * .6, this.look * .4, -g1.z * .4], [n.head, -.06 - g1.x * .4, this.look * .5, -g1.z * .4]]) o.quaternion.slerp(Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), ru);
    } this.root.updateMatrixWorld(true); const seat = this.root.quaternion;
    // legs
    const yq = Q().setFromAxisAngle(Y, k.yaw), fw = V(Math.sin(k.yaw), 0, Math.cos(k.yaw)), dir = sp > .2 ? V(k.vel.x / sp, 0, k.vel.z / sp) : fw, nr = V(), ankle = lerp(.092, this.full.hips.y + this.full.thighL.y + this.full.shinL.y + this.full.footL.y, u);
    if (R) for (const [s, e1] of [['L', 1], ['R', -1]]) { // too long for the stirrups: his feet hang below them, knees against the shoulders
      const at = V(e1 * FOOT[0], FOOT[1], FOOT[2]).applyQuaternion(R.q).add(R.seat), p = R['f0' + s].clone().lerp(R['foot' + s].clone().lerp(at, u), ru); p.y += Math.sin(ru * Math.PI) * (s === 'R' ? 1.25 : .4); this.feet[s] = true; this.ik('thigh' + s, 'shin' + s, 'foot' + s, p, V(e1 * .62, .30, .75).applyQuaternion(seat), this.elbow['thigh' + s]); this.turnTo('foot' + s, seat.clone().multiply(Q().setFromEuler(new THREE.Euler(.10, e1 * .30, 0)))); n['toe' + s].quaternion.identity();
    } else for (const [s, e1, off] of [['L', 1, 0], ['R', -1, .5]]) {
      const q = (this.phase + off) % 1, [reach, high, roll] = footAt(G, q), down = q < G.duty; if (down && !this.feet[s] && sp > .8 && W > .3) { g.audio.giant('step', undefined, .55 + J * .45); g.quake = Math.max(g.quake || 0, .07 + J * .14); const p = n['foot' + s].getWorldPosition(V()); p.y = heightAt(p.x, p.z); g.fx.dust(p, 2 + J * 4 | 0, 1.4, .34, .34); } this.feet[s] = down;
      let lift = 0; const p = V(e1 * (lerp(.60, .50, J) + c.wide) * S, 0, e1 * c.step * (1 - W) * S).applyQuaternion(yq).add(k.pos).addScaledVector(dir, reach * LEGS * W * S);
      let heel = 0; const w = this.at[s]; // while he strikes a foot stays where it stands until it takes its step; afterwards it slides home
      if (this.act?.def && !air) {
        const a = this.act, [t0, t1] = a.def.feet[s], x = p.x, z = p.z, A = a.lock[s]; if (a.t < t1) { const q = ease((a.t - t0) / (t1 - t0)); p.x = lerp(A.x, x, q); p.z = lerp(A.z, z, q); lift = Math.sin(clamp((a.t - t0) / (t1 - t0), 0, 1) * Math.PI) * .42 * S; }
        else { if (!a.down[s]) { a.down[s] = true; a.lock[s].set(x, 0, z); g.audio.giant('step', undefined, 1); g.quake = Math.max(g.quake || 0, .22); g.fx.dust(V(x, heightAt(x, z), z), 6, 2, .36, .4); } p.x = a.lock[s].x; p.z = a.lock[s].z; }
        const dx = p.x - k.pos.x, dz = p.z - k.pos.z, L = Math.hypot(dx, dz), most = 1.45 * S; if (L > most) { p.x = k.pos.x + dx * most / L; p.z = k.pos.z + dz * most / L; } heel = clamp(-(dx * fw.x + dz * fw.z) / S - .55, 0, .9) * .8; this.slip[s].set(p.x - x, 0, p.z - z);
      } else { const o = this.slip[s].multiplyScalar(Math.exp(-dt * 9)); p.x += o.x; p.z += o.z; lift = Math.min(.16, o.length() * .4) * S; }
      p.y = heightAt(p.x, p.z) + ankle + Math.max(0, high) * LEGS * W * S + lift + heel * .30 * S; w.set(p.x, 0, p.z);
      if (air) { const f = V(e1 * .55, -1.45 + (s === 'L' ? .42 : .05), s === 'L' ? .15 : -.55).multiplyScalar(S).applyQuaternion(yq).add(n.hips.getWorldPosition(V())); p.lerp(f, air); }
      this.ik('thigh' + s, 'shin' + s, 'foot' + s, p, fw.clone().addScaledVector(V(Math.cos(k.yaw), 0, -Math.sin(k.yaw)), e1 * (.22 + c.wide)), this.elbow['thigh' + s]);
      normalAt(p.x, p.z, nr); const up = Y.clone().lerp(nr, .7 * (1 - air)).normalize(), ty = k.yaw + e1 * (.06 + c.wide * .6), toe = V(Math.sin(ty), 0, Math.cos(ty)), zx = V().crossVectors(up, toe).normalize(), zz = V().crossVectors(zx, up); this.turnTo('foot' + s, Q().setFromRotationMatrix(M4().makeBasis(zx, up, zz)).multiply(Q().setFromAxisAngle(X, roll * W * .8 + air * .7 + heel))); n['toe' + s].quaternion.setFromAxisAngle(X, -Math.max(0, roll) * W * .7 - heel * .9);
    }
    // arms
    for (const [s, e1] of [['L', 1], ['R', -1]]) {
      const h = c[s], sw = -swing * e1, p = V(e1 * (h[0] - W * J * .22), h[1] + W * (J * .62 + sw * .16 * (1 + J)) + breath * 3 + bob, h[2] + W * (sw * lerp(.55, .85, J) + J * .35)).multiplyScalar(S).applyQuaternion(yq).add(k.pos), ep = c['e' + s], pole = V(e1 * ep[0], ep[1], ep[2]).applyQuaternion(yq); if (R) { p.lerp(V(e1 * lerp(.10, .17, u), .06 * u, lerp(-.06, -.14, u)).applyQuaternion(R.q).add(R.horn), ru); pole.lerp(V(e1 * .8, -.55, -.5).applyQuaternion(seat), ru); }
      this.ik('arm' + s, 'fore' + s, 'hand' + s, p, pole, this.elbow['arm' + s]); n['fore' + s].quaternion.multiply(Q().setFromAxisAngle(this.dirs['fore' + s], e1 * .45)); n['hand' + s].quaternion.setFromAxisAngle(this.dirs['hand' + s], e1 * .45); if (c.wrist > .001) n['hand' + s].quaternion.slerp(this.fist[s], Math.min(1, c.wrist));
    }
    for (const [b, ax, a] of this.curl) b.quaternion.setFromAxisAngle(ax, a * c.fist * (1 + c.wrist * .24)); if (c.wrist > .001) for (const [b, q] of this.thumb) b.quaternion.slerp(q, Math.min(1, c.wrist)); this.root.updateMatrixWorld(true);
  }
  ik(...a) { Knight.prototype.ik.apply(this, a); }
  turnTo(b, q) { Knight.prototype.worldRot.call(this, b, q); }

  // ---------- runs every frame, giant or not ----------
  settle(dt) {
    const g = this.g, k = g.k; shared.uShock.value.z += dt; if (shared.uShock.value.z > 1.2) shared.uShock.value.w = 0; shared.uStep.value = lerp(1, 1.6, this.on ? this.u : 0); this.big = lerp(this.big, this.on ? this.u : 0, 1 - Math.exp(-dt * 3.5)); if (!this.on && this.big < .002) this.big = 0; this.over = lerp(this.over || 0, this.act?.leap ? 1 : 0, 1 - Math.exp(-dt * (this.act?.leap ? 3.2 : 1.6))); this.rubble.update(dt); this.clods.update(dt); this.cracks.near(g.cam.position);
    if (this.lost) this.plant(dt);
    for (const c of [k.front, k.back, k.cape]) if (c.loose && c.mesh.visible && (c.gone += dt) > 4) c.mesh.visible = false; if (!this.on || this.state === 'shrink') k.root.visible = true;
    const w = (this.on ? this.mana : Math.min(1, this.mana)) * 100, t = this.state === 'free' ? `${Math.max(0, Math.ceil(this.left))} seconds left. Q turns back.` : this.ready ? 'Mana full. Press Q.' : 'Mana'; if (this.hw !== w) { this.hw = w; $('mana').style.width = w + '%'; } if (this.ht !== t) { this.ht = t; $('mtext').textContent = t; }
  }
}
