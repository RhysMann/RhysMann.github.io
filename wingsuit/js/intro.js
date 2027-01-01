// The cliff edge: a photo-scanned rock ledge, a standing pilot, and the cameras that watch them decide.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=68';
import { W, height } from './world.js?v=68';
import { here } from './places.js?v=68';
import { picture, bytes } from './web.js?v=68';

const V3 = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const tex = async (u, srgb) => { const b = await picture(u), t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
const JUMP = .46, HANG = .95, HOP = 4.6, UP = 2.0; // seconds of crouch, seconds of plain falling, push-off forwards and up
const curve = (q, t, j) => { let i = 0; while (i < q.length - 2 && t > q[i + 1][0]) i++; const a = q[i], b = q[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), sl = n => n <= 0 || n >= q.length - 1 ? 0 : (q[n + 1][j] - q[n - 1][j]) / (q[n + 1][0] - q[n - 1][0]), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * sl(i) + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * sl(i + 1); }; // smooth camera path through [seconds, ...values]
const c105 = (c, v) => { c.fov = Math.min(112, v); c.updateProjectionMatrix(); };

export class Intro {
  static async load() {
    const [lb, pb, d, n] = await Promise.all([bytes('assets/ledge.bin?v=68'), bytes('assets/pilot.bin?v=68'), tex('assets/ledge_d.webp'), tex('assets/ledge_n.webp')]);
    const ledge = new THREE.BufferGeometry(); { const [nv, ni] = new Uint32Array(lb, 0, 2), P = new Int16Array(lb, 8, nv * 3), o = 8 + nv * 6, N = new Int8Array(lb, o, nv * 3), u = o + nv * 3, a = u + (-(nv * 9 + 8) & 3); ledge.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 2000), 3)); ledge.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); ledge.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(lb, a, nv * 2), 2, true)); ledge.setIndex(new THREE.BufferAttribute(new Uint32Array(lb.slice(a + nv * 4, a + nv * 4 + ni * 4)), 1)); }
    const pilot = new THREE.BufferGeometry(); { const [nv, ni] = new Uint32Array(pb, 0, 2); let o = 8; const f = k => Float32Array.from(new Int16Array(pb, o, nv * 3), v => v / 16000), at = (k, a, c) => pilot.setAttribute(k, new THREE.BufferAttribute(a, c)); at('position', f(), 3); o += nv * 6; at('aL', f(), 3); o += nv * 6; pilot.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(pb, o, nv * 3), 3, true)); o += nv * 3; at('mat', Float32Array.from(new Uint8Array(pb, o, nv)), 1); o += nv; at('aAo', Float32Array.from(new Uint8Array(pb, o, nv), v => v / 255), 1); o += nv; at('aW', Float32Array.from(new Uint8Array(pb, o, nv), v => v / 255), 1); o += nv; o += -o & 3; pilot.setIndex(new THREE.BufferAttribute(new Uint32Array(pb.slice(o, o + ni * 4)), 1)); }
    return { ledge, pilot, d, n };
  }
  constructor(R, me, a, others) {
    const v = x => ({ value: x }), dm = (vs, u) => R.mat(vs, S.DEPTH_F, u, { defines: { DEPTH: 1 }, side: THREE.DoubleSide }); this.R = R; this.me = me; this.lu = { uRD: v(a.d), uRN: v(a.n), uSnow: v(.5) };
    this.rock = new THREE.Mesh(a.ledge, R.mat(S.ROCK_V, S.ROCK_F, this.lu, { side: THREE.DoubleSide })); this.shR = new THREE.Mesh(a.ledge, dm(S.ROCK_V, this.lu)); this.rock.frustumCulled = this.shR.frustumCulled = false; R.scene.add(this.rock); R.smScene.add(this.shR);
    const top = (x, z) => { const p = a.ledge.attributes.position.array, I = a.ledge.index.array; let y = -9; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-9) continue; const l = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, m = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d; if (l >= 0 && m >= 0 && l + m <= 1) y = Math.max(y, l * p[a + 1] + m * p[b + 1] + (1 - l - m) * p[c + 1]); } return y; };
    // you in the middle, the other two on your shoulders
    this.pilots = [[me, 0, 0, 0], [others[1].f, -1.75, .75, 2.3, others[1]], [others[0].f, 1.35, .85, 4.1, others[0]]].map(([fl, x, z, ph, r]) => {
      const u = { ...fl.u, uRel: v(2), uFlut: v(1), uArm: v(0), uCrouch: v(0), uLean: v(0), uHead: v(new THREE.Vector2()), uBreath: v(0), uHide: v(0) }, m = new THREE.Mesh(a.pilot, R.mat(S.STAND_V, S.SUIT_F, u, { defines: { STAND: 1 }, side: THREE.DoubleSide })), sh = new THREE.Mesh(a.pilot, dm(S.STAND_V, u)); m.rotation.order = 'YXZ'; m.scale.setScalar(r ? (ph > 3 ? .97 : 1.05) : 1.02); sh.matrixAutoUpdate = false; m.frustumCulled = sh.frustumCulled = false; R.scene.add(m); R.smScene.add(sh);
      return { fl, u, m, sh, x, z, y: r ? top(x, z) : 0, ph, r };
    }); this.u = this.pilots[0].u; this.pilot = this.pilots[0].m;
    // rockfall: loose blocks from the same scans
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + .2 * Math.sin(x * 3.1 + 1.7 * y) * Math.cos(z * 2.7 - y) + .10 * Math.sin(x * 7 + z * 5) + .06 * Math.cos(y * 11 - x * 4); p.setXYZ(i, Math.round(x * k * 5) / 5 * .6 + x * k * .4, y * k * .85, z * k); } g.computeVertexNormals();
    this.falls = new THREE.InstancedMesh(g, R.mat(S.ROCK_V, S.ROCK_F, this.lu), 26); this.falls.frustumCulled = false; this.falls.count = 0; R.scene.add(this.falls); this.rocks = [];
  }
  set(course, first) {
    const L = W.ledges[course.def.id]; this.L = L; this.yaw = L[3]; this.f = V3(Math.sin(L[3]), 0, -Math.cos(L[3])); this.sd = V3(-this.f.z, 0, this.f.x); this.P = V3(L[0], L[1], L[2]); this.lu.uSnow.value = ss(here ? here.snowUp - 700 : 2100, here ? here.snowUp + 300 : 3300, L[1]);
    for (const m of [this.rock, this.shR]) { m.position.copy(this.P); m.rotation.set(0, -L[3], 0); m.visible = true; }
    this.course = course; this.t = 0; this.lt = -1; this.shot = first ? -1 : 0; this.first = first; this.storm = !!this.R.mood?.storm; this.veil = 0; this.strike = null; this.jolt = 0; this.st = 0; this.rocks.length = 0; this.falls.count = 0; for (const p of this.pilots) { p.u.uCrouch.value = p.u.uArm.value = p.u.uLean.value = 0; p.u.uHide.value = 0; p.m.visible = p.sh.visible = true; p.P = V3().copy(this.P).addScaledVector(this.sd, p.x).addScaledVector(this.f, -p.z); p.P.y += p.y - .035; } this.next();
  }
  hide(all) { for (const p of this.pilots) p.m.visible = p.sh.visible = false; if (all) { this.rock.visible = this.shR.visible = false; } }
  // shot lists: a slow reveal the first time, straight to the shoulder on a retry
  next() { const order = this.first ? this.storm ? ['storm', 'cliff', 'face', 'boots', 'void', 'shoulder', 'side', 'wide'] : ['drone', 'cliff', 'face', 'boots', 'void', 'shoulder', 'side', 'wide'] : ['shoulder', 'face', 'void', 'side', 'wide', 'boots']; this.shot = this.first && this.shot === order.length - 1 ? 2 : (this.shot + 1) % order.length; this.drone = this.first && this.shot < 2; this.shed = false; this.cues = this.storm && this.first ? { storm: [[1.15, .75, .5], [2.35, .55, -.7], [6.75, 1, .16]], cliff: [[.95, 1, Math.PI + .10], [5.1, .6, Math.PI - .5]], void: [[1.6, .8, -.1]] }[order[this.shot]] || [] : []; this.name = order[this.shot]; this.dur = { storm: 10.9, drone: 7.6, cliff: 7, wide: 5, boots: 4.5, face: 5.5, void: 5, shoulder: 8, side: 5 }[this.name]; this.st = 0; this.R.cut = true; }
  // time stretches as the feet leave the rock; on a retry, or at a second press, everything runs quicker and settles to true speed by the end
  rate(t) { const w = this.pilots[0].way, k = w ? t / w.end : 0; return this.first && !this.fast ? 1 - .48 * ss(JUMP - .1, JUMP + .05, t) * (1 - ss(JUMP + .5, JUMP + 1.3, t)) : 1 + 3.9 * (1 - ss(.60, .98, k)); }
  // seconds from the press to the start of the race, as watched
  span(sim) { this.ways(sim); const e = this.pilots[0].way.end; let t = 0, s = 0; while (t < e && s < 16) { t += .01 * this.rate(t); s += .01; } return s; }
  ways(sim) { const B = V3(sim.x, sim.y, sim.z), v1 = V3(Math.sin(sim.yaw) * Math.cos(sim.gam), Math.sin(sim.gam), -Math.cos(sim.yaw) * Math.cos(sim.gam)); for (const p of this.pilots) p.way = this.plan(p, p.r ? p.r.f.goal : B, v1, sim.v * 1.9); }
  leap() { if (this.lt >= 0) { this.fast = true; return; } if (this.lt < 0) { this.lt = 0; this.fast = false; this.C0 = null; this.speed = 0; for (const p of this.pilots) p.way = null; const c = this.R.cam; this.c0 = c.position.clone(); } }
  // pose, camera; returns true when the wings take over. eye: inside the goggles
  update(dt, sim, eye, calm, time) {
    const { f, sd, P, u, R } = this, cam = R.cam, up = V3(0, 1, 0), w = cam.aspect < 1 ? 1.32 : 1; this.t += dt; this.st += dt; const t = this.t, go = this.lt >= 0; if (go) this.lt += dt * this.rate(this.lt);
    // the storm's own shots strike on cue; nobody on the rock stays calm when it does
    this.jolt *= Math.exp(-dt * 2.4); if (this.cues.length && this.st > this.cues[0][0] && !go) { const [, k, a] = this.cues.shift(); this.strike = { k, dir: V3().copy(f).applyAxisAngle(up, -a), wait: this.name === 'storm' && this.st < 3 ? .05 : .18 }; if (this.st > 3 || this.name !== 'storm') this.jolt = k; }
    this.veil = !go && this.name === 'storm' && !eye ? 1 - ss(2.5, 4.1, this.st) : 0;
    const nerve = Math.min(1, t / 14), gust = .5 + .5 * Math.sin(t * .7) * Math.sin(t * .31 + 1); let look = 0, hx = 0; u.uHide.value = eye ? 1 : 0;
    // each looks out, then down at the drop, then away; now and then the others look at you
    for (const p of this.pilots) { const q = t + p.ph, l = ss(.2, .6, Math.sin(q * .55 - .7)), x = Math.sin(q * .37) * .28 * (1 - l) + (p.r ? Math.sign(p.x) * .75 * ss(.55, .8, Math.sin(q * .43 + 1)) : 0), br = Math.sin(q * (2.1 + nerve * 1.5)), U = p.u; if (!p.r) { look = l; hx = x; } U.uBreath.value = br; U.uFlut.value = .35 + gust * .9;
      if (go) { U.uHead.value.set(0, lerp(-.5, .15, ss(.1, .5, this.lt))); continue; } U.uHead.value.set(x, -.08 - .46 * l * (p.r ? .6 : 1)); p.m.position.copy(p.P); p.m.rotation.set(0, -this.yaw, 0); U.uArm.value = .05 + .03 * Math.sin(q * .8) + (p.r ? .05 : 0); U.uLean.value = .03 + .09 * l + Math.sin(q * .9) * .008; U.uCrouch.value = .10 + br * .012 + (p.r ? .06 : 0) + this.jolt * (p.r ? .42 : .26); p.m.updateMatrix(); p.sh.matrix.copy(p.m.matrix); }
    if (go) return this.fly(dt, sim, eye, calm, w);
    if (this.st > this.dur && !eye) this.next();
    const C = V3(), T = V3(), k = this.st, at = (x, y, z) => V3().copy(P).addScaledVector(sd, x).addScaledVector(f, z).addScaledVector(up, y); let fv = 50, dof = 0, foc = 3;
    if (eye) { C.copy(at(0, 1.66, .10)); const p = -.14 - .98 * look; T.copy(C).addScaledVector(f, Math.cos(p)).addScaledVector(sd, hx * .8).addScaledVector(up, Math.sin(p)); fv = 78; }
    else switch (this.name) {
      case 'drone': { // in low from behind, over the helmets, then nose down past the lip while the lens opens: the whole drop at once
        const q = [[0, 1.6, 5.4, -19, 0, 1.2, 4, 46], [2.7, .5, 3.5, -4.6, 0, .4, 6, 50], [4.4, .15, 4.8, -2.1, 0, -4.5, 3.6, 56], [7.8, -.3, 14, -.9, 0, -20, 9.5, 80]], c = [1, 2, 3, 4, 5, 6, 7].map(j => curve(q, k, j)); C.copy(at(c[0], c[1], c[2])); T.copy(at(c[3], c[4], c[5])); fv = c[6];
        if (k > 3.5 && !this.shed) { this.shed = true; for (let i = 0; i < 9; i++) this.rocks.push({ p: at(-1.6 + i * .4, -.2 - .2 * (i % 3), 1.5 + .5 * (i % 2)), v: V3().addScaledVector(f, 2.2 + i % 4 * .5), r: V3(i, i * 1.7, i * .6), s: .07 + .05 * (i % 3), a: 0 }); } break; }
      case 'storm': { // down through black cloud that flickers from inside, out over three small figures, across their helmets and nose down past the lip as the valley lights up
        const q = [[0, 5, 128, -52, 0, 74, 40, 62], [2.6, 3.4, 60, -33, 0, 16, 20, 60], [4.4, 1.9, 15, -16, 0, .8, 3, 50], [6.0, .8, 3.5, -6.2, 0, 2.3, 9, 50], [7.6, .4, 3.3, -4.0, 0, 3.5, 11, 56], [9.0, .1, 5.2, -1.4, 0, -5, 7, 66], [11, -.3, 13, -.9, 0, -19, 10, 82]], c = [1, 2, 3, 4, 5, 6, 7].map(j => curve(q, k, j)); C.copy(at(c[0], c[1], c[2])); T.copy(at(c[3], c[4], c[5])); fv = c[6];
        if (k > 8.3 && !this.shed) { this.shed = true; for (let i = 0; i < 9; i++) this.rocks.push({ p: at(-1.6 + i * .4, -.2 - .2 * (i % 3), 1.5 + .5 * (i % 2)), v: V3().addScaledVector(f, 2.2 + i % 4 * .5), r: V3(i, i * 1.7, i * .6), s: .07 + .05 * (i % 3), a: 0 }); } break; }
      case 'cliff': { // from out over nothing, looking back: three people on a rock, and what is under them
        const e = k / 7, m = 1 - (1 - e) ** 1.8; C.copy(at(lerp(5, 74, m), lerp(-9, 34, m), lerp(17, 185, m))); T.copy(at(0, lerp(.6, -105, m), 0)); fv = lerp(48, 58, m); break; }
      case 'wide': C.copy(at(15 - k * .9, 2.2 + k * .35, 12 + k * 1.3)); T.copy(at(1.5, .4, 0)); fv = 30; break;
      case 'boots': C.copy(at(.62 - k * .03, .34, -1.15 + k * .10)); T.copy(at(.0, -.35 - k * .06, 1.5)); fv = 46; dof = 1; foc = 1.2; break;
      case 'face': C.copy(at(-.85 + k * .10, 1.30 + k * .03, 1.75)); T.copy(at(.12, 1.52, 0)); fv = 36; dof = 1; foc = 1.95; break;
      case 'void': C.copy(at(.15, 3.7 + k * .12, -.95)); T.copy(at(0, -7, 3.2)); fv = 46 + k * 5; break;
      case 'side': C.copy(at(3.6 - k * .12, 1.2, .6 + k * .12)); T.copy(at(-.2, 1.0, .5)); fv = 40; dof = .6; foc = 3.6; break;
      default: C.copy(at(w > 1 ? .30 : .85 - k * .03, 2.55 - k * .02, -2.35 + k * .10)); T.copy(at(w > 1 ? .02 : -.2, -.35, 3)); fv = w > 1 ? 74 : 62; dof = .25; foc = 3; }
    if (!eye) { const g = height(C.x, C.z) + .5; if (/wide|drone|cliff|storm/.test(this.name) && C.y < g) C.y = g; }
    const s = calm ? 0 : .006 + gust * .007 + this.jolt * .012 + this.veil * .22, a = time * (this.veil > 0 ? 1 + 2 * this.veil : 1); C.add(V3(Math.sin(a * 1.7) * s, Math.sin(a * 2.3 + 1) * s, Math.sin(a * 1.9 + 2) * s)); cam.position.copy(C); cam.up.copy(up); cam.lookAt(T); if (!calm) cam.rotateZ(Math.sin(a * .8) * .006);
    this.lens(fv * (this.name === 'shoulder' || eye ? 1 : w), dof, foc); return false;
  }
  lens(fv, dof, foc) { const c = this.R.cam; c.fov = Math.min(105, fv); c.near = .22; c.updateProjectionMatrix(); this.R.post.dof = dof; this.R.post.foc = foc; }
  // one body's leap: crouch, a second of nothing, then a dive down the face that bends out into the line of flight.
  // The way down is one curve; speed along it only ever builds, up to exactly the speed the race starts with.
  plan(p, A, v1, V1) {
    const { f } = this, up = V3(0, 1, 0), P0 = V3().copy(p.P).addScaledVector(f, HOP * HANG).addScaledVector(up, UP * HANG - 4.9 * HANG * HANG), d0 = V3().addScaledVector(f, HOP).addScaledVector(up, UP - 9.8 * HANG), v0 = d0.length(); d0.divideScalar(v0);
    const l = P0.distanceTo(A), P1 = V3().copy(P0).addScaledVector(d0, l * .30), P2 = V3().copy(A).addScaledVector(v1, -Math.min(l * .42, Math.hypot(A.x - P0.x, A.z - P0.z) * .62)), at = (u, o) => { const m = 1 - u; return o.set(0, 0, 0).addScaledVector(P0, m * m * m).addScaledVector(P1, 3 * m * m * u).addScaledVector(P2, 3 * m * u * u).addScaledVector(A, u * u * u); };
    const n = 160, S = [0], a = at(0, V3()), b = V3(); for (let i = 1; i <= n; i++) { at(i / n, b); S.push(S[i - 1] + a.distanceTo(b)); a.copy(b); }
    // speed: v0 at first, gathering, then easing into V1. The time it takes follows from the length
    const g = u => .42 * u ** 1.6 + .58 * u * u * (3 - 2 * u); const G = [0]; for (let i = 1; i <= n; i++) G.push(G[i - 1] + (g((i - 1) / n) + g(i / n)) / 2 / n); const T = S[n] / (v0 + (V1 - v0) * G[n]), end = JUMP + HANG + T;
    const find = t => { const u = clamp((t - JUMP - HANG) / T, 0, 1), k = Math.min(n - 1, u * n | 0), s = T * (v0 * u + (V1 - v0) * lerp(G[k], G[k + 1], u * n - k)); let lo = 0, hi = n; while (hi - lo > 1) { const m = lo + hi >> 1; S[m] <= s ? lo = m : hi = m; } return clamp((lo + (s - S[lo]) / ((S[hi] - S[lo]) || 1)) / n, 0, 1); };
    return { end, V: t => t < JUMP ? 0 : t < JUMP + HANG ? Math.hypot(HOP, UP - 9.8 * (t - JUMP)) : v0 + (V1 - v0) * g(clamp((t - JUMP - HANG) / T, 0, 1)), pos: (t, o) => { if (t <= JUMP) return o.copy(p.P); const h = t - JUMP; return h < HANG ? o.copy(p.P).addScaledVector(f, HOP * h).addScaledVector(up, UP * h - 4.9 * h * h) : at(find(t), o); } };
  }
  body(p, t, sim, side) {
    const { sd } = this, up = V3(0, 1, 0), u = p.u, w = p.way, pos = w.pos(t, V3()), k = clamp(t / w.end, 0, 1), q = w.pos(Math.min(w.end, t + .02), V3()), q0 = w.pos(Math.max(JUMP + .01, Math.min(w.end, t + .02) - .04), V3()), d = q.sub(q0), slope = t > JUMP + .02 ? Math.atan2(d.y, Math.hypot(d.x, d.z)) * ss(JUMP + .02, JUMP + .7, t) : 0;
    if (side) pos.addScaledVector(sd, side * Math.sin(Math.PI * ss(.12, 1, k)) ** 2);
    const tip = ss(JUMP - .05, JUMP + 1.25, t), pitch = lerp(Math.PI / 2, lerp(slope, sim.gam, ss(.8, 1, k)) + .1, tip), wing = ss(JUMP - .1, JUMP + .6, t), swap = pitch < .55; p.slope = slope; u.uCrouch.value = .10 + .85 * ss(0, .30, t) * (1 - ss(.32, JUMP + .10, t)); u.uArm.value = -.12 * ss(0, .3, t) + 1.12 * wing; u.uLean.value = .05 + .5 * ss(0, .34, t) * (1 - ss(JUMP - .08, JUMP + .35, t)); u.uFlut.value = 1 + 1.6 * ss(JUMP, JUMP + 1.2, t);
    p.m.visible = p.sh.visible = !swap; p.fl.obj.visible = swap; p.fl.u.uFlut.value = 1.6; p.fl.u.uSpread.value = .5;
    // both bodies turn about the hips
    const hip = V3().copy(pos).addScaledVector(up, 1.0 * (1 - ss(.75, 1, k))); p.m.rotation.set(pitch - Math.PI / 2, -this.yaw, 0); p.m.position.copy(pos).addScaledVector(up, 1.0).sub(V3(0, 1.02, 0).applyEuler(p.m.rotation)); if (t < JUMP) p.m.position.copy(p.P); p.m.updateMatrix(); p.sh.matrix.copy(p.m.matrix);
    const roll = (p.r ? -.5 * Math.sign(side) : -.42) * Math.sin(Math.PI * ss(.30, .96, k)) ** 2; p.fl.obj.position.copy(hip); p.fl.obj.rotation.set(pitch, -lerp(this.yaw, sim.yaw, ss(.5, 1, k)), roll); p.fl.u.uRel.value = 40; return hip;
  }
  fly(dt, sim, eye, calm, w) {
    const { f, sd, P, me, R } = this, cam = R.cam, up = V3(0, 1, 0), t = this.lt, M = this.pilots[0], narrow = cam.aspect < 1 ? 1.15 : 1;
    if (!M.way) this.ways(sim); const end = M.way.end, k = clamp(t / end, 0, 1); this.speed = M.way.V(t) / 1.9;
    let hip; for (const p of this.pilots) { if (!p.r) { hip = this.body(p, t, sim, 0); if (eye) me.obj.visible = false; continue; } const d = p.r.d.delay; this.body(p, Math.max(0, t - d) * p.way.end / (end - d), sim, p.r.d.lane * 5); p.fl.sync(); }
    const o = me.obj.position, look = ss(.72, 1, k), pit = lerp(M.slope, sim.gam, look), hd = V3(Math.sin(sim.yaw), 0, -Math.cos(sim.yaw)), F = V3().copy(f).lerp(hd, ss(.4, 1, k)).normalize(), dir = V3().copy(F).multiplyScalar(Math.cos(pit)).addScaledVector(up, Math.sin(pit)); let fv;
    if (eye) { const q = lerp(-.95, pit, ss(JUMP, JUMP + 1.4, t)), C = V3().copy(hip).addScaledVector(dir, lerp(.10, .75, ss(JUMP, JUMP + 1, t))).add(V3(0, lerp(.66, .22, ss(JUMP, JUMP + 1.2, t)), 0)); cam.position.copy(C); cam.up.copy(up); cam.lookAt(C.addScaledVector(F, Math.cos(q) * 16).add(V3(0, Math.sin(q) * 16 + .7 * look, 0))); fv = lerp(78, narrow > 1 ? 102 : 82, ss(.3, 1, k)); }
    else {
      // one unbroken move: over the lip behind you, out to your side as the face streams past, and home to the exact place the flight camera flies from
      const s = ss(.20, .52, k) * (1 - ss(.60, .985, k)) * (this.first ? 1 : .22), a = 2.25 * s, sp = clamp((sim.v - 35) / 60, 0, 1.3), far = lerp(lerp(2.75, 3.1, ss(0, .2, k)), (2.35 + sp * .14) * narrow, look) + 1.5 * s * narrow, h = lerp(lerp(1.55, 1.15, ss(.05, .35, k)), .90 + .2 * (narrow - 1) * 4, look) - .75 * s, axis = V3().copy(F).lerp(dir, (.30 + .70 * ss(.05, .3, k)) * (1 - .72 * s)).normalize();
      const want = V3().copy(o).addScaledVector(axis, -Math.cos(a) * far).addScaledVector(V3(-F.z, 0, F.x), Math.sin(a) * far).add(V3(0, h, 0)), T = V3().copy(o).addScaledVector(axis, lerp(3.4, .35, s) * (1 - look) + 16 * look).add(V3(0, lerp(-.7 * (1 - s), .9, look), 0)); const g = height(want.x, want.z) + .8; if (want.y < g) want.y = g;
      if (!this.C0) { this.C0 = this.name === 'shoulder' || this.name === 'void' ? this.c0.clone().sub(want) : V3(); this.T0 = V3().copy(P).addScaledVector(f, 3).add(V3(0, -.35, 0)).sub(T); if (this.name !== 'shoulder' && this.name !== 'void') { this.T0.set(0, 0, 0); R.cut = true; } this.v0 = cam.fov; }
      const e = 1 - ss(0, 1.15, t); want.addScaledVector(this.C0, e); T.addScaledVector(this.T0, e); cam.position.copy(want); cam.up.copy(up); cam.lookAt(T); if (!calm) cam.rotateZ(-.10 * s); fv = lerp(lerp(this.name === 'shoulder' ? this.v0 : 62, lerp(60, 52, s), 1 - e), narrow > 1 ? 84 + sp * 20 : 72 + sp * 9, ss(.62, 1, k));
    }
    const sh = calm ? 0 : .035 * ss(.35, .95, k); cam.position.x += Math.sin(t * 41) * sh; cam.position.y += Math.sin(t * 53) * sh; this.lens(fv, 0, 5); c105(cam, fv);
    if (t < end) return false; this.over = (t - end) / this.rate(end); for (const p of this.pilots) p.way = null; this.C0 = null; cam.near = 1; cam.updateProjectionMatrix(); R.post.dof = 0; this.hide(); return true;
  }
  // blocks breaking off the rim ahead; they stay hard against the walls, never on the line
  rockfall(sim, dust) {
    const P = this.course.pts, half = this.course.def.gorge.half; let j = sim.idx; while (j < P.length - 2 && P[j][3] < P[sim.idx][3] + 235) j++; if (P[j][4] < .85) return false;
    for (const side of [1, -1]) for (let i = 0; i < 8; i++) { const q = P[Math.min(P.length - 2, j + (Math.random() * 16 | 0))], n = P[Math.min(P.length - 1, P.indexOf(q) + 1)], l = Math.hypot(n[0] - q[0], n[2] - q[2]) || 1, o = side * (half + 5 + Math.random() * 7); this.rocks.push({ p: V3(q[0] - (n[2] - q[2]) / l * o, q[1] + 26 + Math.random() * 34, q[2] + (n[0] - q[0]) / l * o), v: V3(0, -14 - Math.random() * 12, 0), r: V3(Math.random() * 6, Math.random() * 6, Math.random() * 6), s: .5 + Math.random() ** 3 * 2.6, a: Math.random() * 6 }); }
    if (this.rocks.length > 26) this.rocks.splice(0, this.rocks.length - 26); dust(this.rocks[this.rocks.length - 1].p); dust(this.rocks[Math.max(0, this.rocks.length - 9)].p); return true;
  }
  tick(dt) { if (!this.rocks.length) { this.falls.count = 0; return; } const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.rocks = this.rocks.filter(b => { b.v.y -= 34 * dt; b.p.addScaledVector(b.v, dt); b.a += dt; const g = height(b.p.x, b.p.z); if (b.p.y < g && b.v.y < 0) { b.v.y *= -.25; b.p.y = g; } return b.a < 9 && b.p.y > g - 3; }); this.falls.count = this.rocks.length; this.rocks.forEach((b, i) => { e.set(b.r.x + b.a * b.r.y, b.r.y + b.a * b.r.z, b.r.z); M.compose(b.p, q.setFromEuler(e), V3(b.s, b.s, b.s)); this.falls.setMatrixAt(i, M); }); this.falls.instanceMatrix.needsUpdate = true; }
}
