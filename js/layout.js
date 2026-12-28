// Where the castle, the lake, the bridge and the mountain stand, and what may go where. Numbers only: no pictures here.
// Both places have their own axes: s runs toward the field (out of the gate, out of the mouth), l to the right when you walk in.
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180;
const frame = (x, z, face) => { const ux = Math.sin(face * D), uz = Math.cos(face * D); return { x, z, ux, uz, yaw: face * D, to: (px, pz) => [(px - x) * ux + (pz - z) * uz, (px - x) * uz - (pz - z) * ux], at: (s, l) => [x + s * ux + l * uz, z + s * uz - l * ux] }; };

// ---------- the numbers to play with ----------
export const WATER = -6.5, YARD = WATER + 8, SHORE = WATER + 2;              // heights: the lake, the castle's floor, the field's end of the bridge
export const CASTLE = frame(Math.sin(240 * D) * 230, Math.cos(240 * D) * 230, 60);
export const LAKE = 134, LAKE_S = -22, BRIDGE = [47, 118, 5];                 // radius of the lake and how far its middle lies behind the castle; where the bridge starts and ends, half its width
export const COURT = { s: -21, l: 0, r: 15.5 }, GATE = 3.4, STREET = 5;       // the dragon's courtyard, half the width of gate and street
export const FORGE = { s0: 27, s1: 38, l0: 5, l1: 13, s: 32.5, l: 7.6 };       // the open armory, and where the smith stands
export const MOUNT = frame(98, -107, 285), ROCK = .9, HALL = 25, TUNNEL = 5.6, FOOT = 52; // the mountain, the height of its floor, the radius of the hall, half the width of the way in, the radius at its foot
export const THRONE = { s: -16, r: 7.4 }, PILLARS = [38, 78, 116, 148].flatMap(a => [a, -a]).map(a => [Math.cos(a * D) * 18.8, Math.sin(a * D) * 18.8, 1.5]);

// ---------- the castle's solid shapes: s from, to, l from, to, height, kind ----------
export const HOUSES = [[25.5, 38, -14, -5, 6.6], [12, 24.5, -14, -5, 7.4], [-3, 11, -14, -5, 6.2], [12.5, 26, 5, 14, 7.2], [-3, 11.5, 5, 14, 6.4]];
export const KEEPS = [[-13, -4, 23, 32, 25], [-13, -4, -32, -23, 21]], GATES = [[40, 50, GATE, 11.4, 19], [40, 50, -11.4, -GATE, 19]];
export const RING = [[44, 11], [38, 26], [22, 38], [2, 41], [-16, 34], [-31, 20]], LOW = [[-31, 20], [-39, 9], [-39, -9], [-31, -20]]; // the high wall, one side of it; and the low one behind the courtyard
export const PROPS = [[21.6, -4.35, .55, 'barrels'], [9.2, -4.4, .5, 'crates'], [-1.4, 4.4, .5, 'sacks'], [7.6, 4.25, .62, 'cart'], [13.6, 4.4, .45, 'barrel'], [36.2, -4.4, .5, 'crates'], [1.2, -3.75, .95, 'well'], [24.6, 4.45, .4, 'sacks']]; // what stands along the street: s, l, how wide
const mirror = p => [p[0], -p[1]];
export const WALLS = [...RING.slice(1).map((b, i) => [RING[i], b]), ...RING.slice(1).map((b, i) => [mirror(RING[i]), mirror(b)])];

