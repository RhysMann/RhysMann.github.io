// Flight model, scoring and courses. No rendering in here.
import { W, height, treeAt, hash3, forestAt, rockAmt, HALF, TREE_CELL } from './world.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

// Everything runs this much faster than real time; clocks and speeds shown to the player are real-time values.
export const PACE = 1.45;
export const COURSES = [
  { id: 'mannlichen', name: 'Männlichen', sub: 'Ridge to Lauterbrunnen', grade: 'First flight', mood: 'afternoon', par: 44, medals: [7000, 20000, 45000] },
  { id: 'valley', name: 'Lauterbrunnen', sub: 'Silberhorn and the valley wall', grade: 'Intermediate', mood: 'golden', par: 92, medals: [18000, 40000, 60000] },
  { id: 'jungfrau', name: 'Jungfrau', sub: 'Summit to Stechelberg', grade: 'Expert', mood: 'noon', par: 68, medals: [35000, 85000, 135000] },
  { id: 'eiger', name: 'Eiger', sub: 'Summit to Grindelwald', grade: 'Pro', mood: 'alpenglow', par: 72, medals: [30000, 85000, 130000] },
];

export function buildCourse(def, gateR = 17) {
  const a = W.courses[def.id], n = a.length / 3, P = []; for (let i = 0; i < n; i++) P.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  for (let k = 0; k < 2; k++) for (let i = 2; i < n - 1; i++) for (let c = 0; c < 3; c++) P[i][c] = (P[i - 1][c] + 2 * P[i][c] + P[i + 1][c]) / 4;
  const pts = []; let s = 0;
  for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, q = [0, 1, 2].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3)); pts.push(q); } }
  // clear terrain, tree tops and roofs, then smooth the lift
  const lift = pts.map(([x, y, z], i) => { let g = -1e9; for (const [u, v] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) g = Math.max(g, height(x + u, z + v)); return i < 14 ? 0 : Math.max(0, g + (forestAt(x, z) > .15 ? 27 : 17) - y); });
  const sm = lift.map((_, i) => { let m = 0; for (let k = -14; k <= 14; k++) m = Math.max(m, (lift[i + k] || 0) * Math.cos(k / 15 * 1.57) ** .7); return m; });
  pts.forEach((p, i) => { p[1] += sm[i]; if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]); p[3] = s; });
  const C = { def, pts, len: s, gates: [] }, step = 265, cnt = Math.round((s - 330) / step);
  for (let i = 0; i <= cnt; i++) { const at = 330 + i * (s - 340) / cnt, j = Math.min(pts.length - 3, idxAt(C, at)), p = pts[j], q = pts[Math.min(pts.length - 1, j + 3)], o = pts[Math.max(0, j - 3)], d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d); C.gates.push({ p: p.slice(0, 3), d: d.map(v => v / l), r: i === cnt ? 34 : gateR, last: i === cnt, s: at }); }
  return C;
}
export function idxAt(C, s) { let a = 0, b = C.pts.length - 1; while (a < b) { const m = a + b + 1 >> 1; C.pts[m][3] <= s ? a = m : b = m - 1; } return a; }
export function pointAt(C, s) { const i = Math.min(idxAt(C, s), C.pts.length - 2), a = C.pts[i], b = C.pts[i + 1], t = clamp((s - a[3]) / ((b[3] - a[3]) || 1), 0, 1.5); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

export class Sim {
  constructor(course) {
    this.C = course; const p = course.pts[0], q = course.pts[8]; this.x = p[0]; this.y = Math.max(p[1], height(p[0], p[2]) + 3) + 2; this.z = p[2]; this.yaw = Math.atan2(q[0] - p[0], -(q[2] - p[2])); this.gam = -.55; this.bank = 0; this.v = 44; this.t = 0;
    this.score = 0; this.heat = 0; this.mult = 1; this.cool = 0; this.boost = .35; this.boosting = 0; this.gate = 0; this.hits = 0; this.chain = 0; this.idx = 0; this.prox = 0; this.d = 99; this.agl = 5; this.state = 'fly'; this.top = 0; this.close = 99; this.maxMult = 1; this.tier = 0; this.tierT = 0; this.ev = []; this.air = 0; this.lead = 0;
  }
  clearance() {
    const { x, y, z } = this, h = height(x, z); this.agl = y - h; const e = 5, nx = height(x + e, z) - height(x - e, z), nz = height(x, z + e) - height(x, z - e), ny = 2 * e / Math.hypot(nx, nz, 2 * e); let d = this.agl * Math.max(.35, ny);
    for (let k = 0; k < 8; k++) { const a = this.yaw + k * .785398, s = Math.sin(a), c = -Math.cos(a); for (const r of [4, 8, 14, 22]) { if (r >= d) break; if (height(x + s * r, z + c * r) > y - r * .35) { d = r; break; } } }
    this.tree = 0; if (this.agl < 32) { const ci = Math.floor(x / TREE_CELL), cj = Math.floor(z / TREE_CELL); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const t = treeAt(ci + i, cj + j); if (!t) continue; const dy = y - t.y, r = Math.hypot(t.x - x, t.z - z), f = dy / t.h; if (f < 1) { const w = t.h * .15 * (1 - Math.max(0, f)); d = Math.min(d, Math.max(.5, r - w)); if (r < w * .62 + .25) this.tree = 1; } else d = Math.min(d, Math.max(.5, Math.hypot(dy - t.h, r))); } }
    if (this.agl < 14) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const q of this.houses?.get((Math.floor(x / 32) + i) + ',' + (Math.floor(z / 32) + j)) || []) { const r = Math.hypot(q[0] - x, q[2] - z), top = q[1] + 8 * q[3]; if (r < 5.2 && y < top) this.tree = 1; else if (y < top + 10) d = Math.min(d, Math.max(1, Math.hypot(Math.max(0, r - 5), Math.max(0, y - top)))); }
    this.d = d;
  }
  step(dt, ix, iy, bst) {
    if (this.state !== 'fly') return; this.t += dt; const v = this.v;
    this.bank += (ix * 1.22 - this.bank) * (1 - Math.exp(-dt * 6.5)); this.yaw += clamp(34 * Math.sin(this.bank) / v, -.85, .85) * dt;
    const tg = iy >= 0 ? lerp(-.44, -1.12, iy) : lerp(-.44, .20, -iy), stall = clamp((44 - v) / 12, 0, 1), goal = lerp(tg, Math.min(tg, -.5), stall); this.gam += (goal - this.gam) * (1 - Math.exp(-dt * 3.1));
    const b = bst && this.boost > 0 ? 1 : 0; if (b) this.boost = Math.max(0, this.boost - .36 * dt); this.boosting += (b - this.boosting) * (1 - Math.exp(-dt * 7));
    this.v += (-9.81 * Math.sin(this.gam) * 1.12 - .00108 * v * v * (1 + .25 * Math.abs(this.bank)) + 17 * this.boosting) * dt; this.v = clamp(this.v, 26, 125); if (this.v > this.top) this.top = this.v;
    const cg = Math.cos(this.gam) * this.v * dt, px = this.x, py = this.y, pz = this.z; this.x += Math.sin(this.yaw) * cg; this.z -= Math.cos(this.yaw) * cg; this.y += Math.sin(this.gam) * this.v * dt;
    this.x = clamp(this.x, -HALF - 6e3, HALF + 6e3); this.z = clamp(this.z, -HALF - 6e3, HALF + 6e3);
    this.clearance(); const safe = this.t < 1.2;
    if (safe && this.agl < 2) this.y = height(this.x, this.z) + 2; else if (this.agl < 1.0 || (this.tree && !safe)) { this.state = 'crash'; this.ev.push(['crash']); return; }
    // proximity -> score, multiplier, boost
    const c = this.t < 2 ? 0 : clamp(1 - (this.d - 3) / 30, 0, 1); this.prox += (c - this.prox) * (1 - Math.exp(-dt * 9)); if (this.t > 2) this.close = Math.min(this.close, this.d);
    if (c > .25) { this.heat = Math.min(11.99, this.heat + (.18 + c * .75) * dt); this.cool = 1.8; } else if ((this.cool -= dt) < 0) this.heat = Math.max(0, this.heat - 1.5 * dt);
    const m = 1 + Math.floor(this.heat); if (m > this.mult) this.ev.push(['mult', m]); this.mult = m; if (m > this.maxMult) this.maxMult = m;
    this.score += 130 * c * c * m * (this.v / 55) * dt; this.boost = Math.min(1, this.boost + c * .17 * dt); this.lead += dt;
    const T = this.t < 2 ? 0 : this.d < 5 ? 3 : this.d < 9 ? 2 : this.d < 15 ? 1 : 0; this.tierT -= dt; if (T > this.tier || (T && T === this.tier && this.tierT < -2.2)) { const pts = [0, 50, 150, 400][T] * m; this.score += pts; this.ev.push(['tier', T, pts]); this.tierT = .8; this.tier = T; } else if (T < this.tier && this.tierT < 0) { this.tier = T; this.tierT = 0; }
    const P = this.C.pts; while (this.idx < P.length - 2) { const n = P[Math.min(P.length - 1, this.idx + 1)], o = P[this.idx]; if ((this.x - n[0]) * (n[0] - o[0]) + (this.z - n[2]) * (n[2] - o[2]) > 0) this.idx++; else break; }
    const g = this.C.gates[this.gate]; if (g) {
      const s0 = (px - g.p[0]) * g.d[0] + (py - g.p[1]) * g.d[1] + (pz - g.p[2]) * g.d[2], s1 = (this.x - g.p[0]) * g.d[0] + (this.y - g.p[1]) * g.d[1] + (this.z - g.p[2]) * g.d[2];
      if (s1 >= 0) { const r = Math.hypot(this.x - g.p[0], this.y - g.p[1], this.z - g.p[2]); if (g.last) { if (r < 260) { const hit = r < g.r + 3; if (hit) { this.hits++; this.chain++; } this.finish(hit); } }
        else if (r < g.r + 3 && s0 < 0.01) { this.hits++; this.chain++; const pts = 250 * m + 100 * Math.min(10, this.chain); this.score += pts; this.boost = Math.min(1, this.boost + .24); this.heat = Math.min(11.99, this.heat + .5); this.ev.push(['gate', this.gate, pts, this.chain]); this.gate++; }
        else { this.ev.push(['miss', this.gate]); this.chain = 0; this.heat *= .5; this.gate++; } } }
  }
  finish(hit) { this.state = 'done'; this.finishBonus = 1500 + (hit ? 1500 : 0); this.timeBonus = Math.round(Math.max(0, this.C.def.par - this.t) * 120); this.score += this.finishBonus + this.timeBonus; this.ev.push(['done']); }
  progress() { return clamp(this.C.pts[this.idx][3] / this.C.len, 0, 1); }
  // simple pursuit pilot, used for the title screen and for balancing
  bot(aggr = 0) {
    const s = this.C.pts[this.idx][3], g = this.C.gates[this.gate], q = pointAt(this.C, Math.min(this.C.len, s + 26 + this.v * .95)); let ty = q[1] - aggr; const dx = q[0] - this.x, dz = q[2] - this.z, dh = Math.hypot(dx, dz); let e = Math.atan2(dx, -dz) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); let want = Math.atan2(ty - this.y, dh);
    let look = 0; for (const t of [.5, 1, 1.6]) { const k = this.v * t; const h = height(this.x + Math.sin(this.yaw) * k, this.z - Math.cos(this.yaw) * k) + (forestAt(this.x + Math.sin(this.yaw) * k, this.z - Math.cos(this.yaw) * k) > .15 ? 24 : 7); look = Math.max(look, Math.atan2(h - this.y, k) + 1.6); } want = Math.max(want, look - 1.6 + .03);
    const iy = want < -.44 ? (want + .44) / -.68 : (want + .44) / -.64; return [clamp(e * 2.6, -1, 1), clamp(iy, -1, 1), this.boost > .55 || (this.boosting > .3 && this.boost > .1)];
  }
}
