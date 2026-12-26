# Ice stretch floor: surface of Poly Haven snow_02 (drifts) and snow_03 (lumps), all snow, height in the normal's blue; and the ice pictures. python3 hd_snow.py <hd folder> <folder with i0_d.png ...>
import json,urllib.request,io,sys,numpy as np
from PIL import Image
H={'User-Agent':'Mozilla/5.0'}; o=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=H)).read()
for k,n in(('snow_03','s0'),('snow_02','s1')):
    f=json.loads(o('https://api.polyhaven.com/files/'+k)); g=lambda m:Image.open(io.BytesIO(o(f[m]['2k']['jpg']['url'])))
    ao=np.asarray(g('AO').convert('L').resize((2048,2048)))/255.; h=np.asarray(g('Displacement').convert('L').resize((2048,2048)),'f4'); lo,hi=np.percentile(h,[.5,99.5]); h=np.clip((h-lo)/(hi-lo),0,1); nm=np.asarray(g('nor_gl').convert('RGB')); d=np.asarray(g('Diffuse').convert('L'))/255.
    if n=='s1': d=np.clip(d/np.median(d),.55,1.08)
    else: d=.80+.20*h
    c=np.stack([d*.905,d*.93,d*.965],-1)*(.35+.65*ao)[...,None]**.7; print(n,(c**2.2).mean((0,1)).round(3)); D=Image.fromarray((c.clip(0,1)*255).astype('u1')); N=Image.fromarray(np.dstack([nm[...,0],nm[...,1],(h*255).astype('u1')]))
    for z,s in((1024,''),(512,'2')): D.resize((z,z),3).save(f'{sys.argv[1]}/{n}_d{s}.webp',quality=84,method=6); N.resize((z,z),3).save(f'{sys.argv[1]}/{n}_n{s}.webp',quality=86,method=6)
for k in '01':
    for t,q in(('d',84),('n',86)):
        a=Image.open(f'{sys.argv[2]}/i{k}_{t}.png').convert('RGB')
        for z,s in((4096,''),(2048,'2')): a.resize((z,z//2),3).save(f'{sys.argv[1]}/i{k}_{t}{s}.webp',quality=q,method=4)
