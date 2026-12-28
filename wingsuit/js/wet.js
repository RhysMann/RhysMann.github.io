// Water on the lens, simulated: spray lands and stays, drops that touch run together, heavy ones let go, weave off with the wind,
// wipe the mist from their path and leave beads behind. Kept as a height map; the last pass bends the picture through it.
// red: how much water, green: how lately it was wiped clean, blue: water times drop size (so the bend knows how big its drop is)
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=57';
const MAX = 900, rnd = (a = 0, b = 1) => a + (b - a) * Math.random(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const STAMP_V = `attribute vec4 aA,aB; attribute float aC; uniform float uAsp; varying vec2 q; varying vec4 vB; varying float vC; void main(){ q=position.xy*2.; vB=aB; vC=aC; vec2 d=aB.xy,p=aA.xy+d*q.x*aA.z+vec2(-d.y,d.x)*q.y*aA.w; gl_Position=vec4(p.x/uAsp*2.-1.,p.y*2.-1.,0.,1.); }`;
const STAMP_F = `varying vec2 q; varying vec4 vB; varying float vC; void main(){ float k=max(0.,1.-dot(q,q)); k*=k;
#ifdef WIPE
 gl_FragColor=vec4(1.-min(1.,k*vB.z*2.2),1.,1.-min(1.,k*vB.z*2.2),1.);
#else
 gl_FragColor=vec4(k*vB.z,min(1.,k*2.5)*vB.w,k*vB.z*vC,1.);
#endif
}`;
export class Wet {
  constructor(R) {
    this.R = R; this.run = []; this.idle = 9; this.on = false; this.acc = [0, 0, 0]; const quad = new THREE.PlaneGeometry(1, 1), v = x => ({ value: x });
    const kind = (blend, def) => { const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
      const o = { a: at('aA', 4), b: at('aB', 4), c: at('aC', 1), n: 0, u: { uAsp: v(1) } }; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STAMP_V, fragmentShader: STAMP_F, uniforms: o.u, defines: def, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, ...blend })); m.frustumCulled = false; o.scene = new THREE.Scene(); o.scene.add(m); o.g = g; return o; };
    const mul = { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation }, add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }, max = { ...add, blendEquation: THREE.MaxEquation };
    this.wipe = kind(mul, { WIPE: 1 }); this.film = kind(max, {}); this.bead = kind(add, {}); this.head = kind(add, {}); this.cam = new THREE.Camera();
    this.fade = new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: 'uniform vec3 uK; void main(){ gl_FragColor=vec4(uK,1.); }', uniforms: { uK: v(new THREE.Vector3(1, 1, 1)) }, depthTest: false, depthWrite: false, transparent: true, ...mul });
    this.copy = new THREE.ShaderMaterial({ vertexShader: S.FSV, fragmentShader: 'varying vec2 vUv; uniform sampler2D uT; void main(){ gl_FragColor=texture2D(uT,vUv); }', uniforms: { uT: v(null) }, depthTest: false, depthWrite: false });
  }
  // one soft lump of water: where, how long and wide, which way it points, how deep; w: wipes the mist; s: its size as the light sees it
  put(k, x, y, l, w, dx, dy, z, g = 0, s = w) { const i = k.n; if (i >= MAX) return; k.n++; k.a.array.set([x, y, l, w], i * 4); k.b.array.set([dx, dy, z, g], i * 4); k.c.array[i] = s; }
  draw(k, rt) { const n = k.n; k.n = 0; if (!n) return; k.g.instanceCount = n; k.a.needsUpdate = k.b.needsUpdate = k.c.needsUpdate = true; k.u.uAsp.value = this.asp; const r = this.R.r, was = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(k.scene, this.cam); r.autoClear = was; }
  clear() { this.run.length = 0; this.idle = 9; if (this.A) { const r = this.R.r; for (const t of [this.A, this.B]) { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); } r.setRenderTarget(null); } this.on = false; }
  // amt: how hard it rains; cx, cy: the point on screen the wind comes from (above the top when standing still); wind: 1 at full speed
  update(dt, amt, cx, cy, wind) {
    const R = this.R; this.idle = amt > .01 ? 0 : this.idle + dt; if (this.idle > 7) { if (this.on) this.clear(); return; } if (dt <= 0) return; const asp = this.asp = R.w / R.h, H = R.quality === 'low' ? 420 : 560, W = Math.round(H * asp);
    if (!this.A || this.A.width !== W || this.A.height !== H) { this.A?.dispose(); this.B?.dispose(); this.A = R.rt(W, H); this.B = R.rt(W, H); this.clear(); this.idle = 0; if (amt > .3) for (let i = 0; i < 40; i++) this.rain(.05, amt, cx * asp, cy, asp, wind); }
    this.on = true; const X = cx * asp, Y = cy;
    this.rain(dt, amt, X, Y, asp, wind); this.move(dt, X, Y, asp, wind);
    this.fade.uniforms.uK.value.set(Math.exp(-dt / 5), Math.exp(-dt / 2.6), Math.exp(-dt / 5)); { const r = R.r, was = r.autoClear; r.autoClear = false; R.pass(this.fade, this.A); r.autoClear = was; }
    this.draw(this.wipe, this.A); this.draw(this.film, this.A); this.draw(this.bead, this.A);
    this.copy.uniforms.uT.value = this.A.texture; R.pass(this.copy, this.B); for (const d of this.run) this.body(d); this.draw(this.head, this.B); R.r.setRenderTarget(null);
  }
  spot(X, Y, asp, a, b) { for (let i = 0; i < 6; i++) { const x = rnd(0, asp), y = rnd(); if (Math.random() < ss(a, b, Math.hypot(x - X, y - Y))) return [x, y]; } return null; }
  rain(dt, amt, X, Y, asp, wind) {
    const n = (i, rate) => { this.acc[i] += dt * rate * amt * asp / 2; const k = Math.floor(this.acc[i]); this.acc[i] -= k; return k; };
    // fine spray, far more of the smallest than of anything else
    for (let k = n(0, 420); k--;) { const p = this.spot(X, Y, asp, .02, .55); if (p) { const r = .0042 + .0085 * Math.random() ** 3; this.put(this.bead, p[0], p[1], r * rnd(.9, 1.25), r, ...this.dir(rnd(0, 6.3)), rnd(.7, 1.3)); } }
    for (let k = n(1, 34); k--;) { const p = this.spot(X, Y, asp, .10, .45); if (p) this.splat(p[0], p[1], .010 + .014 * Math.random() ** 2, X, Y, wind); }
    // the heavy ones: soon too big to hold on
    for (let k = n(2, 17); k--;) { const p = this.spot(X, Y, asp, .12, .42); if (p && this.run.length < 64) { const r = .015 + .027 * Math.random() ** 2.4; this.run.push({ x: p[0], y: p[1], r, r0: r, v: 0, bend: 0, hold: rnd(.02, .6), slip: 0, age: 0, seed: rnd(0, 99), next: 0, dx: 0, dy: -1 }); this.splat(p[0], p[1], r * .35, X, Y, wind); } }
  }
  dir(a) { return [Math.cos(a), Math.sin(a)]; }
  // a hit: an uneven blot of two or three lumps, and a few specks thrown on downwind
  splat(x, y, r, X, Y, wind) {
    const a = Math.atan2(y - Y, x - X), n = 2 + (Math.random() * 2 | 0); for (let i = 0; i < n; i++) { const b = rnd(0, 6.3), o = r * rnd(.1, .55), s = r * rnd(.55, .95); this.put(this.bead, x + Math.cos(b) * o, y + Math.sin(b) * o, s * rnd(1, 1.35), s, ...this.dir(rnd(0, 6.3)), rnd(.55, .95), 0, r); }
    for (let i = rnd(1, 6) | 0; i--;) { const b = a + rnd(-1, 1) * (1.6 - wind), o = r * rnd(1.6, 5), s = Math.max(.0028, r * rnd(.10, .26)); this.put(this.bead, x + Math.cos(b) * o, y + Math.sin(b) * o, s * rnd(1, 1.5), s, Math.cos(b), Math.sin(b), rnd(.7, 1.1)); }
  }
  move(dt, X, Y, asp, wind) {
    for (const d of this.run) {
      d.age += dt; if ((d.hold -= dt) > 0) { d.v *= Math.exp(-dt * 14); continue; }
      const ox = d.x - X, oy = d.y - Y, o = Math.hypot(ox, oy) || 1, base = Math.atan2(oy, ox); d.bend += (-d.bend * 2.2 + (Math.random() - .5) * 3.6 / Math.sqrt(Math.max(dt, .004))) * dt; const w = base + clamp(d.bend, -.75, .75);
      const pull = (.10 + 1.25 * Math.min(1.1, o) * wind + .20 * (1 - wind)) * (.35 + d.r / .026) * (.75 + .25 * Math.sin(d.age * 3.1 + d.seed)); d.v += (pull - d.v) * (1 - Math.exp(-dt * 5)); if (d.v > .015 && Math.random() < dt * 1.5) d.hold = rnd(.04, .45); // it snags, gathers, and goes again
      let go = d.v * dt, step = Math.max(.004, d.r * .55), N = Math.min(14, Math.ceil(go / step)); go /= N; const cx = Math.cos(w), cy = Math.sin(w); d.dx += (cx - d.dx) * .5; d.dy += (cy - d.dy) * .5;
      for (let i = 0; i < N; i++) {
        d.x += cx * go; d.y += cy * go; const wob = 1 + .22 * Math.sin((d.x * 61 + d.y * 47) + d.seed); this.put(this.wipe, d.x + cx * d.r * .5, d.y + cy * d.r * .5, d.r * 1.1 + go, d.r * 1.2, cx, cy, 1); this.put(this.film, d.x - cx * d.r * 1.5, d.y - cy * d.r * 1.5, d.r * 1.5 + go, d.r * .74 * wob, cx, cy, .62 + .16 * Math.sin((d.x + d.y) * 38 + d.seed * 3), 1, d.r * .62); d.r -= go * (.006 + d.r * .10); d.next -= go;
        if (d.next < 0) { const s = d.r * rnd(.16, .52) ** 1.1, j = rnd(-.55, .55) * d.r; d.next = rnd(.6, 4.2) * d.r; this.put(this.bead, d.x - cx * d.r * 2.4 - cy * j, d.y - cy * d.r * 2.4 + cx * j, s * rnd(1, 1.9), s, cx, cy, rnd(.6, 1)); }
      }
      for (const e of this.run) if (e !== d && e.r > 0 && e.r <= d.r && Math.hypot(e.x - d.x, e.y - d.y) < (e.r + d.r) * .75) { d.r = Math.min(.046, Math.cbrt(d.r ** 3 + e.r ** 3)); e.r = 0; d.hold = 0; } // two become one
    }
    this.run = this.run.filter(d => { if (d.r > 0 && d.r < .0085) { this.put(this.bead, d.x, d.y, d.r * 1.2, d.r, d.dx, d.dy, 1); return false; } return d.r > 0 && d.x > -.1 && d.x < asp + .1 && d.y > -.1 && d.y < 1.1; });
  }
  body(d) { const l = Math.hypot(d.dx, d.dy) || 1, x = d.dx / l, y = d.dy / l, f = Math.min(1, d.v * .9), g = ss(0, .08, d.age), r = d.r * (.7 + .3 * g), w = Math.sin(d.age * 9 + d.seed) * .12; this.put(this.head, d.x, d.y, r * (1.05 + .18 * f), r * (1.05 - .14 * f), x, y, 1.0, 0, d.r); this.put(this.head, d.x - x * r * (.55 + .5 * f) - y * w * r, d.y - y * r * (.55 + .5 * f) + x * w * r, r * (.75 + .9 * f), r * (.80 - .22 * f), x, y, .5, 0, d.r); }
}
