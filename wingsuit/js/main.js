import * as THREE from '../vendor/three.module.min.js';
import * as S from './shaders.js?v=68';
import { W, loadWorld, height } from './world.js?v=68';
import { carve } from './canyon.js?v=68';
import { Renderer, QUALITY, MOODS } from './render.js?v=68';
import { Flyer, SUITS, loadFlyer } from './flyer.js?v=68';
import { Audio } from './audio.js?v=68';
import { mobile, died, watch, setLean, fetched } from './web.js?v=68';
import { Wet } from './wet.js?v=68';
import { Intro } from './intro.js?v=68';
import { Rivals, RIVALS, PLACES } from './rivals.js?v=68';
import { Gorge } from './gorge.js?v=68';
import { HD, TIMES, STAGES } from './hd.js?v=68';
import { Props } from './props.js?v=68';
import { Strew } from './strew.js?v=68';
import { PLACES as TOUR, here, travel, daily, DAY, bag } from './places.js?v=68';
import { Open } from './open.js?v=68';
import * as gear from './gear.js?v=68';
import * as goals from './goals.js?v=68';
import * as board from './board.js?v=68';
import { over, COURSES, buildCourse, pointAt, laneAt, Sim, PACE, RINGS, BURN } from './game.js?v=68';

const $ = id => document.getElementById(id), V3 = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, fmt = n => Math.round(n).toLocaleString('en-GB').replace(/,/g, '\u2009');
const qs = new URLSearchParams(location.search), KEY = 'nordwand1';
let save = { best: {}, medals: {}, suit: 0, q: 'auto', inv: false, mus: true, snd: true, line: true, ghost: false, fp: false, manual: false, full: false, plays: 0, daily: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
// bump the ghost key whenever the flight lines change, or old ghosts fly through walls
let ghosts = {}; try { ghosts = JSON.parse(localStorage.getItem(KEY + 'g5') || '{}'); } catch { /* private mode */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, isTouch = matchMedia('(pointer:coarse)').matches; if (isTouch) document.body.classList.add('touch');

let R, me, strew, ghost, fx, sim, course, mode = 'menu', sel = 'mannlichen', dailyRun = null, time = 0, acc = 0, slow = 1, stateT = 0, shake = 0, rec = [], gRun = null, shownScore = 0, camP = V3(), camQ = new THREE.Quaternion(), fov = 72, shot = 0, shotT = 0, look = V3(), hintT = 0, intro, gorge, hd, hdF, props, fear = 0, fallAt = 0, canyon = false, gaps = 0, riv, meS = 0, rank = 2, draft = 0, boardT = 0, tags = [], shed = false;
const snd = new Audio(); snd.on = save.snd; snd.music = save.mus;
const inp = { ox: 0, oy: 0, px: 0, py: 0, mx: 0, my: 0, keys: {}, down: false, touch: null, tx: 0, ty: 0, tb: false, useMouse: false, sx: 0, sy: 0 };
const today = () => { const d = new Date(); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
const stars = () => Object.values(save.medals).reduce((a, b) => a + b, 0);

// ------------------------------------------------------------------ effects
class FX {
  constructor() {
    const v = x => ({ value: x }), sc = R.scene;
    this.gates = []; this.gGeo = new THREE.TorusGeometry(1, .045, 14, 112); this.line = [];
    this.gateGroup = new THREE.Group(); sc.add(this.gateGroup);
    { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: S.SHAFT_V, fragmentShader: S.SHAFT_F, uniforms: { uCam: R.U.uCam, uTime: R.U.uTime, uCol: { value: V3() }, uA: { value: 0 }, uAt: { value: V3() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.beam.frustumCulled = false; this.beam.renderOrder = 12; this.beam.visible = false; sc.add(this.beam); } // a shaft of light stands on the next ring
    const lg = new THREE.PlaneGeometry(1, 1), dots = this.dots = new THREE.InstancedMesh(new THREE.ConeGeometry(.75, 3, 4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vP; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 vP; uniform vec3 uCam,uCol; void main(){ float d=distance(vP,uCam); gl_FragColor=vec4(uCol,.9*smoothstep(12.,40.,d)*smoothstep(330.,180.,d)); }', uniforms: { uCam: R.U.uCam, uCol: v(V3()) }, transparent: true, depthWrite: false }), 14); dots.frustumCulled = false; dots.renderOrder = 15; sc.add(dots); lg.dispose();
    // ankle smoke
    this.n = 110; this.trails = [0, 1].map(() => { const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(n * 2), 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('side', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i & 1 ? 1 : -1), 1)); const id = []; for (let i = 0; i < n - 1; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(id); const m = new THREE.Mesh(g, R.mat(S.TRAIL_V, S.TRAIL_F, { uCol: v(V3(.9, .1, .1)) }, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 12; sc.add(m); return { m, pts: [] }; });
    // airborne ice crystals for speed
    const g = new THREE.InstancedBufferGeometry(), k = 420, off = new Float32Array(k * 3).map(() => Math.random() * 90); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -.5, 0, 1, -.5, 0, 1, .5, 0, -1, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3)); g.instanceCount = k;
    this.streak = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: S.STREAK_V, fragmentShader: S.STREAK_F, uniforms: { uCam: R.U.uCam, uVel: v(V3(0, 0, 1)), uLen: v(1), uB: v(90), uCol: v(V3(1, 1, 1)), uA: v(.3) }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.streak.frustumCulled = false; this.streak.renderOrder = 16; sc.add(this.streak);
    this.puffs = [];
  }
  setCourse(C) { this.signs(C); this.gateGroup.clear(); this.gates = C.gates.map(g => { const o = new THREE.Group(), u = { uCol: { value: V3() }, uA: { value: 1 }, uNext: { value: 0 }, uTube: { value: .045 }, uPxW: { value: .0034 }, uCam: R.U.uCam, uTime: R.U.uTime }, m = new THREE.ShaderMaterial({ vertexShader: S.RING_V, fragmentShader: S.GATE_F, uniforms: u, transparent: true }), k = new THREE.Mesh(this.gGeo, m); k.renderOrder = 14; k.frustumCulled = false; o.add(k); const gu = { ...u, uA: { value: 0 } }, gh = new THREE.Mesh(this.gGeo, new THREE.ShaderMaterial({ vertexShader: S.RING_V, fragmentShader: S.GATE_F, uniforms: gu, transparent: true, depthTest: false, depthWrite: false })); gh.renderOrder = 13; gh.frustumCulled = false; o.add(gh); /* seen faintly through whatever stands in front */ o.position.set(...g.p); o.scale.setScalar(g.r); o.lookAt(g.p[0] + g.d[0], g.p[1] + g.d[1], g.p[2] + g.d[2]); this.gateGroup.add(o); return { o, u, gu, gh, p: g.p, burst: 0, state: 0, r: g.r }; }); }
  // yellow chevrons on the outside of every held corner: they say which way it goes, the pilot does the turning
  signs(C) {
    if (!this.sign) { const w = 1.5, h = 2.1, t = 1.25, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, h, 0, -w + t, h, 0, w, 0, 0, w - t, 0, 0, -w, -h, 0, -w + t, -h, 0], 3)); g.setIndex([0, 3, 1, 1, 3, 2, 3, 4, 5, 3, 5, 2]); this.sign = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ vertexShader: 'varying float vD; uniform vec3 uCam; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vD=distance(w.xyz,uCam); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying float vD; uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol,smoothstep(6.,16.,vD)*smoothstep(420.,300.,vD)); }', uniforms: { uCam: R.U.uCam, uCol: { value: V3() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 160); this.sign.frustumCulled = false; this.sign.renderOrder = 13; R.scene.add(this.sign); }
    const P = C.pts, M = new THREE.Matrix4(), X = V3(), Y = V3(0, 1, 0), Z = V3(); let n = 0;
    for (let i = 2; i < P.length - 6; i++) { if (!P[i][5] || P[i - 1][5]) continue; const sg = Math.sign(P[i][5]); let s = P[i][3] + 20, j = i; for (let k = 0; k < 9 && n < 160; k++, s += k % 3 ? 7 : 62) { while (j < P.length - 3 && P[j][3] < s) j++; if (!P[j][5]) break; const p = P[j], q = P[j + 2], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, dx = (q[0] - p[0]) / l, dz = (q[2] - p[2]) / l, o = -sg * (p[4] > .1 ? 6.8 : 11); X.set(-dz * sg, 0, dx * sg); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); M.setPosition(p[0] - dz * o, p[1] + 2.4, p[2] + dx * o); this.sign.setMatrixAt(n++, M); } }
    this.sign.count = n; this.sign.instanceMatrix.needsUpdate = true;
  }
  update(dt, S1, vis) {
    if (this.sign) { this.sign.visible = vis && this.sign.count > 0; const k = 1 / (R.mood.exp * 6.5); this.sign.material.uniforms.uCol.value.set(k * 5, k * 3.3, k * .05); }
    this.beam.visible = false; const I = 1 / (R.mood.exp * 6.5); this.gates.forEach((g, i) => { const d = i - S1.gate; g.o.visible = vis && (g.burst > 0 || (d >= 0 && d < 4)); if (!g.o.visible) return; if (g.burst > 0) { g.gh.visible = false; g.burst -= dt * 2.4; g.o.scale.setScalar(g.r * (1 + (1 - g.burst) * 1.3)); g.u.uA.value = Math.max(0, g.burst) ** 2; if (g.burst <= 0) { g.burst = 0; g.o.visible = false; } return; } const n = d === 0; g.gh.visible = n; g.gu.uA.value = .38; g.u.uTube.value = .045; if (n) { const c = R.cam.position, q = Math.hypot(g.p[0] - c.x, g.p[1] - c.y, g.p[2] - c.z), b = this.beam, w = b.material.uniforms; b.visible = true; w.uAt.value.set(g.p[0], g.p[1] + g.r, g.p[2]); w.uCol.value.set(I * 5, I * 1.1, I * .05); w.uA.value = clamp((q - 50) / 90, 0, 1); } g.u.uNext.value = n ? 1 : 0; n ? g.u.uCol.value.set(I * 5, I * 4.8, I * 4.5) : g.u.uCol.value.setScalar(I * 4.5); g.u.uPxW.value = (n ? .0125 : .0026) * Math.tan(R.cam.fov * .00873); g.u.uA.value = n ? 1 : [0, .45, .25, .12][d]; });
    // flight-line chevrons
    this.dots.visible = vis && save.line; if (this.dots.visible) { const C = S1.C, s0 = C.pts[S1.idx][3], M = new THREE.Matrix4(), o = V3(); this.dots.material.uniforms.uCol.value.set(I * 5, I * .9, I * .02); for (let i = 0; i < 14; i++) { const s = (Math.floor(s0 / 24) + 1 + i) * 24, a = pointAt(C, Math.min(s, C.len - 1)), b = pointAt(C, Math.min(s + 4, C.len)); o.set(...a); M.lookAt(o, V3(...b), V3(0, 1, 0)); M.setPosition(o); if (s > C.len) M.makeScale(0, 0, 0); this.dots.setMatrixAt(i, M); } this.dots.instanceMatrix.needsUpdate = true; }
    const cam = R.cam.position; for (const p of this.puffs) { p.t += dt; p.m.material.uniforms.uAge.value = p.t; if (p.t > 3) { R.scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); p.dead = true; } } this.puffs = this.puffs.filter(p => !p.dead);
    this.trails.forEach(t => { const P = t.m.geometry.attributes.position, A = t.m.geometry.attributes.a, n = this.n, q = V3(), d = V3(), c = V3(); for (const p of t.pts) p.t += dt; t.pts = t.pts.filter(p => p.t < 2.6); for (let i = 0; i < n; i++) { const p = t.pts[Math.min(i, t.pts.length - 1)]; if (!p) { P.setXYZ(i * 2, 0, -1e4, 0); P.setXYZ(i * 2 + 1, 0, -1e4, 0); A.setX(i * 2, 0); A.setX(i * 2 + 1, 0); continue; } const o = t.pts[Math.min(i + 1, t.pts.length - 1)], e = t.pts[Math.max(0, Math.min(i, t.pts.length - 1) - 1)]; d.subVectors(e.p, o.p); q.copy(p.p); c.subVectors(cam, q).cross(d).normalize().multiplyScalar(.06 + p.t * .85); P.setXYZ(i * 2, q.x + c.x, q.y + c.y, q.z + c.z); P.setXYZ(i * 2 + 1, q.x - c.x, q.y - c.y, q.z - c.z); const a = i >= t.pts.length - 1 ? 0 : p.a * (1 - p.t / 2.6) ** 1.5 * Math.min(1, i / 2); A.setX(i * 2, a); A.setX(i * 2 + 1, a); } P.needsUpdate = A.needsUpdate = true; });
  }
  emit(obj, a) { this.trails.forEach((t, i) => { const p = V3(i ? .27 : -.27, 0, 1.1).applyQuaternion(obj.quaternion).add(obj.position); t.pts.unshift({ p, t: 0, a }); if (t.pts.length > this.n) t.pts.pop(); }); }
  reset() { this.trails.forEach(t => { t.pts = []; }); this.gates.forEach(g => { g.burst = 0; g.o.scale.setScalar(g.r); }); this.puffs.forEach(p => { p.t = 9; }); }
  puff(pos, n, sp, size, col, grav, dir) { const g = new THREE.BufferGeometry(), P = [], VV = [], D = []; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.4 - .1, s = sp * (.2 + Math.random()); P.push(pos.x, pos.y, pos.z); VV.push(Math.cos(a) * Math.cos(e) * s + dir.x, Math.abs(Math.sin(e)) * s + dir.y, Math.sin(a) * Math.cos(e) * s + dir.z); D.push(size * (.4 + Math.random()), grav); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('vel', new THREE.Float32BufferAttribute(VV, 3)); g.setAttribute('dat', new THREE.Float32BufferAttribute(D, 2)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: S.PUFF_V, fragmentShader: S.PUFF_F, uniforms: { uAge: { value: 0 }, uPx: { value: R.rh * .8 }, uCol: { value: col } }, transparent: true, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 17; R.scene.add(m); this.puffs.push({ m, t: 0 }); }
}

// ------------------------------------------------------------------ flow
function load(id, daily) {
  dailyRun = daily || null; const def = COURSES.find(c => c.id === id); if (here) R.face = sunSide(W.lines[id]); R.setMood(hd ? TIMES[hd.now].mood : daily ? daily.mood : qs.get('mood') || def.mood); hd?.tint(); amb0 = R.U.uAmb.value.clone();
  course = buildCourse(def, daily ? 17 : def.ring || 22); fx.setCourse(course); gorge.set(id); hd?.set(id); props.set(id); props.light(hd); R.terrU.uSnowLine.value = here ? here.snowUp : R.moodName === 'noon' ? 2850 : 2950;
}
function newSim() { sim = new Sim(course); sim.houses = R.houses; sim.auto = !save.manual; acc = 0; rec = []; shownScore = 0; fx.reset(); hd?.rewind(); me.canopy.visible = false; me.body.visible = true; me.body.rotation.set(0, 0, 0); slow = 1; stateT = 0; R.post.hurt = R.post.desat = R.post.flash = 0; shake = 0; fov = R.cam.aspect < 1 ? 100 : 82; R.cut = true; place(1); }
function dailySpec() { const d = today(), h = (d * 2654435761 >>> 0); return { key: d, id: COURSES[h % 4].id, mood: Object.keys(MOODS)[(h >>> 5) % 4] }; }
function start(id, daily) {
  snd.init(); const again = mode === 'over' || mode === 'play'; load(id, daily); newSim(); mode = 'ready'; show('ready'); save.plays++; toasts.length = 0; goals.begin(save); goal('jump'); led = 0; flown = 0; beat = !(save.far?.[here ? here.id : 'jungfrau'] > 900); persist();
  riv.on = false; /* nobody flies until you jump */ riv.set(course); for (const r of riv.all) { const F = riv.frame(r.s); r.f.goal = V3(F.a[0] - F.dz * r.x, F.a[1] + .3, F.a[2] + F.dx * r.x); } rank = 2; draft = 0; intro.set(course, !again); const L = W.ledges[id], end = course.pts[course.pts.length - 1]; $('rname').textContent = daily ? 'Daily jump' : course.def.name; $('rsub').textContent = `${fmt(L[1])} m up. ${fmt(L[1] - end[1])} m of air below you. Three jump, one wins.`; $('ready').classList.toggle('quick', again); $('ready').classList.remove('leapt'); $('rline').textContent = ''; line = -1; fear = 0; fallAt = 900; canyon = false; gaps = 0; $('gl').focus({ preventScroll: true });
  const key = daily ? 'd' + daily.key : id; gRun = ghosts[key] || null; if (!save.ghost) gRun = null; ghost.obj.visible = !!gRun; const b = daily ? save.daily[daily.key] : save.best[id]; $('best').textContent = b ? 'Best ' + fmt(b) : daily ? 'Daily jump: tighter gates' : 'Set your first score';
  hintT = 0; camP.set(sim.x, sim.y + 4, sim.z).add(V3(-Math.sin(sim.yaw) * 9, 1, Math.cos(sim.yaw) * 9)); R.post.flash = calm ? 0 : .7; inp.mx = inp.my = 0; inp.useMouse = false;
}
// three goals at a time: whatever happens in the air is told to goals.js, and what it finishes is called out in one short line
let led = 0, flown = 0, beat = false, toasts = [], toastT = 0;
function goal(k, v, add) { for (const t of goals.hit(save, k, v, add)) toasts.push(['Goal done', t]); }
function toast(dt) { if ((toastT -= dt) > 0 || !toasts.length) return; const [a, b] = toasts.shift(); $('toast').innerHTML = `<b>${a}</b><span>${b}</span>`; restart($('toast'), 'a'); toastT = 2.3; snd.goal(); }
function tell(dt) { // how long in front, how far down, and the moment you pass your own furthest point
  if (sim.state !== 'fly') return; if (rank === 1 && sim.t > 4) led += dt; goal('lead', led, false); const pc = sim.progress() * 100; if (pc > flown + 1) { flown = pc; goal('far', pc, false); }
  const f = beat ? 0 : save.far[here ? here.id : 'jungfrau']; if (f && sim.along > f && f < course.len) { beat = true; toasts.push(['New ground', 'Further than ever']); } toast(dt);
}
function trail() { const c = goals.TRAILS[save.trail || 0]?.c, s = SUITS[save.suit].c[0]; fx.trails.forEach(t => { const u = t.m.material.uniforms.uCol.value; c ? u.set(...c).multiplyScalar(1.5) : u.set(...s).multiplyScalar(1.1).addScalar(.02); }); }
function drawGoals(id) { const L = goals.state(save), n = goals.nextTrail(save); $(id).innerHTML = `<h3>Level ${goals.level(save)}</h3><ul>${L.map(g => `<li class="${g.done ? 'on' : ''}"><span>${g.text}</span><em>${g.done ? 'Done' : `${Math.floor(g.at)} of ${g.n}`}</em><i style="--p:${g.at / g.n}"></i></li>`).join('')}</ul>${n ? `<p>${n.name} trail at level ${n.lv}</p>` : ''}`; }
function trailList() { const S = $('strail'); S.innerHTML = goals.TRAILS.map((t, i) => t.lv <= goals.level(save) ? `<option value="${i}">${t.name}</option>` : '').join(''); S.value = save.trail || 0; }
// one press and the pilot is gone
function jump() { if (mode !== 'ready') return; snd.init(); const again = intro.lt >= 0; if (!again) snd.gasp(); intro.leap(); if (again) return; snd.rise(intro.span(sim)); $('ready').classList.add('leapt'); $('gl').focus({ preventScroll: true }); }
// wherever the mouse rests when flying starts is straight ahead: it was just on a button. Moving it slides that point back to the middle of the screen
function level() { inp.ox = inp.px; inp.oy = inp.py; inp.mx = inp.my = inp.sx = inp.sy = 0; }
function airborne() { mode = 'play'; riv.on = true; level(); show('hud'); stateT = 0; hintT = 0; acc = 0; me.obj.visible = !save.fp; /* in the goggles the eye sits inside the body */ me.body.rotation.set(0, 0, 0); camP.copy(R.cam.position); camQ.copy(R.cam.quaternion); fov = R.cam.fov;
  // fly on through the rest of this very frame, so nothing stands still while the race takes over
  const left = Math.min(.1, intro.over || 0) * PACE, h = 1 / 120, x = sim.x, y = sim.y, z = sim.z; let n = left + h; /* what is drawn runs one step behind */ for (const k in pv) pv[k] = sim[k]; while (n >= h) { n -= h; for (const k in pv) pv[k] = sim[k]; sim.step(h, 0, 0, false); } acc = n; place(n / h); camP.add(V3(me.obj.position.x - x, me.obj.position.y - y, me.obj.position.z - z)); R.cam.position.copy(camP); meS = riv.sAt(sim); riv.step(left, sim, meS); riv.pose(0, time, camP); R.post.kick = .25; snd.land(); snd.whoosh(); if (hd?.on && !qs.has('full') && hd.from) drop(); }
// the menu flies over the finest part near the chosen start
const show0 = () => hd.from || (here ? course.len * .42 : 9560);
const spot = () => here ? here.name : hd ? STAGES[hd.pick][0] : COURSES.find(c => c.id === sel).name;
const whole = () => qs.has('full') || hd?.all;
// the detailed gorges are flown one after the other: the jump cuts to the first, the end of each to the next
let dip = 0;
function drop(demo) {
  const P = course.pts, i = P.findIndex(p => p[3] > (demo ? show0() : hd.from)), a = P[i], b = P[i + 4]; sim.x = a[0]; sim.y = a[1]; sim.z = a[2]; sim.yaw = Math.atan2(b[0] - a[0], a[2] - b[2]); sim.gam = Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])); sim.bank = 0; sim.idx = i; sim.d = 99; sim.stray = false; sim.lost = 0;
  sim.gate = course.gates.findIndex(g => { let k = 0, m = 1e18; for (let j = 0; j < P.length; j += 2) { const q = (P[j][0] - g.p[0]) ** 2 + (P[j][2] - g.p[2]) ** 2; if (q < m) { m = q; k = j; } } return k > i + 4; });
  for (const r of riv.all) { r.s = a[3] + (r.d.k === 1 ? 9 : -9); r.v = sim.v; r.ahead = null; } riv.t = 0; for (const k in pv) pv[k] = sim[k]; acc = 0; place(1); camP.set(sim.x, sim.y, sim.z).add(V3(-Math.sin(sim.yaw) * 2.5, .76, Math.cos(sim.yaw) * 2.5)); me.obj.rotation.set(0, 0, 0); fx.trails.forEach(t => { t.pts = []; }); R.cut = true; dip = 1; // a film cut: down to black and up again, never a flash
}
let line = -1; const LINES = [[2.6, 'Breathe.'], [7, "Don't look down."], [12, 'You can still walk away.'], [18, 'Nobody walks away.'], [24, '']];
function ready(dt) {
  if (intro.lt < 0) { let i = -1; LINES.forEach((l, k) => { if (intro.t > l[0]) i = k; }); if (i !== line) { line = i; $('rline').textContent = i < 0 ? '' : LINES[i][1]; restart($('rline'), 'a'); } }
  me.obj.visible = false; me.canopy.visible = false; const eye = save.fp && (intro.lt >= 0 || !intro.drone); if (intro.shed && !shed) snd.rumble(); shed = intro.shed; $('gog').hidden = !eye; if (intro.lt >= 0 && eye) $('gog').firstElementChild.style.transform = 'scale(1.03)'; if (intro.update(dt, sim, eye, calm, time)) airborne();
}
// dread: walls closing in darken the edges of your sight and wake the heart up
// ------------------------------------------------------------------ the storm: rain you fly into, lightning that lights the wall ahead, thunder a moment later
let amb0 = V3(), bolt = { t: 9, next: 2.5, k: 0 }, ice = 0, iced = null, wet = 0;
// how cold it is here: 1 in the snow and in the blue ice, 0 down in the valley
// away from Switzerland: where the ice walls begin and end, so the bare rock behind them is plastered with snow
let ends = null; const iceEnds = () => { const L = here && sim && W.lines[here.id]; if (!L) return; if (ends?.L !== L) { ends = { L, at: [] }; for (let i = 1; i < L.length; i++) if ((L[i][6] === 2) !== (L[i - 1][6] === 2)) ends.at.push(L[i]); } const a = sim.along + 120, m = R.U.uMouth.value, near = [...ends.at].sort((p, q) => Math.abs(p[3] - a) - Math.abs(q[3] - a)); for (const k of [0, 1]) near[k] ? m[k].set(near[k][0], near[k][2], 1) : m[k].set(0, 0, 0); };
const chill = () => { const line = here ? Math.min(here.snowUp, here.ice + here.snowUp - here.snow) : 2600, y = sim ? sim.y : 0, i = hd?.on && hd.inside > .5 && 'hijk'.includes(hd.cur?.id || '-') ? 1 : 0; return Math.max(i, clamp((y - line + 260) / 420, 0, 1)); };
function weather(dt) {
  const on = !!R.mood.storm, L = R.lensMat.uniforms, sky = R.sky.material.uniforms, cold = chill(), gog = sim.state === 'fly' && (fpOn() || mode === 'ready' && !$('gog').hidden);
  // the goggles freeze over from the rim in a few seconds of cold and clear again in the valley; the middle always stays open
  { if (iced !== sim) { iced = sim; ice = cold * .55; } const to = cold * (on ? 1 : .8); ice += (to - ice) * (1 - Math.exp(-dt * (to > ice ? .35 : .5))); L.uIce.value.set(gog ? ice : 0, cold, gog && here?.dry && !on ? 1 : 0, 0); L.uGlow.value = 0; }   // fair days have showers too, seen from inside the goggles: rain low down, snow up high; the first one meets you as the race begins
  const ph = (sim.along || 0) / 7000 % 1, due = gog && !on && !here?.dry ? mode === 'ready' ? .6 : ph < .5 ? 1 : 0 : 0; wet += (due - wet) * (1 - Math.exp(-dt * (due > wet ? 1.6 : .7))); if (!gog || wet < .01) wet = gog ? Math.max(wet, 0) : 0;
  snd.rain(mode === 'pause' ? 0 : on ? mode === 'menu' ? .5 : 1 : Math.round(wet * 4) / 8); L.uRain.value.x = on ? 1 : 0; L.uDrop.value = 0; if (!on && wet < .01) return;
  const c = R.cam, fly = mode === 'play' && sim.state === 'fly', fp = fly && fpOn(); L.uDrop.value = on ? fp ? .9 : fly ? .14 : .10 : wet * .8;
  if (fly) { const q = V3(Math.sin(sim.yaw) * Math.cos(sim.gam), Math.sin(sim.gam), -Math.cos(sim.yaw) * Math.cos(sim.gam)).multiplyScalar(4000).add(c.position); c.updateMatrixWorld(); q.project(c); L.uRain.value.set(on ? 1 : wet * .6, clamp(q.x * .5 + .5, -.2, 1.2), clamp(q.y * .5 + .5, -.2, 1.2), 0); } else L.uRain.value.set(on ? .55 : wet * .35, .9, 2.6, 1); if (!on) return;
  const film = mode === 'ready' && intro.first && intro.storm && intro.lt < 0; L.uIce.value.w = film ? intro.veil : 0; if (film && intro.cues.length) bolt.next = 3; // the opening strikes on cue
  bolt.t += dt; bolt.next -= dt; if (mode === 'ready' && intro.strike) { const s = intro.strike; intro.strike = null; bolt = { t: 0, next: 4 + Math.random() * 3, k: s.k }; sky.uBolt.value.set(s.dir.x, 0, s.dir.z, 0); sky.uSeed.value = 3.3 + s.k; snd.thunder(s.wait, 1.15 * s.k); }
  if (bolt.next < 0) { const f = V3(); c.getWorldDirection(f); const a = Math.atan2(f.x, -f.z) + (Math.random() - .5) * 1.1, near = Math.random(); bolt = { t: 0, next: 3.5 + Math.random() * 5.5, k: .55 + .45 * near }; sky.uBolt.value.set(Math.sin(a), 0, -Math.cos(a), 0); sky.uSeed.value = Math.random() * 7; snd.thunder(.35 + (1 - near) * 1.5, bolt.k); }
  const t = bolt.t, e = calm ? .25 * Math.sin(Math.min(1, t / 1.2) * Math.PI) : Math.exp(-t * 9) + (t > .42 ? .55 * Math.exp(-(t - .42) * 5) : 0), f = e * bolt.k; // two pulses at most: safe for eyes that mind flicker
  L.uGlow.value = f; sky.uBolt.value.w = f; R.U.uAmb.value.copy(amb0).multiplyScalar(1 + f * 1.5); if (hd) hd.uK.value *= 1 + f * 1.3;
}
// the water itself: how much of it reaches the glass, and which way the wind drives it
function water(dt) {
  const L = R.lensMat.uniforms, w = R.wet ||= new Wet(R), warm = 1 - clamp(L.uIce.value.y * 1.3, 0, 1), fly = mode === 'play' && sim.state === 'fly', c = L.uRain.value, amt = L.uRain.value.x > 0 ? L.uDrop.value * warm : 0; if (R.cut && amt < .3) w.clear();
  R.haze = (R.haze || 0) + ((L.uDrop.value > .3 ? amt * .8 : 0) - (R.haze || 0)) * (1 - Math.exp(-dt * .8)); fly ? w.update(dt, amt, c.y, c.z, 1) : w.update(dt, amt, .5, 1.9, 0);
}
function dread(dt) {
  const p = course.pts[sim.idx], w = sim.state === 'fly' && mode === 'play' ? p[4] : 0, k = sim.progress(), t = w * (.34 + .34 * k + .32 * sim.prox); fear += (t - fear) * (1 - Math.exp(-dt * (t > fear ? 1.6 : 2.6)));
  if (mode === 'play' && sim.state === 'fly') {
    if (w > .6 && !canyon) { canyon = true; gaps++; snd.close(); } else if (w < .05 && canyon) { canyon = false; snd.open(); }
    if (p[3] > fallAt && w > .8) { fallAt = p[3] + 1500; if (intro.rockfall(sim, q => fx.puff(q, 40, 7, 1.3, V3(.30, .28, .25).multiply(R.U.uAmb.value), 2, V3()))) { snd.rumble(); shake = Math.max(shake, calm ? 0 : .5); } }
  }
}
const bar = p => { $('loadbar').style.transform = `scaleX(${p / 100})`; $('loadpct').textContent = Math.round(p) + '%'; };
const shown = () => new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); }); // let the screen catch up before a long job
function show(id) { for (const s of ['menu', 'hud', 'over', 'pause', 'ready']) $(s).hidden = s !== id; }
function menu() { mode = 'menu'; chal = null; riv.hide(); if (hd) sel = here ? here.id : 'jungfrau'; load(sel); intro.set(course, true); intro.hide(); R.tight = false; R.cam.near = 1; R.cam.updateProjectionMatrix(); R.post.dof = 0; fear = 0; newSim(); if (hd?.on && !qs.has('full')) drop(true); ghost.obj.visible = false; show('menu'); drawMenu(); shotT = 0; }
function finish(crashed) {
  const pl = crashed ? 0 : rank;
  const s = sim, id = course.def.id, md = dailyRun ? 0 : crashed ? 0 : course.def.medals.filter(m => s.score >= m).length, st = Math.round(s.score); let prev, key = dailyRun ? 'd' + dailyRun.key : id, before = stars();
  if (dailyRun) { prev = save.daily[dailyRun.key] || 0; if (st > prev) save.daily = { [dailyRun.key]: st }; } else { prev = save.best[id] || 0; if (st > prev) save.best[id] = st; save.medals[id] = Math.max(save.medals[id] || 0, md); }
  if (st > prev) { ghosts[key] = rec; for (const k of Object.keys(ghosts)) if (k[0] === 'd' && dailyRun && k !== key) delete ghosts[k]; try { localStorage.setItem(KEY + 'g5', JSON.stringify(ghosts)); } catch { /* storage full */ } } persist();
  // the tour: a time for the table and a medal for the place; only a landing counts
  const nextAt = here ? here.level + 1 : 1, wasOpen = nextAt > TOUR.length || isOpen(nextAt); const full = here || hd?.all, tid = here ? here.id : 'jungfrau', secs = s.t / PACE, had = save.tour?.[tid]; let nth = 0; if (full && !crashed) { nth = board.record(tid, save.name, secs); board.send(tid, save.name, secs).then(n => { const e = $('oworld'); if (n && e && sim === s && mode === 'over') e.textContent = `, no. ${n} in the world`; }); const T = save.tour ||= {}; T[tid] = { t: Math.min(secs, had?.t || 1e9), pl: Math.min(pl, had?.pl || 3) }; persist(); tally(); }
  const at = s.C.pts[s.idx][3], F = save.far ||= {}, was = F[tid] || 0; if (full) { F[tid] = Math.max(was, crashed ? at : s.C.len); persist(); }
  const near = !crashed ? '' : full && was && was < s.C.len ? at > was ? ` ${fmt(at - was)} m further than ever.` : ` ${fmt(was - at)} m short of your furthest.` : ` ${fmt(Math.max(0, s.C.len - at))} m from landing.`;
  if (full && !crashed) { const g = save.got ||= {}; if (pl === 1) g.wins = (g.wins || 0) + 1; if (had?.t && secs < had.t) g.fast = (g.fast || 0) + 1; }
  let day = ''; if (chal && !crashed) { if (save.day?.k !== chal.key) save.day = { k: chal.key, n: streak() + 1 }; (save.got ||= {}).days = Math.max(save.got.days || 0, save.day.n); persist(); const t = new Date(); t.setDate(t.getDate() + 1); day = `Daily flight landed, ${days(save.day.n)}. Tomorrow: ${(t => t.when === 'storm' ? `storm over ${t.name}` : t.name)(onDay(t))}.`; }
  const pct = Math.round(s.progress() * 100), M = course.def.medals; $('otitle').textContent = crashed ? sim.stray ? 'Off course.' : ['Wall won.', 'Too close.', 'Impact.', 'So near.'][save.plays % 4] : pl === 1 ? 'You won.' : pl === 2 ? 'Second. So close.' : 'Alive. Last down.';
  $('osub').textContent = (dailyRun ? 'Daily jump, ' : '') + (hd ? spot() : course.def.name) + (crashed ? hd && !hd.all ? '.' : `. ${pct}% of the way down.${near}` : '. Canopy open, heart still going.') + (crashed && near ? '' : full ? had?.t ? secs < had.t ? ` New best time, ${(had.t - secs).toFixed(1)} s faster.` : ` Best time ${board.clock(had.t)}.` : '' : st > prev && prev ? ` New best, up ${fmt(st - prev)}.` : prev ? ` Best is ${fmt(Math.max(prev, st))}.` : '');
  $('ranks').hidden = $('next').hidden = !full; { const last = nextAt > TOUR.length, on = last || isOpen(nextAt); $('next').setAttribute('aria-disabled', !on); $('next').textContent = last ? 'Jungfrau' : !on ? `Win to open ${placeName(nextAt)}` : `${wasOpen ? 'Next' : 'Unlocked'}: ${placeName(nextAt)}`; $('next').classList.toggle('fresh', on && !last && !wasOpen); } $('omedals').innerHTML = dailyRun || hd ? '' : M.map((m, i) => `<span class="${i < md ? 'on' : ''}"><i></i>${fmt(m)}</span>`).join(''); $('ostats').innerHTML = [...(hd && !hd.all ? [] : [['Place', pl ? PLACES[pl] + ' of 3' : 'Did not finish']]), ['Time', board.clock(secs) + (nth ? `<span id="oworld">${board.online ? '' : `, no. ${nth}`}</span>` : '')], ['Top speed', Math.round(s.top * 3.6 * PACE) + ' km/h'], ['Closest pass', s.close > 90 ? 'none' : s.close.toFixed(1) + ' m']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const un = SUITS.filter(u => u.need > before && u.need <= stars()), nx = SUITS.find(u => u.need > stars()); $('ounlock').textContent = hd ? prizes(day) : un.length ? `${un.map(u => u.name).join(' and ')} suit unlocked.` : crashed && s.score >= M[0] && !dailyRun ? 'That score was good for a medal. You have to land it.' : !crashed && !dailyRun && md < 3 ? `${fmt(M[md] - s.score)} more for ${['bronze', 'silver', 'gold'][md]}.` : nx && !dailyRun ? `${nx.need - stars()} more medal${nx.need - stars() > 1 ? 's' : ''} unlocks the ${nx.name} suit.` : '';
  if (!crashed) { goal('far', 100, false); goal('land'); if (pl === 1) goal('win'); } toasts.length = 0; { const u = goals.up(save); if (u?.trail > 0) { save.trail = u.trail; trail(); } drawGoals('goals'); $('goals').classList.toggle('up', !!u); if (u) { $('goals').insertAdjacentHTML('afterbegin', `<strong>Level up${u.trail > 0 ? `. ${goals.TRAILS[u.trail].name} trail won` : ''}</strong>`); setTimeout(() => mode === 'over' && snd.goal(), 600); } persist(); }
  mode = 'over'; show('over'); countUp(st); if (!crashed) snd.medal(md);
}
// what this flight won, or how near the next prize is
function prizes(day) {
  const W = gear.award(save), p = W[W.length - 1], n = gear.next(save); persist(); $('wear').hidden = !p; $('over').classList.toggle('won', !!p);
  if (p) { $('wear').textContent = 'Wear it'; $('wear').onclick = () => { snd.click(); dress(p); $('wear').textContent = 'On'; $('wear').onclick = null; }; $('prize').style.backgroundImage = `url(assets/menu/${p.id}.webp)`; snd.medal(3); }
  return (p ? 'New: ' + W.map(q => `${q.name} ${q.type}`).join(', ') + '.' : n ? `${n.text} for the ${n.p.name} ${n.p.type}.` : '') + (day ? ' ' + day : '');
}
function dress(p) { p.type === 'suit' ? setSuit(p.i) : setHelmet(p.i); }
function setHelmet(i) { save.helmet = i; persist(); me.helmet(i); }
function countUp(n) { const t0 = performance.now(), el = $('oscore'); (function f() { const k = Math.min(1, (performance.now() - t0) / 700); el.textContent = fmt(n * (1 - (1 - k) ** 3)); if (k < 1 && mode === 'over') requestAnimationFrame(f); })(); }
// today's flight: the same place and light for everyone, and a count of the days in a row you have landed one
let chal = null; const streak = () => { const y = new Date(); y.setDate(y.getDate() - 1); return save.day && (save.day.k === DAY() || save.day.k === DAY(y)) ? save.day.n : 0; }, days = n => `${n} day${n > 1 ? 's' : ''} in a row`;
async function challenge() { const d = onDay(); if (d.id !== (here ? here.id : '')) { try { sessionStorage.setItem('nwday', d.key); } catch { /* private mode: it waits on the menu */ } $('daily').textContent = 'Loading'; return travel(d.id); } if (hd.busy) return; hd.busy = true; try { await hd.time(d.when); } catch { /* the light stays */ } hd.busy = false; hd.stage = 'all'; chal = d; start(sel); }
const retry = () => { snd.click(); start(course.def.id, dailyRun); };
function sizeNote() { $('snote').textContent = `Now ${quality}, ${R.rw} × ${R.rh}`; }
function pause() { if (mode !== 'play') return; mode = 'pause'; $('ptitle').textContent = 'Paused'; $('quit').hidden = false; $('resume').textContent = 'Resume'; sizeNote(); trailList(); drawGoals('pgoals'); show('pause'); }
function unpause() { level(); if ($('ptitle').textContent === 'Settings') { mode = 'menu'; show('menu'); } else { mode = 'play'; show('hud'); } }
function drawMenu() {
  $('pick').hidden = true; $('pkwhen').hidden = !hd; $('pwhere').textContent = spot(); if (hd) $('pwhen').textContent = TIMES[hd.now].name; $('psuit').textContent = SUITS[save.suit].name; $('phelmet').textContent = gear.list('helmet')[0] && gear.list('helmet').find(p => p.i === (save.helmet || 0)).name;
  $('best10').hidden = !hd; const d = save.daily[today()]; $('daily').textContent = hd ? save.day?.k === DAY() ? `Daily done, ${days(save.day.n)}` : `${onDay().when === 'storm' ? 'Storm day' : 'Daily'}: ${onDay().name}` + (streak() ? `, ${days(streak())}` : '') : d ? `Daily jump ${fmt(d)}` : 'Daily jump';
}
// one course at a time: come first and the next one opens, one by one and in order. 0 is Jungfrau, then the tour
const LINE = ['jungfrau', ...TOUR.map(p => p.id)], placeName = i => i ? TOUR[i - 1].name : 'Jungfrau';
const stored = (() => { try { localStorage.setItem(KEY + 't', 1); localStorage.removeItem(KEY + 't'); return true; } catch { return false; } })();
const run = () => { let n = 0; while (n < LINE.length && save.tour?.[LINE[n]]?.pl === 1) n++; return n; }, tally = () => { bag.wins = run(); if (!stored) window.name = `nw:${here ? here.id : ''}|${bag.wins}`; }; // courses won in a row from the first
if (!stored) for (let i = 0; i < bag.wins; i++) (save.tour ||= {})[LINE[i]] ||= { t: 1e9, pl: 1 }; // nowhere to keep a win: the tab remembers it
const locks = !qs.has('test') || qs.has('lock'), isOpen = i => !locks || i <= run(), open = () => LINE.map((_, i) => i).filter(isOpen), onDay = d => daily(d, open());
const won = id => 4 - (save.tour?.[id]?.pl || 4); // three bars for a win, one for getting down third
// full-screen choice: slanted photographs, one per option
let picking = '';
function picker(kind) {
  picking = kind; const n = stars(), pic = k => `background-image:url(assets/menu/${k}.webp)`;
  const L = kind === 'suit' || kind === 'helmet' ? gear.list(kind).map(p => ({ k: p.i, on: p.i === (save[kind] || 0), off: !save.own[p.id], name: p.name, sub: save.own[p.id] ? '' : gear.wants(p), css: pic(p.id) })) : kind === 'when' ? Object.entries(TIMES).map(([k, t]) => ({ k, on: k === hd.now, name: t.name, css: pic(k) })) : hd ? [...(here ? [{ k: 'home', name: 'Jungfrau', sub: 'Switzerland', css: pic('all'), md: won('jungfrau') }] : ['all'].map(k => ({ k, on: k === hd.pick, name: k === 'all' ? 'Jungfrau' : STAGES[k][0], sub: k === 'all' ? 'Switzerland, 21.6 km' : STAGES[k][1], css: pic(k) }))), ...TOUR.map(p => ({ k: 'w-' + p.id, on: p === here, off: !isOpen(p.level), name: p.name, sub: isOpen(p.level) ? `${p.level}. ${p.land}` : `Win ${placeName(p.level - 1)} first`, css: `background-image:url(worlds/${p.id}/card.webp)`, md: isOpen(p.level) ? won(p.id) : undefined }))] : COURSES.map((c, i) => ({ k: c.id, on: c.id === sel, name: c.name, sub: save.best[c.id] ? fmt(save.best[c.id]) : c.grade, css: pic('abed'[i]), md: save.medals[c.id] || 0 }));
  $('pkt').textContent = { where: 'Where', when: 'When', suit: 'Suit', helmet: 'Helmet' }[kind]; $('slabs').setAttribute('aria-label', $('pkt').textContent);
  $('slabs').innerHTML = L.map((o, i) => `<button class="slab" role="radio" data-k="${o.k}" aria-checked="${!!o.on}" aria-disabled="${!!o.off}" style="--i:${i};${o.css}"><span><b>${o.name}</b>${o.sub ? `<small>${o.sub}</small>` : ''}${o.md === undefined ? '' : `<small class="md">${[0, 1, 2].map(q => `<i class="${q < o.md ? 'on' : ''}"></i>`).join('')}</small>`}</span></button>`).join('');
  $('pick').className = kind; $('pick').hidden = false; { const b = $('slabs').querySelector('[aria-checked=true]'); b?.focus({ preventScroll: true }); $('slabs').scrollTo(0, 0); if (b?.previousElementSibling) b.scrollIntoView({ inline: 'center', block: 'center' }); }
}
function shut() { $('pick').hidden = true; document.querySelector(`[data-p=${picking}]`)?.focus({ preventScroll: true }); }
async function choose(b) {
  const k = b.dataset.k, on = b.getAttribute('aria-checked') === 'true'; if (hd?.busy) return; if (b.getAttribute('aria-disabled') === 'true') { b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 160); return; } snd.init(); snd.click(); if (on) return shut();
  for (const q of $('slabs').children) q.setAttribute('aria-checked', q === b); if (picking === 'suit' || picking === 'helmet') { picking === 'suit' ? setSuit(+k) : setHelmet(+k); drawMenu(); return shut(); }
  if (picking === 'where' && (k === 'home' || k.startsWith('w-'))) { b.querySelector('b').textContent = 'Loading'; if (k !== 'home') $('loadtxt').textContent = ''; return travel(k === 'home' ? '' : k.slice(2)); }
  if (hd) { hd.busy = true; b.querySelector('b').textContent = 'Loading'; try { if (picking === 'when') { await hd.time(k); save.tod = hd.now; } else { await hd.go(k); save.stage = hd.pick; newSim(); drop(true); } persist(); } catch { /* stays as it was */ } hd.busy = false; } else sel = k;
  if (mode === 'menu') { R.post.flash = calm ? 0 : .5; menu(); shut(); }
}
function setSuit(i) { save.suit = i; persist(); me.suit(i); trail(); }

