# Lays cliff-scan bakes on a wrap-around sheet; the rock that sticks out furthest wins, as real blocks overlap
import OpenEXR,numpy as np,cv2,sys
from PIL import Image
T=2048
def load(n):
    c={k:v.pixels.astype(np.float32) for p in OpenEXR.File(f'b_{n}.exr',separate_channels=True).parts for k,v in p.channels.items()}; g=lambda k:c['ViewLayer.'+k]
    A=g('Combined.A')>.99; z=g('Depth.Z'); A&=z<1e3; z=np.where(A,-z,0); alb=np.stack([g('Diffuse Color.'+k) for k in 'RGB'],-1); nr=np.stack([g('Normal.X'),g('Normal.Z'),-g('Normal.Y')],-1); ao=g('Ambient Occlusion.R'); return A.astype(np.uint8),z,alb,nr,ao
def lp(a,m,s):
    if s>40: # wide blurs at an eighth of the size
        h,w=m.shape; q=(w//8,h//8); M=cv2.resize(m.astype('f4'),q,interpolation=cv2.INTER_AREA); B=cv2.resize(a*(m if a.ndim==2 else m[...,None]).astype('f4'),q,interpolation=cv2.INTER_AREA); k=np.maximum(cv2.GaussianBlur(M,(0,0),s/8),1e-3); r=cv2.GaussianBlur(B,(0,0),s/8); return cv2.resize(r/(k if a.ndim==2 else k[...,None]),(w,h),interpolation=cv2.INTER_CUBIC)
    m=m.astype(np.float32); w=cv2.GaussianBlur(m,(0,0),s); w=np.maximum(w,1e-3); return cv2.GaussianBlur(a*(m if a.ndim==2 else m[...,None]),(0,0),s)/(w if a.ndim==2 else w[...,None])
def build(out,pl,tile_m,target,keep):
    target=(.34,.33,.31); keep*=.75
    ppm=T/tile_m; H=np.full((T,T),-1e9,np.float32); src={}; layers=[]
    for n,mpp,sc,cx,cy,rot in pl:   # metres per source pixel, enlargement
        if n not in src:
            A,z,alb,nr,ao=load(n); s=min(A.shape)*.16; l=lp(alb,A,s); alb=alb/np.maximum(l,1e-3)**.8; alb/=alb[A>0].mean(0); z=z-lp(z,A,min(A.shape)*.45); src[n]=(A,z,alb,nr,ao)
        A,z,alb,nr,ao=src[n]; k=mpp*sc*ppm; h,w=A.shape; M=cv2.getRotationMatrix2D((w/2,h/2),rot,k); bw=int(h*k*abs(np.sin(np.radians(rot)))+w*k*np.cos(np.radians(rot)))+4; bh=int(w*k*abs(np.sin(np.radians(rot)))+h*k*np.cos(np.radians(rot)))+4; M[0,2]+=bw/2-w/2; M[1,2]+=bh/2-h/2
        f=lambda a,b=0:cv2.warpAffine(a.astype(np.float32),M,(bw,bh),flags=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=b)
        m=(f(A)>.98).astype(np.uint8); m=cv2.copyMakeBorder(m,1,1,1,1,cv2.BORDER_CONSTANT); d=cv2.distanceTransform(m,cv2.DIST_L2,5)[1:-1,1:-1]; m=m[1:-1,1:-1]
        c,s=np.cos(np.radians(rot)),np.sin(np.radians(rot)); N=np.stack([f(nr[...,i]) for i in range(3)],-1); N=np.stack([N[...,0]*c-N[...,1]*s,N[...,0]*s+N[...,1]*c,N[...,2]],-1)
        zz=f(z)*sc; score=np.where(m>0,zz-3.5*np.exp(-d/(ppm*1.3))*2.2+np.minimum(d/ppm,6)*.12,-1e9); al=np.stack([f(alb[...,i],1) for i in range(3)],-1); a=f(ao,1)
        ys=(np.arange(bh)+int(cy*T))%T; xs=(np.arange(bw)+int(cx*T))%T
        if bw>T or bh>T: ys=ys[:T]; xs=xs[:T]; score,al,N,a,zz=[q[:T,:T] for q in(score,al,N,a,zz)]
        L=[np.full((T,T),-1e9,np.float32),np.zeros((T,T,3),np.float32),np.zeros((T,T,3),np.float32),np.zeros((T,T),np.float32),np.zeros((T,T),np.float32)]; ix=np.ix_(ys,xs)
        for q,v in zip(L,(score,al,N,a,zz)): q[ix]=v
        layers.append(L)
    S=np.stack([l[0] for l in layers]); b=S.max(0); hole=(b<-1e8).mean(); W=[np.where((q>b-.6)|(b<-1e8),np.exp(np.maximum((q-b)/.10,-20)),0).astype('f4') for q in S]; tw=sum(W); W=[w/tw for w in W]
    mix=lambda i:sum(w[...,None]*l[i] if l[i].ndim==3 else w*l[i] for w,l in zip(W,layers)); al,N,ao,z=mix(1),mix(2),mix(3),mix(4)
    hl=(b<-1e8)|(al.sum(-1)<.02); hl=cv2.dilate(hl.astype('u1'),np.ones((9,9)))>0; ys,xs=np.nonzero(hl); sy,sx=(ys+307)%T,(xs+411)%T; [q.__setitem__((ys,xs),q[sy,sx].copy()) for q in(al,N,ao,z)]
    pad=lambda a,s:cv2.resize(cv2.GaussianBlur(np.pad(cv2.resize(a,(256,256),interpolation=cv2.INTER_AREA),64,'wrap'),(0,0),s/8)[64:-64,64:-64],(T,T),interpolation=cv2.INTER_CUBIC)
    z-=pad(z,300); print(out,'holes',round(float(hole),4),'relief m',np.percentile(z,[1,50,99]).round(2)); g=al@np.float32([.3,.59,.11]); t=np.float32(target); al=(g[...,None]*(1-keep)+al*keep); al=al/al.mean((0,1))*t; al*=(np.clip(ao,0,1)**.5*.62+.38)[...,None]*1.12
    N/=np.maximum(np.linalg.norm(N,axis=-1,keepdims=True),1e-4); rel=6.; hh=np.clip(z/rel*.5+.5,0,1)
    Image.fromarray((np.clip(al,0,1)**(1/2.2)*255).astype('u1')).save(f'{out}_d.webp',quality=84,method=5); Image.fromarray(np.stack([(N[...,0]*.5+.5)*255,(N[...,1]*.5+.5)*255,hh*255],-1).astype('u1')).save(f'{out}_n.webp',quality=86,method=5)
    Image.fromarray(np.concatenate([(np.clip(al,0,1)**(1/2.2)*255).astype('u1'),np.repeat((hh[...,None]*255).astype('u1'),3,2)],1)).resize((2000,1000)).save(f't_{out[-2:]}.png')
ms,nc,r1,r2,n1=9.6/1800,19.8/2400,4.6/1200,2.6/900,8/1200; A='/home/user/RhysMann.github.io/wingsuit/assets/'
if sys.argv[1]=='a': build(A+'k0',[('ms',ms,4.6,.0,.0,0),('ms',ms,4.0,.52,.45,6),('ms',ms,4.3,.35,.75,-5),('r2',r2,11,.72,.02,-3),('ms',ms,3.7,.78,.18,3),('r2',r2,10,.05,.62,4),('ms',ms,4.2,.1,.4,-3)],56,(.27,.255,.235),.45)
else: build(A+'k1',[('nc',nc,3.6,.0,.0,0),('nc',nc,3.5,.45,.28,4),('n1',n1,5.5,.1,.5,0),('nc',nc,3.8,.55,.62,-4),('n1',n1,5.2,.62,.02,3),('nc',nc,3.4,.05,.78,2),('n1',n1,5.8,.35,.72,-3),('nc',nc,3.3,.3,.45,-3),('nc',nc,3.4,.36,.36,0)],56,(.27,.25,.23),.35)