// ---------- what stops whoever walks: s, l, s, l, thickness ----------
const castleStops = [], add = (list, ...pts) => { for (let i = 1; i < pts.length; i++) list.push([...pts[i - 1], ...pts[i], .35]); };
add(castleStops, [BRIDGE[1], -BRIDGE[2] - .3], [51, -BRIDGE[2] - .3], [51, -GATE - .4], [39.6, -GATE - .4], [39.6, -STREET - .3], [-6.4, -STREET - .3]);
add(castleStops, [-6.4, STREET + .3], [FORGE.s0, STREET + .3], [FORGE.s0, FORGE.l1], [FORGE.s1, FORGE.l1], [FORGE.s1, STREET + .3], [39.6, STREET + .3], [39.6, GATE + .4], [51, GATE + .4], [51, BRIDGE[2] + .3], [BRIDGE[1], BRIDGE[2] + .3]);
{ const a0 = Math.asin((STREET + .3) / COURT.r), n = 20, P = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, 2 * Math.PI - a0, i / n); P.push([COURT.s + Math.cos(a) * COURT.r, Math.sin(a) * COURT.r]); } add(castleStops, ...P); }
castleStops.push([31, 9.6, 31, 10.4, .6], [34.4, 8.3, 34.4, 8.5, .45]); // the hearth and the anvil
for (const [s, l, r, kind] of PROPS) castleStops.unshift(kind === 'cart' ? [s - .8, l, s + 1.6, l, r] : [s - .15, l, s + .15, l, r]);
for (const e of [-1, 1]) castleStops.push([BRIDGE[1] + 1.6, e * 8, BRIDGE[1] + 1.8, e * 8, 1.5]); // the two stone dragons
const footAt = a => FOOT * (1 + .05 * Math.sin(a * 3 + 1) + .035 * Math.sin(a * 7 + 2) + .02 * Math.sin(a * 13)), hillStops = [];
const EDGE = [0, 53.1, 54, 57.1, 56.8, 56.9, 55.5, 54.1, 56.5, 53.6, 53, 50.5, 50.9, 47.3, 53.2, 55.8, 56.8, 53.4, 56.5, 56.7, 55.3, 55.3, 51.8, 57.3, 56.3, 55.7, 54.6, 53.4, 49.8, 48.5, 47.5, 52.2, 56.1, 56.8, 55, 54.1, 57.1, 57.1, 54.9, 54.9, 52.2, 56.6, 55.6, 56, 55.8, 55.5, 55.5, 56.2, 56.2, 55.6, 53.9, 49.6, 50.4, 52.3, 52.3, 55.1, 55.1, 56.5, 55.7, 55.6]; // how far the rock reaches, every 6 degrees from the mouth: printed by tools/castle/rocks.py
add(hillStops, [50, TUNNEL + .4], ...EDGE.map((r, i) => [Math.cos(i * 6 * D) * (r - .5), Math.sin(i * 6 * D) * (r - .5)]).slice(2, -1), [50, -TUNNEL - .4]);
{ const m = Math.sqrt(HALL ** 2 - TUNNEL ** 2), a0 = Math.asin(TUNNEL / HALL), n = 26, P = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, 2 * Math.PI - a0, i / n); P.push([Math.cos(a) * HALL, Math.sin(a) * HALL]); } add(hillStops, ...P); add(hillStops, [m, TUNNEL], [50, TUNNEL + .4]); add(hillStops, [m, -TUNNEL], [50, -TUNNEL - .4]); }
const push = (list, q, rad) => { let hit = false; for (const [a, b, c, d, r] of list) { const x = c - a, y = d - b, u = Math.min(1, Math.max(0, ((q[0] - a) * x + (q[1] - b) * y) / (x * x + y * y || 1))), ex = q[0] - a - x * u, ey = q[1] - b - y * u, m = r + rad, L = ex * ex + ey * ey; if (L < m * m && L > 1e-9) { const k = m / Math.sqrt(L); q[0] = a + x * u + ex * k; q[1] = b + y * u + ey * k; hit = true; } } return hit; };