// ------------------------------------------------------------------ input
function bind() {
  document.querySelector('.picks').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { snd.init(); snd.click(); picker(b.dataset.p); } }; $('pkx').onclick = shut; $('slabs').addEventListener('wheel', e => { const q = $('slabs'); if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && q.scrollWidth > q.clientWidth) { q.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); e.preventDefault(); } }, { passive: false }); /* a mouse wheel sweeps the cards along too */ $('slabs').onclick = e => { const b = e.target.closest('.slab'); if (b) choose(b); };
  $('fly').onclick = () => start(sel); $('daily').onclick = () => { if (hd) { snd.init(); snd.click(); return challenge(); } const d = dailySpec(); start(d.id, d); }; $('retry').onclick = retry; $('home').onclick = $('quit').onclick = menu; $('next').onclick = () => { if ($('next').getAttribute('aria-disabled') === 'true') return; snd.click(); travel(here ? TOUR[here.level]?.id || '' : TOUR[0].id); }; const ranks = async id => { mode === 'over' || (mode = 'pause'); $('lbs').value = id; $('lbn').value = save.name || ''; $('lb').hidden = false; $('lbl').innerHTML = ''; $('lbt').textContent = 'Loading'; const { rows, shared } = await board.table(id); if ($('lbs').value !== id) return; $('lbl').replaceChildren(...rows.map(r => { const li = document.createElement('li'), a = document.createElement('b'), c = document.createElement('span'); a.textContent = r.n; c.textContent = board.clock(r.t); li.append(a, c); return li; })); $('lbt').textContent = rows.length ? shared ? 'Fastest in the world' : 'Fastest on this device' : 'Nobody has landed this one yet. Be the first.'; };
  $('lbs').innerHTML = [['jungfrau', 'Jungfrau'], ...TOUR.map(p => [p.id, `${p.level}. ${p.name}`])].map(([k, n]) => `<option value="${k}">${n}</option>`).join(''); $('lbs').onchange = e => ranks(e.target.value); $('lbn').onchange = e => { save.name = e.target.value = board.clean(e.target.value); persist(); board.rename(save.name).then(() => { if (!$('lb').hidden) ranks($('lbs').value); }); }; $('lbx').onclick = () => { $('lb').hidden = true; if (mode === 'pause') { mode = 'menu'; show('menu'); } }; $('best10').onclick = $('ranks').onclick = () => { snd.init(); snd.click(); ranks(here ? here.id : 'jungfrau'); }
  $('pausebtn').onclick = pause; $('jump').onclick = jump; $('rback').onclick = menu; $('rview').onclick = e => { setView(!save.fp); e.currentTarget.blur(); }; $('resume').onclick = unpause; $('opts').onclick = () => { snd.init(); mode = 'pause'; $('ptitle').textContent = 'Settings'; $('quit').hidden = true; $('resume').textContent = 'Done'; sizeNote(); trailList(); drawGoals('pgoals'); show('pause'); };
  const full = () => document.body.classList.toggle('full', !!save.full); full(); $('sfull').checked = save.full; $('sfull').onchange = e => { save.full = e.target.checked; full(); persist(); };
  $('sq').value = save.q; $('sinv').checked = save.inv; $('smus').checked = save.mus; $('ssnd').checked = save.snd; $('sline').checked = save.line; $('sghost').checked = save.ghost; $('sghost').onchange = e => { save.ghost = e.target.checked; persist(); }; $('sman').checked = save.manual; const inv = () => { $('sinv').hidden = $('linv').hidden = !save.manual; }; inv(); $('sman').onchange = e => { save.manual = e.target.checked; sim.auto = !save.manual; inv(); persist(); }; $('sview').onchange = e => setView(e.target.value === '1'); $('viewbtn').onclick = e => { setView(!save.fp); e.currentTarget.blur(); $('gl').focus({ preventScroll: true }); }; setView(save.fp);
  $('strail').onchange = e => { save.trail = +e.target.value; persist(); trail(); };
  $('sq').onchange = e => { delete save.tier; delete save.sc; save.q = e.target.value; persist(); location.reload(); }; $('sinv').onchange = e => { save.inv = e.target.checked; persist(); }; $('smus').onchange = e => { snd.music = save.mus = e.target.checked; persist(); }; $('ssnd').onchange = e => { save.snd = e.target.checked; snd.setOn(save.snd); persist(); }; $('sline').onchange = e => { save.line = e.target.checked; persist(); };
  addEventListener('keydown', e => { if (e.target.closest?.('select,input')) return; const k = e.code; if (/^(Arrow|Space)/.test(k) && (mode === 'play' || mode === 'ready')) e.preventDefault(); if (e.repeat) return; if (/^(Space|Shift)/.test(k)) burst(); inp.keys[k] = 1; if (k === 'KeyV' && mode !== 'menu') setView(!save.fp); if (/Arrow|Key[WASD]$/.test(k)) inp.useMouse = false;
    if (!$('lb').hidden) { if (k === 'Escape') $('lbx').click(); return; }
    if (mode === 'menu' && !$('pick').hidden) { if (k === 'Escape') shut(); else if (/^Arrow/.test(k)) { e.preventDefault(); const L = [...$('slabs').children], i = L.indexOf(document.activeElement); L[(i + (k === 'ArrowRight' || k === 'ArrowDown' ? 1 : L.length - 1)) % L.length].focus(); } return; }
    if (mode === 'ready' && (k === 'Space' || k === 'Enter') && !(e.target.closest?.('button') && e.target.id !== 'jump')) { e.preventDefault(); jump(); } else if (mode === 'ready' && k === 'Escape') menu(); else if (k === 'KeyR' && (mode === 'play' || mode === 'over')) retry(); else if (mode === 'over' && (k === 'Space' || k === 'Enter') && !(k === 'Enter' && e.target.closest?.('button')) && stateT > .35) { e.preventDefault(); retry(); } else if (k === 'Escape' || k === 'KeyP') mode === 'play' ? pause() : mode === 'pause' ? unpause() : mode === 'over' ? menu() : 0; else if (mode === 'menu' && (k === 'Space' || k === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); start(sel); } });
  addEventListener('keyup', e => { delete inp.keys[e.code]; if (e.code === 'Space' && mode === 'over') e.preventDefault(); }); addEventListener('blur', () => { inp.keys = {}; pause(); }); document.addEventListener('visibilitychange', () => document.hidden && pause());
  const c = $('gl'); addEventListener('pointermove', e => { if (e.pointerType === 'touch') { if (inp.touch && e.pointerId === inp.touch.id) { const r = Math.min(innerWidth, innerHeight) * .17; inp.tx = clamp((e.clientX - inp.touch.x) / r, -1, 1); inp.ty = clamp((e.clientY - inp.touch.y) / r, -1, 1); } return; } if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) inp.useMouse = true; const m = Math.min(innerWidth, innerHeight) * .42, home = (o, to, d) => o + clamp(to - o, -Math.abs(d) * .5, Math.abs(d) * .5); /* never faster than the hand */ inp.ox = home(inp.ox, innerWidth / 2, e.clientX - inp.px); inp.oy = home(inp.oy, innerHeight / 2, e.clientY - inp.py); inp.px = e.clientX; inp.py = e.clientY; inp.mx = clamp((inp.px - inp.ox) / m, -1, 1); inp.my = clamp((inp.py - inp.oy) / m, -1, 1); });
  c.addEventListener('pointerdown', e => { e.preventDefault(); c.focus({ preventScroll: true }); if (mode === 'ready') { if (e.pointerType === 'touch') document.body.classList.add('touch'); jump(); return; } if (e.pointerType === 'touch') { document.body.classList.add('touch'); if (!inp.touch) inp.touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; } else burst(); });
  const up = e => { if (inp.touch && e.pointerId === inp.touch.id) { inp.touch = null; inp.tx = inp.ty = 0; } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const tb = $('tboost'); tb.addEventListener('pointerdown', e => { e.preventDefault(); burst(); }); addEventListener('contextmenu', e => e.preventDefault()); const fit = () => { R.resize(innerWidth, innerHeight); turned(); }; $('upright').onclick = () => { upright = true; turned(); }; turned(); addEventListener('resize', fit); addEventListener('orientationchange', () => { setTimeout(fit, 120); setTimeout(fit, 600); }); // iPhones report the new size late
  for (const k of ['gesturestart', 'dblclick']) document.addEventListener(k, e => e.preventDefault()); document.addEventListener('touchmove', e => { if (e.cancelable && !e.target.closest?.('.slabs,.card')) e.preventDefault(); }, { passive: false });
}
// phones held upright are asked to turn; anyone with rotation locked can carry on
let upright = false; function turned() { const ask = mobile && !upright && innerHeight > innerWidth && innerWidth < 600; if (ask && mode === 'play') pause(); $('turn').hidden = !ask; }
let padWas = false;
function burst() { if (mode !== 'play') return; if (!sim.fire()) { if (sim.burn <= 0) restart($('tboost'), 'no'); return; } $('tboost').classList.remove('no'); goal('boost'); snd.burst(); R.post.kick = Math.max(R.post.kick || 0, .7); restart($('tboost'), 'hit'); }
const WARP = .20;
// where a projected point lands once the wide lens has bent the picture
function bend(c) { const w = R.lensMat.uniforms.uWarp.value; if (!w) return c; const A = R.cam.aspect, k = w / (A * A + 1); let x = c.x, y = c.y; for (let i = 0; i < 6; i++) { const m = 1 - w + k * (Math.min(2, Math.abs(x)) ** 2 * A * A + Math.min(2, Math.abs(y)) ** 2); x = c.x / m; y = c.y / m; } c.x = x; c.y = y; return c; }
// late sun on the tour: from the side or over the shoulder, whichever leaves most of the course out of the mountains' shadow
function sunSide(w) {
  const a = w[0], b = w[w.length - 1], f = Math.atan2(b[0] - a[0], a[2] - b[2]); let best = -1, az = 0, T = Math.tan(42 / 57.3);
  for (const o of [115, -115, 80, -80, 145, -145]) { const d = f + o / 57.2958, sx = Math.sin(d), sz = -Math.cos(d); let lit = 0; for (let i = 0; i < 70; i++) { const p = w[Math.floor((i + .5) / 70 * w.length)]; let ok = 1; for (let r = 60; r < 4200 && ok; r *= 1.16) if (height(p[0] + sx * r, p[2] + sz * r) > p[1] + r * T) ok = 0; lit += ok; } if (lit > best + 2) { best = lit; az = d; } }
  return ((az * 57.2958) % 360 + 360) % 360;
}
const keyLean = t => .2 + .8 * clamp(t / .4, 0, 1), soft = v => v * (.5 + .5 * Math.abs(v)); // fine near the middle, full at the edge
function read(dt) {
  const K = inp.keys; let x = (K.ArrowRight || K.KeyD || 0) - (K.ArrowLeft || K.KeyA || 0), y = (K.ArrowDown || K.KeyS || 0) - (K.ArrowUp || K.KeyW || 0);
  if (inp.touch) { x = soft(inp.tx); y = inp.ty; } else if (inp.useMouse && !x && !y) { const cv = v => Math.sign(v) * Math.max(0, Math.abs(v) - .05) ** 1.25; x = cv(inp.mx); y = cv(inp.my); }
  let p; try { p = [...navigator.getGamepads()].find(Boolean); } catch { /* blocked */ } if (p) { const dz = v => Math.abs(v) < .12 ? 0 : v; if (dz(p.axes[0]) || dz(p.axes[1])) { x = soft(dz(p.axes[0])); y = dz(p.axes[1]); } const a = p.buttons[0]?.pressed || p.buttons[7]?.pressed; if (a && !padWas && mode === 'play') burst(); else if (a && !padWas && stateT > .4) { if (mode === 'over') retry(); else if (mode === 'menu') start(sel); else if (mode === 'ready') jump(); } padWas = a; }
  if (!save.inv) y = -y; /* up dives, down flares; the setting flips it */ const dig = !inp.touch && !inp.useMouse && Math.abs(x) === 1, k = 1 - Math.exp(-dt * (dig ? 40 : 25)); inp.held = dig && x === inp.was ? (inp.held || 0) + dt : 0; inp.was = x; if (dig) x *= keyLean(inp.held); /* a tap leans a little, holding on leans all the way */ inp.sx += (x - inp.sx) * k; inp.sy += (y - inp.sy) * k; return [clamp(inp.sx, -1, 1), clamp(inp.sy, -1, 1), false];
}

