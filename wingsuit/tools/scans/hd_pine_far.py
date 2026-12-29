import numpy as np,cv2,sys
from PIL import Image
D='sc/imp/'; C=np.zeros((2304,2048,4),'f4'); N=np.full((2304,2048,3),128,'f4')
for v,k in enumerate('ab'):
    for r,e in enumerate((5,30,60)):
        for a in range(8):
            c=np.array(Image.open(D+f'o_{k}_{e}_{a}_0.png').convert('RGBA')).astype('f4'); n=np.array(Image.open(D+f'o_{k}_{e}_{a}_1.png').convert('RGB')).astype('f4'); al=c[...,3:]/255
            d=lambda q:q.reshape(384,2,256,2,-1).mean((1,3)); A=d(al); cc=d(c[...,:3]*al)/np.maximum(A,1e-3); nn=d(n*al)/np.maximum(A,1e-3); m=(A[...,0]<.05)
            for q in (cc,nn): # bleed colours outwards so edges stay clean
                w=(~m).astype('f4'); b=cv2.GaussianBlur(q*w[...,None],(0,0),6)/np.maximum(cv2.GaussianBlur(w,(0,0),6),1e-4)[...,None]; q[m]=b[m]
            y=(v*3+r)*384; x=a*256; C[y:y+384,x:x+256]=np.concatenate([cc,A*255],-1); N[y:y+384,x:x+256]=nn
W=sys.argv[1]; Image.fromarray(C.clip(0,255).astype('u1')).save(W+'pine_f.webp',quality=84,method=5,exact=True); Image.fromarray(N.clip(0,255).astype('u1')).save(W+'pine_fn.webp',quality=78,method=5)
i=Image.fromarray(C[:1152,:1024].clip(0,255).astype('u1')); o=Image.new('RGB',i.size,(150,170,190)); o.paste(i,(0,0),i); o.resize((820,922)).save('sc/z2.png')
