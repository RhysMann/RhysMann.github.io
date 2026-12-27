// Fastest runs, one table per place. Always kept on this device; shared with everyone once SERVER has an address.
const SERVER = ''; // GET ?course=id -> [{ n, t }], POST { course, n, t }
const KEY = 'nordwand1board', MAX = 10, read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const online = !!SERVER;
export const clean = s => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) || 'You';
export const mine = id => (read()[id] || []).slice().sort((a, b) => a.t - b.t);
export function record(id, n, t) { const b = read(), L = b[id] = [...(b[id] || []), { n: clean(n), t: Math.round(t * 10) / 10, d: Date.now() }].sort((p, q) => p.t - q.t).slice(0, MAX); try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* storage full */ } const at = L.findIndex(r => r.t === Math.round(t * 10) / 10) + 1; if (online) fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ course: id, n: clean(n), t }) }).catch(() => {}); return at; }
export async function table(id) { if (!online) return { rows: mine(id), shared: false }; try { const r = await fetch(SERVER + '?course=' + encodeURIComponent(id)); if (!r.ok) throw 0; const L = await r.json(); return { rows: L.slice(0, MAX).map(q => ({ n: clean(q.n), t: +q.t })), shared: true }; } catch { return { rows: mine(id), shared: false }; } }
export const clock = t => { const m = Math.floor(t / 60); return m ? `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}` : t.toFixed(1) + ' s'; };