// ------------------------------------------------------------------ presentation
function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function call(t, p) { $('call').textContent = t; $('pop').textContent = p; restart($('call'), 'a'); restart($('pop'), 'a'); }
function events() {
  const live = mode === 'play'; for (const [k, a, b, c] of sim.ev) {
    if (k === 'gate') { fx.gates[a].burst = 1; if (live) { (save.got ||= {}).rings = (save.got.rings || 0) + 1; goal('rings'); goal('chain', c, false); snd.gate(c - 1); if (save.full) { $('pop').textContent = `Gate +${fmt(b)}` + (c > 2 ? `, ${c} in a row` : ''); restart($('pop'), 'a'); } else if (riv.on) { const t = sim.t / PACE; $('split').innerHTML = `<b>${rank}</b><span>${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}</span>`; restart($('split'), 'a'); } R.post.kick = 1; } }
    else if (!live) { /* demo flight stays quiet */ } else if (k === 'tier') { snd.tier(a); if (a > 1) goal('close'); if (save.full) call(['', 'Close', 'Skimming', 'Insane'][a], '+' + fmt(b)); shake = Math.max(shake, a * .16); } else if (k === 'mult') { snd.mult(a); restart($('multi'), 'bump'); } else if (k === 'stray') call('Turn back', 'Off course'); else if (k === 'miss' && save.full) { $('pop').textContent = 'Gate missed'; restart($('pop'), 'a'); }
    if (k === 'ready' && live) { snd.ready(); restart($('tboost'), 'hit'); }
    if (k === 'crash') { const p = V3(sim.x, sim.y, sim.z), h = height(sim.x, sim.z), sn = h > 2700, d = V3(Math.sin(sim.yaw), .2, -Math.cos(sim.yaw)).multiplyScalar(sim.v * .3), A = R.U.uAmb.value, su = R.U.uSunCol.value; fx.puff(p, 170, 17, 1.7, (sn ? V3(.9, .92, .96) : V3(.26, .21, .15)).multiply(V3().copy(A).addScaledVector(su, .3)), 1, d); fx.puff(p, 60, 26, .35, V3(.12, .1, .08).multiply(su), 5, d); stateT = 0; slow = .16; if (live) { snd.crash(); shake = 1.6; } }
    if (k === 'done') { if (live) { meS = riv.sAt(sim); rank = 1 + riv.all.filter(r => r.done || r.s >= course.len - 14).length; sim.placeBonus = [0, 20000, 8000, 0][rank]; sim.score += sim.placeBonus; } stateT = 0; slow = .45; me.canopy.visible = true; me.canopy.scale.setScalar(.05); if (live) { snd.canopy(); fx.gates[sim.C.gates.length - 1].burst = 1; } }
  } sim.ev.length = 0;
}
const E = new THREE.Euler(0, 0, 0, 'YXZ'), q1 = new THREE.Quaternion();
let pv = { x: 0, y: 0, z: 0, yaw: 0, gam: 0, bank: 0 };
function place(a) { // interpolated pose between fixed steps
  const s = sim, o = me.obj, L = k => lerp(pv[k], s[k], a); if (Math.abs(pv.x - s.x) + Math.abs(pv.z - s.z) > 20) for (const k in pv) pv[k] = s[k];
  o.position.set(L('x'), L('y'), L('z')); E.set(L('gam') + .10, -L('yaw'), -L('bank')); o.quaternion.setFromEuler(E); me.u.uRel.value = s.agl; me.u.uFlut.value = clamp(s.v / 60, .4, 1.6); me.u.uSpread.value = clamp(s.gam + .6, 0, 1) * .8;
}
function setView(v) { save.fp = v; persist(); $('sview').value = v ? '1' : '0'; $('viewbtn').setAttribute('aria-pressed', v); }
const fpOn = () => save.fp && sim.state === 'fly' && (mode === 'play' || mode === 'pause');
// inside the goggles: eyes at the pilot's head, looking along the flight path and leaning with the turns
function goggles(dt) {
  const s = sim, f = V3(Math.sin(s.yaw) * Math.cos(s.gam), Math.sin(s.gam), -Math.cos(s.yaw) * Math.cos(s.gam)), side = V3(Math.cos(s.yaw), 0, Math.sin(s.yaw)), sp = clamp((s.v - 35) / 60, 0, 1.3);
  camP.copy(me.obj.position).addScaledVector(f, .75).add(V3(0, .22, 0)); const tgt = V3().copy(camP).addScaledVector(f, 16).addScaledVector(side, Math.sin(s.bank) * 2.6).add(V3(0, .7, 0));
  q1.setFromRotationMatrix(new THREE.Matrix4().lookAt(camP, tgt, V3(0, 1, 0))); q1.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -s.bank * .55)); camQ.slerp(q1, R.cut ? 1 : 1 - Math.exp(-dt * 16));
  const F = R.cam.aspect < 1 ? Math.min(112, 76 + sp * 18 + s.boosting * 19) : 70 + sp * 9 + s.boosting * 19; fov += (F - fov) * (1 - Math.exp(-dt * 5)); const sh = calm ? 0 : shake * .5 + clamp((s.v - 60) / 50, 0, 1) * .10 + s.prox * .06 + s.boosting * .08, t = time * 43;
  R.cam.position.copy(camP); R.cam.quaternion.copy(camQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 1.1) * sh * .016, Math.sin(t * .9 + 4) * sh * .012, Math.sin(t * 1.3 + 2) * sh * .02))); setFov(fov);
  const l = calm ? 0 : sh * 5; $('gog').firstElementChild.style.transform = `translate(${(-s.bank * 5 + Math.sin(t * .9) * l).toFixed(1)}px,${(Math.sin(t * 1.1) * l).toFixed(1)}px) scale(1.05)`;
  const g = R.finalMat.uniforms, gs = g.uGS.value, b = $('gog').lastElementChild, k = g.uGog.value; b.style.opacity = (k * .8).toFixed(2); if (k > .01) b.style.transform = `translate(${((clamp(gs.x, -.05, 1.05) - .5) * innerWidth).toFixed(0)}px,${((.5 - clamp(gs.y, -.05, 1.05)) * innerHeight).toFixed(0)}px)`; // and it falls on the foam
}
function chase(dt) {
  const s = sim, o = me.obj, f = V3(Math.sin(s.yaw) * Math.cos(s.gam), Math.sin(s.gam), -Math.cos(s.yaw) * Math.cos(s.gam)), sp = clamp((s.v - 35) / 60, 0, 1.3), narrow = R.cam.aspect < 1 ? 1.15 : 1; let dist = (1.80 + sp * .12 - s.boosting * .10) * narrow;
  const want = V3().copy(o.position).addScaledVector(f, -dist).add(V3(0, .80 + .2 * (narrow - 1) * 4, 0)); const side = V3(Math.cos(s.yaw), 0, Math.sin(s.yaw)); want.addScaledVector(side, -Math.sin(s.bank) * .7);
  const k = 1 - Math.exp(-dt * 13), vel = V3().copy(f).multiplyScalar(s.v * over(s.gam) / Math.cos(s.gam) * dt * slow * PACE); camP.add(vel).lerp(want, k); const g = height(camP.x, camP.z) + 1.3; if (camP.y < g) camP.y = g;
  const tgt = V3().copy(o.position).addScaledVector(f, 16).add(V3(0, -.6, 0)).addScaledVector(side, Math.sin(s.bank) * 1.8); const m = new THREE.Matrix4().lookAt(camP, tgt, V3(0, 1, 0)); q1.setFromRotationMatrix(m); q1.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -s.bank * .36)); camQ.slerp(q1, R.cut ? 1 : 1 - Math.exp(-dt * 12));
  const F = narrow > 1 ? Math.min(118, 88 + sp * 20 + s.boosting * 16) : 82 + sp * 9 + s.boosting * 16; fov += (F - fov) * (1 - Math.exp(-dt * 5)); const sh = calm ? 0 : shake * .5 + clamp((s.v - 60) / 50, 0, 1) * .08 + s.prox * .045 + s.boosting * .05, t = time * 43; R.cam.position.copy(camP).add(V3(Math.sin(t) * sh * .13, Math.sin(t * 1.37 + 1) * sh * .13, Math.sin(t * .83 + 2) * sh * .13)); R.cam.quaternion.copy(camQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 1.1) * sh * .012, Math.sin(t * .9 + 4) * sh * .012, Math.sin(t * 1.3 + 2) * sh * .02))); setFov(fov);
}
// the camera iris opens in shaded canyons, like a real one
let iris = 1;
function eye(dt) {
  const w = sim.state === 'fly' || sim.state === 'crash' ? course.pts[sim.idx][4] || 0 : 0, d = R.U.uSun.value; let sh = 0;
  if (w > .05) for (let i = 1; i < 14 && !sh; i++) { const t = i * 9; if (height(sim.x + d.x * t, sim.z + d.z * t) > sim.y + d.y * t) sh = 1; }
  iris += (1 - iris) * (R.cut ? 1 : 1 - Math.exp(-dt * 3)); R.post.exp = iris;
}
function setFov(f) { if (Math.abs(R.cam.fov - f) > .01) { R.cam.fov = f; R.cam.updateProjectionMatrix(); } }
function cinema(dt) { // title-screen cameras
  if (hd?.on && hd.inside > 0) return gorgeCam(dt); shotT -= dt; const s = sim, o = me.obj.position, f = V3(Math.sin(s.yaw), 0, -Math.cos(s.yaw)), sd = V3(-f.z, 0, f.x); if (shotT <= 0) { shot = (shot + 1) % 4; shotT = [9, 8, 7, 8][shot]; const a = pointAt(course, Math.min(course.len, course.pts[s.idx][3] + 300)); look.set(...a); const l = Math.random() < .5 ? 1 : -1; look.addScaledVector(sd, 26 * l); look.y = Math.max(look.y + 6, height(look.x, look.z) + 9); R.cut = true; }
  const w = R.cam.aspect > 1 ? 1 : 0, P = R.cam.position, u = shotT; if (shot === 0) P.copy(o).addScaledVector(f, 5.2).addScaledVector(sd, 3.4 - u * .22).add(V3(0, .9, 0)); else if (shot === 1) P.copy(o).addScaledVector(f, -7.5).addScaledVector(sd, -3).add(V3(0, 2.4, 0)); else if (shot === 2) P.copy(look); else P.copy(o).addScaledVector(sd, 6.5).addScaledVector(f, -1 + u * .3).add(V3(0, .4, 0));
  const g = height(P.x, P.z) + 2; if (P.y < g) P.y = g; const t = V3().copy(o).add(V3(0, -.2, 0)); if (shot !== 2) t.addScaledVector(shot === 0 ? sd : f, w * (shot === 1 ? 20 : -.6)); R.cam.up.set(0, 1, 0); R.cam.lookAt(t); camP.copy(P); camQ.copy(R.cam.quaternion); setFov(shot === 2 ? clamp(900 / P.distanceTo(o), 14, 58) : 52);
}
// the menu in a detailed gorge: close behind the pilot, drifting from side to side, leaving room for the signpost
function gorgeCam(dt) {
  shotT += dt; const s = sim, o = me.obj.position, f = V3(Math.sin(s.yaw), 0, -Math.cos(s.yaw)), sd = V3(-f.z, 0, f.x), wide = R.cam.aspect > 1, q = Math.sin(shotT * .21), P = R.cam.position; P.copy(o).addScaledVector(f, -3.0 - .3 * Math.cos(shotT * .13)).addScaledVector(sd, .75 * q).add(V3(0, (wide ? 2.0 : 1.8) - .25 * Math.cos(shotT * .17), 0));
  const t = V3().copy(o).addScaledVector(f, 12).addScaledVector(sd, wide ? -3.4 : 0).add(V3(0, wide ? -8.6 : -9.6, 0)); R.cam.up.set(0, 1, 0); R.cam.lookAt(t); R.cam.rotateZ(q * .05); camP.copy(P); camQ.copy(R.cam.quaternion); setFov(wide ? 64 : 74);
}
function endCam(dt) { const o = me.obj.position, a = stateT * .32 + sim.yaw + 2.4, crash = sim.state === 'crash', d = crash ? 11 + stateT * 1.4 : 15; const w = V3(o.x + Math.sin(a) * d, o.y + (crash ? 5 : 3.5), o.z - Math.cos(a) * d); w.y = Math.max(w.y, height(w.x, w.z) + 2.5); camP.lerp(w, 1 - Math.exp(-dt * (crash ? 2.2 : 2.6))); const g = height(camP.x, camP.z) + 1.6; if (camP.y < g) camP.y = g; const t = V3().copy(o).add(V3(0, crash ? 0 : 2.6, 0)); q1.setFromRotationMatrix(new THREE.Matrix4().lookAt(camP, t, V3(0, 1, 0))); if (R.cam.aspect > 1.2) q1.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .27, 0))); camQ.slerp(q1, 1 - Math.exp(-dt * 5)); const s = calm ? 0 : shake; R.cam.position.copy(camP).add(V3(Math.sin(time * 61) * s * .2, Math.sin(time * 53) * s * .2, 0)); R.cam.quaternion.copy(camQ); setFov(fov += (58 - fov) * (1 - Math.exp(-dt * 3))); }
function hud(dt) {
  $('place').firstElementChild.textContent = PLACES[rank]; $('place').lastElementChild.textContent = draft > 0 ? 'slipstream' : 'of 3'; $('place').classList.toggle('one', rank === 1);
  riv.all.forEach((r, i) => { const t = $('riv' + i), c = r.f.obj.position.clone().add(V3(0, 1.3, 0)), cs = c.clone().applyMatrix4(R.cam.matrixWorldInverse), d = r.s - meS; bend(c.project(R.cam)); const v = cs.z < -3 && cs.z > -520 && Math.abs(c.x) < .97 && Math.abs(c.y) < .92 && !r.done, bk = !v && !r.done && d < 4 && d > -60; t.style.display = v || bk ? 'block' : 'none'; t.classList.toggle('bk', bk); if (bk) { t.style.left = clamp(50 + r.x * 6, 28, 72) + '%'; t.style.top = '99%'; } tags[i] = v ? [(50 + c.x * 50) / 100 * innerWidth, (50 - c.y * 50) / 100 * innerHeight, d] : null; });
  if (tags[0] && tags[1] && Math.abs(tags[0][0] - tags[1][0]) < 58 && Math.abs(tags[0][1] - tags[1][1]) < 30) { const f = tags[0][2] > tags[1][2] ? 0 : 1; tags[f][1] = tags[1 - f][1] - 30; } // the one further off sits above
  tags.forEach((q, i) => { if (q) { $('riv' + i).style.left = q[0] + 'px'; $('riv' + i).style.top = q[1] + 'px'; } });
  boardT -= dt; if (boardT <= 0) { boardT = .2; const L = [{ me: 1, s: meS }, ...riv.all.map(r => ({ s: r.s, r }))].sort((a, b) => b.s - a.s); [...$('board').children].forEach((li, i) => { const o = L[i], g = Math.max(1, Math.round(Math.abs(o.s - meS))); li.className = o.me ? 'me' : ''; li.style.setProperty('--c', o.me ? '' : o.r.d.css); li.innerHTML = `<b>${i + 1}</b><i></i><span>${o.me ? 'You' : o.r.d.name}</span>${o.me ? '' : `<em>${o.s > meS ? '+' : '−'}${g} m</em>`}`; }); }
  const s = sim; shownScore += (s.score - shownScore) * (1 - Math.exp(-dt * 10)); $('score').textContent = fmt(shownScore); $('time').textContent = (s.t / PACE).toFixed(1); $('gates').textContent = `Gate ${Math.min(s.gate + 1, course.gates.length)} of ${course.gates.length}`; $('spd').textContent = Math.round(s.v * 3.6 * PACE); const d = Math.max(0, s.d); $('agl').textContent = d > 60 ? Math.round(s.agl) : d.toFixed(d < 10 ? 1 : 0); $('agl').parentNode.classList.toggle('hot', s.d < 9);
  $('prog').firstElementChild.style.width = s.progress() * 100 + '%'; $('mult').textContent = '×' + s.mult; $('multi').classList.toggle('on', s.heat > .05); $('ring').style.strokeDasharray = (s.heat % 1) * 100 + ' 100'; const b = $('boostbar').lastElementChild, fill = s.burn > 0 ? s.burn / BURN : s.charge / RINGS, T = $('tboost'); b.style.setProperty('--f', (50 - fill * 50).toFixed(1) + '%'); T.style.setProperty('--b', fill * 360 + 'deg'); for (const e of [b, T]) { e.classList.toggle('full', s.burn <= 0 && s.charge >= RINGS); e.classList.toggle('lit', s.burn > 0); }
  // next-ring marker: floats above the ring through terrain, becomes an edge arrow when the ring leaves the view
  const g = course.gates[s.gate], a = $('arrow'), mk = $('mark');
  if (g) {
    const p = V3(...g.p), cs = p.clone().applyMatrix4(R.cam.matrixWorldInverse), c = bend(p.clone().project(R.cam)), top = bend(p.add(V3(0, g.r + 2, 0)).project(R.cam)), off = cs.z > 0 || Math.abs(c.x) > .94 || Math.abs(c.y) > .92, m = Math.round(Math.hypot(g.p[0] - s.x, g.p[1] - s.y, g.p[2] - s.z) / 5) * 5 + ' m';
    a.style.display = off ? 'grid' : 'none'; mk.style.display = !off && cs.z < -45 ? 'grid' : 'none'; $('markd').textContent = $('arrowd').textContent = m;
    if (off) { let x = cs.x, y = cs.y; const l = Math.hypot(x, y) || 1; x /= l; y /= l; a.style.left = 50 + x * 37 + '%'; a.style.top = 50 - y * 30 + '%'; a.firstElementChild.style.transform = `rotate(${Math.atan2(x, y)}rad)`; }
    else { mk.style.left = clamp(50 + top.x * 50, 5, 95) + '%'; mk.style.top = clamp(50 - top.y * 50, 20, 88) + '%'; }
  } else a.style.display = mk.style.display = 'none';
  const cn = course.pts[Math.min(course.pts.length - 1, s.idx + 16)][5], cz = course.pts[s.idx][5]; if (cn || cz) { const d = cn || cz, T = isTouch || document.body.classList.contains('touch'); $('hint').textContent = d > 0 ? (T ? 'Hold right ›' : 'Hold right →') : (T ? '‹ Hold left' : '← Hold left'); $('hint').className = 'on hold'; if (!save.full && save.plays > 3) $('hint').className = ''; /* the chevrons beside the course say it */ } else if (save.plays <= (save.full ? 4 : 2)) { hintT += dt; const T = isTouch || document.body.classList.contains('touch'), H = [[.8, 4.6, T ? 'Drag anywhere to steer' : 'Steer with the mouse or arrow keys'], ...(save.full ? [[5.4, 9.5, 'Skim the rock to build your multiplier']] : []), [10.3, 14.5, T ? 'Tap Boost. Three rings charge the next one' : 'Space to boost. Three rings charge the next one'], ...(!save.full && !save.manual ? [] : [[15.3, 19, !save.manual ? 'Height is automatic' : T ? 'Drag up to dive, down to climb' : 'Up dives for speed, down climbs']])], h = H.find(q => hintT > q[0] && hintT < q[1]); $('hint').className = h ? 'on' : ''; if (h) $('hint').textContent = h[2]; } else $('hint').className = '';
}

