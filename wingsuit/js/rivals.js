// Two other pilots race the same line. They fly the course itself, so they never cheat through rock;
// a gentle elastic keeps them close enough to hear, and lets go near the finish.
import * as THREE from 'three';
import { pointAt, PACE } from './game.js';
import { Flyer } from './flyer.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V3 = (...a) => new THREE.Vector3(...a);
export const PLACES = ['', '1st', '2nd', '3rd'];
export const RIVALS = [{ name: 'Reto', css: '#ff9a1f', c: [[.60, .22, .012], [.03, .03, .035], [.60, .42, .05]], lane: 1, delay: .13, k: 1 }, { name: 'Mila', css: '#4db4ff', c: [[.02, .14, .42], [.50, .60, .64], [.02, .02, .03]], lane: -1, delay: .27, k: .955 }];
export class Rivals {
  constructor(R) { this.all = RIVALS.map(d => { const f = new Flyer(R); f.set(d.c); f.obj.visible = false; return { d, f, s: 0, v: 118, x: 0, bank: 0, seed: d.lane * 2.1, done: false }; }); this.on = false; }
  set(course) { this.C = course; this.pace = course.def.rival; this.t = 0; for (const r of this.all) { r.s = course.pts[course.i0][3] + (r.d.k === 1 ? 5 : -7); r.v = 118; r.x = r.d.lane * 4.2; r.y = 0; r.bank = 0; r.done = false; r.f.obj.visible = false; r.f.canopy.visible = false; r.ahead = null; } }
  hide() { for (const r of this.all) r.f.obj.visible = false; this.on = false; }
  sAt(sim) { const P = this.C.pts, i = Math.min(sim.idx, P.length - 2), a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return a[3] + clamp(((sim.x - a[0]) * (b[0] - a[0]) + (sim.z - a[2]) * (b[2] - a[2])) / l, -8, 12); }
  frame(s) { const a = pointAt(this.C, clamp(s, 0, this.C.len)), b = pointAt(this.C, clamp(s + 6, 0, this.C.len + 6)), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return { a, dx: dx / l, dz: dz / l, slope: (b[1] - a[1]) / l }; }
  // h: simulated seconds
  step(h, sim, me) {
    this.t += h; const L = this.C.len, ev = [];
    for (const r of this.all) {
      const gap = r.s - me, left = 1 - r.s / L, el = clamp(left * 7, .25, 1); let want = this.pace * r.d.k * (1 + .07 * Math.sin(this.t * .21 + r.seed) + .05 * Math.sin(this.t * .53 + r.seed * 2)); want *= 1 - clamp((gap - 60) / 420, -.30, .24) * el; if (this.t < 3) want = Math.min(want, 126); r.v += (want - r.v) * (1 - Math.exp(-h * .8)); if (r.s < L) r.s += r.v * h; else if (!r.done) r.done = true;
      const F = this.frame(r.s), near = Math.abs(gap) < 45, rel = (sim.x - F.a[0]) * -F.dz + (sim.z - F.a[2]) * F.dx; let lane = r.d.lane * (2.6 + .8 * Math.sin(this.t * .4 + r.seed)); if (near && Math.abs(gap) < 28) lane = Math.abs(rel - lane) < 3.2 ? clamp(rel + (rel > lane ? -3.4 : 3.4), -4.6, 4.6) : lane; const px = r.x; r.x += (lane - r.x) * (1 - Math.exp(-h * 1.1)); r.vx = (r.x - px) / h; r.yo = 1.1 * Math.sin(this.t * .5 + r.seed);
      const w = gap > 0; if (r.ahead !== null && w !== r.ahead && this.t > 2.5 && Math.abs(gap) > 7) { ev.push([w ? 'passed' : 'pass', r]); r.ahead = w; } else if (r.ahead === null && this.t > 2.4) r.ahead = w;
    } return ev;
  }
  pose(dt, time) { for (const r of this.all) { const F = this.frame(r.s), G = this.frame(r.s + 40), o = r.f.obj, turn = Math.atan2(F.dx * G.dz - F.dz * G.dx, F.dx * G.dx + F.dz * G.dz), k = 1 - Math.exp(-dt * 5); r.bank += (clamp(turn * 2.6 + (r.vx || 0) * .10, -1.1, 1.1) - r.bank) * k; const p = V3(F.a[0] - F.dz * r.x, F.a[1] + (r.yo || 0) + .3, F.a[2] + F.dx * r.x); if (r.done) { p.x -= F.dz * r.d.lane * 9; p.z += F.dx * r.d.lane * 9; p.y += 3; r.f.canopy.visible = true; r.f.canopy.scale.setScalar(1); r.f.body.rotation.x = 1.15; } else { r.f.canopy.visible = false; r.f.body.rotation.x = 0; }
      o.visible = true; o.position.copy(p); o.rotation.set(Math.atan(F.slope) + .1, -Math.atan2(F.dx, -F.dz), -r.bank); r.f.u.uRel.value = 20; r.f.u.uFlut.value = 1.6; r.f.sync(); } }
  place(me) { return 1 + this.all.filter(r => r.s > me).length; }
}
