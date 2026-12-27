"""Finds a flight line down one place by itself: python3 route.py <id> <folder> <seconds> [seed] -> worlds/<id>/course.json
Starts on the highest sheer edge, glides from low spot to low spot with held corners between, never bends tighter than the pilot can turn, never comes back on itself."""
import sys, os, json, time, numpy as np; from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from places import P as PL
HERE = os.path.dirname(os.path.abspath(__file__)); k, src = sys.argv[1], sys.argv[2] + '/' + sys.argv[1] + '/'; p_ = PL[k]; order = list(PL).index(k); h = np.load(src + 'h.npy'); n = 2048; PX = 14000 / n
if 'start' in p_: # latitude and longitude to metres from the middle
    from rasterio.warp import transform; crs = f"EPSG:{(32600 if p_['at'][0] > 0 else 32700) + int((p_['at'][1] + 180) // 6) + 1}"; (x0, x1), (y0, y1) = transform('EPSG:4326', crs, [p_['at'][1], p_['start'][1]], [p_['at'][0], p_['start'][0]]); p_['start'] = (x1 - round(x0 / 100) * 100, round(y0 / 100) * 100 - y1)
def xz(q): from rasterio.warp import transform; crs = f"EPSG:{(32600 if p_['at'][0] > 0 else 32700) + int((p_['at'][1] + 180) // 6) + 1}"; (x0, x1), (y0, y1) = transform('EPSG:4326', crs, [p_['at'][1], q[1]], [p_['at'][0], q[0]]); return x1 - round(x0 / 100) * 100, round(y0 / 100) * 100 - y1
VIA = [xz(q) for q in p_.get('via', [])] + p_.get('viam', [])
TG = p_.get('km', 9 + order * .65); DS = 48.; MAXT = DS / 480; RC = 300.
def H(x, z):
    u = np.clip((x + 7000) / PX - .5, 0, n - 2.001); v = np.clip((z + 7000) / PX - .5, 0, n - 2.001); i = u.astype(int); j = v.astype(int); a = u - i; b = v - j
    return (h[j, i] * (1 - a) + h[j, i + 1] * a) * (1 - b) + (h[j + 1, i] * (1 - a) + h[j + 1, i + 1] * a) * b
def starts(): # sheer edges, high above everything near
    from scipy.ndimage import minimum_filter, uniform_filter, zoom
    q = h[::8, ::8]; d3 = q - minimum_filter(q, 13); d15 = q - minimum_filter(q, 55); s = d3 * 1. + d15 * .8 + (q - q.min()) * .5; N = len(q); y, x = np.mgrid[0:N, 0:N]; X = (x * 8 + .5) * PX - 7000; Z = (y * 8 + .5) * PX - 7000
    if 'start' in p_: s = np.where(np.hypot(X - p_['start'][0], Z - p_['start'][1]) < 650, s, -1e8)
    s[(abs(X) > 5200) | (abs(Z) > 5200)] = -1e9; out = []
    for _ in range(1 if 'start' in p_ else 6): i = s.argmax(); a, b = X.flat[i], Z.flat[i]; out.append((float(a), float(q.flat[i]), float(b))); s[np.hypot(X - a, Z - b) < 900] = -1e9
    return out
