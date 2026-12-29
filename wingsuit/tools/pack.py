# Makes the downloads small. Run from wingsuit/ after baking:  python3 tools/pack.py
# 1. height.png and height_far.png -> .bin: the two byte planes one after the other, gzipped (same numbers, about 30% smaller)
# 2. the raw geometry files are gzipped in place
# 3. hd/*_s.bin: the scanned cliffs without the finest level, for the medium and low settings
# 4. m/: lighter copies of the pictures for phones, same size in pixels. js/small.js lists them
import glob, gzip, os, sys, io, json
import numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
gz = lambda b: gzip.compress(b, 9, mtime=0)
def heights(f):
    a = np.asarray(Image.open(f).convert('RGB')); open(f[:-4] + '.bin', 'wb').write(gz(a[..., 0].tobytes() + a[..., 1].tobytes()))
    b = np.frombuffer(gzip.decompress(open(f[:-4] + '.bin', 'rb').read()), np.uint8); n = a.shape[0]; assert (b[:n * n].reshape(n, n) == a[..., 0]).all() and (b[n * n:].reshape(n, n) == a[..., 1]).all() and a[..., 2].max() == 0; os.remove(f)
def geometry(f):
    b = open(f, 'rb').read()
    if b[:2] != b'\x1f\x8b': open(f, 'wb').write(gz(b))
def coarse():  # the cliffs without their finest level, which only the high setting draws: what is cut off is hd.json's lods[0]
    M = json.load(open('hd/hd.json'))['models']
    for n, m in zip(('a', 'b', 'i0', 'i1'), M):
        b = gzip.decompress(open(f'hd/{n}.bin', 'rb').read()); cut = m['lods'][1][0]; assert m['lods'][0][0] == 0 and cut == m['lods'][0][1] * 22 + m['lods'][0][2] * 4; open(f'hd/{n}_s.bin', 'wb').write(gz(b[cut:])); print(n, os.path.getsize(f'hd/{n}.bin') // 1000, '->', os.path.getsize(f'hd/{n}_s.bin') // 1000)
def light(f):
    im = Image.open(f); normal = '_n' in os.path.basename(f) or '_fn' in f; q = 62 if normal else 66; b = io.BytesIO(); im.save(b, 'webp', quality=q, method=6, exact=True, alpha_quality=80)
    if len(b.getvalue()) > .85 * os.path.getsize(f): return None
    o = 'm/' + f.rsplit('.', 1)[0] + '.webp'; os.makedirs(os.path.dirname(o), exist_ok=True); open(o, 'wb').write(b.getvalue()); return f
PICS = ['assets/' + n for n in 'sat.jpg sat_far.jpg snow.jpg spruce.webp road.webp grain.webp bark.webp cloth.webp ledge_d.webp ledge_n.webp rocks_d.webp rocks_n.webp stone_d.webp stone_n.webp plants.webp plants_n.webp k0_d.webp k0_n.webp k1_d.webp k1_n.webp sky0.webp sky1.webp sky2.webp sky3.webp'.split()] + [f'{d}/m{i}_{k}.webp' for d in ('assets', 'hd') for i in range(6) for k in 'dn'] + ['hd/pine_f.webp', 'hd/pine_fn.webp', 'hd/pine_d.webp', 'hd/pine_n.webp', 'hd/pine_b.webp', 'hd/debris_d.webp', 'hd/debris_n.webp', 'hd/bush_d.webp', 'hd/bush_n.webp'] + sorted(glob.glob('hd/*[dnt]2.webp')) + sorted(glob.glob('worlds/*/sat*.jpg'))
if __name__ == '__main__':
    with ProcessPoolExecutor() as P:
        list(P.map(heights, glob.glob('assets/height*.png') + glob.glob('worlds/*/height*.png')))
        list(P.map(geometry, [f'assets/{n}.bin' for n in ('flyer', 'flyer_s', 'pilot', 'ledge', 'rocks')] + ['hd/pines.bin', 'hd/debris.bin']))
        coarse()
        done = [f for f in P.map(light, [f for f in PICS if os.path.exists(f)]) if f]
    open('js/small.js', 'w').write('// pictures with a lighter copy under m/ for phones (made by tools/pack.py)\nexport const LIGHT = new Set(' + json.dumps(done) + ');\n')
    print(len(done), 'pictures', sum(os.path.getsize(f) for f in done) // 1000, 'k ->', sum(os.path.getsize('m/' + f.rsplit('.', 1)[0] + '.webp') for f in done) // 1000, 'k')
