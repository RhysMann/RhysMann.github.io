import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=65';
import { spruce, fir } from './spruce.js?v=65';
import { W, HALF, N, PX, FN, FPX, TREE_CELL, height, treeAt, hash3 } from './world.js?v=65';

const V3 = (...a) => new THREE.Vector3(...a);
// mp: millions of pixels drawn each frame, out: millions shown after the frames are combined
export const QUALITY = {
  low: { mp: .5, out: 1, msaa: 0, shade: 1024, near: 0, far: 900, cloud: 0, shadow: false, grid: 1.9, hi: 0, fir3: 38 },
  medium: { mp: .85, out: 1.7, msaa: 2, shade: 1024, near: 150, far: 1300, cloud: 20, shadow: true, grid: 1.6, hi: 1, fir3: 62 },
  high: { mp: 2.1, out: 4.2, msaa: 4, shade: 2048, near: 190, far: 1800, cloud: 34, shadow: true, grid: 1.35, hi: 1, fir3: 95 },
};
const HAL = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
// Lighting setups. az: 0 = north, 90 = east. Sun and sky colours are derived from the atmosphere model.
export const MOODS = {
  morning: { sk: 1.25, el: 30, sky: 1, src: 34, az: 112, turb: 1.3, haze: 4.5e-5, cl: [.53, .85], cy: [2750, 3500], cirrus: .7, exp: .27, sat: 1.10, con: 0, ts: [0, .1, .25], th: [.3, .1, -.15] },
  afternoon: { sk: 1.35, el: 47, sky: 0, src: 47.9, az: 238, turb: .8, haze: 2.6e-5, cl: [.55, .9], cy: [3000, 4100], cirrus: .5, exp: .24, sat: 1.10, con: 0, ts: [0, .08, .18], th: [.15, .06, -.08] },
  noon: { el: 47, sky: 0, src: 47.9, lift: .36, az: 212, turb: .7, haze: 2.0e-5, cl: [.56, .9], cy: [2900, 3700], cirrus: .45, exp: .19, sat: 1.10, con: 0, ts: [0, .08, .18], th: [.1, .05, -.05] },
  golden: { sk: 1.6, el: 24, sky: 2, src: 12.9, az: 252, turb: 1.5, haze: 4.2e-5, cl: [.53, .9], cy: [2700, 3500], cirrus: .9, exp: .31, sat: 1.10, con: 0, ts: [0, .08, .28], th: [.42, .12, -.22] },
  // the detailed gorge's own hours: the sun stands where its light was baked
  gRise: { sk: 1.5, el: 24, sky: 2, src: 12.9, az: 75, turb: 1.7, haze: 6.5e-5, cl: [.54, .9], cy: [2700, 3500], cirrus: .9, exp: .31, sat: 1.1, con: 0, ts: [0, .06, .25], th: [.35, .14, -.12] },
  gSet: { sk: 1.9, el: 17, sky: 2, src: 12.9, az: 248, turb: 2.2, haze: 8.5e-5, cl: [.53, .9], cy: [2700, 3500], cirrus: 1, exp: .33, sat: 1.1, con: 0, ts: [.05, 0, .30], th: [.55, .12, -.30] },
  gLate: { side: 1, sk: 1.7, el: 17, sky: 0, src: 47.9, lift: .36, az: 248, turb: .9, haze: 3.0e-5, cl: [.55, .88], cy: [2900, 3900], cirrus: 0, exp: .31, sat: 1.0, con: 0, ts: [0, .03, .10], th: [.10, .04, -.06] },
  gDusk: { sk: 1.5, el: 17, sky: 3, src: 7.8, az: 248, turb: 1.8, haze: 7e-5, cl: [.54, .85], cy: [1900, 2500], cirrus: 1.1, exp: .42, sat: 1.1, con: 0, ts: [.12, 0, .45], th: [.45, 0, .12] },
  gStorm: { storm: 1, el: 47, sky: 3, src: 7.8, az: 212, turb: 2, haze: 1.5e-4, cl: [.5, .9], cy: [1900, 2700], cirrus: 0, exp: .34, sat: 1.12, con: 0, ts: [-.05, .02, .16], th: [-.02, .04, .10] },
  gNight: { el: 47, sky: 1, src: 34, az: 212, turb: .7, haze: 3e-5, cl: [.56, .9], cy: [2900, 3700], cirrus: .45, exp: .19, sat: 1, con: 0, ts: [0, 0, 0], th: [0, 0, 0] },
  alpenglow: { sk: 1.7, el: 11, sky: 3, src: 7.8, az: 303, turb: 1.3, haze: 3.2e-5, cl: [.54, .85], cy: [1900, 2500], cirrus: 1.1, exp: .46, sat: 1.10, con: 0, ts: [.02, .05, .35], th: [.5, .06, -.12] },
};

// ---- small CPU port of the sky integral, used for sun colour + ambient ----
const RG = 6360e3, RA = 6440e3, bR = [5.802e-6, 13.558e-6, 33.1e-6], bO = [.65e-6, 1.881e-6, .085e-6];
function transmittance(alt, dirY, turb) {
  const o = RG + alt, b = o * dirY, L = -b + Math.sqrt(b * b - o * o + RA * RA), n = 60; let r = 0, m = 0, z = 0;
  for (let i = 0; i < n; i++) { const t = (i + .5) / n * L, h = Math.max(0, Math.sqrt(o * o + t * t + 2 * o * t * dirY) - RG), d = L / n; r += Math.exp(-h / 8000) * d; m += Math.exp(-h / 1200) * d; z += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * d; }
  return bR.map((k, i) => Math.exp(-(k * r + 4.4e-6 * turb * m + bO[i] * z)));
}

