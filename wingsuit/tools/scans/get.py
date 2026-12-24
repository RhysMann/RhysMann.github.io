import json,sys,urllib.request,os
from concurrent.futures import ThreadPoolExecutor
def J(u): return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch/1.0'}),timeout=40))
def G(u,p):
    os.makedirs(os.path.dirname(p) or '.',exist_ok=True)
    if not os.path.exists(p): open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch/1.0'}),timeout=55).read())
if sys.argv[1]=='model':
    for a in sys.argv[2:]:
        f=J('https://api.polyhaven.com/files/'+a)['gltf']; r='1k' if '1k' in f else sorted(f)[0]; g=f[r]['gltf']; L=[(g['url'],f'{a}/{a}.gltf')]+[(v['url'],f'{a}/{k}') for k,v in g['include'].items()]
        with ThreadPoolExecutor(6) as p: list(p.map(lambda x:G(*x),L))
        print(a,[(k,v['size']) for k,v in g['include'].items()])
else:
    def t(a):
        res,a=a.split(':') ; f=J('https://api.polyhaven.com/files/'+a)
        for m,n in(('Diffuse','d'),('nor_gl','n'),('Displacement','h')):
            if m=='Displacement' and sys.argv[1]=='diff' or m=='nor_gl' and sys.argv[1]=='diff': continue
            if m in f: G(f[m][res]['jpg']['url'],f'{a}_{n}.jpg')
    with ThreadPoolExecutor(8) as p: list(p.map(t,sys.argv[2:]))
