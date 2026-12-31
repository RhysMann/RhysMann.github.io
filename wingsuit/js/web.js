import { LIGHT } from './small.js?v=65';
// Everything that differs between browsers and devices lives here.
const UA = navigator.userAgent, num = re => { const m = UA.match(re); return m ? +m[1] : 0; };
export const chromium = /Chrom(e|ium)\//.test(UA) && !/Edge\//.test(UA);
const ios = num(/(?:iPhone )?OS (\d+)[_\d]* like Mac OS X/), safari = chromium || /Android/.test(UA) ? 0 : num(/Version\/(\d+)[.\d]*.*Safari/), firefox = num(/Firefox\/(\d+)/);
// a phone or tablet, whatever it says about its pointer: a Galaxy with a pen reports a mouse, an iPad calls itself a Mac
export const mobile = /[?&]phone/.test(location.search) || /Android|iPhone|iPad|iPod|Mobile|Silk/.test(UA) || /Macintosh/.test(UA) && navigator.maxTouchPoints > 1 || matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
// older Safari and Firefox ignore or refuse the options that keep a bitmap's numbers untouched; a plain image keeps them
const plain = typeof createImageBitmap === 'undefined' || (ios && ios < 17) || (safari && safari < 17) || (firefox && firefox < 98) || /[?&]plain/.test(location.search);
const image = u => new Promise((y, n) => { const i = new Image(); i.onload = () => y(i); i.onerror = () => n(new Error('Could not load ' + u)); i.src = u; });
// downloads asked for ahead of time, all at once, so nothing waits in line behind something else. Each is handed over once, then forgotten
const held = new Map(); export function warm(L) { for (let u of L) { u = light(u); if (held.has(u)) continue; const p = fetch(u).then(r => r.ok ? r.blob() : Promise.reject(new Error('Could not load ' + u))); p.catch(() => {}); held.set(u, p); } }
async function pull(u) { const p = held.get(u); if (p) { held.delete(u); try { return new Response(await p); } catch { /* ask again */ } } const r = await fetch(u); if (!r.ok) throw new Error('Could not load ' + u.split('?')[0]); return r; }
export async function picture(u) {
  u = light(u);
  if (plain) return image(u);
  const b = await (await pull(u)).blob();
  try { return await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { return image(u); }
}
// phones short of memory keep their pictures at half size, a quarter of the room. Not for pictures with see-through parts: a canvas spoils those
export let lean = false; export const setLean = v => { lean = v; };
export function slim(p) {
  if (!lean || p.data || p.width < 1024) return p; const c = document.createElement('canvas'); c.width = p.width >> 1; c.height = p.height >> 1; c.getContext('2d', { alpha: false }).drawImage(p, 0, 0, c.width, c.height); free(p); c.close = () => { c.width = c.height = 0; }; return c;
}
export function free(p) { if (p && p.close) p.close(); }
// one strip of an opaque picture. Firefox will not upload a bitmap cut from a bitmap, so everyone but Chromium goes through a canvas
export async function strip(p, y, w, h) {
  if (chromium && !plain) return createImageBitmap(p, 0, y, w, h, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { alpha: false }).drawImage(p, 0, y, w, h, 0, 0, w, h); c.close = () => { c.width = c.height = 0; }; return c;
}
// gzip, for browsers without DecompressionStream
function ungzip(s) { let p = 10; const f = s[3], e = s.length; if (f & 4) p += 2 + (s[p] | s[p + 1] << 8); if (f & 8) while (s[p++]); if (f & 16) while (s[p++]); if (f & 2) p += 2; return inflate(s, p, (s[e - 4] | s[e - 3] << 8 | s[e - 2] << 16 | s[e - 1] << 24) >>> 0); }
function inflate(s, p, size) {
  let bb = 0, bn = 0, o = 0; const out = new Uint8Array(size);
  const bits = n => { while (bn < n) { bb |= s[p++] << bn; bn += 8; } const v = bb & (1 << n) - 1; bb >>>= n; bn -= n; return v; };
  const tree = L => { const c = new Uint16Array(16), at = new Uint16Array(16), y = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) at[i] = at[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) y[at[L[i]]++] = i; return { c, y }; };
  const sym = t => { let k = 0, first = 0, i = 0; for (let l = 1; l < 16; l++) { if (!bn) { bb = s[p++]; bn = 8; } k |= bb & 1; bb >>>= 1; bn--; const c = t.c[l]; if (k - c < first) return t.y[i + k - first]; i += c; first = first + c << 1; k <<= 1; } throw new Error('Damaged file'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2); let L, D;
    if (!type) { bb = bn = 0; const n = s[p] | s[p + 1] << 8; p += 4; out.set(s.subarray(p, p + n), o); p += n; o += n; continue; }
    if (type === 1) { const l = new Uint8Array(288).fill(8); l.fill(9, 144, 256); l.fill(7, 256, 280); L = tree(l); D = tree(new Uint8Array(30).fill(5)); }
    else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, c = new Uint8Array(19), l = new Uint8Array(nl + nd); for (let i = 0; i < nc; i++) c[ORD[i]] = bits(3); const t = tree(c); for (let i = 0; i < nl + nd;) { const k = sym(t); if (k < 16) l[i++] = k; else { const v = k === 16 ? l[i - 1] : 0; let n = k === 16 ? 3 + bits(2) : k === 17 ? 3 + bits(3) : 11 + bits(7); while (n--) l[i++] = v; } } L = tree(l.subarray(0, nl)); D = tree(l.subarray(nl)); }
    for (let k; (k = sym(L)) !== 256;) { if (k < 256) { out[o++] = k; continue; } k -= 257; let n = LB[k] + bits(LX[k]); const d = sym(D), q = DB[d] + bits(d < 2 ? 0 : (d >> 1) - 1); while (n--) { out[o] = out[o - q]; o++; } }
  }
  return out.buffer;
}
const native = () => typeof DecompressionStream !== 'undefined' && !/[?&]plain/.test(location.search);
export async function gunzip(r) {
  if (native() && r.body) return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const b = await r.arrayBuffer(), u = new Uint8Array(b); return u[0] === 31 && u[1] === 139 ? ungzip(u) : b;
}
export async function bytes(u) { return gunzip(await pull(u)); }
// two bytes per height, low ones first, then high ones. Not a picture: private windows and Brave add noise to anything read back from a canvas, and heights cannot take that
export async function planes(u) { const b = new Uint8Array(await bytes(u)), n = b.length >> 1, lo = b.subarray(0, n), hi = b.subarray(n); return { lo, hi }; }
// phones get lighter copies of the big pictures: the same size on screen, about half the download
export const light = u => { if (!mobile) return u; const [p, v] = u.replace('assets/../', '').split('?'); return LIGHT.has(p) ? 'm/' + p.replace(/\.\w+$/, '.webp') + (v ? '?' + v : '') : u; };
// Did the last visit die while the game was on screen? Phones close pages that ask for too much memory, so ask for less next time.
const LIVE = 'nordwand1live', get = () => { try { return localStorage.getItem(LIVE); } catch { return null; } }, put = v => { try { v ? localStorage.setItem(LIVE, v) : localStorage.removeItem(LIVE); } catch { /* private mode */ } };
export const died = mobile && !!get();
export function watch() { if (!mobile) return; const on = () => put(document.hidden ? '' : '1'); on(); document.addEventListener('visibilitychange', on); addEventListener('pagehide', () => put('')); addEventListener('pageshow', on); }
export const fetched = { n: 0, on: null, tick(v) { fetched.n++; fetched.on?.(fetched.n); return v; } }; // how many of the big files are in, for the loading bar
