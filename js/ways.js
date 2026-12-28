// Finding a way around the lake and the mountain, with Recast Navigation. It loads while the game already runs; until then, or where a browser refuses it, shadows run straight ahead as before.
// The map in assets/ways.bin is drawn by tools/castle/nav.mjs.
const H = { x: 3, y: 400, z: 3 }, at = p => ({ x: p.x, y: 0, z: p.z });
export class Ways {
  constructor() { this.query = null; this.ready = this.load().catch(e => console.info('No way finding:', e.message)); }
  async load() {
    const inline = globalThis.__ASSETS?.ways, [R, data] = await Promise.all([import('../vendor/recast.js'), inline ? Uint8Array.from(atob(inline), c => c.charCodeAt(0)) : fetch('./assets/ways.bin').then(r => { if (!r.ok) throw new Error('map ' + r.status); return r.arrayBuffer(); }).then(b => new Uint8Array(b))]);
    await R.init(); this.query = new R.NavMeshQuery(R.importNavMesh(data).navMesh);
  }
  // Turns `to` (a direction, length 1) toward the next corner when something big stands between b and the goal. True while he is on a detour.
  guide(b, goal, to, dt) {
    if (!this.query) return false; b.look = (b.look ?? Math.random() * .4) - dt;
    if (b.look < 0) {
      b.look = .45 + Math.random() * .2; b.way = null; const q = this.query, s = q.findClosestPoint(at(b.pos), { halfExtents: H }), e = q.findClosestPoint(at(goal), { halfExtents: H });
      if (s.success && e.success && s.polyRef && e.polyRef && q.raycast(s.polyRef, s.point, e.point).t < 1) { const w = q.computePath(s.point, e.point, { halfExtents: H }); if (w.success && w.path.length > 2) { const z = w.path[w.path.length - 1]; if (Math.hypot(z.x - e.point.x, z.z - e.point.z) < 3) b.way = w.path.slice(1); } }
    }
    const w = b.way; if (!w) return false; while (w.length > 1 && Math.hypot(w[0].x - b.pos.x, w[0].z - b.pos.z) < 1.6) w.shift(); if (w.length < 2) { b.way = null; return false; }
    const x = w[0].x - b.pos.x, z = w[0].z - b.pos.z, d = Math.hypot(x, z) || 1; to.set(x / d, 0, z / d); return true;
  }
}