def solve(o, L):
    y0 = o[1]; A = np.linspace(-MAXT, MAXT, 5); G = np.array([-.22, -.10, -.03, 0, .03, .10, .22]); aa, gg = [q.ravel() for q in np.meshgrid(A, G)]
    m = 48; st = np.zeros((m, 6)); st[:, 0] = o[0]; st[:, 1] = y0 - 10; st[:, 2] = o[2]; st[:, 3] = np.linspace(-np.pi, np.pi, m, endpoint=False); st[:, 4] = -.7
    S = dict(st=st, cost=np.zeros(m), way=st[:, None, :3].astype('f4').copy(), cor=np.zeros((m, 1), 'i1')); K = 500
    def grow(aset, gset, w, target, force):
        st, cost, way, cor = S['st'], S['cost'], S['way'], S['cor']; m = len(st); na = len(aset); par = np.repeat(np.arange(m), na); q = st[par].copy(); a = np.tile(aset, m); g = np.tile(gset, m)
        if force: a = q[:, 5] * (DS / RC)
        q[:, 3] += a; q[:, 4] += g; ok = (q[:, 4] <= .02) & (q[:, 4] >= -.75); q, a, g, par = q[ok], a[ok], g[ok], par[ok]
        q[:, 0] += np.sin(q[:, 3]) * DS; q[:, 2] -= np.cos(q[:, 3]) * DS; q[:, 1] += q[:, 4] * DS; ok = (abs(q[:, 0]) < 6200) & (abs(q[:, 2]) < 6200) & (q[:, 1] > 26); q, a, g, par = q[ok], a[ok], g[ok], par[ok]
        if not len(q): S['st'] = q; return np.array([])
        t = q[:, 1] - H(q[:, 0], q[:, 2]); c = np.clip((t - 40) / 25, 0, 6) ** 2 + np.clip((-60 - t) / 32, 0, 6) ** 2 + (0 if force else (a / MAXT) ** 2 * .10) + (g / .1) ** 2 * .05
        if way.shape[1] < 9: c = c * .1
        c = c + np.clip((-.16 - q[:, 4]) / .2, 0, 3) * 1.2; cc = cost[par] + c; D = np.hypot(q[:, 0] - target[0], q[:, 2] - target[1]); f = cc + D / DS * 3
        key = ((np.floor(q[:, 0] / 50).astype('i8') + 200) * 400 + np.floor(q[:, 2] / 50).astype('i8') + 200) * 4000 + np.floor(q[:, 3] % 6.2832 / .25).astype('i8') * 60 + np.clip(np.floor((t + 200) / 16), 0, 40).astype('i8')
        od = np.argsort(f)[:24000]; _, u = np.unique(key[od], return_index=True); od = od[np.sort(u)][:K + 500]
        if way.shape[1] > 16: W = way[par[od]][:, :-12:2][:, :, [0, 2]]; d = np.sqrt(((W - q[od][:, None, [0, 2]]) ** 2).sum(-1)).min(1); od = od[d > 185]
        od = od[:K]; S['st'], S['cost'] = q[od], cc[od]; S['way'] = np.concatenate([way[par[od]], q[od][:, None, :3].astype('f4')], 1); S['cor'] = np.concatenate([cor[par[od]], np.full((len(od), 1), 1 if force else 0, 'i1')], 1); return D[od]
    for w, l in enumerate(L):
        if l[0] == 'T':
            nx = next(q for q in L[w + 1:] if q[0] == 'go'); s = np.concatenate([S['st'], S['st']]); m = len(s) // 2; s[:m, 5] = 1; s[m:, 5] = -1; S.update(st=s, cost=np.tile(S['cost'], 2), way=np.tile(S['way'], (2, 1, 1)), cor=np.tile(S['cor'], (2, 1)))
            for _ in range(int(round(np.radians(l[1]) * RC / DS))):
                grow(np.zeros(7), G, w, nx[1:], True)
                if not len(S['st']): return None
            continue
        last = w == len(L) - 1; rad = 160 if last else 380; first = None
        for step in range(130):
            D = grow(aa, gg, w, l[1:], False)
            if not len(S['st']): return None
            hit = D < rad
            if hit.any() and first is None: first = step
            if hit.sum() > (0 if last else 150) or (first is not None and step > first + 7 and hit.any()):
                for c in ('st', 'cost', 'way', 'cor'): S[c] = S[c][hit]
                break
        else: return None
    j = int(S['cost'].argmin()); return S['way'][j].astype(float), S['cor'][j]
def chain(o, g, nw):
    if VIA:
        L = []
        for i, (x, z) in enumerate(VIA):
            L.append(('go', x + g.normal() * 180, z + g.normal() * 180))
            if 0 < i < len(VIA) - 1 and g.random() < .55: L.append(('T', float(g.uniform(105, 165))))
        return L
    cur = np.array([o[0], o[2]]); y = o[1] - 60; pts = [cur]; L = []; lo = float(np.percentile(h[300:-300, 300:-300], 2)); per = max(30, (y - lo) / (nw + .5))
    for i in range(nw):
        best = None
        for _ in range(90):
            r = g.uniform(1000, 2500); t = g.uniform(0, 6.283); q = cur + r * np.array([np.sin(t), -np.cos(t)])
            if abs(q).max() > 5500: continue
            e = H(q[:1], q[1:])[0]
            if not (y - per * 2.6 < e < y - min(20, per * .3)): continue
            u = np.linspace(0, 1, 24); m = (H(cur[0] + (q[0] - cur[0]) * u, cur[1] + (q[1] - cur[1]) * u) - (y + (e - y) * u)).max()
            if m > 100 or min(np.hypot(*(q - b)) for b in pts) < 900: continue
            sc = abs(y - e - per) / 200 + max(0, m) / 60 + g.random() * 1.6
            if best is None or sc < best[0]: best = (sc, q, e)
        if best is None: return None
        L.append(('go', float(best[1][0]), float(best[1][1]))); cur = best[1]; y = best[2] + 20; pts.append(cur)
        if 1 <= i < nw - 1: L.append(('T', float(g.uniform(110, 185))))
    return L
