// Where the dragon may be in the castle: every roof, wall and tower he can stand on, and the stone he cannot fly or walk through. Sizes come from layout.js.
import { heightAt } from './world.js';
import * as L from './layout.js';
const { CASTLE, YARD: Y, WATER, BRIDGE, GATE, COURT, FORGE, STREET } = L, DEEP = -30, WET = WATER + .3;
export const STEP = 1.3;             // the highest edge he climbs without wings
const TALL = 3.2, WIDE = 1;          // how much room he and his rider need above his feet, and beside the middle of his body

// ---------- the solid things, in the castle's own axes: the box around each, then its bottom and top at a point (null: not there) ----------
const things = [], thing = (s0, s1, l0, l1, lo, hi, has) => things.push({ s0, s1, l0, l1, lo: typeof lo === 'number' ? () => lo : lo, hi: typeof hi === 'number' ? () => hi : hi, has });
const round = (s, l, r, hi, lo = DEEP) => thing(s - r, s + r, l - r, l + r, lo, hi, (a, b) => (a - s) ** 2 + (b - l) ** 2 < r * r);
const wall = ([a, b], [c, d], r, hi) => { const x = c - a, y = d - b, q = x * x + y * y; thing(Math.min(a, c) - r, Math.max(a, c) + r, Math.min(b, d) - r, Math.max(b, d) + r, DEEP, hi, (s, l) => { const u = Math.min(1, Math.max(0, ((s - a) * x + (l - b) * y) / q)); return (s - a - x * u) ** 2 + (l - b - y * u) ** 2 < r * r; }); };
const roof = (s0, s1, c, half, eave, ridge, body) => { const top = (s, l) => ridge - (ridge - eave) * Math.abs(l - c) / half; thing(s0, s1, c - half, c + half, (s, l) => body(s, l) ? DEEP : top(s, l) - .5, top); };
L.HOUSES.forEach(([s0, s1, l0, l1, h], no) => { const c = (l0 + l1) / 2, e = l0 < 0 ? -1 : 1, cs = no % 2 ? s1 - 2.2 : s0 + 2.2, cl = c + e * 1.7; roof(s0 - .65, s1 + .65, c, (l1 - l0) / 2 + .75, Y + h - .32, Y + h + 4.2, (s, l) => s > s0 - .2 && s < s1 + .2 && l > l0 - .3 && l < l1 + .3); thing(cs - .75, cs + .75, cl - .7, cl + .7, DEEP, Y + h + 5.95); });
roof(FORGE.s0 - .5, FORGE.s1 + .5, (FORGE.l0 + FORGE.l1) / 2, 4.8, Y + 3.45, Y + 6.2, (s, l) => l > FORGE.l0 + .1); thing(30.2, 31.8, 10.4, 12, DEEP, Y + 7.6);
for (const [a, b, c, d, h] of L.KEEPS) { const m = (c + d) / 2; thing(a, b, c, d, DEEP, Y + h + .16); round(a + 2.6, m + (c > 0 ? 1.4 : -1.4), 2.3, Y + h + 6.16); round(b - 2, m, .5, Y + h + 8); }
for (const [a, b, c, d, h] of L.GATES) thing(a, b, c, d, DEEP, Y + h + .16);
thing(42.6, 47.6, -GATE, GATE, Y + 4.95, Y + 12.36);                                                        // over the gate: he walks through under it
for (const [a, b] of L.WALLS) wall(a, b, 1.25, Y + 10.1); for (const e of [-1, 1]) for (const [s, l] of L.RING.slice(1)) round(s, l * e, 3.4, Y + 14.16);
for (let i = 1; i < L.LOW.length; i++) wall(L.LOW[i - 1], L.LOW[i], .8, Y + 1.2);
{ const r = COURT.r + .3, a0 = Math.asin(5.6 / COURT.r); thing(COURT.s - 17, COURT.s + 17, -17, 17, DEEP, Y + 1.17, (s, l) => Math.abs(Math.hypot(s - COURT.s, l) - r) < .47 && Math.abs(Math.atan2(l, s - COURT.s)) > a0); for (const a of [.75, 1.55, 2.45, 3.83, 4.73, 5.53]) { const s = COURT.s + Math.cos(a) * r, l = Math.sin(a) * r; thing(s - .85, s + .85, l - .85, l + .85, DEEP, Y + 2.9); } }
for (const [s0, s1, e] of [[24.5, 25.5, -1], [11, 12, -1], [-6.6, -3, -1], [38, 40, -1], [11.5, 12.5, 1], [26, 27, 1], [-6.6, -3, 1], [38, 40, 1]]) thing(s0, s1, e * 5.7 - .45, e * 5.7 + .45, DEEP, Y + 3.18);
for (const e of [-1, 1]) thing(-10.9, -3.4, e > 0 ? 14.9 : -20.5, e > 0 ? 20.5 : -14.9, DEEP, (s, l) => Y + 2.7 + 1.25 * (Math.abs(l) - 14.9) / 5.6); // the two sheds
for (const [s, l, r, kind] of L.PROPS) round(s + (kind === 'cart' ? .3 : 0), l, r + (kind === 'cart' ? .7 : .15), Y + (kind === 'well' ? 2.95 : 1.7));
for (const e of [-1, 1]) { thing(50, BRIDGE[1], e > 0 ? 5 : -5.75, e > 0 ? 5.75 : -5, DEEP, s => L.deck(s) + 1.6); round(51.2, e * 4.35, .5, Y + 2.4); for (let s = 60; s < BRIDGE[1]; s += 14) { thing(s - .74, s + .74, e * 5.35 - .74, e * 5.35 + .74, DEEP, L.deck(s) + 2.6); if (s < BRIDGE[1] - 6) round(s + 7, e * 5.35, .4, L.deck(s + 7) + 7.1); } thing(117.3, 121.6, e * 8 - 1.75, e * 8 + 1.75, DEEP, L.SHORE + 5.6); }

