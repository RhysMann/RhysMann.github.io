// The corridor you fly through: real vertical cliffs, rivers, ice and road, drawn as one strip that follows
// the flight line. The shape comes from canyon.js, the rock relief from photo-scanned cliffs (tools/scans).
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=40';
import { W } from './world.js?v=40';

const SPAN = 16; // path points (6 m) per piece
const LODS = [[72, 84, 3], [26, 40, 5], [10, 18, 14]]; // steps along, steps up, number of pieces
export class Gorge {
  constructor(R) {
    this.R = R; this.u = { uHD: { value: new THREE.Vector2() }, uPath: { value: null }, uPN: { value: 1 }, uKD: { value: W.tex.kd }, uKN: { value: W.tex.kn }, uKG: { value: W.tex.grain }, uMD: R.terrU.uMD, uMN: R.terrU.uMN, uSat: R.terrU.uSat, uRD: { value: W.tex.road }, uSnowLine: R.terrU.uSnowLine, uHi: R.terrU.uHi };
    const mk = depth => R.mat(S.GORGE_V, depth ? S.DEPTH_F : S.GORGE_F, this.u, { side: THREE.DoubleSide, defines: depth ? { DEPTH: 1 } : {} }), m = mk(false), md = mk(true);
    this.sets = LODS.map(([nx, ny, cnt], l) => {
      const g = new THREE.InstancedBufferGeometry(), p = [], id = [], nf = Math.max(3, ny >> 3), nc = Math.max(2, ny >> 4), row = []; for (let i = 0; i <= nf; i++) row.push(i / nf); for (let i = 1; i <= ny; i++) row.push(1 + i / ny); for (let i = 1; i <= nc; i++) row.push(2 + i / nc);
      for (const sd of [0, 1]) { const b = p.length / 3; for (let i = 0; i <= nx; i++) for (const v of row) p.push(i / nx, v, sd); const h = row.length; for (let i = 0; i < nx; i++) for (let j = 0; j < h - 1; j++) { const a = b + i * h + j; id.push(a, a + 1, a + h, a + 1, a + h + 1, a + h); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); const at = new THREE.InstancedBufferAttribute(new Float32Array(cnt), 1); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('start', at); g.instanceCount = 0;
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -1; R.scene.add(o); if (l < 2) { const d = new THREE.Mesh(g, md); d.frustumCulled = false; (R.smScene || { add: q => R.shadowMeshes.push(q) }).add(d); } return { g, at, cnt, o };
    });
  }
  set(id) {
    const G = W.gorge[id]; if (this.id === id) return; this.id = id; this.G = G; this.u.uPath.value?.dispose();
    const t = new THREE.DataTexture(G.tex, G.n, 4, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; this.u.uPath.value = t; this.u.uPN.value = G.n; const P = W.lines[id];
    this.live = []; for (let c = 0; c * SPAN < G.n - 1; c++) { let on = false; for (let i = c * SPAN; i <= Math.min(G.n - 1, (c + 1) * SPAN); i++) if (P[i][4] > .03 || P[i][8][0] > .03) on = true; this.live.push(on); }
  }
  update(idx) {
    if (!this.G) return; let c = Math.floor(idx / SPAN) - 1; const f = idx / SPAN - Math.floor(idx / SPAN); if (f > .6) c++;
    for (const s of this.sets) { let k = 0; for (let i = 0; i < s.cnt; i++, c++) if (c >= 0 && this.live[c]) s.at.array[k++] = c * SPAN; s.g.instanceCount = k; s.o.visible = k > 0; s.at.needsUpdate = true; }
  }
  // nearest path point to a camera that roams freely
  find(x, z) { const P = W.lines[this.id]; let b = 0, d = 1e18; for (let i = 0; i < P.length; i += 3) { const q = (P[i][0] - x) ** 2 + (P[i][2] - z) ** 2; if (q < d) { d = q; b = i; } } return b; }
}
