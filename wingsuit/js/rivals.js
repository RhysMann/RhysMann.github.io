// Two other pilots race the same line. They fly the course itself, so they never cheat through rock;
// they pace themselves against you, so there is always somebody to chase or hold off.
import * as THREE from '../vendor/three.module.min.js';
import { pointAt, laneAt, PACE } from './game.js?v=68';
import { KIND_TO } from './canyon.js?v=68';
import { Flyer } from './flyer.js?v=68';
import { TRAIL_V, TRAIL_F } from './shaders.js?v=68';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V3 = (...a) => new THREE.Vector3(...a);
export const PLACES = ['', '1st', '2nd', '3rd'];
export const RIVALS = [{ name: 'Reto', css: '#ff4fae', c: [[.5600, .0120, .1700], [.0175, .0175, .0194], [.3623, .3461, .3300]], lane: 1, delay: .13, k: 1 }, { name: 'Mila', css: '#3fc4ff', c: [[.0029, .1650, .5200], [.3461, .3569, .3677], [.0175, .0175, .0194]], lane: -1, delay: .27, k: .955 }];
// coloured smoke from a canister on the ankle, the way display pilots fly: you can see them, and where they went, from far off
const SN = 44;
class Smoke {
  constructor(R, c) {
    const g = this.g = new THREE.BufferGeometry(), at = (k, n) => { const a = new THREE.BufferAttribute(new Float32Array(SN * 2 * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at('position', 3); this.A = at('a', 1); g.setAttribute('side', new THREE.BufferAttribute(Float32Array.from({ length: SN * 2 }, (_, i) => i & 1 ? 1 : -1), 1));
    const id = []; for (let i = 0; i < SN - 1; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(id);
    this.m = new THREE.Mesh(g, R.mat(TRAIL_V, TRAIL_F, { uCol: { value: V3(...c).multiplyScalar(1.5).addScalar(.03) } }, { defines: { SMOKE: 1 }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.m.frustumCulled = false; this.m.renderOrder = 12; this.m.visible = false; R.scene.add(this.m); this.pts = []; this.t = 0; this.d = V3(); this.c = V3();
  }
  clear() { this.pts.length = 0; this.m.visible = false; }
  step(dt, o, cam, on) {
    for (const p of this.pts) p.t += dt; while (this.pts.length && this.pts[this.pts.length - 1].t > 1.5) this.pts.pop(); this.t += dt;
    if (on && dt && this.t > .034) { this.t = 0; this.pts.unshift({ p: V3(0, -.05, 1.2).applyQuaternion(o.quaternion).add(o.position), t: 0 }); if (this.pts.length > SN - 1) this.pts.pop(); }
    const n = this.pts.length; this.m.visible = n > 2; if (n < 3) return; const head = this.head ||= V3(); head.set(0, -.05, 1.2).applyQuaternion(o.quaternion).add(o.position);
    for (let i = 0; i < SN; i++) { const j = Math.min(i - 1, n - 1), q = j < 0 ? head : this.pts[j].p, t = j < 0 ? 0 : this.pts[j].t, a = this.pts[Math.min(j + 1, n - 1)].p, b = j < 1 ? head : this.pts[j - 1].p; this.d.subVectors(b, a); if (this.d.lengthSq() < 1e-6) this.d.set(0, 0, 1); this.c.subVectors(cam, q).cross(this.d).normalize().multiplyScalar(.05 + .34 * t); this.P.setXYZ(i * 2, q.x + this.c.x, q.y + this.c.y, q.z + this.c.z); this.P.setXYZ(i * 2 + 1, q.x - this.c.x, q.y - this.c.y, q.z - this.c.z); const al = i - 1 >= n - 1 ? 0 : (1 - t / 1.5) ** 1.3; this.A.setX(i * 2, al); this.A.setX(i * 2 + 1, al); }
    this.P.needsUpdate = this.A.needsUpdate = true;
  }
}
// what first place takes on each course: measured, about two boosts in three used well, a little more on the later mountains
const BAR = { jungfrau: 20, table: 20, paine: 19, dolomites: 17, trolltunga: 19, zion: 17, yosemite: 22, milford: 20, grandcanyon: 22, angel: 14, wadirum: 21, matterhorn: 16, trango: 9, everest: 14, chamonix: 18, tianmen: 15, eiger: 7 };
export class Rivals {
  constructor(R) { this.all = RIVALS.map(d => { const f = new Flyer(R, false, true); f.set(d.c); f.u.uGlow.value = .55; f.obj.visible = false; return { d, f, smoke: new Smoke(R, d.c[0]), s: 0, v: 118, x: 0, bank: 0, seed: d.lane * 2.1, done: false }; }); this.on = false; }
  set(course) { this.C = course; this.pace = course.def.rival; this.bar = (BAR[course.def.id] ?? 18) + (course.def.level ? 7.5 : 0) - 3.5 * KIND_TO(course.def); /* first place opens the next course, so the early ones ask less of you */ /* the steeper mountains hand the player about ten metres at the line: taken back here */ this.t = 0; this.adv = 0; for (const r of this.all) { r.s = course.pts[course.i0][3] + (r.d.k === 1 ? 5 : -7); r.v = 160; r.x = r.d.lane * 4.2; r.y = 0; r.bank = 0; r.done = false; r.f.obj.visible = false; r.f.canopy.visible = false; r.ahead = null; r.smoke.clear(); } }
  hide() { for (const r of this.all) { r.f.obj.visible = false; r.smoke.clear(); } this.on = false; }
  sAt(sim) { const P = this.C.pts, i = Math.min(sim.idx, P.length - 2), a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return a[3] + clamp(((sim.x - a[0]) * (b[0] - a[0]) + (sim.z - a[2]) * (b[2] - a[2])) / l, -8, 12); }
  frame(s) { const a = pointAt(this.C, clamp(s, 0, this.C.len)), b = pointAt(this.C, clamp(s + 6, 0, this.C.len + 6)), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, o = laneAt(this.C, s); a[0] -= dz / l * o; a[2] += dx / l * o; return { a, dx: dx / l, dz: dz / l, slope: (b[1] - a[1]) / l }; }
  // h: simulated seconds
  step(h, sim, me) {
    this.t += h; const L = this.C.len, ev = []; this.adv = clamp(this.adv + (sim.v - this.pace) * h * .02 - this.adv * h * .006, -20, 70);
    for (const r of this.all) {
      // they fight for places right around you: each swings from just ahead to just behind. Time gained on the pace, over the whole race, is what holds them off, and by the line it has to be enough
      const gap = r.s - me, fin = clamp((r.s / L - .90) / .07, 0, 1), t = this.t + (r.d.k === 1 ? 0 : 9), swing = 17 * Math.sin(t * .19 + r.seed) + 8 * Math.sin(t * .43 + r.seed * 2); const lead = (this.adv - this.bar * clamp(me / L, 0, 1)) * 1.4, goal = clamp((r.d.k === 1 ? 15 : 7) * (1 - fin) - (r.d.k === 1 ? 0 : 7 * fin) + swing * (1 - fin * .9) - lead, this.t < 4 ? 4 : -26, 42);
      const want = clamp(sim.v * Math.cos(sim.gam || 0) + clamp((goal - gap) * .55, -34, 34), 60, 300); r.v += (want - r.v) * (1 - Math.exp(-h * 2.6)); if (r.s < L) r.s += r.v * h; else if (!r.done) r.done = true;
      const F = this.frame(r.s), near = Math.abs(gap) < 45, rel = (sim.x - F.a[0]) * -F.dz + (sim.z - F.a[2]) * F.dx; let lane = r.d.lane * (2.6 + .8 * Math.sin(this.t * .4 + r.seed)); if (near && Math.abs(gap) < 28) lane = Math.abs(rel - lane) < 3.2 ? clamp(rel + (rel > lane ? -3.4 : 3.4), -4.6, 4.6) : lane; const px = r.x; r.x += (lane - r.x) * (1 - Math.exp(-h * 1.1)); r.vx = (r.x - px) / h; r.yo = 1.1 * Math.sin(this.t * .5 + r.seed);
      const w = gap > 0; if (r.ahead !== null && w !== r.ahead && this.t > 2.5 && Math.abs(gap) > 7) { ev.push([w ? 'passed' : 'pass', r]); r.ahead = w; } else if (r.ahead === null && this.t > 2.4) r.ahead = w;
    } return ev;
  }
  pose(dt, time, cam) { this.cam = cam; for (const r of this.all) { const F = this.frame(r.s), G = this.frame(r.s + 40), o = r.f.obj, turn = Math.atan2(F.dx * G.dz - F.dz * G.dx, F.dx * G.dx + F.dz * G.dz), k = 1 - Math.exp(-dt * 5); r.bank += (clamp(turn * 2.6 + (r.vx || 0) * .10, -1.1, 1.1) - r.bank) * k; const p = V3(F.a[0] - F.dz * r.x, F.a[1] + (r.yo || 0) + .3, F.a[2] + F.dx * r.x); if (r.done) { p.x -= F.dz * r.d.lane * 9; p.z += F.dx * r.d.lane * 9; p.y += 3; r.f.canopy.visible = true; r.f.canopy.scale.setScalar(1); r.f.body.rotation.x = 1.15; } else { r.f.canopy.visible = false; r.f.body.rotation.x = 0; }
      o.visible = true; o.position.copy(p); o.rotation.set(Math.atan(F.slope) + .1, -Math.atan2(F.dx, -F.dz), -r.bank); r.f.u.uRel.value = 20; r.f.u.uFlut.value = 1.6; r.f.sync(); r.smoke.step(dt, o, this.cam, !r.done); } }
  place(me) { return 1 + this.all.filter(r => r.s > me).length; }
}
