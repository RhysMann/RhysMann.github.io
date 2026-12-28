// Flight model, scoring and courses. No rendering in here.
import { W, height, treeAt, hash3, forestAt, rockAmt, HALF, TREE_CELL } from './world.js?v=56';
import { lean } from './canyon.js?v=56';
import { here } from './places.js?v=56';
import { reach } from './props.js?v=56';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

// Everything runs this much faster than real time; clocks and speeds shown to the player are real-time values.
export const PACE = 1.9;
export const COURSES = here ? [here] : [
  { id: 'mannlichen', name: 'Männlichen', sub: 'Ridge to Lauterbrunnen', grade: 'First flight', mood: 'afternoon', par: 116, medals: [90000, 230000, 420000], gorge: { start: 740, half: 9.6, wall: 85, sway: 9, wave: 1000 }, mix: ['stones', 'rock', 'road', 'river', 'forest', 'stones', 'ice', 'forest', 'road'], rival: 160 },
  { id: 'valley', name: 'Lauterbrunnen', sub: 'Silberhorn and the valley wall', grade: 'Intermediate', mood: 'golden', par: 126, medals: [100000, 260000, 460000], gorge: { start: 760, half: 9.4, wall: 95, sway: 11, wave: 950 }, mix: ['rock', 'stones', 'forest', 'river', 'road', 'forest', 'rock', 'road'], rival: 166 },
  { id: 'jungfrau', name: 'Jungfrau', sub: 'Summit to Stechelberg', grade: 'Expert', mood: 'noon', par: 142, medals: [120000, 310000, 560000], gorge: { start: 740, half: 9.1, wall: 105, sway: 13, wave: 900 }, mix: ['ice', 'stones', 'rock', 'stones', 'river', 'forest', 'road', 'forest'], rival: 171,
    // what the way down is made of, from which metre: canyons are moments between open country
    plan: [[742, 'stones'], [2159, 'ice'], [3012, 'stones'], [5061, 'road'], [5807, 'stones'], [7844, 'river'], [8984, 'stones'], [9500, 'forest'], [10300, 'stones'], [11062, 'road'], [11512, 'forest'], [12600, 'stones'], [14018, 'rock'], [14816, 'stones'], [15500, 'forest'], [16452, 'stones'], [17077, 'road'], [17699, 'forest'], [18333, 'rock'], [19103, 'stones'], [19734, 'forest'], [20447, 'stones']], starts: [5120, 9540, 12640, 17120] },
  { id: 'eiger', name: 'Eiger', sub: 'Summit to Grindelwald', grade: 'Pro', mood: 'alpenglow', par: 134, medals: [120000, 300000, 540000], gorge: { start: 700, half: 8.4, wall: 115, sway: 14, wave: 850 }, mix: ['rock', 'stones', 'ice', 'stones', 'river', 'forest', 'road', 'forest'], rival: 176 },
];

