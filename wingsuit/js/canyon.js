// Slot canyons, carved into the real elevation data along each flight line before anything reads it,
// so collision, lighting, shadows, trees and rock materials all follow the new shape.
import { W, N, PX, HALF, height } from './world.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const n1 = (x, k) => { const i = Math.floor(x), f = x - i, h = j => { const s = Math.sin(j * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; return lerp(h(i), h(i + 1), f * f * (3 - 2 * f)); };

export function densePath(a) {
  const n = a.length / 3, P = []; for (let i = 0; i < n; i++) P.push([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
  for (let k = 0; k < 2; k++) for (let i = 2; i < n - 1; i++) for (let c = 0; c < 3; c++) P[i][c] = (P[i - 1][c] + 2 * P[i][c] + P[i + 1][c]) / 4;
  const pts = [];
  for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6; pts.push([0, 1, 2].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3))); } }
  // at these speeds only long, sweeping bends are flyable
  for (let k = 0; k < 2; k++) { const o = pts.map(p => p.slice()); for (let i = 1; i < o.length - 1; i++) { const R = Math.min(38, i, o.length - 1 - i); let w = 0, q = [0, 0, 0]; for (let j = -R; j <= R; j++) { const e = 1 + Math.cos(j / (R + 1) * Math.PI); w += e; for (let c = 0; c < 3; c++) q[c] += o[i + j][c] * e; } pts[i] = q.map(v => v / w); } }
  // then keep relaxing whatever is still tighter than a 420 m radius
  for (let k = 0; k < 60; k++) {
    const n = pts.length, K = pts.map((q, i) => { if (i < 8 || i > n - 9) return 0; const a = pts[i - 8], b = pts[i + 8], h = Math.atan2(b[0] - q[0], q[2] - b[2]) - Math.atan2(q[0] - a[0], a[2] - q[2]); return Math.abs(Math.atan2(Math.sin(h), Math.cos(h))) / (Math.hypot(b[0] - a[0], b[2] - a[2]) / 2 || 1); });
    if (Math.max(...K) < 1 / 420) break; const m = blur(K.map(v => v > 1 / 420 ? 1 : 0), 24), o = pts.map(p => p.slice());
    for (let i = 1; i < n - 1; i++) if (m[i] > 0) { const R = Math.min(20, i, n - 1 - i); let w = 0, x = 0, z = 0; for (let j = -R; j <= R; j++) { const e = 1 + Math.cos(j / (R + 1) * Math.PI); w += e; x += o[i + j][0] * e; z += o[i + j][2] * e; } const t = Math.min(1, m[i] * 2); pts[i][0] = lerp(o[i][0], x / w, t); pts[i][2] = lerp(o[i][2], z / w, t); }
  }
  return pts;
}
const blur = (a, r) => a.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const v = a[clamp(i + k, 0, a.length - 1)], q = 1 + Math.cos(k / (r + 1) * Math.PI); s += v * q; w += q; } return s / w; });

// def.gorge = { half: floor half-width, wall: height, on, off: metres of canyon / open air, sway: metres }
export function carve(defs) {
  const all = defs.map(d => ({ d, p: densePath(W.courses[d.id]) }));
  const jobs = all.map(({ d, p }) => {
    const g = d.gorge, n = p.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); const L = S[n - 1];
    const others = all.filter(o => o.d !== d).flatMap(o => o.p.filter((_, i) => i % 4 === 0));
    let w = p.map((q, i) => {
      const s = S[i]; if (s < g.start || s > L - 330 || (s - g.start) % (g.on + g.off) > g.on) return 0;
      if (q[1] - height(q[0], q[2]) > 135 || Math.max(Math.abs(q[0]), Math.abs(q[2])) > HALF - 560) return 0;
      let m = 1e9; for (const o of others) m = Math.min(m, Math.hypot(o[0] - q[0], o[2] - q[2])); return m > 210 ? 1 : 0;
    });
    // drop slivers, then ease in and out
    for (let i = 0; i < n;) { let j = i; while (j < n && w[j] === w[i]) j++; if (w[i] && S[j - 1] - S[i] < 200) for (let k = i; k < j; k++) w[k] = 0; i = j; }
    w = blur(w, 13); const ease = blur(w, 55); const Y = blur(p.map(q => q[1]), 9), deep = blur(p.map((q, i) => Math.max(0, q[1] - height(q[0], q[2]) - 34)), 16), path = p.map((q, i) => {
      const a = p[Math.max(0, i - 3)], b = p[Math.min(n - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = ease[i] * g.sway * Math.sin(S[i] / g.wave * 6.2832);
      return [q[0] - (b[2] - a[2]) / l * o, lerp(q[1], Y[i] - (g.cut + deep[i]) * w[i], Math.min(1, w[i] * 3)), q[2] + (b[0] - a[0]) / l * o, S[i], w[i]];
    });
    // a wingsuit cannot climb out: bring the floor up early instead
    for (let i = n - 2; i > 0; i--) path[i][1] = Math.max(path[i][1], path[i + 1][1] + .10 * Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][2] - path[i][2]));
    return { d, path };
  });
  const R = 135, k = Math.ceil(R / PX), H = W.h, cut = new Uint8Array(N * N);
  for (const { d, path } of jobs) {
    const g = d.gorge, best = new Map();
    for (let i = 1; i < path.length; i++) if (path[i][4] > .01) {
      const p = path[i], ci = Math.round((p[0] + HALF) / PX - .5), cj = Math.round((p[2] + HALF) / PX - .5);
      for (let j = Math.max(1, cj - k); j <= Math.min(N - 2, cj + k); j++) for (let c = Math.max(1, ci - k); c <= Math.min(N - 2, ci + k); c++) { const dx = (c + .5) * PX - HALF - p[0], dz = (j + .5) * PX - HALF - p[2], r = dx * dx + dz * dz, o = j * N + c, b = best.get(o); if (r < R * R && (b === undefined || r < b[0])) best.set(o, [r, i, dx, dz]); }
    }
    for (const [o, [r2, i, dx, dz]] of best) {
      const p = path[i], q = path[i - 1], w = p[4], s = p[3], side = (p[0] - q[0]) * dz - (p[2] - q[2]) * dx > 0 ? 1 : 2, r = Math.sqrt(r2), nat = H[o];
      const a = lerp(70, g.half * (.82 + .45 * n1(s / 70, side)), sm(0, .75, w)), b = 15 + 9 * n1(s / 45, side + 4), F = p[1] - 17 + 1.5 * n1(s / 22, 9), rim = F + g.wall * w * (.68 + .55 * n1(s / 110, side + 7) + .18 * n1(s / 26, side + 11));
      const T = Math.max(nat, F, nat + Math.max(0, rim - nat) * (1 - sm(a + b + 6, a + b + 74, r))), t = sm(a, a + b, r), h = lerp(F, T, t);
      H[o] = lerp(nat, h, sm(0, .35, w)); if (w > .3 && r < a + b + 5) { W.forest[o] = 0; cut[o] = 1; }
    }
    W.lines[d.id] = path;
  }
  W.cut = cut;
  const c = W.chalets, keep = []; for (let i = 0; i < c.length; i += 3) { const u = Math.floor((c[i] + HALF) / PX), v = Math.floor((c[i + 1] + HALF) / PX); let ok = true; for (const { path } of jobs) for (let j = 0; ok && j < path.length; j += 4) if (path[j][4] > .01 && Math.hypot(path[j][0] - c[i], path[j][2] - c[i + 1]) < 140) ok = false; if (ok && u >= 0 && v >= 0) keep.push(c[i], c[i + 1], c[i + 2]); }
  W.chalets = keep;
}
