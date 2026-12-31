// Broken rock and dead wood along the flight line, and plants on the canyon walls. The floor itself stays bare: no grass, no bushes. The GPU places everything from the path texture; nothing here moves per frame
// but one number, the path point you are at.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=65';
import { W } from './world.js?v=65';
import { here } from './places.js?v=65';

export class Strew {
  constructor(R, G, a) {
    const v = x => ({ value: x }), q = R.q, hi = q.msaa > 2, ROWS = q.shadow ? hi ? 62 : 44 : 30; this.idx = v(0); this.meshes = [];
    const inst = (g0, per, rows = ROWS) => { const g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); const s = new Float32Array(rows * per * 2); for (let i = 0; i < rows * per; i++) { s[i * 2] = i % rows; s[i * 2 + 1] = Math.floor(i / rows); } g.setAttribute('slot', new THREE.InstancedBufferAttribute(s, 2)); g.instanceCount = g.full = rows * per; return g; };
    const add = (g, m, d) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; R.scene.add(o); this.meshes.push(o); if (d && q.shadow) { const s = new THREE.Mesh(g, d); s.frustumCulled = false; R.smScene.add(s); this.meshes.push(s); } };
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const U = { ...G.u, uIdx: this.idx, uRows: v(ROWS), uStones: v(0), uPl: v(a.pl), uPlN: v(a.pn) }, a2c = q.msaa > 0;
    add(inst(quad, hi ? 90 : q.shadow ? 60 : 26), R.mat(S.PLANT_V, S.PLANT_F, U, { side: THREE.DoubleSide, defines: a2c ? { A2C: 1 } : {}, alphaToCoverage: a2c }), R.mat(S.PLANT_V, S.PLANT_F, U, { side: THREE.DoubleSide, defines: { DEPTH: 1 } }));
    // scanned stones, fallen trunks and dead branches, all on one picture (tools/scans/debris.py)
    const D = a.deb, n = new Uint32Array(D, 0, 1)[0], head = new Uint32Array(D, 4, n * 3); let o = 4 + n * 12, x = o; for (let i = 0; i < n; i++) x += head[i * 3] * 32;
    for (let k = 0; k < n; k++) {
      const [nv, ni, cell] = head.subarray(k * 3, k * 3 + 3), g = new THREE.BufferGeometry(), ib = new THREE.InterleavedBuffer(new Float32Array(D, o, nv * 8), 8); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(D, x, ni), 1)); o += nv * 32; x += ni * 2;
      const wood = cell > 1; if (!q.shadow && !wood && k % 3) continue; if (wood && here && here.arid > .5) continue;
      const u = { ...G.u, uIdx: this.idx, uRows: v(ROWS), uStones: v(10 + k), uRD: v(a.dd), uRN: v(a.dn), uSnow: v(0) }, d = cell === 2 ? { WOOD: 1, LOG: 1 } : wood ? { WOOD: 1 } : {};
      add(inst(g, wood ? cell === 2 ? 1 : 2 : hi ? 5 : q.shadow ? 3 : 4), R.mat(S.STONE_V, S.ROCK_F, u, { defines: { ...d, SCAN: 1 } }), R.mat(S.STONE_V, S.DEPTH_F, u, { defines: { ...d, DEPTH: 1 } }));
    }
  }
  // thins everything evenly on machines that are struggling (k: 0..1)
  thin(k) { if (k !== this.k) { this.k = k; for (const m of this.meshes) m.geometry.instanceCount = Math.round(m.geometry.full * k); } }
  update(idx) { this.idx.value = Math.max(0, idx - 3); }
}
