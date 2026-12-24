// Everything you hear is synthesised: wind, whooshes, chimes and a score that builds with the multiplier.
export class Audio {
  constructor() { this.on = true; this.music = true; }
  init() {
    if (this.c) { this.c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.c = new AC(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination); this.master = g(this.on ? .8 : 0, comp);
    const n = c.sampleRate * 3, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; this.rev.connect(g(.45, this.master));
    const src = (type, f, q, out) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = .8 + Math.random() * .4; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl); fl.connect(out); s.start(0, Math.random() * 2); return fl; };
    this.wG = g(0, this.master); this.wF = src('lowpass', 400, .4, this.wG); this.hG = g(0, this.master); this.hF = src('bandpass', 1800, .9, this.hG); this.rG = g(0, this.master); src('lowpass', 95, 1.2, this.rG); this.bG = g(0, this.master); this.bF = src('bandpass', 700, 1.4, this.bG);
    this.mus = g(.0, this.master); this.mF = c.createBiquadFilter(); this.mF.type = 'lowpass'; this.mF.frequency.value = 500; this.mF.connect(this.mus); this.mF.connect(g(.25, this.rev)); this.step = 0; this.next = c.currentTime + .1; this.level = 0;
  }
  // heartbeat, breath and a low drone. Returns 0..1, the pulse of the last beat, so the picture can throb with it
  dread(dt, level, breath, play) {
    this.bt = (this.bt ?? 0) + dt * (1.05 + level * 1.35); this.br = (this.br ?? 0) + dt; let beat = false; if (this.bt >= 1) { this.bt %= 1; beat = play && level > .12; } const pulse = play ? Math.exp(-this.bt * 5) * level : 0; if (!this.c) return pulse; const t = this.c.currentTime, c = this.c;
    if (!this.dG) { const g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }; this.dG = g(0, this.master); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; f.connect(this.dG); this.dO = [41.2, 41.7, 61.9, 87.8].map((h, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; const q = g([.5, .5, .22, .10][i], f); o.connect(q); o.start(); return [o, h]; }); this.brG = g(0, this.master); this.brF = c.createBiquadFilter(); this.brF.type = 'bandpass'; this.brF.Q.value = 1.1; this.brF.connect(this.brG); const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(this.brF); s.start(); this.guG = g(0, this.master); this.guF = c.createBiquadFilter(); this.guF.type = 'bandpass'; this.guF.Q.value = 2.2; this.guF.connect(this.guG); s.connect(this.guF); }
    this.dG.gain.setTargetAtTime(play * level * .30, t, .4); for (const [o, h] of this.dO) o.frequency.setTargetAtTime(h * (1 + level * .10), t, .8);
    const ph = this.br * (.30 + level * .32) % 1, inh = ph < .38, e = inh ? Math.sin(ph / .38 * Math.PI) : Math.sin((ph - .38) / .62 * Math.PI) ** 1.5 * (ph < .9 ? 1 : .3); this.brG.gain.setTargetAtTime(play * (breath * .11 + level * .035) * Math.max(0, e), t, .05); this.brF.frequency.setTargetAtTime(inh ? 1500 : 820, t, .08);
    const gu = .5 + .5 * Math.sin(this.br * .7) * Math.sin(this.br * .31 + 1); this.guG.gain.setTargetAtTime(play * breath * (.10 + gu * .34), t, .3); this.guF.frequency.setTargetAtTime(320 + gu * 420, t, .4);
    if (beat) { this.env('sine', 62, t + .01, .20, .75 * level, this.master, 38); this.env('sine', 54, t + .01 + .30 / (1.05 + level * 1.35), .22, .5 * level, this.master, 34); } return pulse;
  }
  gasp() { if (!this.c) return; const t = this.c.currentTime, c = this.c, s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(); s.buffer = this.noise; q.type = 'bandpass'; q.Q.value = 1.3; q.frequency.setValueAtTime(900, t); q.frequency.exponentialRampToValueAtTime(2600, t + .34); g.gain.setValueAtTime(.0004, t); g.gain.exponentialRampToValueAtTime(.42, t + .28); g.gain.exponentialRampToValueAtTime(.0004, t + .42); s.connect(q); q.connect(g); g.connect(this.master); s.start(t, 1); s.stop(t + .5); this.hit(t + .38, .12, .35, 'lowpass', 600); /* boots leave the rock */ const r = c.createBufferSource(), rg = c.createGain(), rf = c.createBiquadFilter(); r.buffer = this.noise; rf.type = 'lowpass'; rf.frequency.setValueAtTime(120, t + .8); rf.frequency.exponentialRampToValueAtTime(3200, t + 1.8); rg.gain.setValueAtTime(.0004, t + .8); rg.gain.exponentialRampToValueAtTime(.7, t + 1.75); rg.gain.exponentialRampToValueAtTime(.0004, t + 2.5); r.connect(rf); rf.connect(rg); rg.connect(this.master); r.start(t + .8); r.stop(t + 2.6); }
  whoosh() { if (!this.c) return; const t = this.c.currentTime; this.env('sine', 95, t, 1.3, .9, this.master, 26); this.hit(t, .5, .4, 'lowpass', 700); }
  close() { if (!this.c) return; const t = this.c.currentTime; this.env('sine', 70, t, 1.6, .55, this.master, 30); this.env('sawtooth', 116.5, t, 1.4, .05, this.rev, 110); this.env('sawtooth', 123.5, t, 1.4, .05, this.rev, 110); }
  open() { if (!this.c) return; const t = this.c.currentTime; for (const [i, k] of [0, 7, 12, 16].entries()) this.env('triangle', 220 * 2 ** (k / 12), t + i * .05, 1.5, .10, this.rev); this.hit(t, .7, .16, 'highpass', 1600); }
  pass(won) { if (!this.c) return; const t = this.c.currentTime; this.hit(t, .55, .7, 'bandpass', won ? 1500 : 700); this.hit(t + .05, .7, .4, 'lowpass', 500); if (won) { this.env('triangle', 523, t + .08, .4, .14, this.rev); this.env('triangle', 784, t + .17, .5, .14, this.rev); } else this.env('sawtooth', 98, t, .6, .16, this.master, 70); }
  rumble() { if (!this.c) return; const t = this.c.currentTime; this.hit(t, 1.6, .8, 'lowpass', 150); for (let i = 0; i < 7; i++) this.hit(t + .1 + Math.random() * 1.1, .10, .18 + Math.random() * .2, 'bandpass', 300 + Math.random() * 900); }
  setOn(v) { this.on = v; if (this.c) this.master.gain.setTargetAtTime(v ? .8 : 0, this.c.currentTime, .05); }
  flight(v, prox, boost, play) {
    if (!this.c) return; const t = this.c.currentTime, k = Math.min(1.4, v / 75), s = (p, x, q = .08) => p.setTargetAtTime(x, t, q);
    s(this.wG.gain, play * k * k * .55); s(this.wF.frequency, 250 + k * k * 1100); s(this.hG.gain, play * k * k * (.05 + prox * .28)); s(this.hF.frequency, 1100 + k * 900 + prox * 900); s(this.rG.gain, play * (k * .5 + prox * .7)); s(this.bG.gain, boost * .35); s(this.bF.frequency, 500 + v * 12);
  }
  env(type, f, t, d, v, out, f2) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02); }
  hit(t, d, v, type, f, out = this.master) { const c = this.c, s = c.createBufferSource(), g = c.createGain(), q = c.createBiquadFilter(); s.buffer = this.noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(q); q.connect(g); g.connect(out); s.start(t, Math.random() * 2); s.stop(t + d); }
  gate(n) { if (!this.c) return; const t = this.c.currentTime, sc = [0, 3, 5, 7, 10], f = 440 * 2 ** ((sc[n % 5] + 12 * Math.min(2, n / 5 | 0)) / 12); for (const [k, d] of [[1, 0], [1.5, .06], [2, .12]]) { this.env('sine', f * k, t + d, .7, .16, this.master); this.env('triangle', f * k, t + d, .5, .08, this.rev); } this.hit(t, .35, .25, 'bandpass', 2400); }
  tier(i) { if (!this.c) return; const t = this.c.currentTime; this.hit(t, .28 + i * .08, .2 + i * .14, 'bandpass', 900 + i * 500); this.env('sine', 130 - i * 15, t, .35, .3, this.master, 50); }
  mult(m) { if (!this.c) return; this.env('triangle', 330 * 2 ** (m / 12), this.c.currentTime, .22, .13, this.master); }
  crash() { if (!this.c) return; const t = this.c.currentTime; this.hit(t, .9, 1, 'lowpass', 420); this.env('sine', 120, t, .8, .9, this.master, 28); this.hit(t, .25, .6, 'highpass', 1800); }
  canopy() { if (!this.c) return; const t = this.c.currentTime; this.hit(t, .5, .8, 'lowpass', 900); this.env('sine', 90, t + .05, .4, .6, this.master, 45); }
  medal(n) { if (!this.c) return; const t = this.c.currentTime;[0, 4, 7, 12, 16].slice(0, 2 + n).forEach((k, i) => { this.env('triangle', 392 * 2 ** (k / 12), t + i * .11, .9, .2, this.master); this.env('sine', 784 * 2 ** (k / 12), t + i * .11, 1.1, .08, this.rev); }); }
  click() { if (this.c) this.env('sine', 900, this.c.currentTime, .05, .1, this.master, 500); }
  // four-bar minor progression at 126 bpm; layers unlock with intensity 0..1
  tick(intensity, vol) {
    if (!this.c) return; const c = this.c, t = c.currentTime, S = 60 / 126 / 4; this.level += (intensity - this.level) * .03; const L = this.level; this.mus.gain.setTargetAtTime(this.music ? vol : 0, t, .15); this.mF.frequency.setTargetAtTime(450 + L * L * 6500, t, .1); if (this.next < t - .3) this.next = t + .05;
    while (this.next < t + .12) {
      const n = this.step++, q = n % 16, bar = (n >> 4) % 4, root = [0, -4, 3, -2][bar], T = this.next, hz = k => 55 * 2 ** ((root + k) / 12); this.next += S;
      if (q === 0) for (const k of [24, 31, 36, 39 - (bar & 1 ? 0 : 0) + (root === 0 || root === -2 ? 0 : 1)]) { this.env('sawtooth', hz(k) * 1.003, T, S * 17, .028, this.mF); this.env('sawtooth', hz(k) * .997, T, S * 17, .028, this.mF); }
      if (L > .12 && q % 2 === 0) this.env('sawtooth', hz(q % 8 === 6 ? 12 : 0), T, S * 1.8, .16, this.mF); if (L > .22 && q % 4 === 0) this.env('sine', 150, T, .22, .55, this.mus, 42);
      if (L > .4) { if (q % 8 === 4) { this.hit(T, .16, .22, 'highpass', 1500, this.mus); this.env('triangle', 190, T, .1, .16, this.mus, 120); } if (q % 2) this.hit(T, .035, .09, 'highpass', 7000, this.mus); }
      if (L > .55) { const a = [36, 43, 48, 51, 48, 43, 55, 48][(n * 3) % 8]; this.env('square', hz(a), T, S * 1.6, .035, this.mF); if (q % 3 === 0) this.env('sine', hz(a + 12), T, S * 3, .03, this.rev); }
    }
  }
}
