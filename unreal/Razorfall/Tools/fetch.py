"""Downloads the scans (Poly Haven, CC0) into Import/. Checks every file's checksum; run again to carry on where it stopped."""
import os, json, hashlib, urllib.request as u
from concurrent.futures import ThreadPoolExecutor as TP
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/Import/'
MODELS = dict(grass=['grass_medium_01', 'grass_bermuda_01'], shrub=['shrub_02', 'shrub_03', 'shrub_04', 'searsia_lucida'], stone=['rock_moss_set_01', 'stone_01', 'rock_07', 'rock_09', 'namaqualand_stones_01'], boulder=['boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_04'], tree=['fir_sapling_medium', 'fir_tree_01'])
GROUND = ['sparse_grass', 'aerial_grass_rock', 'rocky_terrain_02', 'rock_face_03', 'cliff_side', 'snow_02']
def get(url): return u.urlopen(u.Request(url, headers={'User-Agent': 'asset-fetch'}), timeout=60).read()
def save(job):
    url, md5, path = job
    if os.path.exists(path) and hashlib.md5(open(path, 'rb').read()).hexdigest() == md5: return 0
    b = get(url); assert hashlib.md5(b).hexdigest() == md5, url; os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(b); return len(b)
jobs = []
for kind, names in MODELS.items():
    for n in names:
        al = json.loads(get('https://api.polyhaven.com/files/' + n)); g = al['gltf']['2k']['gltf']; jobs += [(q['url'], q['md5'], f'{R}scans/{kind}/{n}/alpha/{n}_alpha.jpg') for k, v in al.items() if k in ('Alpha', 'twigs_alpha', 'twig_alpha') for q in [v['2k']['jpg']]]; d = f'{R}scans/{kind}/{n}/'; jobs.append((g['url'], g['md5'], d + n + '.gltf')); jobs += [(f['url'], f['md5'], d + p) for p, f in g['include'].items()]
for n in GROUND:
    f = json.loads(get('https://api.polyhaven.com/files/' + n))
    for k, s in (('Diffuse', 'd'), ('nor_dx', 'n'), ('Rough', 'r'), ('Displacement', 'h')): q = f[k]['4k' if s in 'dn' else '2k']['jpg' if s != 'h' or 'jpg' in f[k]['2k'] else 'png']; jobs.append((q['url'], q['md5'], f'{R}ground/{n}_{s}.' + q['url'].rsplit('.', 1)[1]))
with TP(6) as P: t = sum(P.map(save, jobs))
print(len(jobs), 'files,', t // 10 ** 6, 'MB new')
