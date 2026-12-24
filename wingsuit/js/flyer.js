import * as THREE from 'three';
import * as S from './shaders.js';

const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
export const SUITS = [
  { name: 'Matterhorn', need: 0, c: [[.120, .0035, .005], [.015, .0155, .018], [.006, .006, .007]] },
  { name: 'Glacier', need: 1, c: [[.0072, .0383, .0990], [.1260, .1650, .1800], [.1650, .1650, .1650]] },
  { name: 'Edelweiss', need: 3, c: [[.1560, .1560, .1500], [.0158, .0585, .0270], [.2250, .1260, .0090]] },
  { name: 'Föhn', need: 5, c: [[.2340, .0585, .0054], [.0099, .0099, .0126], [.2475, .1710, .0180]] },
  { name: 'Aletsch', need: 8, c: [[.0054, .0630, .0720], [.2475, .0675, .0495], [.0054, .0099, .0203]] },
  { name: 'Gold Vreneli', need: 12, c: [[.1890, .1080, .0203], [.0099, .0090, .0081], [.2520, .1935, .0720]] },
];

// Capsules (x1,z1,x2,z2,r1,r2) unioned into a height-field body: torso, arms, legs
const CAPS = [[0, -.60, 0, .12, .165, .145], [0, -.52, .17, -.52, .14, .098], [.17, -.53, .56, -.40, .092, .070], [.56, -.40, .93, -.24, .067, .046], [.07, .10, .15, .50, .122, .092], [.15, .50, .24, .93, .087, .058]];
const halfWidth = z => z < -.46 ? lerp(.10, .30, ss(-.70, -.46, z)) : z < -.22 ? lerp(.30, .97, (z + .46) / .24) : z < .30 ? lerp(.97, .245, Math.pow((z + .22) / .52, .72)) : lerp(.245, .44, ss(.30, .96, z));
function thick(x, z, W) {
  let s = 0; for (const [x1, z1, x2, z2, r1, r2] of CAPS) { const dx = x2 - x1, dz = z2 - z1, t = Math.min(1, Math.max(0, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t), r = lerp(r1, r2, t); if (d < r) { const y = Math.sqrt(r * r - d * d); s = Math.hypot(s * .55, y) > s ? Math.max(s, y) + Math.min(s, y) * .10 : s; } }
  const e = Math.max(0, 1 - (x / W) ** 2), m = .021 * Math.pow(e, .35) * (1 + .30 * Math.abs(Math.sin(x * 40)));
  return Math.max(s, m) + Math.min(s, m) * .4;
}

export function suitGeometry() {
  const P = [], N = [], M = [], A = [], I = []; let k = 0;
  const nz = 96, nx = 72, z0 = -.70, z1 = .97;
  for (const side of [1, -1]) {
    const base = k; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const z = lerp(z0, z1, j / nz), W = halfWidth(z), u = i / nx * 2 - 1, x = Math.sign(u) * Math.pow(Math.abs(u), .9) * W, f = Math.min(1, j / 5, (nz - j) / 3), edge = Math.pow(Math.max(0, 1 - Math.abs(u) ** 8), .5);
      const y = thick(Math.abs(x), z, W) * f * edge * (side > 0 ? 1 : .72), arch = .05 * (1 - (x / .97) ** 2) - .02;
      P.push(x, y * side + arch, z); M.push(0); A.push(side > 0 ? 1 : .8); N.push(0, side, 0); k++;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; side > 0 ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); }
  }
  const add = (g, mat, ao = 1) => { g = g.index ? g : g; const p = g.attributes.position, o = k; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(0, 1, 0); M.push(mat); A.push(ao); k++; } for (const i of g.index.array) I.push(o + i); };
  const ell = (sx, sy, sz, x, y, z, mat, a = 28, b = 20) => { const g = new THREE.SphereGeometry(1, a, b); g.scale(sx, sy, sz); g.translate(x, y, z); add(g, mat); };
  ell(.118, .132, .158, 0, .075, -.815, 1); ell(.108, .080, .075, 0, .045, -.905, 2); ell(.075, .055, .06, 0, -.030, -.860, 1); // helmet, visor, chin bar
  ell(.018, .022, .035, .115, .13, -.83, 4, 10, 8); // action cam
  const pack = new THREE.BoxGeometry(.27, .13, .47, 20, 10, 24), pp = pack.attributes.position; for (let i = 0; i < pp.count; i++) { let x = pp.getX(i) / .135, y = pp.getY(i) / .065, z = pp.getZ(i) / .235; const l = Math.pow(Math.abs(x) ** 5 + Math.abs(y) ** 5 + Math.abs(z) ** 5, .2) || 1; pp.setXYZ(i, x / l * .128, y / l * .065 * (1 - .35 * z * z) + .188 - z * .022 - x * x * .018, z / l * .235 - .20); } add(pack, 3);
  for (const s of [1, -1]) { ell(.034, .019, .044, s * .945, .024, -.285, 4, 16, 10); ell(.013, .013, .034, s * .915, .02, -.315, 4, 10, 8); ell(.036, .040, .074, s * .243, .018, .985, 4, 18, 12); ell(.030, .024, .050, s * .245, -.012, 1.045, 4, 14, 10); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  for (let s = 0; s < 2; s++) for (let j = 3; j < nz - 2; j++) for (let i = 3; i < nx - 2; i++) { const o = s * (nz + 1) * (nx + 1), at = (a, b) => P[(o + b * (nx + 1) + a) * 3 + 1] * (s ? -1 : 1), c = (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4 - at(i, j); A[o + j * (nx + 1) + i] *= Math.min(1.05, Math.max(.35, 1 - c * 34)); }
  g.setAttribute('mat', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(A, 1)); return g;
}
function canopyGeometry() {
  const P = [], M = [], A = [], I = [], nx = 63, nz = 14; let k = 0;
  for (const s of [1, -1]) { const o = k; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, a = u * 1.02, R = 4.3, t = j / nz, cell = Math.abs(Math.sin(i / 7 * Math.PI)); const th = .34 * Math.pow(t, .45) * (1 - t) * 1.9 * (s > 0 ? .75 + .4 * cell : .35), r = R + th * s; P.push(Math.sin(a) * r, Math.cos(a) * r - R + 5.6, (t - .4) * 2.5 * (1 - .12 * u * u)); M.push(5); A.push(1); k++; } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i; s > 0 ? I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2) : I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const L = .012; for (let i = 0; i <= 8; i++) for (const z of [-.7, .4]) { const a = (i / 8 * 2 - 1) * 1.0, x = Math.sin(a) * 4.3, y = Math.cos(a) * 4.3 + 1.3, sx = Math.sign(x) * .16; for (const [px, py, pz] of [[sx - L, .2, -.3], [sx + L, .2, -.3], [x + L, y, z], [x - L, y, z]]) { P.push(px, py, pz); M.push(4); A.push(1); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('mat', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(A, 1)); return g;
}

export class Flyer {
  constructor(R, ghost = false) {
    const v = x => ({ value: x }), col = () => v(new THREE.Vector3()); this.ghost = ghost;
    this.u = { uC1: col(), uC2: col(), uC3: col(), uRel: v(50), uGhost: v(ghost ? .9 : 0), uSheen: v(.02), uFlut: v(1), uSpread: v(0) };
    const g = suitGeometry(), o = ghost ? { transparent: true, depthWrite: false, blending: THREE.NormalBlending } : { side: THREE.DoubleSide };
    this.obj = new THREE.Group(); this.obj.rotation.order = 'YXZ'; this.body = new THREE.Mesh(g, R.mat(S.MESH_V, S.SUIT_F, this.u, { defines: { SUIT: 1 }, ...o })); this.body.scale.setScalar(1.08); this.body.frustumCulled = false; this.obj.add(this.body); if (ghost) this.body.renderOrder = 20;
    if (!ghost) {
      this.canopy = new THREE.Mesh(canopyGeometry(), R.mat(S.MESH_V, S.SUIT_F, this.u, { side: THREE.DoubleSide })); this.canopy.visible = false; this.canopy.frustumCulled = false; this.obj.add(this.canopy);
      this.sh = new THREE.Group(); this.sh.rotation.order = 'YXZ'; const dm = d => R.mat(S.MESH_V, S.DEPTH_F, this.u, { defines: d, side: THREE.DoubleSide }); this.shB = new THREE.Mesh(g, dm({ SUIT: 1, DEPTH: 1 })); this.shB.scale.setScalar(1.08); this.shC = new THREE.Mesh(this.canopy.geometry, dm({ DEPTH: 1 })); this.shB.frustumCulled = this.shC.frustumCulled = false; this.sh.add(this.shB, this.shC); R.smScene.add(this.sh);
    }
    R.scene.add(this.obj); this.suit(0);
  }
  suit(i) { this.set(SUITS[i].c); }
  set(c) {['uC1', 'uC2', 'uC3'].forEach((k, j) => this.u[k].value.set(...c[j])); this.color = c[0]; }
  sync() { if (this.sh) { this.sh.position.copy(this.obj.position); this.sh.quaternion.copy(this.obj.quaternion); this.shB.quaternion.copy(this.body.quaternion); this.shB.visible = this.body.visible && this.obj.visible; this.shC.visible = this.canopy.visible && this.obj.visible; this.shC.scale.copy(this.canopy.scale); } }
}