const CELL = 4, grid = new Map(), key = (s, l) => Math.floor(s / CELL) * 1000 + Math.floor(l / CELL), NONE = [];
for (const t of things) for (let i = Math.floor(t.s0 / CELL); i <= Math.floor(t.s1 / CELL); i++) for (let j = Math.floor(t.l0 / CELL); j <= Math.floor(t.l1 / CELL); j++) { const k = i * 1000 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
const at = (s, l) => grid.get(key(s, l)) ?? NONE, here = (t, s, l) => s > t.s0 && s < t.s1 && l > t.l0 && l < t.l1 && (!t.has || t.has(s, l));

// ---------- questions, in the world's axes ----------
export const near = (x, z) => { if (Math.abs(x - CASTLE.x) > 130 || Math.abs(z - CASTLE.z) > 130) return false; const [s, l] = CASTLE.to(x, z); return Math.hypot(s, l) < 64 || (s > 0 && s < BRIDGE[1] + 5 && Math.abs(l) < 13); };
// The highest thing under him that he could stand on
export function floor(x, z, y, step = STEP) { const g = heightAt(x, z); if (!near(x, z)) return g; let h = g; const [s, l] = CASTLE.to(x, z); for (const t of at(s, l)) if (here(t, s, l)) { const top = t.hi(s, l); if (top > h && top <= y + step) h = top; } return h; }
// The floor for one foot or a piece of the tail: past an edge it holds on to the edge
export function foot(x, z, y) { if (!near(x, z)) return heightAt(x, z); const h = floor(x, z, y); return h < y - STEP ? y - .2 : h; }
export function slope(x, z, y, out) { const e = 1.2; return out.set(foot(x - e, z, y) - foot(x + e, z, y), 2 * e, foot(x, z - e, y) - foot(x, z + e, y)).normalize(); }
export function inside(x, y, z, m = 0) { if (!near(x, z)) return false; const [s, l] = CASTLE.to(x, z); for (const t of at(s, l)) if (here(t, s, l) && y < t.hi(s, l) + m && y > t.lo(s, l) - m) return true; return false; }
const shut = (s, l, y, step, walks) => { for (const t of at(s, l)) if (here(t, s, l) && t.hi(s, l) > y + step && t.lo(s, l) < y + TALL) return true; const [x, z] = CASTLE.at(s, l), g = heightAt(x, z); return (walks && g <= WET) || (Math.abs(l) < 6.6 && s > BRIDGE[0] && s < BRIDGE[1] && g > y + step); };
const RINGS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
function press(s, l, y, a, b, walks, out) { // how much stone is in his way, and from which side; a, b: where he looks
  let n = shut(s, l, y, STEP, walks) ? 1 : 0; out[0] = out[1] = 0; for (const [c, d] of RINGS) if (shut(s + c * WIDE, l + d * WIDE, y, STEP, walks)) { n++; out[0] -= c; out[1] -= d; } if (shut(s + a * 2.6, l + b * 2.6, y, 3.6, walks)) { n++; out[0] -= a; out[1] -= b; } return n;
}
const away = [0, 0];
export const crowded = (x, z, y, yaw, walks) => { const [s, l] = CASTLE.to(x, z), a = yaw - CASTLE.yaw; return press(s, l, y, Math.cos(a), Math.sin(a), walks, away); };
// Keeps him out of the stone; he slides along it. True when he could not go on
export function squeeze(p, ox, oz, yaw, walks) {
  let [s, l] = CASTLE.to(p.x, p.z); const a = Math.cos(yaw - CASTLE.yaw), b = Math.sin(yaw - CASTLE.yaw), n0 = press(s, l, p.y, a, b, walks, away); if (!n0) return false;
  let n = n0; for (let i = 0; i < 8 && n; i++) { const d = Math.hypot(...away); if (d < .01) break; s += away[0] / d * .09; l += away[1] / d * .09; n = press(s, l, p.y, a, b, walks, away); }
  const [os, ol] = CASTLE.to(ox, oz), was = press(os, ol, p.y, a, b, walks, away); if (n > was) { s = os; l = ol; } [p.x, p.z] = CASTLE.at(s, l); return true;
}
// Ground a knight can walk on, so he is never set down in a closed yard
export function walkable(x, z) { if (!near(x, z)) return true; const [s, l] = CASTLE.to(x, z), w = Math.abs(l); if (s > BRIDGE[1]) return w < 5.5 || w > 10.5; return (w < STREET - .1 && s > -8 && s < 40) || Math.hypot(s - COURT.s, l) < COURT.r - .5 || (w < GATE - .1 && s >= 39.5 && s <= 51.5) || (w < BRIDGE[2] - .1 && s > 51); }
// A free place under the open sky, close to p, for him to come down on
export function landing(p, last) {
  const free = (s, l) => { const [x, z] = CASTLE.at(s, l); if (!walkable(x, z)) return null; const y = heightAt(x, z); for (const r of [0, .9, 1.8]) for (const [c, d] of RINGS) for (const t of at(s + c * r, l + d * r)) if (here(t, s + c * r, l + d * r)) return null; return [x, y, z]; };
  if (last) { const d = Math.hypot(last.x - p.x, last.z - p.z); if (d > 3 && d < 10) return last; } const [s, l] = CASTLE.to(p.x, p.z); let best = null, bv = 1e9; for (let r = 4.4; r < 30; r += 1.4) { if (r > bv + 1) break; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, u = s + Math.cos(a) * r, w = l + Math.sin(a) * r, v = r + Math.abs(w) * .5; if (v < bv) { const q = free(u, w); if (q) { best = q; bv = v; } } } }
  return best;
}
// Can he walk there in a straight line?
export function direct(p, q) { const d = Math.hypot(q.x - p.x, q.z - p.z), yaw = Math.atan2(q.x - p.x, q.z - p.z); for (let u = 0; u < d; u += .8) { const x = p.x + (q.x - p.x) * u / d, z = p.z + (q.z - p.z) * u / d; if (Math.abs(floor(x, z, p.y) - p.y) > 2.5 || crowded(x, z, floor(x, z, p.y), yaw, true)) return false; } return true; }
// Lowest height the air may carry him at: over the water and the mountain. null where he may land
export function lowest(x, z) { if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < 200 && heightAt(x, z) <= WATER + .01) return WATER + 2.6; return L.ceiling(x, z); }
