# Dry canyon floor: colour and surface of Poly Haven rocks_ground_06 (blocks) and rocks_ground_02 (gravel), height in the normal's blue. python3 hd_ground.py <hd folder>
import json,urllib.request,io,sys,numpy as np
from PIL import Image
H={'User-Agent':'Mozilla/5.0'}; o=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=H)).read()
for k,n in(('rocks_ground_06','g0'),('rocks_ground_02','g1')):
    f=json.loads(o('https://api.polyhaven.com/files/'+k)); g=lambda m:Image.open(io.BytesIO(o(f[m]['2k']['jpg']['url'])))
    d=np.asarray(g('Diffuse').convert('RGB'))/255.; ao=np.asarray(g('AO').convert('L').resize((2048,2048)))/255. if 'AO' in f else 1; h=np.asarray(g('Displacement').convert('L').resize((2048,2048)),'f4'); lo,hi=np.percentile(h,[.5,99.5]); h=np.clip((h-lo)/(hi-lo),0,1); nm=np.asarray(g('nor_gl').convert('RGB'))
    print(n,(d**2.2).mean((0,1)).round(3)); D=Image.fromarray((d*(.45+.55*np.asarray(ao))[...,None]*255).astype('u1')); N=Image.fromarray(np.dstack([nm[...,0],nm[...,1],(h*255).astype('u1')]))
    for z,s in((1024,''),(512,'2')): D.resize((z,z),3).save(f'{sys.argv[1]}/{n}_d{s}.webp',quality=84,method=6); N.resize((z,z),3).save(f'{sys.argv[1]}/{n}_n{s}.webp',quality=86,method=6)
