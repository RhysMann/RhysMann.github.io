// Slot canyons, carved into the real elevation data along each flight line before anything reads it,
// so collision, lighting, shadows, trees and rock materials all follow the new shape.
import { W, N, PX, HALF, height } from './world.js?v=68';
import { TREELINE } from './places.js?v=68';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const n1 = (x, k) => { const i = Math.floor(x), f = x - i, h = j => { const s = Math.sin(j * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)); };

// knots every 24 m (already smoothed and bend-limited by tools/routes.py), splined to 6 m
export function densePath(a) {
  const n = a.length / 3, P = [], pts = []; for (let i = 0; i < n; i++) P.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)]; for (let k = 0; k < 4; k++) { const t = k / 4; pts.push([0, 1, 2].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3))); } }
  return pts;
}
const blur = (a, r) => a.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const v = a[clamp(i + k, 0, a.length - 1)], q = 1 + Math.cos(k / (r + 1) * Math.PI); s += v * q; w += q; } return s / w; });

// section kinds along a course
export const KIND = { open: 0, rock: 1, ice: 2, river: 3, forest: 4, road: 5, stones: 6 };
const WALL = k => k > 0 && k < 4, DROP = [17, 17, 17, 17, 10, 11, 12]; // metres between flight line and ground

// The first stretch is dead straight, so nothing steers for you while you find your feet.
function straighten(p, S, m) {
  let k = 0; while (S[k] < m) k++; const a = p[k], b = p[k + 5], l = Math.hypot(b[0] - a[0], b[2] - a[2]), dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l; let d = 0; const H = p.map((q, i) => i < k ? Math.hypot(p[i + 1][0] - q[0], p[i + 1][2] - q[2]) : 0);
  for (let i = k - 1; i >= 0; i--) { d += Math.max(3, H[i]); p[i] = [a[0] - dx * d, p[i][1], a[2] - dz * d]; }
}
// how far the cliff stands back from the foot of the wall at height h: same formula in GORGE_V
export const lean = (s, h, side) => 2 + 13 * (1 - Math.exp(-Math.max(0, h) / 75)) + 2.2 * sm(27, 31, h + 5 * Math.sin(s * .013 + side)) + 2.8 * sm(57, 62, h + 7 * Math.sin(s * .009 + side * 2)) + .9 * Math.sin(s * .067 + h * .05 + side * 3) + .6 * Math.sin(s * .151 - h * .09);