const posts = PILLARS.map(([s, l, r]) => [s, l, s, l, r]);
const lakeAt = (x, z) => { const [s, l] = CASTLE.to(x, z), a = Math.atan2(l, s - LAKE_S); return [Math.hypot(s - LAKE_S, l) - LAKE - 5 * Math.sin(a * 3 + .8) * smooth(.3, 1, Math.abs(a)) - 3 * Math.sin(a * 5) * smooth(.3, 1, Math.abs(a)), s, l]; }; // metres outside the shore line, and the castle's own axes
const near = (f, x, z, r) => Math.abs(x - f.x) < r && Math.abs(z - f.z) < r;
export const deck = s => { const t = Math.min(1, Math.max(0, (s - BRIDGE[0]) / (BRIDGE[1] - BRIDGE[0]))); return lerp(YARD, SHORE, t) + Math.sin(t * Math.PI) * 1.8; };
const dais = (s, l) => { const d = Math.hypot(s - THRONE.s, l); let h = 0; for (let i = 0; i < 3; i++) h += .4 * Math.min(1, Math.max(0, (THRONE.r - i * .9 - d) / .35 + .5)); return h; };
const inHall = (s, l, w = 0) => Math.hypot(s, l) < HALL - w, inWay = (s, l, w = 0) => s > 0 && s < 54 && Math.abs(l) < TUNNEL + .6 - w;

// The land gives way to the lake, the island, the bridge head and the foot of the mountain
export function shape(x, z, h) {
  if (near(CASTLE, x, z, 230)) { const [d, s, l] = lakeAt(x, z); h = lerp(h, WATER + 1.4, smooth(48, 2, d)); h -= smooth(2, -14, d) * 8.4; const di = Math.hypot(s, l), a = Math.atan2(l, s), e = 50 + 2.5 * Math.sin(a * 5) + 1.5 * Math.sin(a * 9 + 1); h = lerp(h, YARD, smooth(e + 8, e - 1, di)); h = lerp(h, SHORE, smooth(16, 8, Math.abs(l)) * smooth(104, 112, s) * smooth(146, 122, s)); }
  if (near(MOUNT, x, z, 100)) { const [s, l] = MOUNT.to(x, z), d = Math.hypot(s, l); h = lerp(h, ROCK, smooth(92, 60, d)); h -= smooth(48, 45, d) * 1.6; }
  return h;
}
// What feet stand on
export function surface(x, z, h) {
  if (near(CASTLE, x, z, 200)) { const [s, l] = CASTLE.to(x, z); if (Math.abs(l) < 6.6 && s >= BRIDGE[0] && s <= BRIDGE[1]) return deck(s); return h < WATER && Math.hypot(s - LAKE_S, l) < LAKE + 12 ? WATER : h; }
  if (near(MOUNT, x, z, 60)) { const [s, l] = MOUNT.to(x, z); if (inHall(s, l, -1.5) || inWay(s, l, -1)) return ROCK + .03 + dais(s, l); }
  return h;
}
// Keeps feet out of walls and water. flying: he is high enough to pass over pillars
export function stop(p, rad, flying) {
  if (near(CASTLE, p.x, p.z, 230)) { const q = CASTLE.to(p.x, p.z); let hit = push(castleStops, q, rad); if (!(q[0] < BRIDGE[1] && Math.abs(q[1]) < BRIDGE[2] + 1)) { const d = lakeAt(p.x, p.z)[0] + 1.5 - rad; if (d < 0 && Math.hypot(...q) > 54) { const a = Math.atan2(q[1], q[0] - LAKE_S); q[0] -= Math.cos(a) * d; q[1] -= Math.sin(a) * d; hit = true; } } if (hit) [p.x, p.z] = CASTLE.at(...q); return hit; }
  if (near(MOUNT, p.x, p.z, 70)) { const q = MOUNT.to(p.x, p.z); let hit = push(hillStops, q, rad); if (!flying) hit = push(posts, q, rad) || hit; if (hit) [p.x, p.z] = MOUNT.at(...q); return hit; }
  return false;
}
export const pillarAt = p => { if (!near(MOUNT, p.x, p.z, 30)) return false; const [s, l] = MOUNT.to(p.x, p.z); return PILLARS.some(q => Math.hypot(q[0] - s, q[1] - l) < q[2]); };
// Bends a direction around the pillar that stands in its way
export function around(p, v, rad, ahead = 5) {
  if (!near(MOUNT, p.x, p.z, 30)) return v; const [s, l] = MOUNT.to(p.x, p.z), L = Math.hypot(v.x, v.z); if (L < .01) return v; const a = (v.x * MOUNT.ux + v.z * MOUNT.uz) / L, b = (v.x * MOUNT.uz - v.z * MOUNT.ux) / L;
  for (const [ps, pl, r] of PILLARS) { const x = ps - s, y = pl - l, f = x * a + y * b, w = x * b - y * a, m = r + rad + .3; if (f < -.2 || f > ahead || Math.abs(w) > m) continue; const d = Math.hypot(x, y) || 1, e = w >= 0 ? -1 : 1, in_ = Math.hypot(ps, pl) + r + rad * 2 > HALL ? (ps * b - pl * a > 0 ? -1 : 1) : 0, k = in_ || e, ta = -y / d * -k, tb = x / d * -k, q = Math.min(1, (m + 1.4) / d), na = a * (1 - q) + ta * q, nb = b * (1 - q) + tb * q, n = Math.hypot(na, nb) || 1; v.x = (na * MOUNT.ux + nb * MOUNT.uz) / n * L; v.z = (na * MOUNT.uz - nb * MOUNT.ux) / n * L; return v; }
  return v;
}
export function zone(x, z) { if (near(MOUNT, x, z, 60)) { const [s, l] = MOUNT.to(x, z); if (inHall(s, l) || (inWay(s, l) && s < 47)) return 'cave'; } if (near(CASTLE, x, z, 200)) { const [d, s, l] = lakeAt(x, z); if (d < -4 || (s < BRIDGE[1] + 1 && Math.abs(l) < 6 && s > 0)) return 'castle'; } return 'field'; }
// A place where a shadow may rise: well inside the grassland
export const open = (x, z) => { if (near(CASTLE, x, z, 230)) { const [d, s, l] = lakeAt(x, z); if (d < 6 || (s < BRIDGE[1] + 12 && Math.abs(l) < 14 && s > 0)) return false; } return !(near(MOUNT, x, z, 70) && Math.hypot(...MOUNT.to(x, z)) < 62); };
export const fromHall = p => Math.hypot(...MOUNT.to(p.x, p.z));
export function keepIn(p, r) { const q = MOUNT.to(p.x, p.z), d = Math.hypot(...q); if (d > r) [p.x, p.z] = MOUNT.at(q[0] * r / d, q[1] * r / d); return p; }

