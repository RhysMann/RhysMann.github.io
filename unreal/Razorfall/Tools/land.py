"""The land: the web game's real elevation, twice as fine, with crags and hummocks the satellite could not see. Needs only numpy, so Blender's Python will do.
writes Data/land.r16 (what the pilot flies over and plants stand on) and Import/terrain/*.glb (what is drawn)"""
import os, sys, json, numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, R + '/Tools'); import glb
D = R + '/Data/'; O = R + '/Import/terrain/'; os.makedirs(O, exist_ok=True); J = json.load(open(D + 'dolomites.json')); n = J['n']; HF = J['half']; A, B = 760 - 300, 4350 + 900
H = J['lo'] + (J['hi'] - J['lo']) * np.fromfile(D + 'dolomites_h.r16', '<u2').reshape(n, n).astype('f4') / 65535; F = J['farLo'] + (J['farHi'] - J['farLo']) * np.fromfile(D + 'dolomites_far.r16', '<u2').reshape(J['farN'], -1).astype('f4') / 65535
L = np.array([[p[0], p[2]] for p in J['line'] if A < p[3] < B], 'f4')
def up2(h):  # smooth doubling (cubic), same corners
    def ax(h):
        p = np.pad(h, ((2, 2), (0, 0)), 'edge'); a, b, c, d, e = p[:-4], p[1:-3], p[2:-2], p[3:-1], p[4:]; o = np.empty((h.shape[0] * 2, h.shape[1]), 'f4'); w = np.array([-7, 105, 35, -5], 'f4') / 128
        o[0::2] = w[3] * a + w[2] * b + w[1] * c + w[0] * d; o[1::2] = w[0] * b + w[1] * c + w[2] * d + w[3] * e; return o
    return ax(ax(h).T).T
def smooth(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
G = np.random.default_rng(5).random((512, 512), 'f4')
def noise(x, z, s):  # value noise, periodic every 512 cells
    x = x / s + 97.3; z = z / s + 41.7; i = np.floor(x).astype(int); j = np.floor(z).astype(int); f = x - i; g = z - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); a = G[j % 512, i % 512]; b = G[j % 512, (i + 1) % 512]; c = G[(j + 1) % 512, i % 512]; d = G[(j + 1) % 512, (i + 1) % 512]; return (a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g) * 2 - 1
ridge = lambda x, z, s: 1 - 2 * np.abs(noise(x, z, s))
def detail(x, z, st, lv):
    c = smooth(.75, 1.5, st); w = noise(x, z, 40) * 9; m = noise(x, z, 9) * .16 + noise(x, z, 23) * .35
    if lv == 0: return m * (1 - c) + c * (ridge(x + w, z, 31) * 3.2 + ridge(x, z + w, 14) * 1.7)
    return (noise(x, z, 3.6) * .10) * (1 - c) + c * (ridge(x, z, 6.5) * .8 + noise(x, z, 3.3) * .35)
slope = lambda h, p: np.hypot(*np.gradient(h, p))
P2 = HF / n; H2 = up2(H); c = (np.arange(2 * n) + .5) * P2 - HF; x, z = np.meshgrid(c.astype('f4'), c.astype('f4')); S2 = slope(H2, P2)
near = np.full((2 * n // 32,) * 2, 1e9, 'f4'); cc = (np.arange(2 * n // 32) + .5) * P2 * 32 - HF
for j in range(near.shape[0]): near[j] = np.sqrt(((cc[:, None] - L[:, 0]) ** 2 + (cc[j] - L[:, 1]) ** 2).min(1))
H2 = H2 + detail(x, z, S2, 0); del x, z
lo, hi = J['lo'] - 50, J['hi'] + 50; np.round(np.clip((H2 - lo) / (hi - lo), 0, 1) * 65535).astype('<u2').tofile(D + 'land.r16')
def tile(name, h, x0, z0, p, skirt, extra=None):  # h has one spare row all round
    N = np.stack([h[1:-1, :-2] - h[1:-1, 2:], np.full(np.subtract(h.shape, 2), 2 * p, 'f4'), h[:-2, 1:-1] - h[2:, 1:-1]], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); k = h[1:-1, 1:-1]; a, b = k.shape; X, Z = np.meshgrid(x0 + np.arange(b) * p, z0 + np.arange(a) * p); V = np.stack([X, k, Z], -1).reshape(-1, 3); N = N.reshape(-1, 3)
    q = np.arange(a * b).reshape(a, b); I = np.stack([q[:-1, :-1], q[1:, :-1], q[:-1, 1:], q[:-1, 1:], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3); ring = np.concatenate([q[0, :], q[1:, -1], q[-1, -2::-1], q[-2:0:-1, 0]]); m = len(V); W = V[ring].copy(); W[:, 1] -= skirt; r2 = np.roll(np.arange(len(ring)), -1); K = np.arange(len(ring))
    I = np.concatenate([I, np.stack([ring, ring[r2], m + K], -1), np.stack([ring[r2], m + r2, m + K], -1)]); V = np.concatenate([V, W]); N = np.concatenate([N, N[ring]]); glb.write(O + name + '.glb', [('land', V, N, V[:, [0, 2]] / 100, None, I)]); return len(I)
T = 256; tot = 0; made = []
def grab(h, j, i, s, e): r = np.clip(np.arange(j - s, j + e + 2 * s, s), 0, h.shape[0] - 1); q = np.clip(np.arange(i - s, i + e + 2 * s, s), 0, h.shape[1] - 1); return h[np.ix_(r, q)]
for j in range(0, 2 * n, T):
    for i in range(0, 2 * n, T):
        d = near[j // 32:(j + T) // 32, i // 32:(i + T) // 32].min(); nm = f'T_{j // T:02d}_{i // T:02d}'
        if d < 260:  # beside the line: metre and a half
            r = np.clip(np.arange(j - 4, j + T + 6), 0, 2 * n - 1); q = np.clip(np.arange(i - 4, i + T + 6), 0, 2 * n - 1); h = up2(H2[np.ix_(r, q)]); X, Z = np.meshgrid((np.arange(h.shape[1]) + .5) * P2 / 2 - HF + (i - 4) * P2, (np.arange(h.shape[0]) + .5) * P2 / 2 - HF + (j - 4) * P2); h = h + detail(X, Z, slope(h, P2 / 2), 1); o = h[7:7 + 2 * T + 4, 7:7 + 2 * T + 4]; tot += tile(nm, o, X[0, 8], Z[8, 0], P2 / 2, 3)
        else: s = 1 if d < 700 else 2 if d < 2200 else 4 if d < 5000 else 8; tot += tile(nm, grab(H2, j, i, s, T), (i + .5) * P2 - HF, (j + .5) * P2 - HF, P2 * s, 4 * s)
        made.append(nm)
fp = 2 * J['farHalf'] / J['farN']; f = F.copy(); q = (np.arange(J['farN']) + .5) * fp - J['farHalf']; inn = np.abs(q) < HF - fp * 1.5; f[np.ix_(inn, inn)] -= 400; T2 = 256
for j in range(0, J['farN'], T2):
    for i in range(0, J['farN'], T2): tot += tile(f'F_{j // T2}_{i // T2}', grab(f, j, i, 1, T2), q[i], q[j], fp, 60)
print('land', len(made) + 16, 'tiles', tot // 1000, 'k triangles', sum(os.path.getsize(O + g) for g in os.listdir(O)) // 10 ** 6, 'MB')