// Open country: the flight line snakes, and at every turn something stands where the straight way would have gone.
const SNAKE = { 4: [12, 430], 5: [5, 520], 6: [15, 470] }, TOURS = { 4: [15, 580], 5: [6, 700], 6: [18, 620] }; // sideways metres, metres a full swing
// Slalom: five even turns (three where there is less room) linked in one rhythm, on open ground clear of the held corners. Returns where each run lies and swaps in the ground for it.
// the Swiss course's scanned gorges, which must stay where they are
const HDS = [[7940, 9010], [14080, 14830], [18350, 19111]];
function slalom(p, S, kind, arc, L, d, others) {
  const busy = p.map(q => others.some(o => (o[0] - q[0]) ** 2 + (o[2] - q[2]) ** 2 < 125 * 125)); // another course crosses here, perhaps at another height
  const n = S.length, swiss = !d.level, t = swiss ? .4 : (d.level - 1) / 14, lam0 = lerp(1100, 1000, t), amp0 = lerp(46, 56, t), want = Math.max(3, Math.min(6, Math.round(L / 2900))), runs = [], open = swiss ? [] : ['stones', ...d.mix.filter(k => k === 'forest')], idx = s => { let a = 0, b = n - 1; while (a < b) { const m = a + b + 1 >> 1; S[m] <= s ? a = m : b = m - 1; } return a; };
  const bend = p.map((_, i) => { const a = p[Math.max(0, i - 8)], m = p[i], b = p[Math.min(n - 1, i + 8)], h = Math.atan2(b[0] - m[0], m[2] - b[2]) - Math.atan2(m[0] - a[0], a[2] - m[2]); return Math.abs(Math.atan2(Math.sin(h), Math.cos(h))); });
  for (let q = 0; q < want; q++) { let best = 1e9, at = -1, len = 0, nt = 0, lam = 0, amp = 0;
    for (const [c, f] of [[5, 1], [3, 1], [3, .84], [3, .72]]) { nt = c; lam = lam0 * f; amp = amp0 * f ** 1.5; len = lam * nt / 2; const goal = 1100 + (L - 1700 - len) * (q + .35) / want; for (let s = 950; s < L - 520 - len; s += 40) { if (runs.some(r => s < r.s1 + 340 && s + len > r.s0 - 340)) continue; const a = idx(s - 60), b = idx(s + len + 60); let c = Math.abs(s - goal) / 900, hit = 0; for (let i = a; i <= b; i++) { hit += arc[i] + (swiss && (WALL(kind[i]) || HDS.some(h => S[i] > h[0] - 90 && S[i] < h[1] + 90) || busy[i]) ? 1 : 0); c += bend[i] / 1.3; } if (!hit && c < best) { best = c; at = s; } } if (at >= 0) break; }
    if (at < 0) continue; const s0 = at, s1 = at + len, i0 = idx(s0 - 70), i1 = idx(s1 + 70), y = p[idx(at + len / 2)][1]; let k = KIND[open[q % open.length || 0]]; if (k === 4 && p[i0][1] > d.tree - 60) k = 6; if (!swiss) for (let i = i0; i <= i1; i++) kind[i] = k; runs.push({ s0, s1, lam, amp, dir: q & 1 ? -1 : 1, apex: Array.from({ length: nt }, (_, j) => idx(s0 + lam * (.25 + j * .5))) }); }
  return runs.sort((a, b) => a.s0 - b.s0);
}
// Where one stretch runs into the next the bends can add up. Round off every one that is tighter than a held corner, which is the tightest turn there should be
function relax(P, ab, L, swiss) {
  const n = P.length, K = 6, free = P.map((p, j) => p[3] < 660 || p[3] > L - 60 || swiss && HDS.some(h => p[3] > h[0] - 70 && p[3] < h[1] + 70) ? 0 : 1 - sm(.6, .98, ab[j])); let m = new Float32Array(n);
  for (let t = 0; t < 500; t++) { let any = 0; const k = new Float32Array(n); for (let i = K; i < n - K; i++) { const a = P[i - K], p = P[i], b = P[i + K], h = Math.atan2(b[0] - p[0], p[2] - b[2]) - Math.atan2(p[0] - a[0], a[2] - p[2]), c = Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) / ((b[3] - a[3]) / 2); if (c > 1 / lerp(340, 270, Math.min(1, ab[i] * 4)) && free[i] > .02) { k[i] = 1; any = 1; } }
    if (!any) break; m = blur([...k], 8); const X = P.map(p => p[0]), Z = P.map(p => p[2]); for (let i = K; i < n - K; i++) { const w = Math.min(1, m[i] * 1.5) * free[i] * .5; if (w > 0) { P[i][0] += ((X[i - K] + X[i + K]) / 2 - X[i]) * w; P[i][2] += ((Z[i - K] + Z[i + K]) / 2 - Z[i]) * w; } } }
}
function weave(S, kind, w, ab, L, starts, runs, tour) {
  const n = S.length, off = new Float32Array(n), turns = [], calm = new Float32Array(n), hush = new Float32Array(n); let d = 0;
  for (let i = 0; i < n; i++) { d = w[i] > .001 || S[i] < 820 || starts.some(q => S[i] > q - 40 && S[i] < q + 200) ? 0 : d + S[i] - S[Math.max(0, i - 1)]; calm[i] = d; } d = 0; for (let i = n - 1; i >= 0; i--) { d = w[i] > .001 || S[i] > L - 460 || starts.some(q => S[i] > q - 40 && S[i] < q + 200) ? 0 : d + (i < n - 1 ? S[i + 1] - S[i] : 0); calm[i] = sm(30, 170, Math.min(calm[i], d)); }
  let A = 0, ph = 0; for (let i = 1; i < n; i++) { const [a, l] = (tour ? TOURS : SNAKE)[kind[i]] || [0, 470], ds = S[i] - S[i - 1]; A += (a * (1 - .75 * ab[i]) - A) * Math.min(1, ds / 90); ph += ds / l; off[i] = A * calm[i] * Math.sin(ph * 6.2832); const q = (ph * 2) % 1; if (q >= .5 && (ph - ds / l) * 2 % 1 < .5 && calm[i] > .3) turns.push({ i, sd: Math.sin(ph * 6.2832) > 0 ? 1 : -1, a: Math.abs(off[i]) }); }
  for (const r of runs) { for (let i = 0; i < n; i++) { if (S[i] < r.s0 - 140 || S[i] > r.s1 + 140) continue; const e = sm(r.s0 - 140, r.s0, S[i]) * (1 - sm(r.s1, r.s1 + 140, S[i])); off[i] *= 1 - e; hush[i] = Math.max(hush[i], e); if (S[i] > r.s0 && S[i] < r.s1) off[i] += r.dir * r.amp * sm(-r.lam * .1, r.lam * .25, Math.min(S[i] - r.s0, r.s1 - S[i])) * Math.sin((S[i] - r.s0) / r.lam * 6.2832); }
    for (let k = turns.length - 1; k >= 0; k--) if (S[turns[k].i] > r.s0 - 160 && S[turns[k].i] < r.s1 + 160) turns.splice(k, 1); r.apex.forEach((i, j) => turns.push({ i, sd: r.dir * (j & 1 ? -1 : 1), a: r.amp, slalom: true })); }
  turns.sort((a, b) => a.i - b.i); return { off, turns, hush };
}

// the start: a rock tower over the first snowfield. a: metres out in front of the edge, b: to the side
export const RISE = 640;
const CLEAR = 2700; // metres of open mountain before the first canyon: eight or nine seconds to find your wings
// a headwall straight down in front, ragged flanks either side and a ridge falling away behind: a mountain, not a pillar
const tower = (a, b, x, z, Y) => { const B = Math.abs(b), q = b > 0 ? 9 : 0, w = sm(14, 70, B), rug = 34 * n1(x / 62 + 3 * n1(z / 90, 77), 71) * n1(z / 55, 72) + 12 * n1(x / 21 + z / 27, 73), side = Math.max(0, B - 15) * (.72 + .75 * n1(a / 190 + q, 74)) + w * 46 * n1(B / 58 + a / 300, 78), out = w * (44 * n1(b / 66, 75) + 18 * n1(b / 21, 76)); return a > 0 ? Y - 22 - Math.max(0, a - out) * 6.2 - side - rug * w : Y - 2 - Math.max(0, -a - 18) * (.42 + .5 * n1(-a / 150, 79)) - side - rug * sm(20, 90, Math.hypot(a, b)); };