// ---------- the mountain's outside, metres above its floor ----------
export function peak(s, l) {
  const r = Math.hypot(s, l), a = Math.atan2(l, s), R = footAt(a), t = Math.max(0, 1 - r / R), fold = Math.sin(a * 5 + r * .06) * .5 + Math.sin(a * 11 - r * .11 + 2) * .3 + Math.sin(a * 17 + r * .2) * .2;
  return 47 * Math.pow(t, .82) * (1 + fold * .15 * smooth(0, .3, t) * smooth(3, 12, r)) + (Math.sin(s * .55) * Math.cos(l * .6) + Math.sin(l * 1.1 + s * .4) * .6) * 1.1 * smooth(0, .15, t) - 1.2;
}
// Lowest height the dragon may have here; null where he is free to land
export function ceiling(x, z) {
  if (near(CASTLE, x, z, 200)) { const [d, s, l] = lakeAt(x, z); if (Math.hypot(s - COURT.s, l - COURT.l) < COURT.r - 2.6) return null; const di = Math.hypot(s, l); if (di < 51) { for (const [a, b, c, e, h] of [...KEEPS, ...GATES]) if (s > a - 4 && s < b + 4 && l > c - 4 && l < e + 4) return YARD + h + 4; return YARD + 13; } if (Math.abs(l) < 9 && s > 0 && s < BRIDGE[1] + 2) return deck(s) + 3.4; return d < 3 ? WATER + 2.6 : null; }
  if (near(MOUNT, x, z, 62)) { const [s, l] = MOUNT.to(x, z), r = Math.hypot(s, l); if (r > 59) return null; return ROCK + Math.max(peak(s, l) + 7, s > 0 && Math.abs(l) < 9 ? 15 : 3); }
  return null;
}
// Is this point inside stone? For the camera
export function solid(x, y, z) {
  if (near(CASTLE, x, z, 60)) { const [s, l] = CASTLE.to(x, z), h = y - YARD, m = .25, box = ([a, b, c, d, H], e = m) => s > a - e && s < b + e && l > c - e && l < d + e && h < H + e; if (h > 30) return false; if (GATES.some(b => box(b)) || KEEPS.some(b => box(b))) return true; for (const b of HOUSES) if (box(b, .45) || (h >= b[4] && box([b[0], b[1], b[2], b[3], b[4] + 4 * (1 - Math.abs(l - (b[2] + b[3]) / 2) / 4.9)], .3))) return true; if (s > FORGE.s0 - .3 && s < FORGE.s1 + .3 && l > 5 && ((h > 3.1 && h < 5.6 && l < 13.4) || l > 12.6)) return h < 6; if (Math.abs(l) < GATE + .2 && s > 42.6 && s < 47.4 && h > 6.6 && h < 14) return true; return s > 38 && s < 40.4 && Math.abs(l) > GATE && Math.abs(l) < 12 && h < 11; }
  if (near(MOUNT, x, z, 60)) { const [s, l] = MOUNT.to(x, z), r = Math.hypot(s, l), h = y - ROCK; if (r < HALL - .7) { const k = r / HALL; return h > 25 * Math.sqrt(1 - k ** 4) - 1 || PILLARS.some(q => Math.hypot(q[0] - s, q[1] - l) < q[2] + .4); } if (s > 0 && Math.abs(l) < TUNNEL - .3 && h < 11.4 * Math.sqrt(1 - (l / 6.4) ** 2) - .5) return false; return r < FOOT + 4 && h < peak(s, l) + .4; }
  return false;
}
// What covers the ground: [grass left, stone, bare earth]
const path = (x, z) => { const a = CASTLE.at(BRIDGE[1] + 2, 0), b = MOUNT.at(50, 0), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), u = ((x - a[0]) * dx + (z - a[1]) * dz) / L / L, w = ((x - a[0]) * dz - (z - a[1]) * dx) / L - Math.sin(Math.min(1, Math.max(0, u)) * Math.PI * 2) * 9; return u < -.01 || u > 1.01 ? 99 : Math.abs(w); };
export function cover(x, z) {
  let grass = 1, stone = 0, earth = 0; const w = path(x, z), e = smooth(2.6, 1.2, w); earth = e * .85; grass = 1 - e * .93;
  if (near(CASTLE, x, z, 230)) { const [d, s, l] = lakeAt(x, z), di = Math.hypot(s, l), shore = smooth(3.5, .5, d); grass *= 1 - shore; earth = Math.max(earth, shore); if (di < 64) { grass = 0; stone = 1; earth = 0; } const h = smooth(9, 6, Math.abs(l)) * smooth(108, 111, s) * smooth(127, 121, s); stone = Math.max(stone, h); grass *= 1 - h; }
  if (near(MOUNT, x, z, 80)) { const [s, l] = MOUNT.to(x, z), k = smooth(FOOT + 11, FOOT + 1, Math.hypot(s, l) + Math.sin(x * .7) * Math.sin(z * .6) * 3); grass *= 1 - k; earth = Math.max(earth, k); }
  return [grass, stone, earth];
}
// No trees or loose rocks here
export const clear = (x, z, m = 0) => (near(CASTLE, x, z, 230) && (lakeAt(x, z)[0] < 5 + m || (() => { const [s, l] = CASTLE.to(x, z); return Math.abs(l) < 16 && s > 0 && s < 150; })())) || (near(MOUNT, x, z, 90) && Math.hypot(...MOUNT.to(x, z)) < FOOT + 8 + m) || path(x, z) < 5 + m;
