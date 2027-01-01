// Things that stand in your way or rush past: scanned rocks, stone viaducts, crash barriers.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=66';
import { W, height } from './world.js?v=66';
import { picture, bytes } from './web.js?v=66';

const grab = async u => { const r = await fetch(u); if (!r.ok) throw new Error('Could not load ' + u); return r; };
const tex = async u => { const b = await picture(u), t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
const HN = 12, AN = 24;
export class Props {
  static async load() { const [b, deb, rd, rn, sd, sn, pl, pn, dd, dn, bd, bn] = await Promise.all([bytes('assets/rocks.bin?v=66'), bytes('hd/debris.bin?v=66'), ...['assets/rocks_d', 'assets/rocks_n', 'assets/stone_d', 'assets/stone_n', 'assets/plants', 'assets/plants_n', 'hd/debris_d', 'hd/debris_n', 'hd/bush_d', 'hd/bush_n'].map(n => tex(n + '.webp'))]); return { deb, dd, dn, bd, bn, b, rd, rn, sd, sn, pl, pn }; }
  constructor(R, a) {
    this.R = R; const v = x => ({ value: x }), n = new Uint32Array(a.b, 0, 1)[0], cnt = new Uint32Array(a.b, 4, n * 2); let o = 4 + n * 8, q = o; for (let i = 0; i < n; i++) q += cnt[i * 2] * 32;
    const U = this.u = { uRD: v(a.rd), uRN: v(a.rn), uSnow: v(0), uKD: v(W.tex.kd), uKN: v(W.tex.kn), uSnowLine: R.terrU.uSnowLine }, big = W.firs ? { BIG: 1, FIRS: 1 } : { BIG: 1 }, mat = R.mat(S.ROCK_V, S.ROCK_F, U, { defines: big }), dep = R.mat(S.ROCK_V, S.DEPTH_F, U, { defines: { DEPTH: 1, BIG: 1 } });
    this.kinds = []; W.rockProf = [];
    for (let i = 0; i < n; i++) {
      const [nv, ni] = [cnt[i * 2], cnt[i * 2 + 1]], ib = new THREE.InterleavedBuffer(new Float32Array(a.b, o, nv * 8), 8), g = new THREE.BufferGeometry(), ix = new Uint16Array(a.b, q, ni), D = ib.array; o += nv * 32; q += ni * 2; g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6)); g.setIndex(new THREE.BufferAttribute(ix, 1));
      // widest reach at each height and heading, for collisions
      const pr = new Float32Array(HN * AN); for (let k = 0; k < nv; k++) { const x = D[k * 8], y = D[k * 8 + 1], z = D[k * 8 + 2], h = Math.min(HN - 1, Math.max(0, Math.floor(y * HN))), an = Math.floor((Math.atan2(z, x) / 6.28318 + 1) % 1 * AN) % AN; pr[h * AN + an] = Math.max(pr[h * AN + an], Math.hypot(x, z)); } W.rockProf.push(pr);
      const mk = (m, s) => { const t = new THREE.InstancedMesh(g, m, 48); t.frustumCulled = false; t.count = 0; s ? R.smScene.add(t) : R.scene.add(t); return t; }, m = mk(mat), d = mk(dep, true); d.instanceMatrix = m.instanceMatrix; this.kinds.push({ m, d });
    }
    this.stone = R.mat(S.ROCK_V, S.ROCK_F, { uGK: v(1), uRD: v(a.sd), uRN: v(a.sn), uSnow: v(0), uSnowLine: R.terrU.uSnowLine }, { side: THREE.DoubleSide, defines: { WALL: 1 } }); this.stoneD = R.mat(S.ROCK_V, S.DEPTH_F, {}, { side: THREE.DoubleSide, defines: { DEPTH: 1 } }); this.metal = R.mat(S.ROCK_V, S.METAL_F, {}, { side: THREE.DoubleSide }); this.sets = {};
  }
  set(id) {
    if (this.id === id) return; if (this.cur) for (const m of this.cur) { m.parent.remove(m); m.geometry.dispose(); } this.id = id; this.T = W.things[id]; this.cur = [];
    const put = (g, m, d) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.R.scene.add(o); this.cur.push(o); if (d) { const s = new THREE.Mesh(g.clone(), d); s.frustumCulled = false; this.R.smScene.add(s); this.cur.push(s); } };
    this.arch = null; if (this.T.arches.length) { put(this.viaducts(this.T.arches), this.stone, this.stoneD); this.arch = this.cur[0]; } const r = this.rails(id); if (r) put(r, this.metal);
    this.last = -1;
  }
  mesh() { const p = [], n = [], u = []; return { count: () => p.length / 3, quad: (a, b, c, d, N, ua, ub, uc, ud) => { for (const [q, t] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) { p.push(...q); n.push(...N); u.push(...t); } }, done: () => { const g = new THREE.BufferGeometry(); for (const [k, v, c] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, c)); return p.length ? g : null; } }; }
  viaducts(list) {
    const M = this.mesh(); this.spans = [];
    for (const a of list) {
      const from = M.count(), T = a.span * 2 + 5, HW = 3, X = 118, fx = -a.rz, fz = a.rx, P = (x, y, z) => [a.x + a.rx * x + fx * z, y, a.z + a.rz * x + fz * z], V = (x, y, z) => [a.rx * x + fx * z, y, a.rz * x + fz * z], base = a.F - 45, deck = a.top + 3.2, par = deck + 1.1, spr = a.top - 2 - a.span, xs = [], k = 1 / 5.5;
      for (let q = -4; q <= 4; q++) { const c = q * T; for (let i = 0; i <= 28; i++) xs.push(c - Math.cos(i / 28 * Math.PI) * a.span); } const X2 = xs.filter(x => Math.abs(x) < X).sort((p, q) => p - q);
      const bot = x => { const m = x - Math.round(x / T) * T, q = Math.min(1, Math.abs(m) / a.span); return spr + a.span * Math.sqrt(1 - q * q); }, rows = [base, a.F, a.F + 6, a.F + 11, a.F + 16, spr]; // courses, so the light can change up the pier
      const slab = (x0, x1, y0, y1, z, d) => { for (const s of [1, -1]) { const e = s * z; M.quad(P(x0, y0, e), P(x1, y0, e), P(x1, y1, e), P(x0, y1, e), V(0, 0, s), [x0 * k, 0], [x1 * k, 0], [x1 * k, (y0 - y1) * k], [x0 * k, (y0 - y1) * k]); if (d) M.quad(P(x0, y0, s * d), P(x1, y0, s * d), P(x1, y0, e), P(x0, y0, e), [0, -1, 0], [x0 * k, 0], [x1 * k, 0], [x1 * k, (z - d) * k], [x0 * k, (z - d) * k]); } };
      for (let i = 0; i < X2.length - 1; i++) { const x0 = X2[i], x1 = X2[i + 1]; if (x1 - x0 < 1e-4) continue; const mid = (x0 + x1) / 2, pier = Math.abs(mid - Math.round(mid / T) * T) > a.span, b0 = pier ? spr : bot(x0), b1 = pier ? spr : bot(x1);
        for (const z of [HW, -HW]) { const N = V(0, 0, Math.sign(z)), f = (y0, y1, y2, y3) => M.quad(P(x0, y0, z), P(x1, y1, z), P(x1, y2, z), P(x0, y3, z), N, [x0 * k, -y0 * k], [x1 * k, -y1 * k], [x1 * k, -y2 * k], [x0 * k, -y3 * k]); if (pier) for (let r = 0; r < 5; r++) f(rows[r], rows[r], rows[r + 1], rows[r + 1]); f(b0, b1, deck, deck); }
        slab(x0, x1, deck - .42, deck, HW + .34, HW); slab(x0, x1, deck, par, HW + .16); slab(x0, x1, par, par + .26, HW + .32, HW + .16); // string course, parapet, coping
        const w = HW + .32, y = par + .26; M.quad(P(x0, y, -w), P(x1, y, -w), P(x1, y, w), P(x0, y, w), [0, 1, 0], [x0 * k, 0], [x1 * k, 0], [x1 * k, 1.2], [x0 * k, 1.2]); M.quad(P(x0, deck, -w), P(x1, deck, -w), P(x1, deck, w), P(x0, deck, w), [0, 1, 0], [x0 * k, 0], [x1 * k, 0], [x1 * k, 1.2], [x0 * k, 1.2]);
        if (pier) for (const [x, sg] of [[x0, -1], [x1, 1]]) { for (let r = 0; r < 5; r++) M.quad(P(x, rows[r], -HW), P(x, rows[r + 1], -HW), P(x, rows[r + 1], HW), P(x, rows[r], HW), V(sg, 0, 0), [0, -rows[r] * k], [0, -rows[r + 1] * k], [1.1, -rows[r + 1] * k], [1.1, -rows[r] * k]); const o = x + sg * .3, W2 = HW + .3; M.quad(P(o, spr - .7, -W2), P(o, spr, -W2), P(o, spr, W2), P(o, spr - .7, W2), V(sg, 0, 0), [0, 0], [0, -.12], [1.2, -.12], [1.2, 0]); M.quad(P(x, spr - .7, -W2), P(o, spr - .7, -W2), P(o, spr - .7, W2), P(x, spr - .7, W2), [0, -1, 0], [0, 0], [0, .05], [1.2, .05], [1.2, 0]); M.quad(P(x, spr, -W2), P(o, spr, -W2), P(o, spr, W2), P(x, spr, W2), [0, 1, 0], [0, 0], [0, .05], [1.2, .05], [1.2, 0]); }
        if (pier) slab(x0 - .3, x1 + .3, spr - .7, spr, HW + .3, HW); }
      // the arch itself: a ring of long stones set on end, standing a hand's breadth proud of the wall, and its underside
      const R0 = a.span, R1 = R0 + 1.15, RZ = HW + .2, n = 28; for (let c = -4; c <= 4; c++) { if (Math.abs(c * T) + R1 > X) continue; for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map(t => t / n * Math.PI), at = (t, r, z) => P(c * T - Math.cos(t) * r, spr + Math.sin(t) * r, z), up = p => p * R0 * k * 1.25, m = (p + q) / 2, out = V(-Math.cos(m), Math.sin(m), 0);
        for (const s of [1, -1]) { M.quad(at(p, R0, s * RZ), at(q, R0, s * RZ), at(q, R1, s * RZ), at(p, R1, s * RZ), V(0, 0, s), [.02, up(p)], [.02, up(q)], [.27, up(q)], [.27, up(p)]); M.quad(at(p, R1, s * HW), at(q, R1, s * HW), at(q, R1, s * RZ), at(p, R1, s * RZ), out, [.2, up(p)], [.2, up(q)], [.24, up(q)], [.24, up(p)]); }
        M.quad(at(p, R0, -RZ), at(q, R0, -RZ), at(q, R0, RZ), at(p, R0, RZ), out.map(x => -x), [0, up(p)], [0, up(q)], [1.15, up(q)], [1.15, up(p)]); } }
      this.spans.push({ a, from, to: M.count() });
    } const g = M.done(); if (g) g.setAttribute('gl', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(-1), 4)); return g;
  }
  // bridges inside a detailed gorge take the light measured there; elsewhere (gl.w < 0) the game's own
  light(hd) {
    const g = this.arch?.geometry; if (!g || !this.spans) return; const P = g.attributes.position, N = g.attributes.normal, L = g.attributes.gl, seen = new Map(); L.array.fill(-1);
    if (hd?.on) for (const { a, from, to } of this.spans) { if (a.s < hd.s0 || a.s > hd.s1) continue; seen.clear(); for (let i = from; i < to; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = Math.round(x * 2) + ',' + Math.round(y) + ',' + Math.round(z * 2); let q = seen.get(key); if (!q) seen.set(key, q = hd.probe(x, y, z, a.s)); const c = hd.toward(q, N.getX(i), N.getY(i), N.getZ(i)); L.setXYZW(i, c[0], c[1], c[2], q.sun); } } L.needsUpdate = true;
  }
  rails(id) {
    const M = this.mesh(), G = W.gorge[id], P = W.lines[id], pr = [[.42, 0], [.50, .07], [.58, 0], [.66, .07], [.74, 0]], at = (i, o, y) => [P[i][0] + G.R[i * 2] * o, G.F[i] + .35 + y, P[i][2] + G.R[i * 2 + 1] * o];
    for (let i = 0; i < G.n - 1; i++) { if (P[i][8][0] < .97 || P[i + 1][8][0] < .97 || P[i][4] > .4) continue; for (const sd of [-1, 1]) { if (sd > 0 && Math.floor(i / 40) % 3 === 0) continue; const N = [-G.R[i * 2] * sd, .15, -G.R[i * 2 + 1] * sd]; for (let k = 0; k < 4; k++) { const [y0, d0] = pr[k], [y1, d1] = pr[k + 1], t = [N[0], (d1 > d0 ? -.7 : .7), N[2]]; M.quad(at(i, sd * (4.75 - d0), y0), at(i + 1, sd * (4.75 - d0), y0), at(i + 1, sd * (4.75 - d1), y1), at(i, sd * (4.75 - d1), y1), t, [0, 0], [0, 0], [0, 0], [0, 0]); } const a = at(i, sd * 4.82, -.3), b = at(i, sd * 4.82, .72), c = [a[0] + G.R[i * 2 + 1] * .14, a[1], a[2] - G.R[i * 2] * .14], d = [c[0], b[1], c[2]]; M.quad(a, c, d, b, N, [0, 0], [0, 0], [0, 0], [0, 0]); } } return M.done();
  }
  update(x, z) {
    if (!this.T) return; const far = this.R.q.shadow ? 1100 : 600, c = Math.round(x / 40) * 4099 + Math.round(z / 40); if (c === this.last) return; this.last = c; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = this.kinds.map(() => 0);
    const L = this.T.rocks.filter(r => Math.hypot(r.x - x, r.z - z) < (r.big ? 1150 : far * Math.min(1, .25 + r.r / 12))).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    for (const r of L) { const k = r.m % this.kinds.length; if (n[k] >= 48) continue; M.compose(new THREE.Vector3(r.x, r.y - .08 * r.h, r.z), Q.setFromAxisAngle(up, -r.a), new THREE.Vector3(r.r, r.h * 1.08, r.r)); this.kinds[k].m.setMatrixAt(n[k]++, M); } this.kinds.forEach((k, i) => { k.m.count = k.d.count = n[i]; k.m.instanceMatrix.needsUpdate = true; });
  }
}
// how far a rock reaches towards (x, z) at height dy above its foot
export function reach(r, dy, x, z) { const p = W.rockProf?.[r.m % (W.rockProf.length || 1)]; if (!p) return r.r * .8; const h = Math.min(HN - 1, Math.max(0, Math.floor((dy / r.h * .926 + .074) * HN))), a = Math.atan2(z - r.z, x - r.x) - r.a, i = Math.floor(((a / 6.28318) % 1 + 1) % 1 * AN) % AN; return p[h * AN + i] * r.r; }
