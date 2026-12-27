// World data: real elevation + satellite imagery of the Jungfrau region.
// x = east, z = south, y = metres above sea level. Origin: UTM32N 420200 / 5158700.
import * as THREE from '../vendor/three.module.min.js';
import { mobile, png, slim, lean } from './web.js?v=40';
import { here, TREELINE } from './places.js?v=40';

export const HALF = 7000, N = 2048, PX = 2 * HALF / N;       // inner map
export const FHALF = 32000, FN = 1024, FPX = 2 * FHALF / FN; // far map
export const DET_TILE = 160, TREE_CELL = 7;
export const W = {};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

const loadImg = src => new Promise((res, rej) => {
  const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load ' + src)); i.src = src;
});
function pixels(img) {
  if (img.data) return img.data;
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height).data;
}
// 16-bit heights stored as zig-zagged 2D gradient residuals (see tools/bake_h.py)
function decodeHeight(img, n, q, base = 0) {
  const d = pixels(img), v = new Int32Array(n * n), out = new Float32Array(n * n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const z = d[i * 4] | d[i * 4 + 1] << 8, r = z & 1 ? -(z + 1) / 2 : z / 2;
    const p = y && x ? v[i - 1] + v[i - n] - v[i - n - 1] : x ? v[i - 1] : y ? v[i - n] : 0;
    v[i] = p + r; out[i] = v[i] * q + base;
  }
  return out;
}
const ANISO = mobile ? 4 : 8; // phones pay for every extra read at a slant
function tex(img, { srgb = false, repeat = false, aniso = ANISO, mip = true, clear = false } = {}) {
  const t = new THREE.Texture(clear ? img : slim(img)); t.flipY = false; t.needsUpdate = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
// photo-scanned materials packed into one array texture: cliff, broken cliff, scree, alpine rock, meadow, snow
function layers(imgs, srgb, n = 1024) {
  if (lean) { n >>= 1; imgs = imgs.map(slim); }
  const a = new Uint8Array(n * n * 4 * imgs.length); imgs.forEach((im, i) => a.set(pixels(im), i * n * n * 4));
  const t = new THREE.DataArrayTexture(a, n, n, imgs.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function floatTex(a, n) {
  const t = new THREE.DataTexture(a, n, n, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

export async function loadWorld(progress, carve) {
  const names = ['height.png', 'height_far.png', 'sat.jpg', 'sat_far.jpg', 'mask.jpg', 'snow.jpg', 'detail.png', 'noise.png', 'fir.webp', 'fir_n.webp', 'spruce.webp', 'spruce_n.webp', 'bark.webp', 'grain.webp', 'k0_d.webp', 'k1_d.webp', 'k0_n.webp', 'k1_n.webp', 'road.webp', 'sky0.webp', 'sky1.webp', 'sky2.webp', 'sky3.webp',
    ...[0, 1, 2, 3, 4, 5].flatMap(i => [`m${i}_d.webp`, `m${i}_n.webp`])];
  if (typeof location !== 'undefined' && (window.NW_HD || /[?&]hd\b/.test(location.search))) { const X = { 'fir.webp': 'fir_f', 'fir_n.webp': 'fir_fn', 'spruce.webp': 'fir_d', 'spruce_n.webp': 'fir_n', 'bark.webp': 'fir_b', 'm1_d.webp': 'm1_d', 'm1_n.webp': 'm1_n', ...Object.fromEntries([0, 2, 3].flatMap(i => ['d', 'n'].map(k => [`m${i}_${k}.webp`, `m${i}_${k}`]))) }; names.forEach((n, i) => { if (X[n]) names[i] = '../hd/' + X[n] + '.webp'; }); W.firs = await fetch('hd/firs.bin').then(r => { if (!r.ok) throw new Error('Could not load the trees'); return r.arrayBuffer(); }); } // the scanned firs
  const MAPS = new Set(names.slice(0, 5)); let base = 0; // the five maps that make a place
  let done = 0; const total = names.length + 2;
  const tick = v => { progress(++done / total); return v; };
  const json = f => fetch('assets/' + f).then(r => { if (!r.ok) throw new Error('Could not load ' + f); return r.json(); }).then(tick);
  const [imgs, chalets, courses] = await Promise.all([
    Promise.all(names.map(n => (/^height/.test(n) ? png : loadImg)((here && MAPS.has(n) ? `worlds/${here.id}/` : 'assets/') + n).then(tick))), here ? tick([]) : json('chalets.json'), here ? Promise.all(['course', 'place'].map(f => fetch(`worlds/${here.id}/${f}.json`).then(r => { if (!r.ok) throw new Error('Could not load ' + here.name); return r.json(); }))).then(([c, p]) => { base = p.base; return tick({ [here.id]: c }); }) : json('courses.json')]);
  const [hi, hf, sat, satf, mask, snow, detail, noise, fir, firN, sp, spN, bark, grain, k0, k1, k0n, k1n, road, s0, s1, s2, s3, ...scans] = imgs;
  W.h = decodeHeight(hi, N, .2, base); W.hf = decodeHeight(hf, FN, 1, base);
  const mp = pixels(mask); W.forest = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) W.forest[i] = mp[i * 4 + 1];
  // CPU copy of detail mip 2 (what the finest terrain level displaces with)
  W.chalets = chalets; W.courses = courses; W.lines = {};
  const dp = pixels(detail), m = 128; W.det = new Float32Array(m * m * 2);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 2; c++) {
    let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += dp[((y * 4 + j) * 512 + x * 4 + i) * 4 + c];
    W.det[(y * m + x) * 2 + c] = s / 16 / 255;
  }
  await carve(); // canyons first: every texture below is built from the carved heights
  const mc = document.createElement('canvas'); mc.width = mc.height = N; const mg = mc.getContext('2d'), mi = new ImageData(mp, N, N); for (let i = 0; i < N * N; i++) mp[i * 4 + 1] = W.cut[i] ? 0 : W.forest[i]; mg.putImageData(mi, 0, 0);
  W.tex = {
    h: floatTex(W.h, N), hf: floatTex(W.hf, FN), sat: tex(sat, { srgb: true }), satf: tex(satf, { srgb: true }), mask: tex(mc),
    md: layers(scans.filter((_, i) => !(i & 1)), true), mn: layers(scans.filter((_, i) => i & 1), false), sky: [s0, s1, s2, s3].map(s => { const t = tex(s, { aniso: 1, mip: false }); t.wrapS = THREE.RepeatWrapping; return t; }), road: tex(road, { repeat: true, aniso: 16 }), kd: layers([k0, k1], true, 2048), kn: layers([k0n, k1n], false, 2048), fir: tex(fir, { srgb: true, aniso: 4, clear: true }), firN: tex(firN, { aniso: 2 }), sp: tex(sp, { clear: true, srgb: true, aniso: 4 }), spN: tex(spN, { aniso: 2 }), grain: tex(grain, { repeat: true, aniso: 8 }), bark: tex(bark, { srgb: true, repeat: true, aniso: 4 }), snow: tex(snow, { repeat: true, aniso: 16 }),
    det: tex(detail, { repeat: true, aniso: 1 }), noise: tex(noise, { repeat: true, aniso: 1 }), vol: volumeNoise(),
  };
}

// Tileable 48^3 billow noise for volumetric clouds
function volumeNoise() {
  const n = 48, a = new Uint8Array(n ** 3); let s = 9; const rnd = () => (s = Math.imul(s, 1664525) + 1013904223 | 0, (s >>> 0) / 4294967296);
  const mk = c => { const p = []; for (let i = 0; i < c ** 3; i++) p.push(rnd(), rnd(), rnd()); return { c, p }; };
  const L = [mk(4), mk(8), mk(14)], wt = [.6, .28, .12];
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o++) {
    let v = 0;
    for (let l = 0; l < 3; l++) {
      const { c, p } = L[l], X = x / n * c, Y = y / n * c, Z = z / n * c, ix = X | 0, iy = Y | 0, iz = Z | 0; let d = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = (((iz + k + c) % c) * c * c + ((iy + j + c) % c) * c + (ix + i + c) % c) * 3;
        const dx = ix + i + p[q] - X, dy = iy + j + p[q + 1] - Y, dz = iz + k + p[q + 2] - Z, e = dx * dx + dy * dy + dz * dz; if (e < d) d = e;
      }
      v += wt[l] * Math.max(0, 1 - Math.sqrt(d));
    }
    a[o] = clamp(v * 1.35, 0, 1) * 255;
  }
  const t = new THREE.Data3DTexture(a, n, n, n); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const bil = (A, n, u, v) => {
  u = clamp(u, 0, n - 1.001); v = clamp(v, 0, n - 1.001); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
  return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + n] * (1 - a) + A[k + n + 1] * a) * b;
};
const rockAt = (i, j) => {
  i = clamp(i, 1, N - 2); j = clamp(j, 1, N - 2); const k = j * N + i, h = W.h;
  return smooth(.62, 1.15, Math.hypot(h[k + 1] - h[k - 1], h[k + N] - h[k - N]) / (2 * PX));
};
export function rockAmt(x, z) {
  const u = (x + HALF) / PX - .5, v = (z + HALF) / PX - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return (rockAt(i, j) * (1 - a) + rockAt(i + 1, j) * a) * (1 - b) + (rockAt(i, j + 1) * (1 - a) + rockAt(i + 1, j + 1) * a) * b;
}
function detail(x, z, c) {
  const m = 128, u = ((x / DET_TILE * m - .5) % m + m) % m, v = ((z / DET_TILE * m - .5) % m + m) % m, i = u | 0, j = v | 0, a = u - i, b = v - j, i1 = (i + 1) % m, j1 = (j + 1) % m, D = W.det;
  return (D[(j * m + i) * 2 + c] * (1 - a) + D[(j * m + i1) * 2 + c] * a) * (1 - b) + (D[(j1 * m + i) * 2 + c] * (1 - a) + D[(j1 * m + i1) * 2 + c] * a) * b;
}
// Same surface the terrain vertex shader draws; everything collides against this.
export function height(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z)), hf = () => bil(W.hf, FN, (x + FHALF) / FPX - .5, (z + FHALF) / FPX - .5);
  if (e >= HALF - 20) return hf();
  let h = bil(W.h, N, (x + HALF) / PX - .5, (z + HALF) / PX - .5); const r = rockAmt(x, z);
  h += (detail(x, z, 0) - .5) * 12 * r + (detail(x, z, 1) - .5) * 2 * (1 - r);
  const w = smooth(HALF - 420, HALF - 20, e); return w > 0 ? h * (1 - w) + hf() * w : h;
}
export const forestAt = (x, z) => bil(W.forest, N, (x + HALF) / PX - .5, (z + HALF) / PX - .5) / 255;

// Trees: a global lattice, placed identically by the GPU (shaders.js) and here.
export function hash3(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h ^= h >>> 16;
  return [(h & 1023) / 1023, (h >>> 10 & 1023) / 1023, (h >>> 20 & 1023) / 1023];
}
export function treeAt(i, j) {
  const [a, b, c] = hash3(i, j), x = (i + .15 + a * .7) * TREE_CELL, z = (j + .15 + b * .7) * TREE_CELL;
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 500) return null;
  const f = forestAt(x, z); if (f < .25 + c * .5) return null; if (rockAmt(x, z) > .75) return null;
  const y = height(x, z); if (y > TREELINE) return null;
  return { x, y, z, h: (13 + 15 * hash3(i + 7919, j)[0]) * (1 - .35 * smooth(TREELINE - 650, TREELINE, y)) };
}
