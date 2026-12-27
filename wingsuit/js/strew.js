// Grass, bushes and broken rock along the flight line. The GPU places everything from the path texture; nothing here moves per frame
// but one number, the path point you are at.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=43';
import { W } from './world.js?v=43';
import { here } from './places.js?v=43';

export class Strew {
  constructor(R, G, a) {
    const v = x => ({ value: x }), q = R.q, hi = q.msaa > 2, ROWS = q.shadow ? hi ? 62 : 44 : 30; this.idx = v(0); this.meshes = [];
    const inst = (g0, per, rows = ROWS) => { const g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); const s = new Float32Array(rows * per * 2); for (let i = 0; i < rows * per; i++) { s[i * 2] = i % rows; s[i * 2 + 1] = Math.floor(i / rows); } g.setAttribute('slot', new THREE.InstancedBufferAttribute(s, 2)); g.instanceCount = g.full = rows * per; return g; };
    const add = (g, m, d) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; R.scene.add(o); this.meshes.push(o); if (d && q.shadow) { const s = new THREE.Mesh(g, d); s.frustumCulled = false; R.smScene.add(s); this.meshes.push(s); } };
    const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    const U = { ...G.u, uIdx: this.idx, uRows: v(ROWS), uStones: v(0), uPl: v(a.pl), uPlN: v(a.pn) }, a2c = q.msaa > 0;
    if (!W.firs) add(inst(quad, hi ? 90 : q.shadow ? 60 : 26), R.mat(S.PLANT_V, S.PLANT_F, U, { side: THREE.DoubleSide, defines: a2c ? { A2C: 1 } : {}, alphaToCoverage: a2c }), R.mat(S.PLANT_V, S.PLANT_F, U, { side: THREE.DoubleSide, defines: { DEPTH: 1 } }));
    // grass: tufts of blades, each blade a bent strip of three triangles
    const nb = hi ? 18 : q.shadow ? 14 : 9, br = hi ? 15 : q.shadow ? 12 : 8, bp = [], bi = []; for (let i = 0; i < nb; i++) { const o = i * 5; bp.push(-1, 0, i, 1, 0, i, -1, .5, i, 1, .5, i, 0, 1, i); bi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bl.setIndex(bi);
    if (!here || !(here.arid > .5)) add(inst(bl, hi ? 460 : q.shadow ? 280 : 120, br), R.mat(S.BLADE_V, S.BLADE_F, { ...G.u, uIdx: this.idx, uRows: v(br), uStones: v(5) }, { side: THREE.DoubleSide }));
    // broken rock: a ball cut by random planes, so it has the flat faces and sharp edges of frost-split stone
    for (let k = 0; k < 2; k++) {
      const g = new THREE.IcosahedronGeometry(1, hi ? 2 : 1), p = g.attributes.position; let r = 7 + k * 31; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
      for (let c = 0; c < 15; c++) { const n = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), d = .50 + rnd() * .34; for (let i = 0; i < p.count; i++) { const e = p.getX(i) * n.x + p.getY(i) * n.y + p.getZ(i) * n.z - d; if (e > 0) p.setXYZ(i, p.getX(i) - n.x * e, p.getY(i) - n.y * e, p.getZ(i) - n.z * e); } }
      g.computeVertexNormals(); g.deleteAttribute('uv'); const u = { ...G.u, uIdx: this.idx, uRows: v(ROWS), uStones: v(1 + k), uRD: v(a.rd), uRN: v(a.rn), uSnow: v(0) }, o = d => ({ defines: W.firs ? { ...d, FIRS: 1 } : d });
      add(inst(g, hi ? 9 : q.shadow ? 6 : 3), R.mat(S.STONE_V, S.ROCK_F, u, o({ BIG: 1 })), R.mat(S.STONE_V, S.DEPTH_F, u, o({ DEPTH: 1 })));
    }
  }
  // thins everything evenly on machines that are struggling (k: 0..1)
  thin(k) { if (k !== this.k) { this.k = k; for (const m of this.meshes) m.geometry.instanceCount = Math.round(m.geometry.full * k); } }
  update(idx) { this.idx.value = Math.max(0, idx - 3); }
}
