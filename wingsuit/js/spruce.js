// Norway spruces built from baked branch cards (tools/scans/grow.py): a real trunk, ~120 arched
// branches folded along their stems, and a curtain of shoots hanging under each. Height is 1.
export function spruce(kind = 0, lite = false) {
  let seed = kind ? 77 : 11; const rnd = (a = 0, b = 1) => { seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0; let t = seed; t = Math.imul(t ^ t >>> 13, 3266489917); return a + ((t ^ t >>> 16) >>> 0) / 4294967296 * (b - a); };
  const P = [], N = [], U = [], K = [], I = []; // K: 0 needles / 1 bark, occlusion, sway
  const vert = (p, n, u, v, k, ao, sw) => { P.push(...p); N.push(...n); U.push(u, v); K.push(k, ao, sw); return P.length / 3 - 1; };
  const R = kind ? .118 : .158, base = kind ? .13 : .05, wander = y => [Math.sin(y * 5 + kind) * .004, Math.cos(y * 4) * .004];
  // trunk
  const S = lite ? 5 : 8, rings = [-.03, 0, .02, .1, .3, .55, .8, .985]; rings.forEach((y, i) => { const r = (y < .01 ? .0165 : .0125) * (1 - Math.max(y, 0)) ** .85 + .0008, [wx, wz] = wander(y); for (let j = 0; j <= S; j++) { const a = j / S * Math.PI * 2, f = 1 + (y < .03 ? .14 * Math.sin(a * 3 + 1) : 0); vert([wx + Math.cos(a) * r * f, y, wz + Math.sin(a) * r * f], [Math.cos(a), .05, Math.sin(a)], j / S * 2, y * 9, 1, .35 + .4 * (y < .1), 0); } if (i) for (let j = 0; j < S; j++) { const q = (i - 1) * (S + 1) + j, w = S + 1; I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } });
  // branches: tight spiral, longest low down, lifted near the top and drooping near the ground
  const n = lite ? 110 : kind ? 170 : 196; let az = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + rnd(-.4, .4)) / n, h = base + (.965 - base) * Math.pow(Math.max(t, 0), .86), up = Math.max(0, (h - base) / (1 - base)); az += 2.39996 + rnd(-.35, .35);
    const len = (R * Math.pow(1 - up, .74) * Math.min(1, .72 + up * 3) + .014) * (rnd() < .16 ? rnd(.40, .7) : rnd(.80, 1.24)) * (lite ? 1.12 : 1), ca = Math.cos(az), sa = Math.sin(az), rise = .62 * up ** 1.5 - .22 * (1 - up) + rnd(-.16, .16), droop = .50 * (1 - up) + .10, tip = .26 * (1 - up) + .05;
    const wid = len * .335 * rnd(.80, 1.12) * (1 + up * .3), fold = rnd(.34, .62), roll = rnd(-.25, .25), row = Math.min(2, rnd(0, 3) | 0), flip = rnd() < .5, seg = lite ? 2 : 3, [wx, wz] = wander(h), low = .55 + .45 * up;
    const mid = s => { const r = s * len; return [r, h + (rise * s - droop * s * s + tip * s * s * s) * len]; }, id = [];
    for (let k = 0; k <= seg; k++) {
      const s = k / seg, [r, y] = mid(s), ao = (.34 + .66 * Math.pow(s, .8)) * low;
      for (const w of [-1, 0, 1]) { const o = w * wid, yy = y - Math.abs(w) * wid * fold + w * wid * roll, x = wx + ca * r - sa * o, z = wz + sa * r + ca * o; const out = .75, nn = [ca * out * (.3 + s) - sa * w * .55, .62, sa * out * (.3 + s) + ca * w * .55], l = Math.hypot(...nn); id.push(vert([x, yy, z], nn.map(v => v / l), .004 + s * .985, (row + .5 + (flip ? -w : w) * .5 * .97) / 4, 0, ao * (w ? .9 : 1), s * len)); }
    }
    for (let k = 0; k < seg; k++) for (let w = 0; w < 2; w++) { const a = id[k * 3 + w], b = id[k * 3 + w + 1], c = id[k * 3 + w + 3], d = id[k * 3 + w + 4]; I.push(a, c, b, b, c, d); }
    // curtain under the stem
    const hang = len * .50 * rnd(.5, 1.35), cu = [], tw = rnd(-.3, .3);
    for (let k = 0; k <= seg; k++) { const s = k / seg, [r, y] = mid(s); for (const v of [0, 1]) { const o = v * hang * tw; const nn = [ca * .7 - sa * tw, .25, sa * .7 + ca * tw], l = Math.hypot(...nn); cu.push(vert([wx + ca * r - sa * o, y + hang * .21 - v * hang, wz + sa * r + ca * o], nn.map(q => q / l), .004 + s * .985, (3.015 + v * .97) / 4, 0, (.30 + .55 * s) * low * (v ? .8 : 1), s * len)); } }
    for (let k = 0; k < seg; k++) { const a = cu[k * 2], b = a + 1, c = cu[k * 2 + 2], d = c + 1; I.push(a, b, c, c, b, d); }
  }
  // leader
  for (let q = 0; q < 2; q++) { const a = q * 1.57, c = Math.cos(a) * .011, s = Math.sin(a) * .011, id = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([w, v]) => vert([c * w, .945 + v * .062, s * w], [c * w * 30, .5, s * w * 30], .55 + v * .44, (w * .32 + .5) / 4, 0, .95, .0)); I.push(id[0], id[1], id[2], id[1], id[3], id[2]); }
  return { P: new Float32Array(P), N: new Float32Array(N), U: new Float32Array(U), K: new Float32Array(K), I: new Uint16Array(I) };
}

// the scanned firs (tools/scans/hd_fir.py): 0 and 1 in full, 2 and 3 light; same layout as above, height 1
export function fir(buf, i) {
  const h = new Uint32Array(buf, 0, 8); let at = 32; for (let k = 0; k < i; k++) { at += h[k * 2] * 16 + h[k * 2 + 1] * 2; at += -at & 3; }
  const n = h[i * 2], m = h[i * 2 + 1], p = new Uint16Array(buf, at, n * 8), b = new Int8Array(buf, at, n * 16), c = new Uint8Array(buf, at, n * 16), s = new Int16Array(buf, at, n * 8), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Float32Array(n * 3);
  for (let q = 0; q < n; q++) { for (let e = 0; e < 3; e++) { P[q * 3 + e] = p[q * 8 + e] / 65535 * (e === 1 ? 1.04 : .5) - (e === 1 ? .02 : .25); N[q * 3 + e] = b[q * 16 + 6 + e] / 127; K[q * 3 + e] = c[q * 16 + 9 + e] / 255; } K[q * 3 + 2] /= 2; U[q * 2] = s[q * 8 + 6] / 2000; U[q * 2 + 1] = 1 - s[q * 8 + 7] / 2000; }
  return { P, N, U, K, I: new Uint16Array(buf.slice(at + n * 16, at + n * 16 + m * 2)) };
}
