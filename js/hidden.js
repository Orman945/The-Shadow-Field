// What walls and rock hide from the eye. Every blind is a flat rectangle that lies wholly inside something solid; every window is an opening that all outside light has to pass.
import * as THREE from 'three';
import { CASTLE, MOUNT, WALLS, HOUSES, KEEPS, GATES, YARD, ROCK, HALL, TUNNEL, FOOT } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const upright = (f, s0, l0, s1, l1, y0, y1) => { const [a, b] = f.at(s0, l0), [c, d] = f.at(s1, l1); return [V(a, y0, b), V(c, y0, d), V(c, y1, d), V(a, y1, b)]; };
const CASTLE_BLINDS = [
  ...WALLS.map(([a, b]) => upright(CASTLE, ...a, ...b, YARD - 5, YARD + 9.7)),
  ...HOUSES.flatMap(([a, b, c, d, h]) => [upright(CASTLE, a + .4, (c + d) / 2, b - .4, (c + d) / 2, YARD - 1, YARD + h - .2), upright(CASTLE, a + .4, c + .4, a + .4, d - .4, YARD - 1, YARD + h - .2)]),
  ...[...KEEPS, ...GATES].flatMap(([a, b, c, d, h]) => [upright(CASTLE, (a + b) / 2, c + .5, (a + b) / 2, d - .5, YARD - 1, YARD + h - .5), upright(CASTLE, a + .5, (c + d) / 2, b - .5, (c + d) / 2, YARD - 1, YARD + h - .5)])];
const WINDOWS = [[25, 6.8, 14], [46, 8.4, 17]].map(([s, l, h]) => [s, upright(MOUNT, s, -l, s, l, ROCK - 2, ROCK + h)]); // the way into the mountain

export class Hidden {
  constructor() { this.off = false; this.blinds = []; this.window = []; this.n = V(); this.c = V(); this.u = V(); this.w = V(); }
  // the planes from the eye through the sides of a rectangle, looking inward; and the rectangle's own, looking away from the eye
  planes(eye, R) { const c = this.c.copy(R[0]).add(R[2]).multiplyScalar(.5), P = []; for (let i = 0; i < 4; i++) { this.u.copy(R[i]).sub(eye); this.w.copy(R[(i + 1) % 4]).sub(eye); const n = V().crossVectors(this.u, this.w).normalize(), p = new THREE.Plane().setFromNormalAndCoplanarPoint(n, eye); if (p.distanceToPoint(c) < 0) p.negate(); P.push(p); } const n = V().crossVectors(this.u.copy(R[1]).sub(R[0]), this.w.copy(R[3]).sub(R[0])).normalize(), p = new THREE.Plane().setFromNormalAndCoplanarPoint(n, R[0]); if (p.distanceToPoint(eye) > 0) p.negate(); P.push(p); return P; }
  look(eye) {
    this.blinds.length = this.window.length = 0; if (this.off) return; const [s, l] = MOUNT.to(eye.x, eye.z), r = Math.hypot(s, l), h = eye.y - ROCK;
    if (h > -1 && ((r < HALL + .4 && h < 26) || (s > 0 && s < 46 && Math.abs(l) < TUNNEL + .8 && h < 12))) { for (const [at, R] of WINDOWS) if (s < at - .5) this.window.push(...this.planes(eye, R)); return; }
    const L = []; if (Math.hypot(eye.x - CASTLE.x, eye.z - CASTLE.z) < 130) for (const R of CASTLE_BLINDS) { const n = this.n.crossVectors(this.u.copy(R[1]).sub(R[0]), this.w.copy(R[3]).sub(R[0])), d = this.c.copy(R[0]).add(R[2]).multiplyScalar(.5).sub(eye), D = d.length(), k = Math.abs(n.dot(d)) / D / (D * D); if (k > .06 && Math.abs(n.dot(d)) / n.length() > .8) L.push([k, R]); }
    if (r > FOOT + 6 && r < 420) for (const [w, t] of [[33, 13], [19, 22]]) { const a = -l / r * w, b = s / r * w; L.push([2 * w * t / (r * r) * 2, upright(MOUNT, -a, -b, a, b, ROCK - 2, ROCK + t)]); }
    L.sort((a, b) => b[0] - a[0]); for (const [, R] of L.slice(0, 10)) this.blinds.push(this.planes(eye, R));
  }
  // the largest and the smallest distance of a box from a plane
  box(b) { const far = (p, k) => { const n = p.normal; return n.x * ((n.x * k > 0) ? b.max.x : b.min.x) + n.y * ((n.y * k > 0) ? b.max.y : b.min.y) + n.z * ((n.z * k > 0) ? b.max.z : b.min.z) + p.constant; }; for (const p of this.window) if (far(p, 1) < 0) return true; for (const B of this.blinds) if (B.every(p => far(p, -1) > 0)) return true; return false; }
  ball(s) { for (const p of this.window) if (p.distanceToPoint(s.center) < -s.radius) return true; for (const B of this.blinds) if (B.every(p => p.distanceToPoint(s.center) > s.radius)) return true; return false; }
}