def search(a):
    seed, T, O = a; g = np.random.default_rng(seed); t0 = time.time(); best = None; tries = 0; nw = max(4, round(TG / 2.9))
    while time.time() - t0 < T:
        L = None; o = O[g.integers(len(O))]
        if best is not None and g.random() < .5: o = best[1]; L = [('T', float(np.clip(l[1] + g.normal() * 15, 100, 190))) if l[0] == 'T' else ('go', l[1] + g.normal() * 220, l[2] + g.normal() * 220) for l in best[2]]
        while L is None and time.time() - t0 < T: L = chain(o, g, nw + g.integers(-1, 2))
        if L is None: break
        r = solve(o, L); tries += 1
        if r is None: continue
        q, c = r; ln = len(q) * DS / 1000; ag = q[:, 1] - H(q[:, 0], q[:, 2]); nc = (np.diff(c) == 1).sum(); sc = float(np.mean(np.clip((ag[8:] - 45) / 40, 0, 3) ** 2 + np.clip((-70 - ag[8:]) / 50, 0, 4) ** 2)) * 30 + abs(TG - ln) * 3 - nc * 1.5 - (o[1] - q[-1, 1]) / 300
        if best is None or sc < best[0]: best = (sc, o, L, q, c)
    return tries, best
def blur(a, r):
    m = len(a); o = a.copy()
    for i in range(1, m - 1): R = min(r, i, m - 1 - i); w = 1 + np.cos(np.arange(-R, R + 1) / (R + 1) * np.pi); v = a[i - R:i + R + 1]; o[i] = (v * (w[:, None] if a.ndim > 1 else w)).sum(0) / w.sum()
    return o
def resample(p, ds): d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; s = np.arange(0, d[-1], ds); return np.stack([np.interp(s, d, p[:, i]) for i in range(3)], 1)
if __name__ == '__main__':
    O = starts(); T = float(sys.argv[3]); sd = int(sys.argv[4]) if len(sys.argv) > 4 else 1; N = int(os.environ.get('N', 4))
    with Pool(N) as p: R = p.map(search, [(sd * 100 + i, T, O) for i in range(N)])
    B = [b for _, b in R if b]
    if not B: print(k, 'no route', [t for t, _ in R], O[:2]); sys.exit(1)
    sc, o, L, p, c = min(B, key=lambda b: b[0]); top = p[0, 1] + 10; fr = []; i = 0
    while i < len(c):
        if c[i]:
            j = i
            while j < len(c) and c[j]: j += 1
            fr.append(((i - 1) / (len(c) - 1), (j - 1) / (len(c) - 1))); i = j
        i += 1
    p = resample(p, 24.); p[:, [0, 2]] = blur(p[:, [0, 2]], 8); p = resample(p, 24.); y = blur(p[:, 1], 7); s = np.arange(len(p)) * 24.; y = np.where(s < 96, np.minimum(y, top - 1.15 * s), y); y[0] = top
    for i in range(5, len(y)): y[i] = max(y[i], y[i - 1] - .95 * 24)
    for i in range(1, len(y)): y[i] = min(y[i], y[i - 1] + .02 * 24)
    y[2:] = blur(y, 4)[2:]; p[:, 1] = y; m = len(p); C = [[round(a * (m - 1)), round(b * (m - 1))] for a, b in fr]; ag = p[:, 1] - H(p[:, 0], p[:, 2])
    json.dump(dict(path=[round(float(v), 1) for q in p for v in q], corners=C, score=round(sc, 1)), open(HERE + f'/../../worlds/{k}/course.json', 'w'), separators=(',', ':'))
    print(k, 'score %.1f' % sc, 'tries', [t for t, _ in R], f'{m * 24 / 1000:.1f} km (want {TG:.1f})', 'start', p[0].round(), 'end', p[-1].round(), 'above ground', np.percentile(ag, [5, 50, 95]).round(), 'corners', len(C))