// ------------------------------------------------------------------ main loop
let quality = 'high', last = 0;
// Keeps the flight smooth: watches the average frame time and trades sharpness for speed, down quickly, back up slowly. It never gives up:
// phones warm up and slow down minutes into a session. Only if two steps down change nothing (the device holds its own rate) does it put the sharpness back and wait.
const ad = { n: 0, sum: 0, wait: 40, up: 0, hold: 0, cap: 1, capT: 0, back: 45, rest: 30, from: null, steps: 0 };
function adapt(ms) {
  if (qs.has('q') || mode === 'pause' || document.hidden || ms > 400 || ms <= 0) return; if (ad.wait > 0) { ad.wait--; return; } ad.sum += Math.min(ms, 90); if (++ad.n < 30) return;
  const m = ad.sum / ad.n, s = R.scale, now = performance.now(), set = v => { v = clamp(v, .55, 1); ad.wait = 8; if (Math.abs(v - s) > .004) { R.setScale(v); save.sc = v; persist(); } }; ad.n = ad.sum = 0;
  if (now < ad.hold) return;
  if (m > 20) { ad.up = 0; 
    if (ad.from && ad.steps >= 2 && m > ad.from.m * .94) { set(ad.from.s); ad.hold = now + ad.rest * 1e3; ad.rest = Math.min(600, ad.rest * 3); ad.from = null; ad.cap = 1; return; }
    if (!ad.from) { ad.from = { s, m }; ad.steps = 0; }
    if (s > .56) { ad.steps++; if (ad.steps === 1) ad.back = Math.min(600, ad.back * 1.8); ad.cap = s; ad.capT = now + ad.back * 1e3; set(s * (m > 30 ? .74 : .87)); }
    else if (m > 24 && R.q.shadow) { R.q.shadow = false; ad.wait = 30; if (m > 34) { const o = ['low', 'medium', 'high']; save.tier = o[Math.max(0, o.indexOf(quality) - 1)]; persist(); } }
  } else { ad.from = null; if (now > ad.capT) ad.cap = 1; const v = Math.min(s * 1.12, ad.cap === 1 ? 1 : ad.cap * .93); if (m < 17.6 && v > s + .03 && ++ad.up > 7) { ad.up = 0; set(v); } }
}
export function frame(ms, forced) {
  const raw = ms - last; last = ms; let dt = forced ?? Math.min(.05, Math.max(0, raw / 1000)); if (!forced) adapt(raw); const paused = mode === 'pause' && $('ptitle').textContent === 'Paused'; if (paused) dt = 0;
  time += dt; stateT += dt; const live = mode === 'play', demo = mode === 'menu' || mode === 'pause' && !paused, I = read(dt || .016); if (sim.state === 'fly') slow += (1 - slow) * (1 - Math.exp(-dt * 6));
  const rdy = mode === 'ready'; if (rdy) acc = 0; else acc += dt * slow * PACE * (demo && hd?.on ? .32 : 1); const h = 1 / 120; while (acc >= h) {
    acc -= h; for (const k in pv) pv[k] = sim[k]; if (sim.state === 'fly') { const b = demo ? sim.bot() : I; sim.step(h, b[0], b[1], b[2]); if (live && rec.length < sim.t * 10) rec.push([sim.x, sim.y, sim.z, sim.yaw * 100, sim.gam * 100, sim.bank * 100].map(v => Math.round(v * 10) / 10)); }
    else if (sim.state === 'done') sim.land(h);
  }
  if (riv.on && dt && !paused) { const h2 = dt * slow * PACE; meS = riv.sAt(sim); for (const [k, r] of riv.step(Math.min(.12, h2), sim, meS)) if (live && sim.state === 'fly') { snd.pass(k === 'pass'); if (k === 'pass') goal('pass'); restart($('board'), 'bump'); boardT = 0; if (save.full) call(k === 'pass' ? `Past ${r.d.name}` : `${r.d.name} is through`, PLACES[riv.place(meS)] + ' of 3'); if (k !== 'pass') shake = Math.max(shake, calm ? 0 : .45); }
    riv.pose(dt, time, R.cam.position); if (sim.state === 'fly') { rank = riv.place(meS); draft = Math.max(0, draft - dt); for (const r of riv.all) { const g = r.s - meS; if (g > 6 && g < 60) { draft = .3; } } } }
  if (sim.ev.length) events(); if (!rdy) place(acc / h);
  if (hd?.on && mode === 'menu' && !qs.has('full') && sim.along > show0() + 2600) drop(true); if (hd?.on && (mode === 'ready' || mode === 'play' && (hd.all || sim.along > hd.end - 260))) hd.ahead(); if (hd?.on && mode === 'play') { const cl = hd.relay(sim.along); if (cl) R.post.flash = Math.max(R.post.flash, cl * .92); if (!whole() && sim.state === 'fly' && sim.along > hd.end) { const n = hd.ready(); if (n) hd.use(n); drop(); } }
  if (sim.state === 'done') { const k = Math.min(1, stateT * 1.5); me.canopy.scale.set(.15 + .85 * k, .3 + .7 * k, .3 + .7 * k); me.body.rotation.x = 1.15 * k; me.body.position.y = -.4 * k; slow += (1 - slow) * dt; if (live && stateT > 1.5) finish(false); if (demo && stateT > 5) newSim(); } else me.body.position.y = 0;
  if (sim.state === 'crash') { me.body.rotation.x += dt * slow * 9; me.body.rotation.z += dt * slow * 6; R.post.hurt = Math.min(1, stateT * 3) * (live || mode === 'over' ? .55 : 0); R.post.desat = Math.min(.6, stateT); slow = Math.max(.02, slow - dt * .15); if (live && stateT > .75) finish(true); if (demo && stateT > 1.5) newSim(); }
  if (sim.state === 'fly') R.post.hurt *= Math.exp(-dt * 3);
  if (sim.state === 'fly' && dt && !rdy) fx.emit(me.obj, .8 + sim.boosting * .6);
  shake *= Math.exp(-dt * 4.5); R.post.flash *= Math.exp(-dt * 5); R.post.kick = (R.post.kick || 0) * Math.exp(-dt * 6); R.post.ca = calm ? .004 : sim.boosting * .0022 + R.post.kick * .006; R.post.mb = (calm ? .010 : .018 + sim.boosting * .010) * (live && sim.t < 2 ? Math.min(1, stateT * 1.6) : 1); R.post.gog = !rdy && !demo && fpOn(); R.post.pilot = demo || !fpOn() ? me.obj.position : null; eye(dt);
  const fp = rdy ? save.fp : fpOn(); if (!rdy) me.obj.visible = !fp; if (!rdy && $('gog').hidden === fp) { $('gog').hidden = !fp; if (sim.state === 'fly') { R.cut = true; if (!fp) { const c = Math.cos(sim.gam); camP.copy(me.obj.position).add(V3(-Math.sin(sim.yaw) * 5 * c, 1.3 - Math.sin(sim.gam) * 5, Math.cos(sim.yaw) * 5 * c)); } } }
  if (dt || forced) { if (rdy) { R.post.mb = 0; ready(dt); } else if (demo) cinema(dt); else if (sim.state === 'fly') fpOn() ? goggles(dt) : chase(dt); else endCam(dt); } if (paused) R.post.mb = 0;
  if (gRun && ghost.obj.visible) { const u = sim.t * 10, i = Math.floor(u), a = gRun[i], b = gRun[i + 1]; if (a && b && !demo) { const t = u - i, l = k => lerp(a[k], b[k], t); ghost.obj.position.set(l(0), l(1), l(2)); E.set(l(4) / 100 + .1, -l(3) / 100, -l(5) / 100); ghost.obj.quaternion.setFromEuler(E); const near = ghost.obj.position.distanceTo(R.cam.position); ghost.u.uGhost.value = clamp((near - 3) / 7, 0, .9); } else ghost.obj.position.y = -1e4; }
  const su = fx.streak.material.uniforms, vf = clamp((sim.v - 38) / 55, 0, 1); su.uVel.value.set(Math.sin(sim.yaw), Math.tan(sim.gam), -Math.cos(sim.yaw)); su.uLen.value = .5 + vf * 6 + sim.boosting * 9; su.uA.value = demo || rdy || sim.state !== 'fly' ? 0 : vf * .05 + sim.boosting * .08; su.uCol.value.setScalar(.5 / R.mood.exp / 3);
  R.tight = mode === 'ready' && intro.lt < .8; const hot = mode === 'ready' ? Math.min(1, intro.t / 16) : 0; dread(dt); intro.tick(dt); const pulse = snd.dread(dt, mode === 'ready' ? (intro.lt < 0 ? .45 + hot * .55 : .2) : mode === 'over' || sim.state === 'crash' ? .3 : fear, mode === 'ready' && intro.lt < 0 ? 1 : 0, paused || mode === 'menu' ? 0 : 1); { const to = calm ? fear * .4 : mode === 'ready' ? .30 + hot * .25 + pulse * .22 : fear * (.72 + pulse * .28), was = R.post.fear || 0; R.post.fear = mode === 'play' && to < was ? was + (to - was) * (1 - Math.exp(-dt * 2.2)) : to; } // the dark edges of the ledge lift slowly once you fly
  { const w = mode === 'ready' && intro.lt > 0 && hd?.on && hd.from && !qs.has('full') && intro.pilots[0].way, near = w ? 1 - (w.end - intro.lt) / .45 : mode === 'play' && hd?.on && !whole() && sim.state === 'fly' ? 1 - (hd.end - sim.along) / 110 : 0; dip = Math.max(dip * Math.exp(-dt * 4.5), clamp(near, 0, 1)); if (dip < .004) dip = 0; R.lensMat.uniforms.uDip.value = dip; }
  fx.update(dt, sim, live && sim.state === 'fly'); if (mode === 'ready') me.sh.visible = me.obj.visible; else me.sh.visible = true; me.sync(); if (live) { hud(dt); if (!paused) tell(dt); }
  snd.flight(rdy ? intro.speed || 0 : sim.v, sim.prox, .4 + .6 * sim.boosting, paused ? 0 : sim.state === 'fly' ? (rdy ? (intro.lt > 0 ? 1 : 0) : demo ? .25 : 1) : .12); snd.tick(mode === 'pause' ? 'pause' : rdy ? 'ledge' : mode === 'over' ? 'over' : live ? sim.state === 'crash' ? 'crash' : sim.state === 'done' ? 'done' : 'race' : 'menu', live ? 1 - Math.min(1, fear * 1.6) : 1, clamp(sim.boosting * .6 + sim.prox * .4 + sim.heat / 14, 0, 1), dt || .016);
  { const c = R.cam.position; const at = Math.min(sim ? sim.idx : 0, gorge.find(c.x, c.z)); gorge.update(at); if (hd) { hdF = hd.on && !R.tight && hd.inside > 0 ? me.obj.position.clone().add(V3(Math.sin(sim.yaw), 0, -Math.cos(sim.yaw)).multiplyScalar(70)) : null; hd.update(R.cam, hdF, sim ? sim.along || 0 : 0); props.stone.uniforms.uGK.value = hd.uK.value; if (sim) { hd.lightUp(me.u, me.obj.position, mode === 'play' || demo ? sim.along || 0 : 0); for (const r of riv.all) hd.lightUp(r.f.u, r.f.obj.position, r.f.obj.visible && mode === 'play' ? r.s : 0); } } strew.update(at); strew.thin(R.scale < .7 ? .45 : R.scale < .85 ? .7 : 1); props.update(c.x, c.z); }
  R.lensMat.uniforms.uWarp.value = sim.state === 'fly' && !fpOn() && mode !== 'ready' ? WARP : 0; weather(paused ? 0 : dt); water(paused ? 0 : dt); iceEnds(); R.render(time, R.tight ? intro.P : hdF || me.obj.position);
}

