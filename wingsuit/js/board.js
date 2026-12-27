// Fastest runs, one table per place. Always kept on this device; shared with everyone once SERVER has an address.
const SERVER = 'https://nordwand-leaderboard-00898115.base44.app/api/public-routes/times'; // GET ?course=id -> [{ n, t }], POST { course, n, t, id } -> { place }
const KEY = 'nordwand1board', MAX = 10, read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const online = !!SERVER && !/[?&]test/.test(location.search); // trial flights never reach the shared table
// a random number for this device, so each player holds one line per place. It says nothing about who they are and is never shown
let me = ''; const pid = () => { const K = KEY + 'id'; try { me ||= localStorage.getItem(K) || ''; } catch { /* private mode */ } if (!me) { me = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => v.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(K, me); } catch { /* private mode */ } } return me; };
const ask = async (u, o) => { const c = new AbortController(), k = setTimeout(() => c.abort(), 7000); try { const r = await fetch(u, { ...o, signal: c.signal }); if (!r.ok) throw 0; return await r.json(); } finally { clearTimeout(k); } };
// sends a landing in and says where it stands in the world; 0 when there is no line or no place
export async function send(course, n, t) { if (!online) return 0; try { return (await ask(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ course, n: n ? clean(n) : '', t: Math.round(t * 10) / 10, id: pid() }) })).place || 0; } catch { return 0; } }
// a new name goes on the times already set
export async function rename(n) { const b = read(); for (const k in b) if (b[k][0]) await send(k, n, b[k][0].t); }
export const clean = s => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) || 'You';
export const mine = id => (read()[id] || []).slice().sort((a, b) => a.t - b.t);
export function record(id, n, t) { const b = read(), L = b[id] = [...(b[id] || []), { n: clean(n), t: Math.round(t * 10) / 10, d: Date.now() }].sort((p, q) => p.t - q.t).slice(0, MAX); try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* storage full */ } const at = L.findIndex(r => r.t === Math.round(t * 10) / 10) + 1; return at; }
export async function table(id) { if (!online) return { rows: mine(id), shared: false }; try { const L = await ask(SERVER + '?course=' + encodeURIComponent(id)); return { rows: L.slice(0, MAX).map(q => ({ n: clean(q.n), t: +q.t })), shared: true }; } catch { return { rows: mine(id), shared: false }; } }
export const clock = t => { const m = Math.floor(t / 60); return m ? `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}` : t.toFixed(1) + ' s'; };