const clampF = v => v > 0 ? Math.min(v, 6e4) : 0;
export class Renderer {
  constructor(canvas, q) {
    this.quality = q;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false; r.capabilities.maxTextures = r.getContext().getParameter(r.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS); // the 16 a phone allows are per stage; three counts both together
    if (!r.getContext().getExtension('EXT_color_buffer_float') && !r.getContext().getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot render to floating-point targets.');
    this.cam = new THREE.PerspectiveCamera(70, 1, 1, 90000); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.q = { ...QUALITY[q] }; this.scale = 1; this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fs.frustumCulled = false;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.frame = 0; this.shadowMeshes = [];
    const t = W.tex, v = x => ({ value: x });
    this.U = { uDim: { value: 1 }, uBack: v(new THREE.Vector3()), uMouth: v([new THREE.Vector3(), new THREE.Vector3()]), uH: v(t.h), uHF: v(t.hf), uDet: v(t.det), uNoise: v(t.noise), uMask: v(t.mask), uBase: v(null), uBaseF: v(null), uShade: v(null), uSky: v(null),
      uSun: v(V3(0, 1, 0)), uSunCol: v(V3()), uAmb: v(V3()), uBounce: v(V3()), uCam: v(V3()), uTime: v(0), uHazeK: v(5e-5), uStorm: v(0), uCloudShadow: v(.5),
      uSM: v(null), uSMat: v(new THREE.Matrix4()), uSMOn: v(0) };
    this.post = { exp: 1, mb: 1, flash: 0, hurt: 0, ca: .012, desat: 0 };
    this.bakeBase(); this.buildSky(); this.buildTerrain(); this.buildTrees(); this.buildChalets(); this.buildFalls(); this.buildShadow(); this.buildPost();
  }
  mat(vs, fs, uniforms = {}, o = {}) { return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...this.U, ...uniforms }, ...o }); }
  rt(w, h, o = {}) { return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o }); }
  pass(mat, target) { this.fs.material = mat; this.r.setRenderTarget(target); this.r.render(this.fs, this.fsCam); }

  bakeBase() {
    const u = { uT: { value: null }, uPx: { value: 0 }, uN: { value: 0 }, uAO: { value: 2.5 } }, m = new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: S.BAKE_BASE, uniforms: u, depthTest: false });
    const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: this.quality === 'high' ? 8 : 4 };
    const a = this.rt(N, N, o), b = this.rt(FN, FN, o);
    u.uT.value = W.tex.h; u.uPx.value = PX; u.uN.value = N; this.pass(m, a);
    u.uT.value = W.tex.hf; u.uPx.value = FPX; u.uN.value = FN; u.uAO.value = 1.5; this.pass(m, b);
    this.U.uBase.value = a.texture; this.U.uBaseF.value = b.texture; m.dispose();
  }
  setMood(name) {
    if (this.moodName === name) return; this.moodName = name; const m = this.mood = MOODS[name], U = this.U, R = Math.PI / 180, own = m.side && this.face != null, e = (own ? 42 : m.el) * R, a = (own ? this.face : m.az) * R;
    U.uSun.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)); const E = 22;
    const T = transmittance(2200, Math.sin(e), m.turb); U.uSunCol.value.set(...T).multiplyScalar(E / Math.PI); this.sun0 = U.uSunCol.value.clone();
    if (!this.skyRT) { this.skyRT = this.rt(384, 192, { wrapS: THREE.RepeatWrapping, type: THREE.HalfFloatType }); this.skyMat = new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: S.SKYLUT, uniforms: { uSun: U.uSun, uE: { value: E }, uTurb: { value: 1 }, uGrey: { value: 0 } }, depthTest: false }); }
    this.skyMat.uniforms.uTurb.value = m.turb; this.skyMat.uniforms.uGrey.value = m.storm ? .85 : 0; U.uStorm.value = m.storm ? 1 : 0; this.pass(this.skyMat, this.skyRT); U.uSky.value = this.skyRT.texture;
    // ambient = cosine-weighted average of the sky we just rendered
    const buf = new Uint16Array(384 * 192 * 4), amb = [0, 0, 0]; let w = 0; this.r.readRenderTargetPixels(this.skyRT, 0, 0, 384, 192, buf);
    if (!buf.some(v => v)) { const g = this.r.getContext(), F = new Float32Array(buf.length); this.r.setRenderTarget(this.skyRT); g.readPixels(0, 0, 384, 192, g.RGBA, g.FLOAT, F); F.forEach((v, i) => { buf[i] = THREE.DataUtils.toHalfFloat(clampF(v)); }); } // some phone chips only hand back full floats
    for (let y = 97; y < 192; y += 3) { const s = (y + .5) / 96 - 1, el = s * s * Math.PI / 2, k = Math.sin(el) * Math.cos(el) * s; for (let x = 0; x < 384; x += 8) { const o = (y * 384 + x) * 4; for (let c = 0; c < 3; c++) amb[c] += Math.min(THREE.DataUtils.fromHalfFloat(buf[o + c]), 12) * k; w += k; } }
    U.uAmb.value.set(...amb).multiplyScalar(3.3 / w); const s = U.uSunCol.value, A = U.uAmb.value;
    U.uBounce.value.set(s.x * .17 * Math.sin(e) + A.x * .3, s.y * .17 * Math.sin(e) + A.y * .3, s.z * .15 * Math.sin(e) + A.z * .3);
    // skylight in photographs is far less blue than single scattering predicts
    for (const k of [U.uAmb.value, U.uBounce.value]) { const l = k.x * .2126 + k.y * .7152 + k.z * .0722; k.lerp(V3(l * 1.02, l, l * .95), .60); }
    U.uHazeK.value = m.haze; U.uCloudShadow.value = m.storm ? 0 : .55; { const u = this.sky.material.uniforms; u.uSkyT.value = W.tex.sky[m.sky]; u.uSkyA.value.set(a > Math.PI ? a - 2 * Math.PI : a, e, m.src * R, m.lift || 0); let t = [0, 0, 0], n = 0; for (let y = 140; y < 170; y += 5) for (let x = 0; x < 384; x += 16) { const o = (y * 384 + x) * 4; for (let c = 0; c < 3; c++) t[c] += Math.min(6, THREE.DataUtils.fromHalfFloat(buf[o + c])); n++; } const l = (t[0] * .2126 + t[1] * .7152 + t[2] * .0722) / n; u.uSkyK.value.setScalar(l * (m.sk || 1.15)); }
    this.cloudMat.uniforms.uCl.value.set(m.cl[0], m.cl[1], 0); this.cloudMat.uniforms.uCloudY.value.set(...m.cy);
    if (!this.shadeRT) { this.shadeRT = this.rt(this.q.shade, this.q.shade); this.shadeMat = this.mat(S.FSV, S.BAKE_SHADE, {}, { depthTest: false }); }
    U.uShade.value = null; this.pass(this.shadeMat, this.shadeRT); U.uShade.value = this.shadeRT.texture;
    if (this.house) this.house.material.uniforms.uNight.value = m.el < 8 ? 1.6 : m.el < 16 ? .5 : 0;
  }
  buildSky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat(S.SKY_V, S.SKY_F, { uSkyT: { value: W.tex.sky[0] }, uSkyA: { value: new THREE.Vector4() }, uSkyK: { value: V3(1, 1, 1) }, uSkyLo: { value: V3(1, 1, 1) }, uSkyHi: { value: V3(1, 1, 1) }, uClear: { value: 1 }, uBolt: { value: new THREE.Vector4(0, 0, -1, 0) }, uSeed: { value: 0 } }, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 5; this.scene.add(this.sky);
  }
  buildTerrain() {
    const n = 160, H = n / 2, grid = hole => {
      const p = [], id = [], map = new Int32Array((n + 1) ** 2).fill(-1); let k = 0;
      const vtx = (i, j) => { const o = j * (n + 1) + i; if (map[o] < 0) { map[o] = k++; p.push(i - H, j - H, 0); } return map[o]; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = i - H + .5, y = j - H + .5; if (hole && Math.abs(x) < H / 2 - 2 && Math.abs(y) < H / 2 - 2) continue;
        const a = vtx(i, j), b = vtx(i + 1, j), c = vtx(i, j + 1), d = vtx(i + 1, j + 1); (i + j) & 1 ? id.push(a, c, b, b, c, d) : id.push(a, c, d, a, d, b);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); return g;
    };
    const g0 = grid(false), g1 = grid(true), t = W.tex; this.levels = [];
    const shared = { uSat: { value: t.sat }, uSatF: { value: t.satf }, uMD: { value: t.md }, uMN: { value: t.mn }, uKD: { value: t.kd }, uKN: { value: t.kn }, uKG: { value: t.grain }, uCan: { value: this.q.far }, uSnow: { value: t.snow }, uSnowLine: { value: 3000 }, uHi: { value: this.q.hi } };
    this.terrU = shared;
    for (let l = 0; l < 10; l++) {
      const m = this.mat(S.TERR_V, S.TERR_F, { ...shared, uS: { value: 0 }, uLv: { value: l }, uC: { value: new THREE.Vector2() } }, { defines: { ...(W.firs && { FIRS: 1 }), ...(this.quality !== 'high' && { LITE: 1 }) } });
      const o = new THREE.Mesh(l ? g1 : g0, m); o.frustumCulled = false; o.renderOrder = 4.5 + l * .01; /* after everything that stands on it: hidden ground costs nothing */ this.scene.add(o); this.levels.push(o);
    }
  }
  // only the trees in view, nearest shapes in full; places come from the same lattice the GPU uses
  updateFirs() {
    const c = this.cam.position, R = this.q.fir3 + 12, e = this.cam.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1, full = this.q.fir3 < 50 ? W.firs ? 20 : 14 : 26, half = Math.min(1.45, Math.atan(Math.tan(this.cam.fov * .00873) * this.cam.aspect) + .12), cs = Math.cos(half);
    if (this.firAt.size > 6000) this.firAt.clear(); for (const f of this.firs) f.c = 0; const see = [];
    const steep = Math.abs(e[9]) > .6, i0 = Math.floor((c.x - R) / TREE_CELL), i1 = Math.floor((c.x + R) / TREE_CELL), j0 = Math.floor((c.z - R) / TREE_CELL), j1 = Math.floor((c.z + R) / TREE_CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = i * 65536 + j; let t = this.firAt.get(k); if (t === undefined) { t = treeAt(i, j); if (t) { const a = hash3(i, j), b = hash3(i + 7919, j); t.a = b[1] * 6.2832; t.t = b[2]; t.p = t.x * .05 + t.z * .07 + a[0] * 3; } this.firAt.set(k, t); } if (!t) continue;
      const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz); if (d >= R || (!steep && d > 9 && ((dx + fx / fl * 6) * fx + (dz + fz / fl * 6) * fz) / fl < (d + 6) * cs - 6)) continue;
      see.push([d, t]);
    }
    see.sort((a, b) => a[0] - b[0]); for (const [d, t] of see) { // nearest first, so what they hide is never painted
      const f = this.firs[(t.t >= (W.firs ? .6 : .8) ? 1 : 0) + (d > full ? 2 : 0)], o = f.c * 4; if (f.c >= f.n) continue; f.b[0].array.set([t.x, t.y, t.z, t.h], o); f.b[1].array.set([t.a, t.t, t.p, d], o); f.c++;
    }
    for (const f of this.firs) { f.g.instanceCount = f.c; f.m.visible = f.c > 0; for (const b of f.b) { b.clearUpdateRanges(); b.addUpdateRange(0, f.c * 4); b.needsUpdate = true; } }
  }
  // far trees: only the places the camera can see, nearest first, from lists made once per direction
  aimTrees() {
    const e = this.cam.matrixWorld.elements, fy = -e[9], g = this.flat.geometry, n = this.flatN, put = (a, c) => { if (g.attributes.cell !== a) { g.setAttribute('cell', a); g.instanceCount = c; this.flat.material.uniforms.uAim.value = a === this.flatAll ? 0 : 1; g._maxInstanceCount = n * n; } };
    if (Math.abs(fy) > .55) return put(this.flatAll, n * n);
    const S = 24, t = Math.tan(this.cam.fov * .00873), half = Math.atan(t * Math.hypot(this.cam.aspect, 1)) + .09 + Math.PI / S + Math.abs(fy) * .45, hb = Math.ceil(half / .12), sec = ((Math.round(Math.atan2(-e[8], e[10]) / (2 * Math.PI) * S) % S) + S) % S, key = sec * 100 + hb; let q = this.flatSec.get(key);
    if (!q) {
      if (!this.flatRing) { const a = [], R = this.q.far / TREE_CELL + 1.5; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i - (n >> 1), z = j - (n >> 1), d = x * x + z * z; if (d < R * R) a.push([d, x, z]); } a.sort((p, q) => p[0] - q[0]); this.flatRing = a; }
      const an = sec / S * 2 * Math.PI, dx = Math.sin(an), dz = -Math.cos(an), c = Math.cos(Math.min(Math.PI, hb * .12)), out = []; for (const [d, x, z] of this.flatRing) if (d < 36 || x * dx + z * dz > Math.sqrt(d) * c - 2) out.push(x, z);
      q = new THREE.InstancedBufferAttribute(new Int16Array(out), 2); if (this.flatSec.size > 40) this.flatSec.clear(); this.flatSec.set(key, q);
    }
    put(q, q.count);
  }
  updateTerrain() {
    const c = this.cam.position;
    if (this.trim && (this.trimAt ||= V3(1e9)).distanceTo(c) > 12) { this.trimAt.copy(c); const L = [], C = W.chalets, M = new THREE.Matrix4(); for (let i = 0; i < C.length / 3; i++) { const d = Math.hypot(C[i * 3] - c.x, C[i * 3 + 1] - c.z); if (d < 230) L.push([d, i]); } L.sort((a, b) => a[0] - b[0]).splice(16); L.forEach(([, i], k) => { this.house.getMatrixAt(i, M); this.trim.setMatrixAt(k, M); }); this.trim.count = L.length; this.trim.instanceMatrix.needsUpdate = true; }
    this.levels.forEach((o, l) => { const s = this.q.grid * 2 ** l, u = o.material.uniforms; u.uS.value = s; u.uC.value.set(Math.round(c.x / s / 2) * 2, Math.round(c.z / s / 2) * 2); });
  }
  buildTrees() {
    const q = this.q, geo = grid => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const c = new Float32Array(grid * grid * 2); for (let i = 0; i < grid * grid; i++) { c[i * 2] = i % grid; c[i * 2 + 1] = i / grid | 0; } g.setAttribute('cell', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = grid * grid; return g; };
    const mk = (r1, depth) => { const grid = Math.ceil(r1 * 2 / TREE_CELL) + 2, u = { uGrid: { value: grid }, uR0: { value: 0 }, uAim: { value: 0 }, uR1: { value: r1 }, uFir: { value: W.tex.fir }, uFirN: { value: W.tex.firN } }, a2c = !depth && q.msaa > 0;
      const m = new THREE.Mesh(geo(grid), this.mat(S.TREE_V, depth ? S.TREE_DEPTH_F : S.TREE_F, u, { side: THREE.DoubleSide, defines: { ...(depth ? { DEPTH: 1 } : a2c && { A2C: 1 }), ...(W.firs && { FIRS: 1 }) }, alphaToCoverage: a2c })); m.frustumCulled = false; m.renderOrder = 4; return m; };
    const flat = mk(q.far, false); flat.material.uniforms.uR0.value = q.fir3; this.scene.add(flat); this.flat = flat; this.flatAll = flat.geometry.attributes.cell; this.flatN = Math.ceil(q.far * 2 / TREE_CELL) + 2; this.flatSec = new Map();
    // whole 3D spruces around the camera; the flat ones take over past fir3 metres
    this.firs = [0, 1, 2, 3].map(i => {
      const s = W.firs ? fir(W.firs, i) : spruce(i & 1, i > 1), g = new THREE.InstancedBufferGeometry(), n = 420, b = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('position', new THREE.BufferAttribute(s.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(s.U, 2)); g.setAttribute('k', new THREE.BufferAttribute(s.K, 3)); g.setIndex(new THREE.BufferAttribute(s.I, 1)); g.setAttribute('at', b[0]); g.setAttribute('ab', b[1]); g.instanceCount = 0;
      const a2c = q.msaa > 0, m = new THREE.Mesh(g, this.mat(S.SPRUCE_V, S.SPRUCE_F, { uR1: { value: q.fir3 }, uSp: { value: W.tex.sp }, uSpN: { value: W.tex.spN }, uBark: { value: W.tex.bark } }, { side: THREE.DoubleSide, defines: { ...(a2c && { A2C: 1 }), ...(W.firs && { FIRS: 1 }) }, alphaToCoverage: a2c })); m.frustumCulled = false; m.renderOrder = 3; this.scene.add(m); return { g, b, m, n, c: 0 };
    }); this.firAt = new Map();
    if (q.shadow) this.shadowMeshes.push(mk(q.near, true));
  }
  buildChalets() {
    const p = [], n = [], mt = [], ao = []; const quad = (a, b, c, d, m, o = 1) => { const A = V3(...a), B = V3(...b), C = V3(...c), nn = B.clone().sub(A).cross(C.clone().sub(A)).normalize(); for (const v of [a, b, c, a, c, d]) { p.push(...v); n.push(nn.x, nn.y, nn.z); mt.push(m); ao.push(o); } };
    const w = 4, l = 5, h = 5.2, r = 8.2, y0 = -4; quad([-w, y0, l], [w, y0, l], [w, h, l], [-w, h, l], 0); quad([w, y0, -l], [-w, y0, -l], [-w, h, -l], [w, h, -l], 0); quad([w + .02, y0, l], [w + .02, y0, -l], [w + .02, h, -l], [w + .02, h, l], 0); quad([-w - .02, y0, -l], [-w - .02, y0, l], [-w - .02, h, l], [-w - .02, h, -l], 0);
    quad([-w, h, l], [w, h, l], [0, r, l], [0, r, l], 0); quad([w, h, -l], [-w, h, -l], [0, r, -l], [0, r, -l], 0);
    const e = 1.3, k = (r - h) / w, L = l + 1.5, W2 = w + e, he = h - e * k; for (const s of [1, -1]) { const A = [s * W2, he, s * L], B = [s * W2, he, -s * L], C = [0, r + .25, -s * L], D = [0, r + .25, s * L]; quad(A, B, C, D, 1); quad(D.map((v, i) => i == 1 ? v - .3 : v), C.map((v, i) => i == 1 ? v - .3 : v), B.map((v, i) => i == 1 ? v - .3 : v), A.map((v, i) => i == 1 ? v - .3 : v), 1, .4); }
    const base = p.length / 3; if (W.firs) { // balcony with flower boxes, rafters, ridge beam, chimney
      const box = (x0, x1, y0, y1, z0, z1, m, o = 1) => { quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m, o); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m, o); quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m, o); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m, o); quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m, o); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m, o * .5); };
      box(-4.1, 4.1, 2.62, 2.78, l, l + 1.25, 2); box(-4.1, 4.1, 3.62, 3.74, l + 1.13, l + 1.27, 2); for (let i = 0; i <= 20; i++) box(-4.1 + i * .405, -3.93 + i * .405, 2.78, 3.62, l + 1.17, l + 1.22, 2); for (const x of [-4.1, 3.94]) box(x, x + .16, 2.62, 5.1, l + 1.1, l + 1.26, 2);
      for (let i = 0; i < 4; i++) { const x = -3.8 + i * 1.98; box(x, x + 1.6, 3.4, 3.62, l + 1.24, l + 1.46, 2); for (let k = 0; k < 7; k++) { const a = x + .02 + k * .225, d = .5 + .5 * Math.sin(i * 7 + k * 2.4); box(a, a + .21, 3.56, 3.76 + .16 * d, l + 1.22, l + 1.5 + .08 * d, 3); } }
      box(-.14, .14, r - .32, r - .02, -L, L, 2); for (const s of [1, -1]) for (const x of [-4, 3.8]) box(x, x + .2, h - .3, h - .06, s > 0 ? l : -L, s > 0 ? L : -l, 2, .7); box(1.3, 2.15, r - 1.6, r + .95, -2.2, -1.35, 4); box(1.2, 2.25, r + .95, r + 1.05, -2.3, -1.25, 4);
      // poles across the shingles, weighed down with stones, and a cap along the ridge
      const top = x => r + .25 - Math.abs(x) * (r + .25 - he) / W2; box(-.3, .3, r + .2, r + .3, -L, L, 2);
      for (const s of [1, -1]) for (const q of [1.5, 3, 4.6]) { const x = s * q, y = top(x); box(x - .06, x + .06, y - .04, y + .1, -L, L, 2); for (let i = 0; i < 6; i++) { const t = Math.sin(i * 12.9 + q * 78.2 + s) * 43.7 % 1, z = -L + .7 + i * (2 * L - 1.4) / 5 + t * .5, a = .19 + .09 * Math.abs(t); box(x - a - s * .1, x + a - s * .1, y - .1, y + .2 + .1 * Math.abs(t), z - a * 1.2, z + a * 1.2, 4); } }
      for (const s of [1, -1]) for (const e2 of [L]) { const z = s * e2, A = [s * W2, he - .28, z], B = [0, r - .03, z], C = [0, r + .25, z], D = [s * W2, he, z], A2 = [-s * W2, he - .28, z], D2 = [-s * W2, he, z]; quad(A, B, C, D, 2); quad(B, A2, D2, C, 2); }
    }
    const part = (i, j) => { const g = new THREE.BufferGeometry(); for (const [k, v, c] of [['position', p, 3], ['normal', n, 3], ['mat', mt, 1], ['aAo', ao, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v.slice(i * c, j * c), c)); return g; }, g = part(0, base);
    const c = W.chalets, cnt = c.length / 3, u = { uNight: { value: 0 }, uFlut: { value: 0 }, uSpread: { value: 0 }, uHW: { value: null }, uHR: { value: null } }, m = this.house = new THREE.InstancedMesh(g, this.mat(S.MESH_V, S.HOUSE_F, u, { side: THREE.DoubleSide, defines: W.firs ? { FIRS: 1 } : {} }), cnt), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
    if (W.firs) for (const [k, f] of [['uHW', 'hut_w'], ['uHR', 'hut_r']]) u[k].value = new THREE.TextureLoader().load('hd/' + f + '.webp', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; });
    this.houses = new Map();
    for (let i = 0; i < cnt; i++) { const x = c[i * 3], z = c[i * 3 + 1], y = height(x, z), s = .85 + (i * 37 % 50) / 90; q.setFromAxisAngle(up, -c[i * 3 + 2] / 100 + Math.PI / 2); M.compose(V3(x, y - .3, z), q, V3(s, s * .95, s * 1.1)); m.setMatrixAt(i, M); const k = (Math.floor(x / 32)) + ',' + Math.floor(z / 32); (this.houses.get(k) || this.houses.set(k, []).get(k)).push([x, y, z, s]); }
    m.frustumCulled = false; this.scene.add(m);
    if (p.length / 3 > base) { const f = this.trim = new THREE.InstancedMesh(part(base, p.length / 3), m.material, 16); f.frustumCulled = false; f.count = 0; this.scene.add(f); } // only the houses you can see it on wear it
    const d = new THREE.InstancedMesh(g, this.mat(S.MESH_V, S.DEPTH_F, u, { defines: { DEPTH: 1 }, side: THREE.DoubleSide }), cnt); d.instanceMatrix = m.instanceMatrix; d.frustumCulled = false; this.shadowMeshes.push(d);
  }
  // Waterfalls down the Lauterbrunnen walls (Staubbach and neighbours): find the lip, hang a sheet
  buildFalls() {
    for (const [x0, z0, dir] of [[-4060, -1580, 1], [-3900, 300, 1], [-3950, 1150, 1], [-2730, 20, -1]]) {
      let best = null; for (let dz = -160; dz <= 160; dz += 20) for (let dx = -420; dx <= 420; dx += 12) { const x = x0 + dx, z = z0 + dz, d = height(x, z) - height(x + dir * 60, z); if (!best || d > best.d) best = { d, x, z }; }
      if (best.d < 60) continue; let x = best.x, y = height(x, best.z); for (let i = 0; i < 12; i++) { const y2 = height(x - dir * 6, best.z); if (y2 - y < 4) break; x -= dir * 6; y = y2; }
      // follow the wall down from the lip, never cutting back into the rock
      const prof = [[x, y]]; let px = x; for (let i = 0; i < 90; i++) { const nx = px + dir * 2.5, ny = height(nx, best.z); if (ny > prof[prof.length - 1][1] - .8) { if (i > 12 && ny > prof[prof.length - 1][1] + 6) break; px = nx; continue; } px = nx; prof.push([nx, ny]); }
      const len = y - prof[prof.length - 1][1]; if (len < 60) continue; const p = [], n = [], u = [], id = [];
      prof.forEach(([a, b], j) => { for (let i = 0; i <= 6; i++) { const w = (i / 6 - .5) * 26; p.push(a + dir * 2.2, Math.max(b, height(a, best.z + w)) + 1.2, best.z + w); n.push(dir, .3, 0); u.push(w, b - (y - len), 0); } if (j) for (let i = 0; i < 6; i++) { const q = (j - 1) * 7 + i; id.push(q, q + 7, q + 1, q + 1, q + 7, q + 8); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('loc', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(id);
      const m = new THREE.Mesh(g, this.mat(S.GATE_V.replace('varying vec3 vL', 'attribute vec3 loc; varying vec3 vL').replace('vL=position', 'vL=loc'), S.FALL_F, { uLenY: { value: len } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 8; m.frustumCulled = false; this.scene.add(m);
    }
  }
  buildShadow() {
    const s = 2048, t = this.smRT = new THREE.WebGLRenderTarget(s, s, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    this.U.uSM.value = t.depthTexture; this.smCam = new THREE.OrthographicCamera(-150, 150, 150, -150, 1, 1400); this.smScene = new THREE.Scene(); this.shadowMeshes.forEach(m => this.smScene.add(m));
    this.blank = new THREE.DataTexture(new Float32Array([1]), 1, 1, THREE.RedFormat, THREE.FloatType); this.blank.needsUpdate = true;
  }
  renderShadow(focus) {
    if (!this.q.shadow && !this.tight) { this.U.uSMOn.value = 0; return; }
    const c = this.smCam, s = this.U.uSun.value, S0 = this.tight ? 11 : 150, texel = S0 * 2 / 2048; if (c.right !== S0) { c.left = c.bottom = -S0; c.right = c.top = S0; c.updateProjectionMatrix(); } c.up.set(0, 1, 0); c.position.copy(focus).addScaledVector(s, 700); c.lookAt(focus); c.updateMatrixWorld();
    const L = focus.clone().applyQuaternion(c.quaternion.clone().invert()), dx = L.x - Math.round(L.x / texel) * texel, dy = L.y - Math.round(L.y / texel) * texel; c.position.add(V3(-dx, -dy, 0).applyQuaternion(c.quaternion)); c.updateMatrixWorld();
    this.U.uSMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.U.uSM.value = this.blank; this.r.setRenderTarget(this.smRT); this.r.clear(); this.r.render(this.smScene, c); this.U.uSM.value = this.smRT.depthTexture; this.U.uSMOn.value = 1;
  }
  buildPost() {
    const v = x => ({ value: x }), fsm = (f, u) => new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.invVP = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.VP = new THREE.Matrix4(); this.sp = new THREE.Vector2();
    this.cloudMat = this.mat(S.FSV, S.CLOUD_F, { uDepth: v(null), uVol: v(W.tex.vol), uInvVP: v(this.invVP), uCl: v(V3()), uCloudY: v(new THREE.Vector2()), uFrame: v(0), uSteps: v(this.q.cloud) }, { depthTest: false, depthWrite: false });
    this.beamMat = fsm(S.BEAM_F, { ...this.U, uDepth: v(null), uInvVP: v(this.invVP), uFrame: v(0), uBeam: v(.00042) }); this.compMat = fsm(S.COMP_F, { uScene: v(null), uCloud: v(null), uDepth: v(null), uCR: v(new THREE.Vector2()), uOn: v(1), uNF: v(new THREE.Vector2(1, 90000)), uAO: v(0), uAR: v(new THREE.Vector2()), uSS: v(null) });
    this.relVP = new THREE.Matrix4(); this.aoMat = fsm(S.SSAO_F, { uDepth: v(null), uInvVP: v(this.relVP), uCam: v(V3()), uAsp: v(1), uTan: v(1), uPx: v(new THREE.Vector2()) }); this.taaMat = fsm(S.TAA_F, { uCur: v(null), uHist: v(null), uDepth: v(null), uRel: v(this.relVP), uPrev: v(new THREE.Matrix4()), uIn: v(new THREE.Vector2()), uOut: v(new THREE.Vector2()), uJit: v(new THREE.Vector2()), uPD: v(new THREE.Vector2()), uPil: v(new THREE.Vector4(0, 0, -99, 0)), uAsp: v(1), uReset: v(1), uK: v(.25) }); this.lensMat = fsm(S.LENS_F, { uRain: v(new THREE.Vector4(0, .5, .5, 0)), uRT: v(0), uAsp: v(1), uDrop: v(0), uIce: v(new THREE.Vector4()), uWarp: v(0), uSmall: v(null), uWet: v(null), uWetOn: v(new THREE.Vector3()), uGlint: v(new THREE.Vector3()), uGlow: v(0), uDip: v(0), uNz: v(W.tex.noise), uT: v(null), uPx: v(new THREE.Vector2()), uTime: v(0) });
    this.downMat = fsm(S.DOWN_F, { uT: v(null), uPx: v(new THREE.Vector2()), uFirst: v(0) }); this.upMat = fsm(S.UP_F, { uT: v(null), uPx: v(new THREE.Vector2()) }); this.upMat.blending = THREE.AdditiveBlending;
    this.adaptMat = fsm(S.ADAPT_F, { uT: v(null), uPrev: v(null), uK: v(1) }); this.adapt = [0, 1].map(() => this.rt(1, 1)); this.raysMat = fsm(S.RAYS_F, { uDepth: v(null), uCloud: v(null), uSP: v(this.sp), uOn: v(1) });
    this.finalMat = fsm(S.FINAL_F, { uPunch: v(0), uFilm: v(new THREE.Vector2()), uNightG: v(0), uGog: v(0), uGS: v(new THREE.Vector2()), uScene: v(null), uBloom: v(null), uRays: v(null), uDepth: v(null), uInvVP: v(this.invVP), uPrevVP: v(this.prevVP), uExp: v(.15), uMB: v(1), uTime: v(0), uFlash: v(0), uHurt: v(0), uSat: v(1), uCon: v(.3), uCA: v(.01), uDof: v(0), uFoc: v(3), uFear: v(0), uCamP: this.U.uCam, uAdapt: v(null), uLoc: v(null), uPil: v(new THREE.Vector4(0, 0, -99, 0)), uAsp: v(1), uSunVis: v(0), uSP: v(this.sp), uSunCol: this.U.uSunCol, uTintS: v(V3()), uTintH: v(V3()) });
  }
  resize(w, h) {
    this.w = w; this.h = h; const dpr = devicePixelRatio || 1, fit = mp => Math.sqrt(mp * 1e6 / (w * h)), po = Math.min(dpr, fit(this.q.out)), pr = Math.min(po * 1.25, fit(this.q.mp) * this.scale, dpr * (dpr < 1.5 ? 1.25 : 1)); this.pr = pr; this.r.setPixelRatio(po); this.r.setSize(w, h, false);
    const OW = this.r.domElement.width, OH = this.r.domElement.height; if (OW !== this.ow || OH !== this.oh) { this.ow = OW; this.oh = OH; [this.ldr, ...(this.hist || [])].forEach(t => t && t.dispose()); this.ldr = this.rt(OW, OH, { type: THREE.UnsignedByteType }); this.hist = [this.rt(OW, OH), this.rt(OW, OH)]; this.cut = true; }
    const W2 = Math.max(2, Math.floor(w * pr)), H2 = Math.max(2, Math.floor(h * pr)); if (W2 === this.rw && H2 === this.rh) return; this.rw = W2; this.rh = H2;
    [this.ao, this.main, this.comp, this.cloud, this.rays, ...(this.mips || [])].forEach(t => t && (t.depthTexture && t.depthTexture.dispose(), t.dispose()));
    this.main = this.rt(W2, H2, { depthBuffer: true, samples: this.q.msaa }); this.main.depthTexture = new THREE.DepthTexture(W2, H2, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    this.ao = this.rt(W2 >> 1, H2 >> 1, { type: THREE.UnsignedByteType }); this.comp = this.rt(W2, H2); this.cloud = this.rt(Math.ceil(W2 / 3), Math.ceil(H2 / 3)); this.rays = this.rt(Math.ceil(W2 / 4), Math.ceil(H2 / 4)); this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(this.rt(Math.max(2, W2 >> i), Math.max(2, H2 >> i)));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  setScale(s) { this.scale = s; this.resize(this.w, this.h); }
  render(time, focus) {
    const r = this.r, U = this.U, cam = this.cam, P = this.post, m = this.mood; r.info.reset(); this.frame++; cam.updateMatrixWorld(); U.uCam.value.copy(cam.position); U.uTime.value = time;
    const snap = this.cut; this.updateTerrain(); this.updateFirs(); this.aimTrees(); this.renderShadow(focus || cam.position);
    // draw a fraction of a pixel off centre; everything after this uses the straight camera
    const P0 = cam.projectionMatrix.clone(), jn = this.frame % 16 + 1, jx = HAL(jn, 2) - .5, jy = HAL(jn, 3) - .5; cam.projectionMatrix.elements[8] -= jx * 2 / this.rw; cam.projectionMatrix.elements[9] -= jy * 2 / this.rh;
    r.setRenderTarget(this.main); r.clear(); r.render(this.scene, cam); cam.projectionMatrix.copy(P0);
    this.prevVP.copy(this.frame > 1 && !this.cut ? this.VP : this.VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.cut = false;
    this.VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.invVP.copy(this.VP).invert();
    const D = this.main.depthTexture, on = this.q.shadow ? 1 : 0;
    { const u = this.finalMat.uniforms.uPil.value; this.pil0 = (this.pil0 || u.clone()).copy(u); if (P.pilot) { const q = V3().copy(P.pilot).project(cam), z = V3().copy(P.pilot).applyMatrix4(cam.matrixWorldInverse).z; u.set(q.x * .5 + .5, q.y * .5 + .5, -z, 1.5 / Math.max(1, -z) / Math.tan(cam.fov * .00873) * .5 * 1.5); } else u.set(0, 0, -99, 0); }
    if (on) { const c = this.beamMat.uniforms; c.uDepth.value = D; c.uFrame.value = this.frame % 8; this.pass(this.beamMat, this.cloud); }
    { const V = cam.matrixWorldInverse.clone(); V.setPosition(0, 0, 0); this.relVP.multiplyMatrices(cam.projectionMatrix, V).invert(); }
    const aoOn = this.q.shadow || this.tight; if (aoOn) { const a = this.aoMat.uniforms; a.uDepth.value = D; a.uAsp.value = this.w / this.h; a.uTan.value = Math.tan(cam.fov * .00873); a.uPx.value.set(1 / this.rw, 1 / this.rh); this.pass(this.aoMat, this.ao); }
    let c = this.compMat.uniforms; c.uAO.value = aoOn ? 1 : 0; c.uSS.value = this.ao.texture; c.uAR.value.set(this.ao.width, this.ao.height); c.uNF.value.x = cam.near; c.uScene.value = this.main.texture; c.uCloud.value = this.cloud.texture; c.uDepth.value = D; c.uOn.value = on; c.uCR.value.set(this.cloud.width, this.cloud.height); this.pass(this.compMat, this.comp);
    // combine with the frames before
    { const a = this.taaMat.uniforms, k = this.frame & 1, c0 = this.camAt || cam.position, p = this.finalMat.uniforms.uPil.value, o = this.pil0, rel = new THREE.Matrix4().makeTranslation(cam.position.x - c0.x, cam.position.y - c0.y, cam.position.z - c0.z); if (this.relPV) a.uPrev.value.multiplyMatrices(this.relPV, rel);
      a.uCur.value = this.comp.texture; a.uHist.value = this.hist[1 - k].texture; a.uDepth.value = D; a.uIn.value.set(this.rw, this.rh); a.uOut.value.set(this.ow, this.oh); a.uJit.value.set(jx, jy); a.uPil.value.copy(p); a.uPD.value.set(p.x - o.x, p.y - o.y); a.uAsp.value = this.w / this.h; a.uK.value = m.exp; a.uReset.value = snap || this.frame < 3 || !this.relPV || p.z * o.z < 0 && p.z > 0 ? 1 : 0; if (this.taaOff) a.uReset.value = 1;
      this.pass(this.taaMat, this.sharp = this.hist[k]); const V = cam.matrixWorldInverse.clone(); V.setPosition(0, 0, 0); this.relPV = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, V); this.camAt = cam.position.clone(); }
    let src = this.comp; c = this.downMat.uniforms; this.mips.forEach((t, i) => { c.uT.value = src.texture; c.uPx.value.set(1 / src.width, 1 / src.height); c.uFirst.value = i ? 0 : 1; this.pass(this.downMat, t); src = t; });
    { const a = this.adaptMat.uniforms, k = this.frame & 1; a.uT.value = this.mips[Math.min(4, this.mips.length - 1)].texture; a.uPrev.value = this.adapt[1 - k].texture; const n = performance.now(), d = Math.min(.2, (n - (this.tA || 0)) / 1000); this.tA = n; a.uK.value = snap || this.frame < 4 ? 1 : 1 - Math.exp(-d * 4); this.pass(this.adaptMat, this.adapt[k]); this.finalMat.uniforms.uAdapt.value = this.adapt[k].texture; this.finalMat.uniforms.uLoc.value = this.mips[3].texture; }
    c = this.upMat.uniforms; for (let i = this.mips.length - 1; i > 0; i--) { c.uT.value = this.mips[i].texture; c.uPx.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.upMat, this.mips[i - 1]); }
    // sun on screen -> god rays + flare
    const s = U.uSun.value, q = V3().copy(cam.position).addScaledVector(s, 5e4).project(cam), f = V3(); cam.getWorldDirection(f); const facing = f.dot(s); this.sp.set(q.x * .5 + .5, q.y * .5 + .5);
    const edge = Math.max(Math.abs(q.x), Math.abs(q.y)); let vis = facing > .1 ? Math.max(0, 1 - Math.max(0, edge - .7) / .9) : 0;
    if (vis > 0) { const t = this.sunHit(s); this.sunV = (this.sunV ?? t) + (t - (this.sunV ?? t)) * .2; c = this.raysMat.uniforms; c.uDepth.value = D; c.uCloud.value = this.cloud.texture; c.uOn.value = 0; this.pass(this.raysMat, this.rays); }
    { // glare on the goggle lens: also from a sun just outside the view
      const a = q.set(s.x, s.y, s.z).transformDirection(cam.matrixWorldInverse), on = P.gog ? Math.min(1, Math.max(0, (-a.z + .15) / .75)) : 0, t = on && this.finalMat.uniforms.uNightG.value < .1 ? this.sunHit(s) : 0; this.gogV = (this.gogV ?? 0) + (t * on - (this.gogV ?? 0)) * .16;
      if (-a.z > .1 && facing > .1) this.finalMat.uniforms.uGS.value.copy(this.sp).sub({ x: .5, y: .5 }).clampLength(0, 1.5).add({ x: .5, y: .5 }); else { const l = Math.hypot(a.x, a.y) || 1; this.finalMat.uniforms.uGS.value.set(.5 + a.x / l * 1.5, .5 + a.y / l * 1.5); } this.finalMat.uniforms.uGog.value = P.gog ? this.gogV : 0; }
    c = this.finalMat.uniforms; c.uScene.value = this.sharp.texture; c.uBloom.value = this.mips[0].texture; c.uRays.value = this.rays.texture; c.uDepth.value = D; c.uExp.value = m.exp * P.exp; c.uMB.value = P.mb; c.uTime.value = time % 10; c.uFlash.value = P.flash; c.uDof.value = P.dof || 0; c.uFoc.value = P.foc || 3; c.uFear.value = P.fear || 0; c.uHurt.value = P.hurt; c.uSat.value = m.sat * (1 - P.desat); c.uCon.value = m.con; c.uCA.value = P.ca; c.uAsp.value = this.w / this.h; c.uSunVis.value = vis * (this.sunV ?? 1); c.uTintS.value.set(...m.ts); c.uTintH.value.set(...m.th);
    this.pass(this.finalMat, this.ldr); c = this.lensMat.uniforms;
    { const w = this.wet, f = this.finalMat.uniforms, on = w?.on; c.uWetOn.value.set(on ? Math.max(.001, this.haze || 0) : 0, on ? 1 / w.A.width : 0, on ? 1 / w.A.height : 0); if (on) { c.uWet.value = w.B.texture; const s = f.uGS.value; c.uGlint.value.set(s.x, s.y, P.gog && f.uNightG.value < .1 ? this.gogV || 0 : 0); } }
    if (c.uWetOn.value.x > 0) { const w = Math.max(32, this.ow >> 3), h = Math.max(32, this.oh >> 3), t = this.tiny; if (!t || t.width !== w || t.height !== h) { t?.dispose(); this.tiny = this.rt(w, h, { type: THREE.UnsignedByteType }); } const m = this.smallMat ||= new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: S.SMALL_F, uniforms: { uT: { value: null }, uPx: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }); m.uniforms.uT.value = this.ldr.texture; m.uniforms.uPx.value.set(1 / this.ow, 1 / this.oh); this.pass(m, this.tiny); c.uSmall.value = this.tiny.texture; } c.uT.value = this.ldr.texture; c.uPx.value.set(1 / this.ow, 1 / this.oh); c.uTime.value = time % 10; c.uRT.value = time % 600; c.uAsp.value = this.w / this.h; this.pass(this.lensMat, null);
  }
  sunHit(s) { if (this.mood.storm) return 0; const c = this.cam.position; for (let t = 20; t < 9000; t *= 1.25) if (height(c.x + s.x * t, c.z + s.z * t) > c.y + s.y * t) return 0; return 1; }
}
