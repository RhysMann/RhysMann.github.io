# Two cliff-face sheets from real limestone walls: k0 = blocky, k1 = tall slabs with vertical joints.
# python3 cliffs.py <assets dir>, run beside the scans fetched with: get.py tex 2k:marble_cliff_06 2k:marble_cliff_04
import sys,numpy as np,cv2
G=np.float32([.3,.59,.11]); T=2048
def lp(a,s):
    q=cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA); q=np.pad(q,((64,64),(64,64))+((0,0),)*(a.ndim-2),'wrap'); return cv2.resize(cv2.GaussianBlur(q,(0,0),s/8)[64:-64,64:-64],(T,T),interpolation=cv2.INTER_CUBIC)
for k,n,keep,warm in((0,'marble_cliff_06',.34,1.),(1,'marble_cliff_04',.30,1.)):
    d=(cv2.imread(n+'_d.jpg')[...,::-1]/255.).astype('f4')**2.2; l=(d@G)[...,None]; l0=lp(l[...,0],260)[...,None]
    l2=l*(l.mean()/np.maximum(l0,1e-3))**.75; hue=d/np.maximum(l,1e-3); hue/=hue.mean((0,1)); al=l2*(1-keep+keep*hue)
    al=(al/al.mean())**.86; h=cv2.imread(n+'_h.jpg',0).astype('f4')/255.; h=cv2.resize(h,(T,T)); h-=lp(h,300)*.8; h=np.clip((h-np.median(h))/(np.percentile(h,97)-np.percentile(h,3))*.62+.5,0,1)
    cav=np.clip(1+(h-cv2.GaussianBlur(h,(0,0),14))*1.2,.62,1.15)[...,None]; al=al*cav; al=al/al.mean((0,1))*np.float32([.345,.33,.305])
    N=cv2.imread(n+'_n.jpg')[...,::-1].astype('f4')/255.*2-1; N[...,:2]*=1.25; N/=np.linalg.norm(N,axis=-1,keepdims=True)
    from PIL import Image
    o=(np.clip(al,0,1)**(1/2.2)*255).astype('u1'); Image.fromarray(o).save(f'{sys.argv[1]}/k{k}_d.webp',quality=86,method=5); Image.fromarray(np.stack([(N[...,0]*.5+.5)*255,(N[...,1]*.5+.5)*255,h*255],-1).astype('u1')).save(f'{sys.argv[1]}/k{k}_n.webp',quality=88,method=5)
    Image.fromarray(np.concatenate([o,np.repeat((h[...,None]*255).astype('u1'),3,2)],1)).resize((1500,750)).save(f'c{k}.png'); print(n,al.mean((0,1)).round(3),np.percentile(h,[1,50,99]).round(2))
