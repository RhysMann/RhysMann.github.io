// Slot canyons, carved into the real elevation data along each flight line before anything reads it,
// so collision, lighting, shadows, trees and rock materials all follow the new shape.
import { W, N, PX, HALF, height } from './world.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const n1 = (x, k) => { const i = Math.floor(x), f = x - i, h = j => { const s = Math.sin(j * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)); };

// knots every 24 m (already smoothed and bend-limited by tools/routes.py), splined to 6 m
export function densePath(a) {
  const n = a.length / 3, P = [], pts = []; for (let i = 0; i < n; i++) P.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)]; for (let k = 0; k < 4; k++) { const t = k / 4; pts.push([0, 1, 2].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3))); } }
  return pts;
}
const blur = (a, r) => a.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const v = a[clamp(i + k, 0, a.length - 1)], q = 1 + Math.cos(k / (r + 1) * Math.PI); s += v * q; w += q; } return s / w; });

// def.gorge = { half: floor half-width, wall: height, on / off: metres of canyon / open air, sway: metres, wave: metres }
export function carve(defs) {
  const jobs = defs.map(d => {
    const g = d.gorge, src = W.courses[d.id], flat = src.path || src, arcs = src.corners || [], p = densePath(flat), n = p.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); const L = S[n - 1];
    let arc = p.map((_, i) => arcs.some(a => i >= a[0] * 4 - 14 && i <= a[1] * 4 + 14) ? 1 : 0), w = p.map((q, i) => { const s = S[i]; if (arc[i] && s > g.start && s < L - 420 && q[1] - height(q[0], q[2]) < 90) return 1; return s < g.start || s > L - 420 || (s - g.start) % (g.on + g.off) > g.on || q[1] - height(q[0], q[2]) > 46 || Math.max(Math.abs(q[0]), Math.abs(q[2])) > HALF - 560 ? 0 : 1; });
    for (let i = 0; i < n;) { let j = i; while (j < n && w[j] === w[i]) j++; const len = S[j - 1] - S[i]; if (w[i] ? len < 200 : len < 110 && i > 0 && j < n) for (let k = i; k < j; k++) w[k] = 1 - w[k]; i = j; }
    w = blur(w, 30); const ab = blur(arc, 30), ease = blur(w, 55).map((v, i) => v * (1 - ab[i])), path = p.map((q, i) => {
      const a = p[Math.max(0, i - 3)], b = p[Math.min(n - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = ease[i] * g.sway * Math.sin(S[i] / g.wave * 6.2832); return [q[0] - (b[2] - a[2]) / l * o, q[1], q[2] + (b[0] - a[0]) / l * o, S[i], w[i], ab[i]];
    });
    return { d, path, L };
  });
  const H = W.h, cut = new Uint8Array(N * N), D = new Float32Array(N * N), I = new Int32Array(N * N), at = c => (c + .5) * PX - HALF, idx = v => Math.round((v + HALF) / PX - .5);
  // nearest point of a flight line for every texel within R of it
  const near = (path, R, ok, fn) => {
    const k = Math.ceil(R / PX), list = [];
    for (let i = 0; i < path.length; i++) if (ok(path[i])) { const p = path[i], ci = idx(p[0]), cj = idx(p[2]); for (let j = Math.max(1, cj - k); j <= Math.min(N - 2, cj + k); j++) for (let c = Math.max(1, ci - k); c <= Math.min(N - 2, ci + k); c++) { const dx = at(c) - p[0], dz = at(j) - p[2], r = dx * dx + dz * dz, o = j * N + c; if (r < R * R && (D[o] === 0 || r < D[o])) { if (D[o] === 0) list.push(o); D[o] = Math.max(r, 1e-3); I[o] = i; } } }
    for (const o of list) { const i = I[o], p = path[i], q = path[Math.max(0, i - 1)], n = path[Math.min(path.length - 1, i + 1)]; fn(o, i, Math.sqrt(D[o]), (n[0] - q[0]) * (at(o / N | 0) - p[2]) - (n[2] - q[2]) * (at(o % N) - p[0]) > 0 ? 1 : 2); } for (const o of list) D[o] = 0;
  };
  const shape = (g, L, p, side) => { const s = p[3], tight = lerp(1.12, .84, s / L) + .30 * (1 - sm(800, 1900, s)); return [g.half * tight * (1 + .16 * (p[5] || 0)) * (.82 + .45 * n1(s / 70, side)), (10 + 6 * n1(s / 45, side + 4)) * lerp(1.05, .9, s / L), p[1] - 17 + 1.5 * n1(s / 22, 9)]; };
  for (const { d, path, L } of jobs) {
    const g = d.gorge;
    near(path, 135, p => p[4] > .01, (o, i, r, side) => {
      const p = path[i], w = p[4], s = p[3], nat = H[o], [a0, b, F] = shape(g, L, p, side), a = lerp(70, a0, sm(0, .75, w)), rim = F + g.wall * w * (.68 + .55 * n1(s / 110, side + 7) + .18 * n1(s / 26, side + 11));
      const T = Math.max(nat, F, nat + Math.max(0, rim - nat) * (1 - sm(a + b + 6, a + b + 74, r))), h = lerp(F, T, sm(a, a + b, r)); H[o] = lerp(nat, h, sm(0, .35, w)); if (w > .3 && r < a + b + 5) { W.forest[o] = 0; cut[o] = 1; }
    });
    W.lines[d.id] = path;
  }
  // every line stays open, also where two courses cross; the first metres fall away as a sheer face
  for (const { d, path, L } of jobs) near(path, 120, () => true, (o, i, r, side) => {
    const p = path[i], [a, b, F] = shape(d.gorge, L, p, side), can = sm(.3, .8, p[4]), s = p[3]; if (s < 9) return;
    const open = F - 60 * sm(6, 40, s) * (1 - sm(90, 360, s)) + Math.max(0, r - (s < 170 ? 34 + s * .1 : 30)) * (s < 170 ? 1.6 : 1.15), wall = F + 240 * sm(a, a + b * 1.25, r) + (r > a + b * 1.25 ? 200 : 0), lim = lerp(open, wall, can); if (H[o] > lim) H[o] = lim; if (r < 24) { W.forest[o] = 0; cut[o] = 1; }
  });
  // the launch: a plateau behind the scanned ledge, then nothing
  W.ledges = {};
  for (const { d, path } of jobs) {
    const p = path[0], q = path[8], l = Math.hypot(q[0] - p[0], q[2] - p[2]), dx = (q[0] - p[0]) / l, dz = (q[2] - p[2]) / l, Y = p[1], k = 13, ci = idx(p[0]), cj = idx(p[2]); W.ledges[d.id] = [p[0] + dx * 5, Y, p[2] + dz * 5, Math.atan2(dx, -dz)];
    for (let j = cj - k; j <= cj + k; j++) for (let c = ci - k; c <= ci + k; c++) { const x = at(c) - p[0], z = at(j) - p[2], a = x * dx + z * dz, b = Math.abs(x * dz - z * dx), o = j * N + c; if (a > 0) { if (a < 60) H[o] = Math.min(H[o], Y - 40 - a * 1.6 + Math.max(0, b - 34) * 1.6); } else { const r = Math.hypot(a * .8, b), t = 1 - sm(9, 52, r); H[o] = lerp(H[o], Y - 1.9 + 2.2 * n1(c * .9 + j * 1.3, 2) + Math.min(9, r * .16), t); } if (Math.hypot(a, b) < 34) { W.forest[o] = 0; cut[o] = 1; } }
  }
  // rock towers to weave between, in the gaps
  for (const { d, path, L } of jobs) {
    const g = d.gorge; let last = 0, sd = 1; W.towers = W.towers || {}; const T = W.towers[d.id] = [];
    for (let i = 60; i < path.length - 80; i++) {
      const p = path[i]; if (p[4] > .02 || p[5] > .02 || p[3] < 1000 || p[3] - last < g.towers) continue; const a = path[i - 2], b = path[i + 2], l = Math.hypot(b[0] - a[0], b[2] - a[2]), off = 27 + 6 * n1(p[3], 3) - 3 * p[3] / L, x = p[0] - (b[2] - a[2]) / l * off * sd, z = p[2] + (b[0] - a[0]) / l * off * sd, base = height(x, z);
      if (p[1] - base > 120 || jobs.some(j => j.d !== d && j.path.some((q, k) => k % 3 === 0 && Math.hypot(q[0] - x, q[2] - z) < 60))) continue;
      last = p[3]; sd = -sd; T.push([x, z]); const top = p[1] + 22 + 30 * n1(p[3], 5), R = 15, k = 6, ci = idx(x), cj = idx(z);
      for (let j = cj - k; j <= cj + k; j++) for (let c = ci - k; c <= ci + k; c++) { const r = Math.hypot(at(c) - x, at(j) - z) * (.85 + .35 * n1((c * 7 + j * 13) / 3, 21)), o = j * N + c, t = 1 - sm(5, R + 9, r); if (t > 0) { H[o] = Math.max(H[o], lerp(H[o], top - r * .8, t)); W.forest[o] = 0; cut[o] = 1; } }
    }
  }
  W.cut = cut;
  const c = W.chalets, keep = []; for (let i = 0; i < c.length; i += 3) if (!jobs.some(({ path }) => path.some((q, j) => j % 5 === 0 && Math.hypot(q[0] - c[i], q[2] - c[i + 1]) < (q[4] > .01 ? 140 : 34)))) keep.push(c[i], c[i + 1], c[i + 2]);
  W.chalets = keep;
}
