import numpy as np
from PIL import Image
T='pine/textures/';W='/home/user/RhysMann.github.io/wingsuit/hd/'
d=Image.open(T+'twig_diff.png').convert('RGB');a=Image.open(T+'twig_alpha.png').convert('L');d.save('sc/imp/tw.png');a.save('sc/imp/twa.png')
q=d.resize((1024,1024),3);q.putalpha(a.resize((1024,1024),3));q.save(W+'pine_d.webp',quality=86,alpha_quality=90,method=6,exact=True)
Image.open(T+'twig_nor_gl.png').convert('RGB').resize((1024,1024),3).save(W+'pine_n.webp',quality=82,method=6)
t=np.array(Image.open(T+'trunk_a_diff.png').convert('RGB')).astype('f4')[1180:1692,80:592]   # the clean panel of old bark
n=512;o=np.roll(t,(n//2,n//2),(0,1));y,x=np.mgrid[:n,:n];e=np.minimum(np.abs(x-n/2),np.abs(y-n/2));w=np.clip(1-e/60,0,1)[...,None];b=o*(1-w)+t*w  # seamless
l=b.mean(2,keepdims=True);b=l*(.6+.4*b/l)*np.array([1.18,.86,.66])  # weathered orange plates of an old pine
l=b.mean(2,keepdims=True);b=np.clip((b-b.mean((0,1)))*1.35+b.mean((0,1)),0,255);Image.fromarray(b.astype('u1')).save(W+'pine_b.webp',quality=82,method=6);Image.fromarray(b.astype('u1')).resize((1024,1024)).save('sc/imp/bk.png');print(b.mean((0,1)))
for k,o in zip('ac','ab'):
    z=np.load(f'sc/pine_{k}2.npz',allow_pickle=True);V=z['V'];I=z['I'];M=z['M'];N=z['N'];U=z['U'][0].reshape(-1,3,2);H=V[:,2].max()
    N=N.reshape(-1,3,3)
    for t in (0,1):
        w=(M==2) if t else (M!=2);v=V[I[w]].reshape(-1,3);nn=N[w].reshape(-1,3);u=U[w].copy()
        if not t: # trunk: same wrap as the game's own
            m=M[w]==1;p=v.reshape(-1,3,3);an=np.arctan2(p[...,1],p[...,0])/6.2832;an+=(an-an[:,:1]<-.5)*1.-(an-an[:,:1]>.5)*1.;u[m]=np.stack([an,p[...,2]/1.2],-1)[m]
        Y=lambda q:np.c_[q[:,0],q[:,2],-q[:,1]];np.c_[Y(v)/H,Y(nn),u.reshape(-1,2)].astype('<f4').tofile(f'sc/imp/{o}{t}.bin')
