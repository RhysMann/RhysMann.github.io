import * as THREE from 'three';
import * as S from './shaders.js';

const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
export const SUITS = [ // base, main panel, accent: strong dyes, as linear light
  { name: 'Matterhorn', need: 0, c: [[.2404, .0035, .0029], [.4223, .1298, .0035], [.0035, .0642, .2095]] },
  { name: 'Glacier', need: 1, c: [[.0016, .0509, .2612], [.0063, .2404, .2927], [.3894, .3569, .0379]] },
  { name: 'Edelweiss', need: 3, c: [[.3461, .3461, .3246], [.0045, .1494, .0465], [.3894, .0379, .1202]] },
  { name: 'Föhn', need: 5, c: [[.4113, .0824, .0022], [.1298, .0045, .1592], [.4168, .2927, .0063]] },
  { name: 'Aletsch', need: 8, c: [[.0016, .1494, .1592], [.4004, .0465, .0337], [.3894, .3353, .0465]] },
  { name: 'Gold Vreneli', need: 12, c: [[.3894, .1994, .0063], [.1592, .0035, .0175], [.0063, .0824, .1692]] },
];

// The pilot is sculpted and draped beforehand (tools/scans/flyer.py): real folds, sewn ribs, pack, helmet, gloves, boots
let GEO = null, LITE = null, CLOTH = null;
const read = b => { const [nv, ni] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry(); let o = 8; const at = (T, n, k, nm, f) => { const a = new T(b, o, nv * n); o += a.byteLength; g.setAttribute(k, new THREE.BufferAttribute(f ? Float32Array.from(a, f) : a, n, !!nm)); }; at(Int16Array, 3, 'position', 0, v => v / 25000); at(Int16Array, 2, 'aL', 0, v => v / 25000); at(Int8Array, 3, 'normal', 1); at(Uint8Array, 1, 'mat'); at(Uint8Array, 1, 'aAo', 1); at(Uint8Array, 1, 'aS', 1); o = Math.ceil(o / 4) * 4; g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, o, ni), 1)); return g; };
export async function loadFlyer(lite) { const f = async n => { const r = await fetch('assets/' + n + '?v=14'); if (!r.ok) throw new Error('Could not load ' + n); return read(await r.arrayBuffer()); }; const cl = fetch('assets/cloth.webp?v=16').then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(b => { CLOTH = new THREE.Texture(b); CLOTH.flipY = false; CLOTH.generateMipmaps = true; CLOTH.minFilter = THREE.LinearMipmapLinearFilter; CLOTH.anisotropy = 8; CLOTH.needsUpdate = true; }); [GEO, LITE] = await Promise.all([lite ? null : f('flyer.bin'), f('flyer_s.bin')]); GEO ||= LITE; await cl; }
function canopyGeometry() {
  const P = [], M = [], A = [], I = [], nx = 63, nz = 14; let k = 0;
  for (const s of [1, -1]) { const o = k; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, a = u * 1.02, R = 4.3, t = j / nz, cell = Math.abs(Math.sin(i / 7 * Math.PI)); const th = .34 * Math.pow(t, .45) * (1 - t) * 1.9 * (s > 0 ? .75 + .4 * cell : .35), r = R + th * s; P.push(Math.sin(a) * r, Math.cos(a) * r - R + 5.6, (t - .4) * 2.5 * (1 - .12 * u * u)); M.push(5); A.push(1); k++; } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i; s > 0 ? I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2) : I.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const L = .012; for (let i = 0; i <= 8; i++) for (const z of [-.7, .4]) { const a = (i / 8 * 2 - 1) * 1.0, x = Math.sin(a) * 4.3, y = Math.cos(a) * 4.3 + 1.3, sx = Math.sign(x) * .16; for (const [px, py, pz] of [[sx - L, .2, -.3], [sx + L, .2, -.3], [x + L, y, z], [x - L, y, z]]) { P.push(px, py, pz); M.push(4); A.push(1); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('mat', new THREE.Float32BufferAttribute(M, 1)); g.setAttribute('aAo', new THREE.Float32BufferAttribute(A, 1)); return g;
}

export class Flyer {
  constructor(R, ghost = false, lite = ghost) {
    const v = x => ({ value: x }), col = () => v(new THREE.Vector3()); this.ghost = ghost;
    this.u = { uC1: col(), uC2: col(), uC3: col(), uRel: v(50), uGhost: v(ghost ? .9 : 0), uSheen: v(.02), uFlut: v(1), uSpread: v(0), uCloth: v(CLOTH), uLK: v(0), uLS: v(0), uLR: v(new THREE.Vector3(1, 0, 0)), uLP: v([0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3())) };
    const g = lite ? LITE : GEO, o = ghost ? { transparent: true, depthWrite: false, blending: THREE.NormalBlending } : { side: THREE.DoubleSide };
    this.obj = new THREE.Group(); this.obj.rotation.order = 'YXZ'; this.body = new THREE.Mesh(g, R.mat(S.MESH_V, S.SUIT_F, this.u, { defines: { SUIT: 1, FLY: 1 }, ...o })); this.body.scale.setScalar(1.17); this.body.frustumCulled = false; this.obj.add(this.body); if (ghost) this.body.renderOrder = 20;
    if (!ghost) {
      this.canopy = new THREE.Mesh(canopyGeometry(), R.mat(S.MESH_V, S.SUIT_F, this.u, { side: THREE.DoubleSide })); this.canopy.visible = false; this.canopy.frustumCulled = false; this.obj.add(this.canopy);
      this.sh = new THREE.Group(); this.sh.rotation.order = 'YXZ'; const dm = d => R.mat(S.MESH_V, S.DEPTH_F, this.u, { defines: d, side: THREE.DoubleSide }); this.shB = new THREE.Mesh(LITE, dm({ SUIT: 1, FLY: 1, DEPTH: 1 })); this.shB.scale.setScalar(1.17); this.shC = new THREE.Mesh(this.canopy.geometry, dm({ DEPTH: 1 })); this.shB.frustumCulled = this.shC.frustumCulled = false; this.sh.add(this.shB, this.shC); R.smScene.add(this.sh);
    }
    R.scene.add(this.obj); this.suit(0);
  }
  suit(i) { this.set(SUITS[i].c); }
  set(c) {['uC1', 'uC2', 'uC3'].forEach((k, j) => this.u[k].value.set(...c[j])); this.color = c[0]; }
  sync() { if (this.sh) { this.sh.position.copy(this.obj.position); this.sh.quaternion.copy(this.obj.quaternion); this.shB.quaternion.copy(this.body.quaternion); this.shB.visible = this.body.visible && this.obj.visible; this.shC.visible = this.canopy.visible && this.obj.visible; this.shC.scale.copy(this.canopy.scale); } }
}
