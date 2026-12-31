// Everywhere but the Jungfrau: the same hours of the day and film look, without the canyons that were measured there.
import { HD, TIMES } from './hd.js?v=65';
export class Open extends HD {
  async load(time) { this.now = TIMES[time] ? time : 'sunset'; this.all = true; this.stage = 'all'; this.on = true; this.inside = 0; this.s0 = this.s1 = this.end = 1e9; this.uK = { value: 1 }; return this; }
  async time(k) { if (!TIMES[k]) k = 'noon'; this.now = k; this.relit?.(); }
  get pick() { return 'all'; }
  stages() { return ['all']; } async go() { /* one run, from the top */ } set() { /* nothing to swap */ } rewind() { /* no canyons in memory */ } ahead() { /* none */ } relay() { return null; } ready() { return null; }
  lightUp(u) { u.uLK.value = 0; }
  update() { const t = TIMES[this.now], m = this.R.finalMat.uniforms, sun = this.R.U.uSunCol.value.y / t.sun[1]; m.uNightG.value = t.night || 0; m.uPunch.value = t.punch || 0; this.uK.value = sun; m.uFilm.value.set(1, t.e / sun * (t.open || .5) * (this.now === 'late' ? 1 - .60 * Math.min(1, Math.max(0, (this.R.cam.position.y - this.R.terrU.uSnowLine.value + 150) / 400)) : 1)); /* bright snow: stop the lens down */ this.R.U.uDim.value = 1; }
}