export function buildCourse(def, gateR = 26) {
  const pts = W.lines[def.id].map(p => p.slice()); let s = 0;
  s = pts[pts.length - 1][3];
  // held corners: long steady arcs where the pilot does the turning (6th value, signed: + is right)
  const curv = pts.map((p, i) => { const a = pts[Math.max(0, i - 9)], b = pts[Math.min(pts.length - 1, i + 9)], h = Math.atan2(b[0] - p[0], p[2] - b[2]) - Math.atan2(p[0] - a[0], a[2] - p[2]); return Math.atan2(Math.sin(h), Math.cos(h)) / Math.max(20, (b[3] - a[3]) / 2); });
  for (let i = 0; i < pts.length;) { let j = i; const sg = Math.sign(curv[i]); while (j < pts.length && Math.sign(curv[j]) === sg && Math.abs(curv[j]) > .0024) j++; const long = pts[Math.min(j, pts.length - 1)][3] - pts[i][3] > 420; for (let k = i; k < Math.max(j, i + 1) && k < pts.length; k++) pts[k][5] = long && j > i ? sg * clamp(Math.min(k - i, j - k) / 8, 0, 1) : 0; i = Math.max(j, i + 1); }
  const g0 = def.plan ? 690 : 480, C = { def, pts, len: s, gates: [], i0: def.plan ? 38 : 11 }, step = 700, cnt = Math.round((s - g0) / step), runs = W.runs?.[def.id] || [], put = [];
  // a slalom has its ring at the outside of every turn; elsewhere they are spread evenly between
  { const A = runs.map(r => r.apex.map(i => pts[i][3])), ends = [g0, ...A.flatMap(a => [a[0], a[a.length - 1]]), s - 10]; for (let e = 0; e < ends.length; e += 2) { const m = Math.max(1, Math.round((ends[e + 1] - ends[e]) / step)); for (let i = e ? 1 : 0; i < m; i++) put.push([ends[e] + (ends[e + 1] - ends[e]) * i / m, 0]); if (e / 2 < A.length) for (const a of A[e / 2]) put.push([a, 1]); } put.push([s - 10, 0]); }
  // the way through: a line that swings from gap to gap
  C.blocks = W.things[def.id].blocks || []; const cnt2 = put.length - 1; for (let i = 0; i <= cnt2; i++) { let at = put[i][0];
    // nudge each ring to the straightest, least steep spot nearby
    if (i < cnt2 && !put[i][1]) { let best = 1e9, a0 = at; for (let o = -120; o <= 120; o += 20) { const k = clamp(idxAt(C, a0 + o), 10, pts.length - 11), A = pts[k - 8], M = pts[k], B = pts[k + 8], h = Math.atan2(B[0] - M[0], M[2] - B[2]) - Math.atan2(M[0] - A[0], A[2] - M[2]), c = Math.max(0, (A[1] - B[1]) / Math.hypot(B[0] - A[0], B[2] - A[2]) - .5) * 2 + Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) * 3 + Math.abs(o) / 600; if (c < best) { best = c; at = a0 + o; } } }
    let b = null; if (i < cnt2) for (const k of C.blocks) if (!k.ring && Math.abs(k.s - at) < 330 && (!b || Math.abs(k.s - at) < Math.abs(b.s - at))) b = k; if (b) { b.ring = 1; at = b.s; } // rings hang in the gaps
    const j = Math.min(pts.length - 3, idxAt(C, at)), p = pts[j], q = pts[Math.min(pts.length - 1, j + 3)], o = pts[Math.max(0, j - 3)], d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d); const lh = Math.hypot(d[0], d[2]) || 1, go = b ? b.g : 0; C.gates.push({ p: [p[0] - d[2] / lh * go, p[1], p[2] + d[0] / lh * go], d: d.map(v => v / l), r: i === cnt2 ? 34 : b ? 7.5 : lerp(gateR, Math.min(gateR, def.gorge.half + 3.5), clamp(p[4] * 1.5, 0, 1)), last: i === cnt2, s: at }); }
  for (const k of C.blocks) delete k.ring; C.gates.sort((a, b) => a.s - b.s); return C;
}
export function laneAt(C, s) {
  const B = C.blocks, ez = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t)); let i = 0, j = B.length; while (i < j) { const m = i + j >> 1; B[m].s < s ? i = m + 1 : j = m; } const b = B[i], a = B[i - 1];
  if (!a || !b || b.s - a.s > 560) return (a ? a.g * (1 - ez((s - a.s - 60) / 150)) : 0) + (b ? b.g * ez((s - b.s + 330) / 200) : 0); // room to spare: back to the middle in between
  const s0 = a.s + 80, s1 = lerp(s0, b.s, .66); return lerp(a.g, b.g, ez((s - s0) / (s1 - s0)));
}
export function idxAt(C, s) { let a = 0, b = C.pts.length - 1; while (a < b) { const m = a + b + 1 >> 1; C.pts[m][3] <= s ? a = m : b = m - 1; } return a; }
export function pointAt(C, s) { const i = Math.min(idxAt(C, s), C.pts.length - 2), a = C.pts[i], b = C.pts[i + 1], t = clamp((s - a[3]) / ((b[3] - a[3]) || 1), 0, 1.5); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

// the scanned cliffs are measured: how far the rock stands back from the floor edge, per metre of course and 4 m of height
const roomAt = (r, s, h, sd) => { const i = clamp(Math.round(s - r.s0), 0, r.n - 1), k = clamp(h / 4 - .5, 0, 28.99), j = Math.floor(k), a = r.d[(i * 2 + sd) * 30 + j], b = r.d[(i * 2 + sd) * 30 + j + 1]; return Math.min(16, lerp(a, b, k - j)); };
export const RINGS = 3, BURN = 2 * PACE; // rings to a boost; its length, two seconds on the clock
export class Sim {
  constructor(course) {
    this.C = course; const p = course.pts[course.i0], q = course.pts[course.i0 + 6]; this.x = p[0]; this.y = p[1]; this.z = p[2]; this.yaw = Math.atan2(q[0] - p[0], -(q[2] - p[2])); this.gam = course.def.plan ? Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2])) : -.8; this.bank = 0; this.v = 156; this.t = 0;
    this.score = 0; this.heat = 0; this.mult = 1; this.cool = 0; this.charge = RINGS; this.boosting = 0; this.burn = 0; this.gate = 0; this.hits = 0; this.chain = 0; this.idx = course.i0; this.prox = 0; this.d = 99; this.agl = 5; this.state = 'fly'; this.top = 0; this.close = 99; this.maxMult = 1; this.tier = 0; this.tierT = 0; this.ev = []; this.air = 0; this.lead = 0; this.auto = true; this.lost = 0; this.stray = false;
  }
  clearance() {
    const { x, y, z } = this, h = height(x, z); this.agl = y - h; const e = 5, nx = height(x + e, z) - height(x - e, z), nz = height(x, z + e) - height(x, z - e), ny = 2 * e / Math.hypot(nx, nz, 2 * e); let d = this.agl * Math.max(.35, ny);
    for (let k = 0; k < 8; k++) { const a = this.yaw + k * .785398, s = Math.sin(a), c = -Math.cos(a); for (const r of [4, 8, 14, 22]) { if (r >= d) break; if (height(x + s * r, z + c * r) > y - r * .35) { d = r; break; } } }
    this.tree = 0; if (this.agl < 32) { const ci = Math.floor(x / TREE_CELL), cj = Math.floor(z / TREE_CELL); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const t = treeAt(ci + i, cj + j); if (!t) continue; const dy = y - t.y, r = Math.hypot(t.x - x, t.z - z), f = dy / t.h; if (f < 1) { const w = W.firs ? f < .36 ? .3 : t.h * .15 * Math.min(1, (1 - f) / .5) : t.h * .15 * (1 - Math.max(0, f)); d = Math.min(d, Math.max(.5, r - w)); if (r < w * .26 + .1) this.tree = 1; } else d = Math.min(d, Math.max(.5, Math.hypot(dy - t.h, r))); } }
    if (this.agl < 14) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const q of this.houses?.get((Math.floor(x / 32) + i) + ',' + (Math.floor(z / 32) + j)) || []) { const r = Math.hypot(q[0] - x, q[2] - z), top = q[1] + 8 * q[3]; if (r < 5.2 && y < top) this.tree = 1; else if (y < top + 10) d = Math.min(d, Math.max(1, Math.hypot(Math.max(0, r - 5), Math.max(0, y - top)))); }
    // the cliffs themselves, stone viaducts and standing rocks
    const G = W.gorge[this.C.def.id], P = this.C.pts, i = Math.min(this.idx, G.n - 2), p = P[i], q = P[i + 1], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, f = clamp(((x - p[0]) * (q[0] - p[0]) + (z - p[2]) * (q[2] - p[2])) / l / l, 0, 1), off = ((x - p[0]) * -(q[2] - p[2]) + (z - p[2]) * (q[0] - p[0])) / l, w = lerp(p[4], q[4], f), F = lerp(G.F[i], G.F[i + 1], f), s = lerp(p[3], q[3], f), hf = y - F; this.off = off; this.along = s;
    this.wall = [0, 10]; if (w > .12) for (const sd of [0, 1]) { const top = lerp(G.top[i * 2 + sd], G.top[i * 2 + 2 + sd], f); if (y > top + 3) continue; const a = lerp(G.a[i * 2 + sd], G.a[i * 2 + 2 + sd], f) + (G.room && s > G.room.a && s < G.room.b ? roomAt(G.room, s, hf, sd) : lean(s, hf, sd)) + .3 + 13 * (1 - clamp((w - .4) / .45, 0, 1) ** 2 * (3 - 2 * clamp((w - .4) / .45, 0, 1))) - (sd ? off : -off); d = Math.min(d, Math.max(0, a), Math.max(0, hf)); if (a < 0) this.tree = 1; if (a < 10 && a < this.wall[1]) this.wall = [sd ? -1 : 1, a]; } if (w > .5 && hf < 1) this.tree = 1;
    const T = W.things[this.C.def.id]; for (const a of T.arches) { const e = Math.abs(s - a.s); if (e > 14) continue; const T2 = a.span * 2 + 5, o = Math.abs(off - Math.round(off / T2) * T2), k = Math.max(0, Math.min(1, o / a.span)), crown = a.top - 2 - a.span * (1 - Math.sqrt(1 - k * k)); const gap = y > a.top + 9 ? 99 : Math.min(a.span - o, Math.max(0, crown - y) + (o < a.span ? 1 : 0)); if (e < 3.6 && y < a.top + 7 && (o > a.span + 2.6 || y > crown + 2.5) && Math.abs(off) < 115) this.tree = 1; d = Math.min(d, Math.hypot(Math.max(0, e - 3.6), Math.max(0, gap))); }
    for (const r of T.rocks) { if (Math.abs(r.x - x) > 60 || Math.abs(r.z - z) > 60) continue; const dy = y - r.y; if (dy > r.h + 12) continue; const k = reach(r, dy, x, z) * (r.big ? .72 : .85), e = Math.hypot(x - r.x, z - r.z) - k; if (dy < r.h && e < 0) this.tree = 1; d = Math.min(d, Math.hypot(Math.max(0, e), Math.max(0, dy - r.h))); }
    this.d = d;
  }
  // Inside canyons, neutral controls follow the slope and most of the bend; any input takes over.
  assist() {
    const P = this.C.pts, i = Math.min(this.idx, P.length - 14), w = clamp(P[i][4] * 1.6, 0, 1); this.base = -.44; this.turn = this.align = this.arc = this.track = 0; this.cs = P[i][5]; if (P[i][3] < 600) { this.auto && (this.align = 0); const c = P[i + 6], l = Math.hypot(c[0] - P[i][0], c[2] - P[i][2]) || 1; let e = Math.atan2(c[0] - P[i][0], P[i][2] - c[2]) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.align = clamp(e * 1.2, -.3, .3); return; } let wa = 0; for (let k = i; k < Math.min(P.length, i + 26); k += 3) wa = Math.max(wa, P[k][4]); wa = Math.max(this.auto ? .8 : 0, clamp(wa * 2, 0, 1));
    if (wa > 0 && Math.hypot(this.x - P[i][0], this.z - P[i][2]) < 34) { const c = P[Math.min(i + 6, P.length - 1)], d = P[i]; let e = Math.atan2(c[0] - d[0], d[2] - c[2]) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); { const l = Math.hypot(c[0] - d[0], c[2] - d[2]) || 1, off = ((this.x - d[0]) * -(c[2] - d[2]) + (this.z - d[2]) * (c[0] - d[0])) / l; this.track = clamp(e * 2.2 - off * .055, -.7, .7); } const o2 = ((this.x - d[0]) * -(c[2] - d[2]) + (this.z - d[2]) * (c[0] - d[0])) / (Math.hypot(c[0] - d[0], c[2] - d[2]) || 1); this.align = wa * clamp(e * 1.5 - (o2 - clamp(o2, -13, 13)) * .03, -.4, .4) * (1 - .9 * Math.abs(P[i][5])); } const w2 = P[i][10] ? Math.max(w, this.C.blocks.length ? .95 : .36) : w; if (w2 <= 0) return; // open country helps you round its bends as well
    const a = P[i], m = P[i + 5], b = P[i + 10], h = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, f = clamp(((this.x - a[0]) * (b[0] - a[0]) + (this.z - a[2]) * (b[2] - a[2])) / h / h, 0, 1), e = lerp(a[1], b[1], f) - this.y;
    this.base = lerp(-.44, clamp(Math.atan2(b[1] - a[1], h) + clamp(e * .02, -.18, .18), -1, .1), w);
    let k = Math.atan2(b[0] - m[0], m[2] - b[2]) - Math.atan2(m[0] - a[0], a[2] - m[2]); k = Math.atan2(Math.sin(k), Math.cos(k)); this.arc = k / Math.max(1, (b[3] - a[3]) / 2); this.turn = w2 * (this.C.blocks.length ? .88 - .5 * Math.abs(P[i][5]) : .68 - .3 * Math.abs(P[i][5])) * this.arc;
  }
  // Automatic height: hold the course's flight line; away from it, follow the ground instead.
  autoPitch() {
    const P = this.C.pts, i = this.idx, a = P[i], q = pointAt(this.C, Math.min(this.C.len, a[3] + 12 + this.v * .38)); let cany = false; for (let k = i; k < Math.min(P.length, i + 28); k += 3) if (P[k][4] > .25) { cany = true; break; }
    const n = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(n[0] - a[0], n[2] - a[2]) || 1, off = Math.abs((this.x - a[0]) * (n[2] - a[2]) - (this.z - a[2]) * (n[0] - a[0])) / l, far = clamp((off - 45) / 45, 0, 1), f = clamp(((this.x - a[0]) * (n[0] - a[0]) + (this.z - a[2]) * (n[2] - a[2])) / l / l, 0, 1);
    const dh = Math.max(20, q[3] = Math.hypot(q[0] - lerp(a[0], n[0], f), q[2] - lerp(a[2], n[2], f))); let g = Math.atan2(q[1] - this.y, dh);
    if (far > 0) { let need = -9; for (const t of [.12, .3, .55, .85]) { const k = 8 + this.v * t, x = this.x + Math.sin(this.yaw) * k, z = this.z - Math.cos(this.yaw) * k; need = Math.max(need, Math.atan2(height(x, z) + (forestAt(x, z) > .12 ? 32 : 11) - this.y, k)); } g = cany ? lerp(g, Math.max(need, -1), far) : Math.max(lerp(g, need, far), need); }
    return clamp(g, -1.2, .6);
  }
  // one press, one boost. Three rings charge the next; nothing else does
  // over the line: brake hard, turn gently towards the lower side and circle down onto the meadow. Never upwards
  land(h) {
    const side = this.circle ||= (() => { const f = a => height(this.x + Math.sin(this.yaw + a) * 70, this.z - Math.cos(this.yaw + a) * 70); return f(.9) < f(-.9) ? 1 : -1; })();
    const g = height(this.x, this.z), down = this.y - g < 1.7; this.landed ||= down; this.v += ((this.landed ? 0 : 10) - this.v) * (1 - Math.exp(-h * (this.landed ? 3 : 2.6)));
    const turn = this.landed ? 0 : side * .42 * clamp(1.4 - this.v / 60, 0, 1); this.bank += (turn * .8 - this.bank) * (1 - Math.exp(-h * 2.5)); this.yaw += turn * h; this.gam += ((this.landed ? 0 : -.2) - this.gam) * (1 - Math.exp(-h * 5));
    this.x += Math.sin(this.yaw) * this.v * h; this.z -= Math.cos(this.yaw) * this.v * h; const G = height(this.x, this.z) + 1.5; this.y = Math.max(G, this.landed ? G : this.y - Math.max(1.6, -Math.sin(this.gam) * this.v) * h);
  }
  hurry() { return 1 + .5 * clamp(this.C.pts[this.idx][3] / this.C.len, 0, 1); } // the further you get, the faster it goes: about a fifth more by the end
  fire() { if (this.state !== 'fly' || this.charge < RINGS || this.burn > 0) return false; this.charge = 0; this.burn = BURN; this.v += 14; return true; }
  step(dt, ix, iy, bst) {
    if (this.state !== 'fly') return; this.t += dt; const v = this.v; this.assist(); const B = this.base, q = Math.max(1, v / 129); /* faster means quicker help, so a bend asks the same of you at any speed */ this.align *= q; this.track *= q;
    this.bank += (ix * 1.22 - this.bank) * (1 - Math.exp(-dt * 5.2 * q)); const hold = clamp(ix * Math.sign(this.cs) / .3, 0, 1) * Math.abs(this.cs); /* held corners: keep pressing the right way and the wing carves the arc */
    this.yaw += (clamp(Math.max(34, v * v * .0068) * Math.sin(this.bank) / v, -1.2, 1.2) * (1 - .92 * hold) + lerp(this.turn, this.arc, hold) * v * Math.cos(this.gam) + lerp(this.align * (1 - Math.min(1, Math.abs(ix) * .8)), this.track, hold)) * dt; // same turning circle at any speed
    const tg = iy >= 0 ? lerp(B, -1.12, iy) : lerp(B, .20, -iy), stall = clamp((44 - v) / 12, 0, 1), goal = this.auto ? this.autoPitch() : lerp(tg, Math.min(tg, -.5), stall); this.gam += (goal - this.gam) * (1 - Math.exp(-dt * (this.auto ? 9 : 3.1)));
    if (bst) this.fire(); const b = this.burn > 0 ? 1 : 0; this.burn = Math.max(0, this.burn - dt); this.boosting += (b - this.boosting) * (1 - Math.exp(-dt * 7));
    // steady push while descending: normal flight sits where a boost used to take you, and a boost goes well past it
    this.v += (-9.81 * Math.sin(this.gam) * 1.12 - .00108 * v * v * (1 + .25 * Math.abs(this.bank)) + (this.auto ? Math.max(17 * clamp(-this.gam / .4, 0, 1), 24.8 * this.hurry() + 9.81 * 1.12 * Math.sin(this.gam)) : 10.5 * clamp(-this.gam / .4, 0, 1)) + 44 * this.boosting) * dt; this.v = clamp(this.v, 26, 240); if (this.v > this.top) this.top = this.v;
    const cg = Math.cos(this.gam) * this.v * dt, px = this.x, py = this.y, pz = this.z; this.x += Math.sin(this.yaw) * cg; this.z -= Math.cos(this.yaw) * cg; this.y += Math.sin(this.gam) * this.v * dt;
    this.x = clamp(this.x, -HALF - 6e3, HALF + 6e3); this.z = clamp(this.z, -HALF - 6e3, HALF + 6e3);
    // air squeezed against a cliff pushes back: a drift towards it is slowed, holding on into it is still the end
    if (this.wall?.[0]) { const [sd, a] = this.wall, k = (1 - clamp(a / 10, 0, 1)) * (ix * sd < -.75 ? .4 : 1.25), n = this.C.pts[Math.min(this.idx + 1, this.C.pts.length - 1)], m = this.C.pts[Math.max(0, this.idx - 1)], l = Math.hypot(n[0] - m[0], n[2] - m[2]) || 1, u = sd * k * 11 * dt; this.x -= (n[2] - m[2]) / l * u; this.z += (n[0] - m[0]) / l * u; this.yaw += sd * k * .5 * dt; }
    // the wind parts round a big rock: a light drift towards the open side, unless you hold against it
    { const B = this.C.blocks, s = this.along || 0; let j = this.bi || 0; while (j > 0 && B[j - 1].s > s) j--; while (j < B.length && B[j].s < s) j++; this.bi = j; const b = B[j]; if (b && b.s - s < 330) { const e = b.g - this.off, sd = Math.sign(e), k = clamp((Math.abs(e) - 1.5) / 5, 0, 1) * (ix * sd < -.8 ? .3 : 1) * 6.5 * dt * sd, n = this.C.pts[Math.min(this.idx + 1, this.C.pts.length - 1)], m = this.C.pts[Math.max(0, this.idx - 1)], l = Math.hypot(n[0] - m[0], n[2] - m[2]) || 1; this.x -= (n[2] - m[2]) / l * k; this.z += (n[0] - m[0]) / l * k; } }
    // height is not yours to control, so the ground is not yours to hit: slopes are skimmed. Cliffs, walls, trees and rocks still count
    if (this.auto && this.C.pts[this.idx][4] < .5) { const h = height(this.x, this.z), e = 6, st = Math.hypot(height(this.x + e, this.z) - height(this.x - e, this.z), height(this.x, this.z + e) - height(this.x, this.z - e)) / (2 * e); if (this.y < h + 5 && this.y > h - 6 && st < 4) { this.y += Math.min(h + 5 - this.y, 90 * dt); if (this.y < h + 1.6) this.y = h + 1.6; this.gam = Math.max(this.gam, 0); } }
    this.clearance(); const safe = this.t < 1.2;
    if (safe && this.agl < 2) this.y = height(this.x, this.z) + 2;
    else if (this.agl < 1.0 || (this.tree && !safe)) { this.state = 'crash'; this.ev.push(['crash']); return; }
    const o = this.C.pts[this.idx], away = Math.hypot(this.x - o[0], this.z - o[2]);
    if (away > 105) { if (!this.lost) this.ev.push(['stray']); this.lost += dt; if (this.lost > 3.5 || away > 300) { this.state = 'crash'; this.stray = true; this.ev.push(['crash']); return; } } else this.lost = 0;
    // proximity -> score, multiplier, boost
    const c = this.t < 2 ? 0 : clamp(1 - (this.d - 3) / 30, 0, 1); this.prox += (c - this.prox) * (1 - Math.exp(-dt * 9)); if (this.t > 2) this.close = Math.min(this.close, this.d);
    if (c > .25) { this.heat = Math.min(11.99, this.heat + (.18 + c * .75) * dt); this.cool = 1.8; } else if ((this.cool -= dt) < 0) this.heat = Math.max(0, this.heat - 1.5 * dt);
    const m = 1 + Math.floor(this.heat); if (m > this.mult) this.ev.push(['mult', m]); this.mult = m; if (m > this.maxMult) this.maxMult = m;
    this.score += 130 * c * c * m * (this.v / 55) * dt; this.lead += dt;
    const T = this.t < 2 ? 0 : this.d < 5 ? 3 : this.d < 9 ? 2 : this.d < 15 ? 1 : 0; this.tierT -= dt; if (T > this.tier || (T && T === this.tier && this.tierT < -2.2)) { const pts = [0, 50, 150, 400][T] * m; this.score += pts; this.ev.push(['tier', T, pts]); this.tierT = .8; this.tier = T; } else if (T < this.tier && this.tierT < 0) { this.tier = T; this.tierT = 0; }
    const P = this.C.pts; while (this.idx < P.length - 2) { const n = P[Math.min(P.length - 1, this.idx + 1)], o = P[this.idx]; if ((this.x - n[0]) * (n[0] - o[0]) + (this.z - n[2]) * (n[2] - o[2]) > 0) this.idx++; else break; }
    const g = this.C.gates[this.gate]; if (g) {
      const s0 = (px - g.p[0]) * g.d[0] + (py - g.p[1]) * g.d[1] + (pz - g.p[2]) * g.d[2], s1 = (this.x - g.p[0]) * g.d[0] + (this.y - g.p[1]) * g.d[1] + (this.z - g.p[2]) * g.d[2];
      if (s1 >= 0) { const r = Math.hypot(this.x - g.p[0], this.y - g.p[1], this.z - g.p[2]); if (g.last) { if (r < 260) { const hit = r < g.r + 3; if (hit) { this.hits++; this.chain++; } this.finish(hit); } }
        else if (r < g.r + 5 && s0 < 0.01) { this.hits++; this.chain++; const pts = 500 * m + 100 * Math.min(10, this.chain); this.score += pts; if (this.burn <= 0 && this.charge < RINGS && ++this.charge === RINGS) this.ev.push(['ready']); this.heat = Math.min(11.99, this.heat + .5); this.ev.push(['gate', this.gate, pts, this.chain]); this.gate++; }
        else { this.ev.push(['miss', this.gate]); this.chain = 0; this.heat *= .5; this.gate++; } } }
  }
  finish(hit) { this.state = 'done'; this.finishBonus = 1500 + (hit ? 1500 : 0); this.timeBonus = Math.round(Math.max(0, this.C.def.par - this.t) * 120); this.score += this.finishBonus + this.timeBonus; this.ev.push(['done']); }
  progress() { return clamp(this.C.pts[this.idx][3] / this.C.len, 0, 1); }
  // simple pursuit pilot, used for the title screen and for balancing
  // holds the lane through the gaps: aim across at it, follow the course's own bend, and lean by as much as that takes
  weaver() {
    const P = this.C.pts, i = Math.min(this.idx, P.length - 14), v = this.v, s = P[i][3], dir = k => { const a = P[clamp(k - 2, 0, P.length - 5)], b = P[clamp(k + 2, 4, P.length - 1)]; return Math.atan2(b[0] - a[0], a[2] - b[2]); }, w = a => Math.atan2(Math.sin(a), Math.cos(a)), lead = idxAt(this.C, s + v * .2), k = w(dir(lead + 3) - dir(lead - 3)) / Math.max(8, P[Math.min(P.length - 1, lead + 3)][3] - P[Math.max(0, lead - 3)][3]);
    const across = Math.atan((laneAt(this.C, s + v * .3) - this.off) / (v * .42)), e = w(dir(lead) + across - this.yaw), rate = e * 3.4 + (k - this.turn) * v * Math.cos(this.gam) - this.align * .6; return clamp(Math.asin(clamp(rate * v / Math.max(34, v * v * .0068), -.94, .94)) / 1.22, -1, 1);
  }
  bot(aggr = 0) {
    const s = this.C.pts[this.idx][3], g = this.C.gates[this.gate], q = pointAt(this.C, Math.min(this.C.len, s + 14 + this.v * (this.C.pts[this.idx][4] > .25 ? .42 : .95))); let ty = q[1] - aggr * (this.C.pts[this.idx][4] > .1 ? .3 : 1); const dx = q[0] - this.x, dz = q[2] - this.z, dh = Math.hypot(dx, dz); let e = Math.atan2(dx, -dz) - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); let want = Math.atan2(ty - this.y, dh);
    const cw = this.C.pts[Math.min(this.idx + 8, this.C.pts.length - 1)][4] > .25; let look = 0; if (!cw) for (const t of [.5, 1, 1.6]) { const k = this.v * t; const h = height(this.x + Math.sin(this.yaw) * k, this.z - Math.cos(this.yaw) * k) + (forestAt(this.x + Math.sin(this.yaw) * k, this.z - Math.cos(this.yaw) * k) > .15 ? 32 : 7); look = Math.max(look, Math.atan2(h - this.y, k) + 1.6); } want = Math.max(want, look - 1.6 + .03);
    this.assist(); const B = this.base, iy = want < B ? (want - B) / (-1.12 - B) : (want - B) / (B - .2); let hand = clamp(e * 2.6, -1, 1); if (this.C.blocks.length && this.off !== undefined) hand = this.weaver(); return [hand, clamp(iy, -1, 1), this.charge >= RINGS];
  }
}
