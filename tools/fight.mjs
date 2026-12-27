// A test player fights Bratwrath in the real game, without drawing it: node tools/fight.mjs armor sword skill(0..1) fights [giant]
import { start } from './play.mjs';
const [, , armor, sword, skill, n, giant] = process.argv; const o = await start(160, 90);
const r = await o.pg.evaluate(async ([armor, sword, skill, n, giant]) => {
  const L = await import('/js/layout.js'); game.lock = () => {}; game.r.render = () => {}; game.world.update = () => {}; game.marks = () => {}; const out = []; game.begin(0, 0); game.level = 0;
  for (let f = 0; f < n; f++) {
    game.realm.s = { ...game.realm.s, armor, sword, broken: false, away: 0 }; game.begin(0, 0); const k = game.k, K = game.king, [x, z] = L.MOUNT.at(20, 0); k.pos.x = x; k.pos.z = z; const dt = 1 / 30; let t = 0, plan = null, side = 1, hits = 0, was = 100, by = {}; if (giant) { game.realm.zone = 'cave'; game.giant.key(); }
    while (t < 240 && !k.dead && !K.dead) {
      game.update(dt); if (K.state !== 'sit' && K.state !== 'rise') t += dt; game.keys.clear(); if (game.hp < was) { hits++; by[K.state] = (by[K.state] || 0) + Math.round(was - game.hp); } was = game.hp; if (k.dead || K.dead) break;
      let tx = K.pos.x - k.pos.x, tz = K.pos.z - k.pos.z, d = Math.hypot(tx, tz), target = K; const pup = game.beasts.list.filter(b => !b.king && !b.dead).sort((a, b) => a.pos.distanceTo(k.pos) - b.pos.distanceTo(k.pos))[0]; if (pup && pup.pos.distanceTo(k.pos) < 5) { target = pup; tx = pup.pos.x - k.pos.x; tz = pup.pos.z - k.pos.z; d = Math.hypot(tx, tz); }
      { const v = L.around(k.pos, { x: tx, z: tz }, .4, 3); game.yaw = Math.atan2(v.x, v.z); } const key = K.state + '|' + (K.act ? (K.id_ ??= new WeakMap(), K.id_.get(K.act) ?? (K.id_.set(K.act, Math.random()), K.id_.get(K.act))) : ''); if (plan?.key !== key) { plan = { key, dodge: Math.random() < skill, at: { thrust: .66, sweep: .58, slam: .80, dive: 1.62 }[K.state], done: false }; side = Math.random() < .5 ? 1 : -1; }
      const danger = ['thrust', 'sweep', 'slam', 'dive'].includes(K.state), sauce = K.state === 'ketchup' || K.state === 'spit', lunge = game.beasts.list.find(b => !b.king && !b.dead && b.state === 'wind' && b.t > b.k.wind * .7);
      if (!giant && danger && plan.dodge && !plan.done && K.t > plan.at) { plan.done = true; game.wish = k.vel.clone().set(Math.cos(game.yaw) * side, 0, -Math.sin(game.yaw) * side); game.dodge(); continue; }
      if (!giant && lunge && Math.random() < skill * .5) { game.wish.set(Math.cos(game.yaw) * side, 0, -Math.sin(game.yaw) * side); game.dodge(); continue; }
      if (!giant && (sauce && plan.dodge || k.mired)) { game.keys.add(side > 0 ? 'KeyA' : 'KeyD'); game.keys.add('ShiftLeft'); if (d > 4) game.keys.add('KeyW'); if (d < 3.4 && !k.mired) game.swing(); continue; }
      if (!giant && danger && plan.dodge && !plan.done && K.t > plan.at - .5) continue; // he waits for the blow
      if (d > (target === K ? (giant ? 3.4 : 2.7) : 1.8)) { game.keys.add('KeyW'); game.keys.add('ShiftLeft'); } if (d < (giant ? 4.4 : 3.6)) game.swing(); else if (giant && d > 6 && d < 14 && Math.random() < .03) game.dodge(); if (giant && !game.giant.on) break;
    }
    if (t >= 240) console.log('STALE', JSON.stringify({ king: L.MOUNT.to(K.pos.x, K.pos.z).map(v => +v.toFixed(1)), h: K.h, ks: K.state, kt: K.t, cool: K.cool, me: L.MOUNT.to(k.pos.x, k.pos.z).map(v => +v.toFixed(1)), st: game.state, dodge: k.dodge, atk: !!k.attack, wish: game.wish.toArray(), beasts: game.beasts.list.map(b => [b.kind, b.state]), hp: K.hp, zone: game.realm.zone, armed: k.armed, listed: game.beasts.list.includes(K) }));
    out.push({ win: K.dead, t: Math.round(t), hp: Math.round(game.hp), king: +(K.hp / 56).toFixed(2), hits, by });
  } return out;
}, [+armor, +sword, +skill, +n, !!giant]);
const w = r.filter(x => x.win).length, by = {}; for (const x of r) for (const k in x.by) by[k] = (by[k] || 0) + x.by[k]; console.log(`armor ${armor} sword ${sword} skill ${skill}${giant ? ' giant' : ''}: ${w}/${r.length} won, mean time ${(r.reduce((a, x) => a + x.t, 0) / r.length).toFixed(0)} s, king left ${(r.reduce((a, x) => a + x.king, 0) / r.length).toFixed(2)}, hits ${(r.reduce((a, x) => a + x.hits, 0) / r.length).toFixed(1)}, hp ${(r.reduce((a, x) => a + x.hp, 0) / r.length).toFixed(0)}`, JSON.stringify(by)); await o.close();