// Downhill all the way. Real valley floors are flat or even climb, so each course gets a new long profile: never less than LEAST, and at least MEAN over
// the whole flight. The land comes along: a slow swell under the course lifts its head and lowers its foot, mountains, valley and far country together
const LEAST = .34, MEAN = .42, ROLL = .17; // about 23 degrees over the whole flight; it rolls over from 13 to 32, so the ground keeps dropping away and the valley opens up below
const roll = (s, L) => sm(420, 700, s) * (1 - sm(L - 700, L - 400, s)) * Math.sin(s / 108 + 1.3 * Math.sin(s / 610));
function fall(path, L) {
  const n = path.length, S = path.map(p => p[3]), ds = S.map((s, i) => i ? s - S[i - 1] : 0), y = path.map(p => p[1]), body = S.map(s => s > 330 && s < L - 260), g = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { while (S[a] < S[i] - 260) a++; while (b < n - 1 && S[b] < S[i] + 260) b++; g[i] = Math.max(0, (y[a] - y[b]) / Math.max(1, S[b] - S[a]) - LEAST); }
  let len = 0, B = 0; for (let i = 1; i < n; i++) if (body[i]) { len += ds[i]; B += g[i] * ds[i]; } const i0 = body.indexOf(true), i1 = body.lastIndexOf(true), was = y[i0] - y[i1], T = Math.max(was, MEAN * len), A = LEAST * len, k = B > 0 ? Math.min(1, Math.max(0, T - A) / B) : 0, add = Math.max(0, T - A - B * k) / len;
  const d = new Float32Array(n); for (let i = 1; i < n; i++) d[i] = d[i - 1] + (body[i] ? y[i - 1] - y[i] - (LEAST + g[i] * k + add) * ds[i] - ROLL * roll(S[i], L) * ds[i] : 0);
  const end = d[n - 1], up = Math.max(-end * .5, Math.min(y[n - 1], 60) - y[n - 1] - end); for (let i = 0; i < n; i++) d[i] += up; return d; // nothing sinks below the sea
}
// the swell itself, on a coarse grid 32 km across
function swell(path, d) {
  const M = 161, E = 16000, C = 2 * E / (M - 1), A = new Float32Array(M * M), P = path.map((p, i) => [p[0], p[2], d[i]]).filter((_, i) => i % 10 === 0);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i * C - E, z = j * C - E; let w = 0, v = 0, m = 1e12; for (const q of P) { const r = (q[0] - x) ** 2 + (q[1] - z) ** 2, k = 1 / (1 + r / 62500) ** 2; w += k; v += k * q[2]; if (r < m) m = r; } A[j * M + i] = v / w * (1 - sm(3000, 9000, Math.sqrt(m))); }
  return (x, z) => { const u = (x + E) / C, v = (z + E) / C; if (!(u > 0 && v > 0 && u < M - 1.01 && v < M - 1.01)) return 0; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * M + i; return (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + M] * (1 - a) + A[o + M + 1] * a) * b; };
}
// def.gorge = { start, half: floor half-width, wall: height, sway, wave: metres }, def.mix = order of section kinds
// spots, in metres down the course, where test flights showed a rock could not fairly be passed
// how much room a mountain gives: all of it on the first ones, a little on the last
export const KIND_TO = d => d.level ? 1 - .6 * (d.level - 1) / 14 : 1;
const DROP_AT = { jungfrau: [3273, 14150, 2209, 12897, 4722, 9079, 10014, 10262, 12684, 14575, 14912, 15170, 18462, 19200, 20804], table: [2612, 4518], zion: [1793, 11271], milford: [11134], chamonix: [5317], tianmen: [1898, 11180, 11429, 11565], paine: [2229, 8678, 8919, 12907, 14079], matterhorn: [2149, 2664, 5110, 13510], dolomites: [7049], angel: [3756, 4424, 4611, 10228, 12895, 13263], trango: [4112, 8381], everest: [10563, 14678], trolltunga: [4609] };
export function carve(defs) {
  const jobs = defs.map(d => {
    const g = d.gorge, src = W.courses[d.id], flat = src.path || src, arcs = src.corners || [], p = densePath(flat), n = p.length; let S;
    const run = () => { S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); }; run(); straighten(p, S, 640); run(); const L = S[n - 1];
    const arc = p.map((_, i) => arcs.some(a => i >= a[0] * 4 - 14 && i <= a[1] * 4 + 14) ? 1 : 0), kind = new Array(n).fill(0), swap = (k, y) => d.level ? (k === 2 && y < d.ice ? 1 : k === 1 && y > d.ice + 600 && n1(y, 3) > .4 ? 2 : k === 4 && y > d.tree - 60 || k === 5 && (!d.road || y > d.snow) ? 6 : k) : k === 2 && y < 2250 ? 1 : k === 1 && y > 2900 && n1(y, 3) > .4 ? 2 : k === 4 && y > 2260 ? 6 : k === 5 && y > 2700 ? 6 : k;
    for (let i = 0, m = 0; i < n;) { if (S[i] < g.start || S[i] > L - 420) { i++; continue; } let k = KIND[d.mix[m % d.mix.length]]; const len = (WALL(k) ? d.level ? 420 : 700 : d.level ? 820 : 560) + 240 * n1(m * 3.7, 11); k = swap(k, p[i][1]); let j = i; while (j < n && S[j] - S[i] < len && S[j] < L - 420) j++; for (; i < j; i++) kind[i] = k; m++; }
    // held corners always have walls to follow
    for (let i = 0, m = 0; i < n; i++) if (arc[i]) { let j = i; while (j < n && arc[j]) j++; const k = p[i][1] > (d.ice || 2600) ? 2 - (m & 1) : m & 1 ? 1 : 3; for (; i < j; i++) if (S[i] > g.start && S[i] < L - 420) kind[i] = k; m++; }
    if (d.level) for (let i = 0; i < n && S[i] < CLEAR; i++) if (WALL(kind[i])) kind[i] = KIND.stones;
    for (let i = 0; i < n;) { let j = i; while (j < n && kind[j] === kind[i]) j++; if (i > 0 && j < n && S[j - 1] - S[i] < 240) for (let k = i; k < j; k++) kind[k] = kind[i - 1]; i = j; }
    const w0 = blur(kind.map(k => WALL(k) ? 1 : 0), 24), plan = d.plan; if (Array.isArray(plan)) for (let i = 0, q = 0; i < n; i++) { while (q < plan.length - 1 && S[i] >= plan[q + 1][0]) q++; if (S[i] >= plan[0][0]) kind[i] = KIND[plan[q][1]]; }
    const runs = plan ? slalom(p, S, kind, arc, L, d, defs.filter(e => e !== d).flatMap(e => { const c = W.courses[e.id]; return densePath(c.path || c).filter((_, i) => i % 6 === 0); })) : []; (W.runs ||= {})[d.id] = runs;
    const w = blur(kind.map(k => WALL(k) ? 1 : 0), 24), ab = blur(arc, 30), fo = blur(kind.map(k => DROP[k]), 12), ease = blur(w0, 40).map((v, i) => v * (1 - ab[i])), mat = [5, 3, 2, 4].map(k => blur(kind.map(q => q === k ? 1 : 0), 5)), { off: wv, turns, hush } = plan ? weave(S, kind, w, ab, L, d.starts, runs, d.level) : { off: null, turns: [] }, path = p.map((q, i) => {
      const a = p[Math.max(0, i - 3)], b = p[Math.min(n - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = ease[i] * (hush ? 1 - hush[i] : 1) * g.sway * Math.sin(S[i] / g.wave * 6.2832) + (wv ? wv[i] : 0); const u = [q[0] - (b[2] - a[2]) / l * o, q[1], q[2] + (b[0] - a[0]) / l * o, S[i], w[i], ab[i], kind[i], fo[i], mat.map(m => m[i])]; u[10] = !!plan; return u;
    });
    if (plan) relax(path, ab, L, !d.level); return { d, path, L, turns };
  });
  { const main = jobs.find(j => j.d.plan) || jobs[0], d = fall(main.path, main.L), f = swell(main.path, d); (W.fall ||= {})[main.d.id] = main.path.map((p, i) => [p[3], d[i]]);
    for (const j of jobs) j.path.forEach((p, i) => { p[1] += j === main ? d[i] : f(p[0], p[2]); });
    for (let j = 0, o = 0; j < N; j++) { const z = (j + .5) * PX - HALF; for (let i = 0; i < N; i++, o++) W.h[o] += f((i + .5) * PX - HALF, z); } const F = W.hf, m = Math.round(Math.sqrt(F.length)), q = 64000 / m; for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < m; i++, o++) F[o] += f((i + .5) * q - 32000, (j + .5) * q - 32000); }
  const H = W.h, cut = new Uint8Array(N * N), D = new Float32Array(N * N), I = new Int32Array(N * N), at = c => (c + .5) * PX - HALF, idx = v => Math.round((v + HALF) / PX - .5);
  // nearest point of a flight line for every texel within R of it
  const near = (path, R, ok, fn) => {
    const k = Math.ceil(R / PX), list = [];
    for (let i = 0; i < path.length; i++) if (ok(path[i])) { const p = path[i], ci = idx(p[0]), cj = idx(p[2]); for (let j = Math.max(1, cj - k); j <= Math.min(N - 2, cj + k); j++) for (let c = Math.max(1, ci - k); c <= Math.min(N - 2, ci + k); c++) { const dx = at(c) - p[0], dz = at(j) - p[2], r = dx * dx + dz * dz, o = j * N + c; if (r < R * R && (D[o] === 0 || r < D[o])) { if (D[o] === 0) list.push(o); D[o] = Math.max(r, 1e-3); I[o] = i; } } }
    for (const o of list) { const i = I[o], p = path[i], q = path[Math.max(0, i - 1)], n = path[Math.min(path.length - 1, i + 1)]; fn(o, i, Math.sqrt(D[o]), (n[0] - q[0]) * (at(o / N | 0) - p[2]) - (n[2] - q[2]) * (at(o % N) - p[0]) > 0 ? 1 : 2); } for (const o of list) D[o] = 0;
  };
  // the elevation map keeps BACK metres behind the cliff mesh that is drawn and collided with
  const BACK = 11, half = (g, L, p, side) => { const s = p[3], tight = lerp(1.26, .98, s / L) + .45 * (1 - sm(900, 3200, s)); return lerp(70, g.half * (g.room || lerp(g.first || 1, 1, sm(4600, 5000, s))) * tight * (1 + .16 * (p[5] || 0)) * (.82 + .45 * n1(s / 70, side)), sm(0, .75, p[4])); }, foot = p => p[1] - p[7] + (p[4] > .1 ? 1.5 * n1(p[3] / 22, 9) * p[4] : 0), back = (L, p, side) => (10 + 6 * n1(p[3] / 45, side + 4)) * lerp(1.05, .9, p[3] / L);
  for (const { d, path, L } of jobs) {
    const g = d.gorge;
    near(path, 150, p => p[4] > .01, (o, i, r, side) => {
      const p = path[i], w = p[4], s = p[3], nat = H[o], a = half(g, L, p, side) + BACK, b = back(L, p, side), F = foot(p) - 2.5 * w, rim = F + g.wall * w * (d.level ? lerp(d.tall || .34, 1, n1(s / 420, 41)) : 1) * (.68 + .55 * n1(s / 110, side + 7) + .18 * n1(s / 26, side + 11));
      const T = Math.max(nat, F, nat + Math.max(0, rim - nat) * (1 - sm(a + b + 14, a + b + 80, r))), h = lerp(F, T, sm(a, a + b, r)); H[o] = lerp(nat, h, sm(0, .35, w)); if (w > .3 && r < a + b + 8) { W.forest[o] = 0; cut[o] = 1; }
    });
    W.lines[d.id] = path;
  }
  const LONE = o => (Math.imul(o ^ o >>> 7, 2654435761) >>> 0) / 4294967296 < .035;
  // every line stays open, also where two courses cross; open sections get level ground to skim, trees either side or a road
  for (const { d, path, L, turns } of [...jobs].sort((a, b) => !!a.d.plan - !!b.d.plan)) /* the big run is cleared last: nothing another line raises is left standing beside it */ { near(path, d.plan ? 270 : 120, () => true, (o, i, r, side) => {
    const p = path[i], a = half(d.gorge, L, p, side) + BACK, b = back(L, p, side), F = foot(p) - 2.5 * p[4], can = sm(.3, .8, p[4]), s = p[3], k = p[6]; if (s < 9) return;
    if (can < 1 && k >= 4) { const t = (1 - sm(k === 5 ? 9 : 16, d.plan ? 135 : k === 4 ? 62 : 44, r)) * (1 - can); H[o] = lerp(H[o], F - (k === 5 ? 1.7 : 0), t); }
    const bowl = d.plan && s > 900 && k >= 4, roll = bowl ? (.75 + .6 * n1(s / 210, side + 61)) * (Math.max(0, r - lerp(26, 130, sm(L - 160, L - 10, s))) * .34 + Math.max(0, r - 120) * .55) : 0, open = F - 60 * sm(6, 40, s) * (1 - sm(90, 360, s)) + (bowl ? roll : Math.max(0, r - (s < 170 ? 34 + s * .1 : lerp(30, 150, sm(L - 160, L - 10, s)))) * (s < 170 ? 1.6 : k === 4 ? .5 : 1.15)), wall = F + 240 * sm(a, a + b * 1.25, r) + (r > a + b * 1.25 ? 200 : 0), lim = lerp(open, wall, can); if (H[o] > lim) H[o] = lim;
    if (d.plan && k >= 4 && p[4] < .2 && p[1] < TREELINE - 90) { // woods, clearings and single firs
      const fresh = 75 * sm(L - 120, L - 10, s) + (d.starts.some(q => s > q - 60 && s < q + 330) ? 12 : 0), gap = fresh + (d.level ? lerp(11, 8, s / L) : 15) + (k === 4 ? 11 + 9 * n1(s / 38, side + 31) : k === 5 ? 19 : 15 + 14 * n1(s / 60, side + 33)), x = at(o % N), z = at(o / N | 0), clump = n1(x / 34 + 7 * n1(z / 41, 71), 72) * .55 + n1(z / 29 + 5 * n1(x / 37, 73), 74) * .45, want = k === 4 ? r < 75 || clump > .34 : clump > (r < 60 ? .53 : .50);
      if (r < gap) { W.forest[o] = 0; if (k !== 5) cut[o] = 1; } else W.forest[o] = want ? 255 : 0; if (k !== 5 && r > 16 + 9 * KIND_TO(d) && r < 40 && fresh < 1 && LONE(o)) W.forest[o] = 255; /* lone pines you pass within an arm's length */
    } else if (k === 4 && p[4] < .2) { const gap = 16 + 8 * n1(s / 38, side + 31) + 4 * (1 - s / L); W.forest[o] = r < gap && !(r > 16 && LONE(o)) ? 0 : 255; } else if (r < (k === 5 ? 26 : 29)) { W.forest[o] = 0; if (k !== 5) cut[o] = 1; } else if (k === 5 && r < 95 && p[1] < TREELINE - 200 && n1(s / 160, side + 41) > .38) W.forest[o] = Math.max(W.forest[o], 210);
  });
    // a knot of firs at every other turn, right where a straight line would take you
    for (const [q, t] of turns.entries()) { const p = path[t.i]; if (p[1] > TREELINE - 120 || p[6] === 5 || !(q % 2) === (p[6] === 4)) { t.rock = p[6] !== 5; continue; } const a = path[t.i - 2], b = path[t.i + 2], l = Math.hypot(b[0] - a[0], b[2] - a[2]), e = -t.sd * (d.level ? 30 : 31), x = p[0] - (b[2] - a[2]) / l * e, z = p[2] + (b[0] - a[0]) / l * e, ci = idx(x), cj = idx(z); for (let j = -1; j < 2; j++) for (let c = -1; c < 2; c++) if (Math.hypot(at(ci + c) - p[0], at(cj + j) - p[2]) > 27) { W.forest[(cj + j) * N + ci + c] = 255; cut[(cj + j) * N + ci + c] = 0; } }
  }
  // the launch: a plateau behind the scanned ledge, then nothing
  W.ledges = {};
  for (const { d, path } of jobs) {
    const p = path[0], q = path[8], l = Math.hypot(q[0] - p[0], q[2] - p[2]), dx = (q[0] - p[0]) / l, dz = (q[2] - p[2]) / l, up = d.plan ? RISE : 0, Y = p[1], k = up ? 125 : 13, far = up ? path.filter((v, i) => v[3] > 330 && i % 5 === 0 && Math.hypot(v[0] - p[0], v[2] - p[2]) < 1460) : [], ci = idx(p[0]), cj = idx(p[2]); W.ledges[d.id] = [p[0] + dx * 5, Y + up, p[2] + dz * 5, Math.atan2(dx, -dz)]; if (!up && jobs.some(j => j.d.plan && j.path.some(v => Math.hypot(v[0] - p[0], v[2] - p[2]) < 330))) continue; /* a launch of its own never stands in the way of the big run */
    for (let j = Math.max(1, cj - k); j <= Math.min(N - 2, cj + k); j++) for (let c = Math.max(1, ci - k); c <= Math.min(N - 2, ci + k); c++) { const x = at(c) - p[0], z = at(j) - p[2], a = x * dx + z * dz, e = x * dz - z * dx, b = Math.abs(e), o = j * N + c; let T = -1e9; if (up && Y + up - Math.max(0, b - 15) * .72 > H[o]) { T = tower(a, e, x, z, Y + up); if (T > H[o]) { let m = 1e9; for (const v of far) m = Math.min(m, (v[0] - at(c)) ** 2 + (v[2] - at(j)) ** 2); T -= Math.max(0, 230 - Math.sqrt(m)) * 6; } } /* the mountain keeps off the course if that comes back past it */ if (a > 0) { if (a < 60 && b < 89) H[o] = Math.min(H[o], Y - 40 - a * 1.6 + Math.max(0, b - 34) * 1.6); if (up) H[o] = Math.max(H[o], T); } else { const r = Math.hypot(a * .8, b), t = 1 - (up ? sm(9, 24, r) : sm(9, 52, r)); if (up) H[o] = Math.max(H[o], T); H[o] = lerp(H[o], Y + up - 1.9 + 2.2 * n1(c * .9 + j * 1.3, 2) + Math.min(9, r * .16), t); } if (Math.hypot(a, b) < 34) { W.forest[o] = 0; cut[o] = 1; } }
  }
  W.cut = cut; W.gorge = {}; W.things = {};
  for (const { d, path, L, turns } of jobs) {
    // everything the cliff mesh and the collision need, one column per 6 m of course
    const n = path.length, G = { n, L, a: new Float32Array(n * 2), F: new Float32Array(n), top: new Float32Array(n * 2), R: new Float32Array(n * 2) }, tex = G.tex = new Float32Array(n * 4 * 4);
    for (let i = 0; i < n; i++) { const p = path[i], q = path[Math.max(0, i - 1)], e = path[Math.min(n - 1, i + 1)], l = Math.hypot(e[0] - q[0], e[2] - q[2]) || 1, rx = -(e[2] - q[2]) / l, rz = (e[0] - q[0]) / l, F = foot(p); G.F[i] = F; G.R[i * 2] = rx; G.R[i * 2 + 1] = rz;
      for (const sd of [0, 1]) { const a = G.a[i * 2 + sd] = half(d.gorge, L, p, sd ? 1 : 2), o = (a + BACK + back(L, p, sd ? 1 : 2) + 5) * (sd ? 1 : -1); G.top[i * 2 + sd] = height(p[0] + rx * o, p[2] + rz * o); }
      tex.set([p[0], F, p[2], p[3]], i * 4); tex.set([rx, rz, p[6], p[4]], (n + i) * 4); tex.set([G.a[i * 2], G.a[i * 2 + 1], 0, 0], (n * 2 + i) * 4); tex.set(p[8], (n * 3 + i) * 4); }
    for (let i = 0; i < n; i++) for (const sd of [0, 1]) { let s = 0, m = 0; for (let k = -3; k <= 3; k++) { const v = G.top[clamp(i + k, 0, n - 1) * 2 + sd]; s += v; m++; } tex[(n * 2 + i) * 4 + 2 + sd] = s / m; } for (let i = 0; i < n; i++) { G.top[i * 2] = tex[(n * 2 + i) * 4 + 2]; G.top[i * 2 + 1] = tex[(n * 2 + i) * 4 + 3]; }
    W.gorge[d.id] = G;
    // things to dodge: standing rocks, stone viaducts, road furniture
    const T = W.things[d.id] = { rocks: [], arches: [], posts: [], lamps: [] }; let last = 0, sd = 1, seed = 0;
    for (let i = 40; i < n - 90; i++) { const p = path[i], k = p[6], s = p[3], rx = G.R[i * 2], rz = G.R[i * 2 + 1], put = (off, r, tall) => { const room = r * .85 + 15 + (11 + 16 * (1 - sm(2200, 5200, s))) * KIND_TO(d) + (d.level ? 0 : 6); if (d.plan && Math.abs(off) < room) off = room * (off < 0 ? -1 : 1); const x = p[0] + rx * off, z = p[2] + rz * off; let y = 1e9; for (let q = 0; q < 6; q++) y = Math.min(y, height(x + Math.cos(q * 1.047) * r * .62, z + Math.sin(q * 1.047) * r * .62)); T.rocks.push({ x, z, y: Math.max(y, height(x, z) - r * .7), r, h: r * tall, m: seed % 7, a: n1(seed * 1.7, 5) * 6.28 }); seed++; };
      if (d.plan) { const t = turns.find(t => t.i === i && t.rock); if (t && p[4] < .05) { const R = 9 + 5 * n1(s, 5), o = -t.sd; put(o * (R * .95 + 17 + (d.level ? 7 : 0) + 3 * n1(s, 3) + 3 * (1 - s / L)), R, 1.2 + .9 * n1(s, 7)); put(-o * (R * .8 + 18 + (d.level ? 7 : 0) + 9 * n1(s, 9)), 6 + 8 * n1(s, 10), .9 + 1.1 * n1(s, 12)); if (k === 6) { put(o * (46 + 30 * n1(s, 13)), 7 + 9 * n1(s, 14), .8 + .8 * n1(s, 15)); for (let q = 0; q < 3; q++) put((q - 1) * 9 + 6 * n1(s, 16 + q), 1.2 + 1.8 * n1(s, 20 + q), .7); } }
        else if (k >= 4 && k !== 5 && p[4] < .05 && s > 900 && i % 13 === 0) put((n1(s, 81) < .5 ? -1 : 1) * (20 + (d.level ? 8 : 0) + 26 * n1(s, 82)), 2.5 + 6 * n1(s, 83) ** 2, .8 + .8 * n1(s, 84)); }
      else if (k === 6 && p[4] < .15 && s > 900) { const gap = lerp(92, 66, s / L); if (s - last > gap) { last = s; sd = -sd; const R = 11 + 9 * n1(s, 5); put(sd * (R * .95 + 9 + 5 * n1(s, 3) + 7 * (1 - s / L)), R, 1.25 + .9 * n1(s, 7)); put(-sd * (30 + 22 * n1(s, 9)), 8 + 11 * n1(s, 10), .8 + 1.1 * n1(s, 12)); put(sd * (56 + 30 * n1(s, 13)), 7 + 10 * n1(s, 14), .8 + .8 * n1(s, 15)); for (let q = 0; q < 3; q++) put((q - 1) * 9 + 6 * n1(s, 16 + q), 1.2 + 1.8 * n1(s, 20 + q), .7); } }
      if ((!d.level || d.road) && (k === 5 || k === 3) && p[4] < .2 === (k === 5) && s > 1500 && (T.arches.length ? s - T.arches[T.arches.length - 1].s : 999) > (k === 5 ? 330 : 420) && path[i + 25][6] === k && path[i - 15][6] === k && !p[5] && (() => { const h = j => Math.atan2(path[j + 3][0] - path[j][0], path[j + 3][2] - path[j][2]), t = h(i - 22) - h(i + 4), u = h(i - 9) - h(i + 4), f = v => Math.abs(Math.atan2(Math.sin(v), Math.cos(v))); return f(t) < .28 && f(u) < .12; })()) T.arches.push({ i, s, x: p[0], z: p[2], F: G.F[i], rx, rz, top: p[1] + 13 + 6 * n1(s, 8), span: 13.5 + 3 * (1 - s / L) });
      if (k === 5 && p[4] < .5 && i % 5 === 0) T.lamps.push([p[0] + rx * 5.6, G.F[i], p[2] + rz * 5.6, Math.atan2(rx, rz)]); }
  }
  // stone in your way: every second or so the line ahead is shut on one side and you have to be on the other. They come closer together as the run goes on
  for (const { d, path, L, turns } of jobs) { const T = W.things[d.id], G = W.gorge[d.id], n = path.length; T.blocks = []; if (!d.plan) continue;
    const no = DROP_AT[d.id] || [], lv = d.level ? (d.level - 1) / 14 : .45, apex = (W.runs[d.id] || []).flatMap(r => r.apex); let s0 = 1900, side = 1, same = 0, q = 0;
    for (let i = 40; i < n - 90; i++) { const p = path[i], s = p[3]; if (s < s0 || s > L - 420) continue; if (T.arches.some(a => s > a.s - 200 && s < a.s + 115)) continue; if (path[i - 4][5] > .3 || p[5] > .3 || path[i + 10][5] > .7) continue; // held corners and bridges are their own test
      if (p[4] > .04 && p[4] < .96 || p[4] < .4 && [12, 20, 28, 36].some(m => path[i + m][4] > .3) || p[4] > .4 && path[i - 10][4] < .9) continue; // leave room to line up with the mouth of a gorge
      const at0 = apex.includes(i); if (!at0 && (W.runs[d.id] || []).some(r => i > r.apex[0] - 34 && i < r.apex[r.apex.length - 1] + 24)) continue; // a slalom has its rocks at the turns
      if (!at0) { let k = 0; for (let m = i - 22; m <= i + 8; m += 3) { const a = path[Math.max(0, m - 7)], b = path[m], c = path[m + 7], h = Math.atan2(c[0] - b[0], b[2] - c[2]) - Math.atan2(b[0] - a[0], a[2] - b[2]); k = Math.max(k, Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) / ((c[3] - a[3]) / 2)); } if (k > 1 / 480) continue; } // and none stands round a sharp bend
      const t = s / L, r = k => n1(q * 7.3 + k, 91 + lv * 9), wall = p[4] > .4, half = wall ? Math.min(G.a[i * 2], G.a[i * 2 + 1]) : 17; if (half < 8.5) continue;
      if (r(1) < .74 || same > 0) { side = -side; same = 0; } else same++; const swing = apex.indexOf(i) >= 0 && turns.find(t => t.i === i); if (swing) { side = -swing.sd; same = 0; } /* in a slalom the way through is inside the turn */ const mid = !swing && q > 6 && lv > .4 && half > 11.5 && r(2) < .2, edge = mid ? 0 : q < 3 ? .3 : Math.max(.4, Math.min(half - 10.5, lerp(.5, 1.4 + lv, r(3)))), F = Math.min(G.F[i], p[1] - 8), l = i + 1;
      const gone = no.some(v => Math.abs(v - s) < 45), rest = !d.level || lv < .3 ? q % 3 !== 2 : lv > .7 ? q % 3 === 2 : q % 2 === 1, put = (off, R, h) => gone || rest || /* every other one is a breather, one in three on the hardest mountains */ T.rocks.push({ x: p[0] + G.R[i * 2] * off, z: p[2] + G.R[i * 2 + 1] * off, y: Math.min(F, wall ? F : height(p[0] + G.R[i * 2] * off, p[2] + G.R[i * 2 + 1] * off)) - 2, r: R, h, m: q * 3 + (off * 10 & 3), a: r(4) * 6.28 + off, big: 1 }), H = p[1] - F, give = (wall ? 3 : 7) * KIND_TO(d); /* the gap is wider than it has to be */
      if (mid) put(0, 5.2, H + 17 + 8 * r(5)); else { const R = 6.6 + 1.4 * r(6); put(side * (edge - give - R * .7), R, H + 15 + 12 * r(5)); put(side * (edge - give - R * .7 - 10.5), R + 2, H + 24 + 12 * r(7)); if (!wall) put(side * (edge - give - R * .7 - 23), R + 3, H + 12 + 12 * r(8)); }
      if (gone) { q++; s0 = s + 240; continue; }
      if (!rest) T.blocks.push({ i, s, side, mid, g: mid ? side * (5.2 + Math.min(half, 14)) / 2 : side * (edge + Math.min(half, edge + 13)) / 2 }); q++;
      if (!rest) { const gx = T.blocks[T.blocks.length - 1].g, xs = []; for (let e = -14; e <= 14; e += 2) { const m = i + e; if (m > 0 && m < n) xs.push([path[m][0] + G.R[m * 2] * gx, path[m][2] + G.R[m * 2 + 1] * gx]); } // nothing else may stand in the gap
        T.rocks = T.rocks.filter(o => o.big || !xs.some(x => Math.hypot(o.x - x[0], o.z - x[1]) < o.r + 9)); for (const x of xs) { const a = idx(x[0]), b = idx(x[1]), k = Math.ceil(15 / PX); for (let j = -k; j <= k; j++) for (let c = -k; c <= k; c++) if (Math.hypot(at(a + c) - x[0], at(b + j) - x[1]) < 16) W.forest[(b + j) * N + a + c] = 0; } }
      s0 = s + lerp(lerp(540, 450, lv), lerp(400, 340, lv), Math.min(1, t * 1.25)) * lerp(.95, 1.08, r(9)); }
  }
  const c = W.chalets, keep = []; for (let i = 0; i < c.length; i += 3) if (!jobs.some(({ path }) => path.some((q, j) => j % 5 === 0 && Math.hypot(q[0] - c[i], q[2] - c[i + 1]) < (q[4] > .01 ? 140 : 34)))) keep.push(c[i], c[i + 1], c[i + 2]);
  // hamlets beside the road
  // every flight ends over an open meadow, so the canopy and its pilot are seen coming down
  for (const { path } of jobs) { const e = path[path.length - 1], b = path[path.length - 9], l = Math.hypot(e[0] - b[0], e[2] - b[2]) || 1, dx = (e[0] - b[0]) / l, dz = (e[2] - b[2]) / l, ci = idx(e[0]), cj = idx(e[2]), k = Math.ceil(320 / PX); for (let j = Math.max(0, cj - k); j <= Math.min(N - 1, cj + k); j++) for (let c = Math.max(0, ci - k); c <= Math.min(N - 1, ci + k); c++) { const x = at(c) - e[0], z = at(j) - e[2], f = x * dx + z * dz, r = Math.hypot(f - Math.max(-90, Math.min(210, f)), x * dz - z * dx); if (r < 58 + 14 * n1(f / 40, 61)) W.forest[j * N + c] = 0; } }
  for (const { d, path } of jobs) if (!d.level || d.huts) path.forEach((p, i) => { if (!(p[6] === 5 || p[6] === 6 && p[10]) || p[4] > .05 || i % 7 || p[1] > TREELINE - 190 || n1(p[3] / 150, 51) < .45) return; const sd = i % 2 ? 1 : -1, q = path[i + 1], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, o = sd * (36 + 18 * n1(i, 52)), x = p[0] - (q[2] - p[2]) / l * o, z = p[2] + (q[0] - p[0]) / l * o; keep.push(x, z, Math.round((Math.atan2(q[2] - p[2], q[0] - p[0]) + (n1(i, 53) - .5) * .5) * 100)); const ci = idx(x), cj = idx(z); for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) W.forest[(cj + j) * N + ci + k] = 0; });
  W.chalets = keep;
}