// first-run guess; adapt() then tunes resolution live and remembers a lower tier if it has to
function guess() { if (mobile) return (navigator.deviceMemory || 8) < 4 ? 'low' : 'medium'; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); if (/swiftshader|llvmpipe|software/i.test(n)) return 'low'; if (/intel(?!.*arc)|mali|adreno|radeon\(tm\) graphics|vega \d/i.test(n)) return 'medium'; } catch { /* fall through */ } return 'high'; }

// phones take the graphics away from pages in the background, or when memory runs out. Fetch everything again, and ask for less if it keeps happening
function lost() {
  let n = 0; try { const [t, k] = JSON.parse(sessionStorage.getItem('nwlost') || '[0,0]'); n = Date.now() - t < 9e4 ? k + 1 : 1; sessionStorage.setItem('nwlost', JSON.stringify([Date.now(), n])); } catch { /* private mode */ }
  R?.r.setAnimationLoop(null); if (n > 1 && save.q === 'auto') { save.tier = 'low'; persist(); } $('load').hidden = false; $('load').classList.remove('gone'); document.body.classList.add('loading');
  if (n > 3) { $('loadtxt').textContent = 'This device ran out of graphics memory. Close other tabs, then open the game again.'; $('loadbar').parentNode.hidden = true; return; }
  $('loadtxt').textContent = 'Getting the mountain back'; const go = () => { if (!document.hidden) location.reload(); }; document.addEventListener('visibilitychange', go); setTimeout(go, 500);
}

