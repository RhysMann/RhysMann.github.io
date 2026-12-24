// The cliff edge: a photo-scanned rock ledge, a standing pilot, and the cameras that watch them decide.
import * as THREE from 'three';
import * as S from './shaders.js';
import { W, height } from './world.js';

const V3 = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const bin = async u => (await fetch(u)).arrayBuffer();
const tex = async (u, srgb) => { const r = await fetch(u), b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
const JUMP = .40; // seconds of crouch before the feet leave the rock

export class Intro {
  static async load() {
    const [lb, pb, d, n] = await Promise.all([bin('assets/ledge.bin'), bin('assets/pilot.bin'), tex('assets/ledge_d.webp'), tex('assets/ledge_n.webp')]);
    const ledge = new THREE.BufferGeometry(); { const [nv, ni] = new Uint32Array(lb, 0, 2), P = new Int16Array(lb, 8, nv * 3), o = 8 + nv * 6, N = new Int8Array(lb, o, nv * 3), u = o + nv * 3, a = u + (-(nv * 9 + 8) & 3); ledge.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 2000), 3)); ledge.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); ledge.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(lb, a, nv * 2), 2, true)); ledge.setIndex(new THREE.BufferAttribute(new Uint32Array(lb.slice(a + nv * 4, a + nv * 4 + ni * 4)), 1)); }
    const pilot = new THREE.BufferGeometry(); { const [nv, ni] = new Uint32Array(pb, 0, 2); let o = 8; const f = k => Float32Array.from(new Int16Array(pb, o, nv * 3), v => v / 16000), at = (k, a, c) => pilot.setAttribute(k, new THREE.BufferAttribute(a, c)); at('position', f(), 3); o += nv * 6; at('aL', f(), 3); o += nv * 6; pilot.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(pb, o, nv * 3), 3, true)); o += nv * 3; at('mat', Float32Array.from(new Uint8Array(pb, o, nv)), 1); o += nv; at('aAo', Float32Array.from(new Uint8Array(pb, o, nv), v => v / 255), 1); o += nv; at('aW', Float32Array.from(new Uint8Array(pb, o, nv), v => v / 255), 1); o += nv; o += -o & 3; pilot.setIndex(new THREE.BufferAttribute(new Uint32Array(pb.slice(o, o + ni * 4)), 1)); }
    return { ledge, pilot, d, n };
  }
  constructor(R, me, a, others) {
    const v = x => ({ value: x }), dm = (vs, u) => R.mat(vs, S.DEPTH_F, u, { defines: { DEPTH: 1 }, side: THREE.DoubleSide }); this.R = R; this.me = me; this.lu = { uRD: v(a.d), uRN: v(a.n), uSnow: v(.5) };
    this.rock = new THREE.Mesh(a.ledge, R.mat(S.ROCK_V, S.ROCK_F, this.lu, { side: THREE.DoubleSide })); this.shR = new THREE.Mesh(a.ledge, dm(S.ROCK_V, this.lu)); this.rock.frustumCulled = this.shR.frustumCulled = false; R.scene.add(this.rock); R.smScene.add(this.shR);
    const top = (x, z) => { const p = a.ledge.attributes.position.array, I = a.ledge.index.array; let y = -9; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-9) continue; const l = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, m = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d; if (l >= 0 && m >= 0 && l + m <= 1) y = Math.max(y, l * p[a + 1] + m * p[b + 1] + (1 - l - m) * p[c + 1]); } return y; };
    // you in the middle, the other two on your shoulders
    this.pilots = [[me, 0, 0, 0], [others[0].f, -1.75, .75, 2.3, others[0]], [others[1].f, 1.35, .85, 4.1, others[1]]].map(([fl, x, z, ph, r]) => {
      const u = { ...fl.u, uRel: v(2), uFlut: v(1), uArm: v(0), uCrouch: v(0), uLean: v(0), uHead: v(new THREE.Vector2()), uBreath: v(0), uHide: v(0) }, m = new THREE.Mesh(a.pilot, R.mat(S.STAND_V, S.SUIT_F, u, { defines: { STAND: 1 }, side: THREE.DoubleSide })), sh = new THREE.Mesh(a.pilot, dm(S.STAND_V, u)); m.rotation.order = 'YXZ'; m.scale.setScalar(r ? (ph > 3 ? .97 : 1.05) : 1.02); sh.matrixAutoUpdate = false; m.frustumCulled = sh.frustumCulled = false; R.scene.add(m); R.smScene.add(sh);
      return { fl, u, m, sh, x, z, y: r ? top(x, z) : 0, ph, r };
    }); this.u = this.pilots[0].u; this.pilot = this.pilots[0].m;
    // rockfall: loose blocks from the same scans
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + .2 * Math.sin(x * 3.1 + 1.7 * y) * Math.cos(z * 2.7 - y) + .10 * Math.sin(x * 7 + z * 5) + .06 * Math.cos(y * 11 - x * 4); p.setXYZ(i, Math.round(x * k * 5) / 5 * .6 + x * k * .4, y * k * .85, z * k); } g.computeVertexNormals();
    this.falls = new THREE.InstancedMesh(g, R.mat(S.ROCK_V, S.ROCK_F, this.lu), 26); this.falls.frustumCulled = false; this.falls.count = 0; R.scene.add(this.falls); this.rocks = [];
  }
  set(course, first) {
    const L = W.ledges[course.def.id]; this.L = L; this.yaw = L[3]; this.f = V3(Math.sin(L[3]), 0, -Math.cos(L[3])); this.sd = V3(-this.f.z, 0, this.f.x); this.P = V3(L[0], L[1], L[2]); this.lu.uSnow.value = ss(2100, 3300, L[1]);
    for (const m of [this.rock, this.shR]) { m.position.copy(this.P); m.rotation.set(0, -L[3], 0); m.visible = true; }
    this.course = course; this.t = 0; this.lt = -1; this.shot = first ? -1 : 0; this.first = first; this.st = 0; this.rocks.length = 0; this.falls.count = 0; for (const p of this.pilots) { p.u.uCrouch.value = p.u.uArm.value = p.u.uLean.value = 0; p.u.uHide.value = 0; p.m.visible = p.sh.visible = true; p.P = V3().copy(this.P).addScaledVector(this.sd, p.x).addScaledVector(this.f, -p.z); p.P.y += p.y - .035; } this.next();
  }
  hide(all) { for (const p of this.pilots) p.m.visible = p.sh.visible = false; if (all) { this.rock.visible = this.shR.visible = false; } }
  // shot lists: a slow reveal the first time, straight to the shoulder on a retry
  next() { const order = this.first ? ['wide', 'boots', 'face', 'void', 'shoulder', 'side'] : ['shoulder', 'face', 'void', 'side', 'wide', 'boots']; this.shot = (this.shot + 1) % 6; this.name = order[this.shot]; this.dur = { wide: 5, boots: 4.5, face: 5.5, void: 5, shoulder: 8, side: 5 }[this.name]; this.st = 0; this.R.cut = true; }
  leap() { if (this.lt < 0) { this.lt = 0; const c = this.R.cam; this.c0 = c.position.clone(); } }
  // pose, camera; returns true when the wings take over. eye: inside the goggles
  update(dt, sim, eye, calm, time) {
    const { f, sd, P, u, R } = this, cam = R.cam, up = V3(0, 1, 0), w = cam.aspect < 1 ? 1.32 : 1; this.t += dt; this.st += dt; const t = this.t, go = this.lt >= 0; if (go) this.lt += dt;
    const nerve = Math.min(1, t / 14), gust = .5 + .5 * Math.sin(t * .7) * Math.sin(t * .31 + 1); let look = 0, hx = 0; u.uHide.value = eye ? 1 : 0;
    // each looks out, then down at the drop, then away; now and then the others look at you
    for (const p of this.pilots) { const q = t + p.ph, l = ss(.2, .6, Math.sin(q * .55 - .7)), x = Math.sin(q * .37) * .28 * (1 - l) + (p.r ? Math.sign(p.x) * .75 * ss(.55, .8, Math.sin(q * .43 + 1)) : 0), br = Math.sin(q * (2.1 + nerve * 1.5)), U = p.u; if (!p.r) { look = l; hx = x; } U.uBreath.value = br; U.uFlut.value = .35 + gust * .9;
      if (go) { U.uHead.value.set(0, lerp(-.5, .15, ss(.1, .5, this.lt))); continue; } U.uHead.value.set(x, -.08 - .46 * l * (p.r ? .6 : 1)); p.m.position.copy(p.P); p.m.rotation.set(0, -this.yaw, 0); U.uArm.value = .05 + .03 * Math.sin(q * .8) + (p.r ? .05 : 0); U.uLean.value = .03 + .09 * l + Math.sin(q * .9) * .008; U.uCrouch.value = .10 + br * .012 + (p.r ? .06 : 0); p.m.updateMatrix(); p.sh.matrix.copy(p.m.matrix); }
    if (go) return this.fly(dt, sim, eye, calm, w);
    if (this.st > this.dur && !eye) this.next();
    const C = V3(), T = V3(), k = this.st, at = (x, y, z) => V3().copy(P).addScaledVector(sd, x).addScaledVector(f, z).addScaledVector(up, y); let fv = 50, dof = 0, foc = 3;
    if (eye) { C.copy(at(0, 1.66, .10)); const p = -.14 - .98 * look; T.copy(C).addScaledVector(f, Math.cos(p)).addScaledVector(sd, hx * .8).addScaledVector(up, Math.sin(p)); fv = 78; }
    else switch (this.name) {
      case 'wide': C.copy(at(15 - k * .9, 2.2 + k * .35, 12 + k * 1.3)); T.copy(at(1.5, .4, 0)); fv = 30; break;
      case 'boots': C.copy(at(.62 - k * .03, .34, -1.15 + k * .10)); T.copy(at(.0, -.35 - k * .06, 1.5)); fv = 46; dof = 1; foc = 1.2; break;
      case 'face': C.copy(at(-.85 + k * .10, 1.30 + k * .03, 1.75)); T.copy(at(.12, 1.52, 0)); fv = 36; dof = 1; foc = 1.95; break;
      case 'void': C.copy(at(.15, 3.7 + k * .12, -.95)); T.copy(at(0, -7, 3.2)); fv = 46 + k * 5; break;
      case 'side': C.copy(at(3.6 - k * .12, 1.2, .6 + k * .12)); T.copy(at(-.2, 1.0, .5)); fv = 40; dof = .6; foc = 3.6; break;
      default: C.copy(at(w > 1 ? .30 : .85 - k * .03, 2.55 - k * .02, -2.35 + k * .10)); T.copy(at(w > 1 ? .02 : -.2, -.35, 3)); fv = w > 1 ? 74 : 62; dof = .25; foc = 3; }
    if (!eye) { const g = height(C.x, C.z) + .5; if (this.name === 'wide' && C.y < g) C.y = g; }
    const s = calm ? 0 : .006 + gust * .007, a = time; C.add(V3(Math.sin(a * 1.7) * s, Math.sin(a * 2.3 + 1) * s, Math.sin(a * 1.9 + 2) * s)); cam.position.copy(C); cam.up.copy(up); cam.lookAt(T); if (!calm) cam.rotateZ(Math.sin(a * .8) * .006);
    this.lens(fv * (this.name === 'shoulder' || eye ? 1 : w), dof, foc); return false;
  }
  lens(fv, dof, foc) { const c = this.R.cam; c.fov = Math.min(105, fv); c.near = .22; c.updateProjectionMatrix(); this.R.post.dof = dof; this.R.post.foc = foc; }
  // one body's leap: crouch, half a second of nothing, then the fall. x: 0..1 sideways lane at the end
  body(p, t, end, A, v1, V1, sim) {
    const { f } = this, up = V3(0, 1, 0), u = p.u, a = t - JUMP, hang = .55, off = x => V3().copy(p.P).addScaledVector(f, 4.4 * x).addScaledVector(up, 2.1 * x - 4.9 * x * x), h0 = off(hang), T = end - JUMP - hang; let pos = V3().copy(p.P);
    if (a > 0) { if (a < hang) pos = off(a); else { const k = clamp((a - hang) / T, 0, 1), k2 = k * k, k3 = k2 * k, m0 = V3().addScaledVector(f, 4.4).addScaledVector(up, 2.1 - 9.8 * hang).multiplyScalar(T), m1 = V3().copy(v1).multiplyScalar(V1 * T); pos = V3().addScaledVector(h0, 2 * k3 - 3 * k2 + 1).addScaledVector(m0, k3 - 2 * k2 + k).addScaledVector(A, 3 * k2 - 2 * k3).addScaledVector(m1, k3 - k2); } }
    const pitch = lerp(Math.PI / 2, sim.gam + .1, ss(JUMP - .05, JUMP + .95, t)), wing = ss(JUMP - .1, JUMP + .42, t), swap = pitch < .55; u.uCrouch.value = .10 + .85 * ss(0, .26, t) * (1 - ss(.28, JUMP + .06, t)); u.uArm.value = -.12 * ss(0, .25, t) + 1.12 * wing; u.uLean.value = .05 + .5 * ss(0, .28, t) * (1 - ss(JUMP - .08, JUMP + .25, t)); u.uFlut.value = 1 + 1.6 * ss(JUMP, JUMP + .6, t);
    p.m.visible = p.sh.visible = !swap; p.fl.obj.visible = swap; p.fl.u.uFlut.value = 1.6; p.fl.u.uSpread.value = .5;
    // both bodies turn about the hips
    const hip = V3().copy(pos).addScaledVector(up, 1.0); p.m.rotation.set(pitch - Math.PI / 2, -this.yaw, 0); p.m.position.copy(hip).sub(V3(0, 1.02, 0).applyEuler(p.m.rotation)); if (t < JUMP) p.m.position.copy(p.P); p.m.updateMatrix(); p.sh.matrix.copy(p.m.matrix);
    p.fl.obj.position.copy(hip).lerp(pos, ss(JUMP + .5, end, t)); p.fl.obj.rotation.set(pitch, -sim.yaw, 0); p.fl.u.uRel.value = 40; return hip;
  }
  fly(dt, sim, eye, calm, w) {
    const { f, sd, P, me, R } = this, cam = R.cam, up = V3(0, 1, 0), t = this.lt, B = V3(sim.x, sim.y, sim.z), v1 = V3(Math.sin(sim.yaw) * Math.cos(sim.gam), Math.sin(sim.gam), -Math.cos(sim.yaw) * Math.cos(sim.gam)), V1 = sim.v * 1.9, end = JUMP + .55 + 2 * (P.distanceTo(B) - 2) / (V1 + 8);
    let hip; for (const p of this.pilots) { if (!p.r) { hip = this.body(p, t, end, B, v1, V1, sim); if (eye) me.obj.visible = false; continue; } const d = p.r.d.delay, A = p.r.f.goal; this.body(p, Math.max(0, t - d) * end / (end - d), end, A, v1, V1, sim); p.fl.sync(); }
    const k = ss(JUMP - .1, end, t), d = lerp(2.9, 5.2, k) * (w > 1 ? 1.2 : 1), dir = V3().copy(f).lerp(v1, k).normalize(), want = V3().copy(eye ? hip : me.obj.position);
    if (eye) { want.addScaledVector(dir, .55).add(V3(0, .66 * (1 - k) + .22 * k, 0)); cam.position.copy(want); const p = lerp(-.95, sim.gam, ss(JUMP, end, t)); cam.up.copy(up); cam.lookAt(want.x + f.x * Math.cos(p) * 9, want.y + Math.sin(p) * 9, want.z + f.z * Math.cos(p) * 9); }
    else { want.addScaledVector(dir, -d).addScaledVector(sd, .9 * (1 - k)).add(V3(0, lerp(1.0, 1.28, k), 0)); cam.position.copy(this.c0).lerp(want, this.name === 'shoulder' ? ss(0, JUMP, t) : 1); cam.up.copy(up); const L = V3().copy(me.obj.position).addScaledVector(dir, lerp(4, 16, k)).add(V3(0, lerp(-1.6, .9, k), 0)); if (t < JUMP && this.name !== 'shoulder' && !this.cutIn) { this.cutIn = true; R.cut = true; } cam.lookAt(L); }
    const sh = calm ? 0 : .02 * ss(JUMP + .3, end, t); cam.position.x += Math.sin(t * 61) * sh; cam.position.y += Math.sin(t * 73) * sh; this.lens(lerp(58, 94, ss(JUMP + .2, end, t)), 0, 5);
    if (t < end) return false; this.cutIn = false; cam.near = 1; cam.updateProjectionMatrix(); R.post.dof = 0; this.hide(); return true;
  }
  // blocks breaking off the rim ahead; they stay hard against the walls, never on the line
  rockfall(sim, dust) {
    const P = this.course.pts, half = this.course.def.gorge.half; let j = sim.idx; while (j < P.length - 2 && P[j][3] < P[sim.idx][3] + 235) j++; if (P[j][4] < .85) return false;
    for (const side of [1, -1]) for (let i = 0; i < 8; i++) { const q = P[Math.min(P.length - 2, j + (Math.random() * 16 | 0))], n = P[Math.min(P.length - 1, P.indexOf(q) + 1)], l = Math.hypot(n[0] - q[0], n[2] - q[2]) || 1, o = side * (half + 5 + Math.random() * 7); this.rocks.push({ p: V3(q[0] - (n[2] - q[2]) / l * o, q[1] + 26 + Math.random() * 34, q[2] + (n[0] - q[0]) / l * o), v: V3(0, -14 - Math.random() * 12, 0), r: V3(Math.random() * 6, Math.random() * 6, Math.random() * 6), s: .5 + Math.random() ** 3 * 2.6, a: Math.random() * 6 }); }
    if (this.rocks.length > 26) this.rocks.splice(0, this.rocks.length - 26); dust(this.rocks[this.rocks.length - 1].p); dust(this.rocks[Math.max(0, this.rocks.length - 9)].p); return true;
  }
  tick(dt) { if (!this.rocks.length) { this.falls.count = 0; return; } const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.rocks = this.rocks.filter(b => { b.v.y -= 34 * dt; b.p.addScaledVector(b.v, dt); b.a += dt; const g = height(b.p.x, b.p.z); if (b.p.y < g && b.v.y < 0) { b.v.y *= -.25; b.p.y = g; } return b.a < 9 && b.p.y > g - 3; }); this.falls.count = this.rocks.length; this.rocks.forEach((b, i) => { e.set(b.r.x + b.a * b.r.y, b.r.y + b.a * b.r.z, b.r.z); M.compose(b.p, q.setFromEuler(e), V3(b.s, b.s, b.s)); this.falls.setMatrixAt(i, M); }); this.falls.instanceMatrix.needsUpdate = true; }
}