(async () => {
  try {
    if (here && !isOpen(here.level)) return travel(''); if (here) $('loadtxt').textContent = 'Flying to ' + here.name; watch(); if (died && save.q === 'auto') { save.tier = 'low'; persist(); } $('gl').addEventListener('webglcontextlost', lost); let q = qs.get('q') || (save.q === 'auto' ? save.tier || guess() : save.q); if (!QUALITY[q]) q = 'high'; setLean(mobile && q === 'low'); const scans = Intro.load(), things = Props.load(), suits = loadFlyer(q === 'low'); for (const p of [scans, things, suits]) p.catch(() => {}); if (!here && (qs.has('hd') || window.NW_HD)) HD.early(q, qs.get('t') || save.tod); await loadWorld(p => bar(p * 38), async () => { $('loadtxt').textContent = 'Carving the canyons'; await shown(); carve(COURSES); bar(44); await shown(); }); bar(48);
    quality = q; $('loadtxt').textContent = 'Waiting for the sun'; R = new Renderer($('gl'), q); if (save.q === 'auto' && save.sc && !qs.has('q')) R.scale = clamp(save.sc * 1.06, .6, 1); R.resize(innerWidth, innerHeight); bar(54); await shown();
    await suits; me = new Flyer(R); ghost = new Flyer(R, true); ghost.obj.visible = false; ghost.u.uC2.value.set(.5, .8, 1); fx = new FX(); gorge = new Gorge(R); { const a = await things; props = new Props(R, a); strew = new Strew(R, gorge, a); } if (qs.has('hd') || window.NW_HD) { $('loadtxt').textContent = 'Placing every rock and tree'; bar(60); await shown(); fetched.on = n => bar(60 + 36 * (1 - Math.exp(-n / 9))); hd = await new (here ? Open : HD)(R, gorge, props).load(qs.get('t') || save.tod || 'late'); hd.relit = () => props.light(hd); if (save.stage && !here && !qs.has('test')) await hd.go(save.stage).catch(() => {}); fetched.on = null; bar(97); await shown(); } riv = new Rivals(R); intro = new Intro(R, me, await scans, riv.all); RIVALS.forEach((d, i) => { const t = $('riv' + i); t.style.setProperty('--c', d.css); t.innerHTML = `<span>${d.name}</span>`; }); gear.award(save); setSuit(save.own['s' + save.suit] ? save.suit : 0); setHelmet(save.own['h' + save.helmet] ? save.helmet : 0); bind(); menu(); frame(performance.now(), .001); bar(100);
    if (qs.has('test')) window.__t = { get bolt() { return bolt; }, finish, dress, challenge, get chal() { return chal; }, laneAt, snd, height, me, hd, drop, riv, get rank() { return rank; }, jump, get intro() { return intro; }, get fear() { return fear; }, ready: start, snap() { if (mode === 'ready') { intro.leap(); for (let i = 0; i < 400 && mode === 'ready'; i++) ready(.02); } R.post.flash = 0; pv.x = 1e9; place(1); camP.set(sim.x, sim.y, sim.z).add(V3(-Math.sin(sim.yaw) * 2.5 * Math.cos(sim.gam), .76 - Math.sin(sim.gam) * 2.5, Math.cos(sim.yaw) * 2.5 * Math.cos(sim.gam))); R.cut = true; }, R, frame, start(id, d) { start(id, d); intro.leap(); for (let i = 0; i < 400 && mode === 'ready'; i++) ready(.02); }, menu, Sim, buildCourse, COURSES, get sim() { return sim; }, get mode() { return mode; }, inp, camera: () => R.cam, height, W, save };
    else R.r.setAnimationLoop(t => frame(t));
    document.body.classList.remove('loading'); $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; }, 900); try { if (hd && sessionStorage.getItem('nwday') === String(DAY()) && !qs.has('test')) challenge(); sessionStorage.removeItem('nwday'); } catch { /* private mode */ } snd.load(); if (!qs.has('test')) hd?.ahead(); // the music and the next canyon come in while you look round
  } catch (e) { console.error(e); $('loadtxt').textContent = 'The mountain would not load: ' + e.message + '. Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.'; $('loadbar').parentNode.hidden = true; }
})();
