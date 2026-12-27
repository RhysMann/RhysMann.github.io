"""Finish: python3 final.py name W H C A lens sun exposure centrex,centrey out"""
import sys,numpy as np,cv2; from ex import rd; from grade import *
n,W,H,C,A,l,su,ex,ce,out=sys.argv[1:11]; W,H=int(W),int(H); C,A,ce=eval(C),eval(A),eval(ce); s=-np.array(eval('('+su+')')); s/=np.linalg.norm(s); ex=float(ex); f=max(W,H)/2340
r=rd(n+'.exr'); c=r['ViewLayer.Combined'][...,:3].astype('f4'); z=[v for k,v in r.items() if 'epth' in k][0].reshape(H,W); p=list(rd(n+'p.exr').values())[0].astype('f4'); R=rays(W,H,C,A,float(l))
sky=(z>3e4).astype('f4'); b=air(c,z,R,C[2],s,near=(.16,.27,.52),glow=(1.5,.62,.30),k=1/12500.,mist=1/2300.).astype('f4')
# the sky a touch deeper, so the peak stands clear of it
L=(b@np.float32([.3,.6,.1]))[...,None]; b=np.where(sky[...,None]>.5,np.maximum(L+(b-L)*1.45,0)*.82,b)
# speed: the world streams outward from the point the pilots come from
yy,xx=np.mgrid[0:H,0:W].astype('f4'); dx,dy=xx-ce[0]*W,yy-ce[1]*H; acc=0; K=12
for i in range(K): t=1-(i/(K-1))*.022; acc=acc+cv2.remap(b,ce[0]*W+dx*t,ce[1]*H+dy*t,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
rr=np.clip(np.hypot(dx/W,dy/H)*1.7-.12,0,1)[...,None]; b=b*(1-rr)+acc/K*rr; b=cv2.GaussianBlur(b,(0,0),1.1*f)
rng=np.random.default_rng(5); a=p[...,3:]; o=b*(1-a)+p[...,:3]
# ice in the air, out of focus, lit by the sun
ice=np.zeros((H,W),'f4')
for i in range(260):
    x,y=rng.random()*W,rng.random()*H; q=rng.random(); ra=(1.0+q**7*17)*f; ang=np.arctan2(y-ce[1]*H,x-ce[0]*W); ln=(4+30*rng.random())*f*np.hypot(x/W-ce[0],y/H-ce[1])*1.4; m=int(ra*2+ln+4); x0,x1,y0,y1=max(int(x)-m,0),min(int(x)+m,W),max(int(y)-m,0),min(int(y)+m,H)
    if x1<=x0 or y1<=y0: continue
    gx,gy=xx[y0:y1,x0:x1]-x,yy[y0:y1,x0:x1]-y; u=gx*np.cos(ang)+gy*np.sin(ang); v=-gx*np.sin(ang)+gy*np.cos(ang); d=np.hypot(np.maximum(abs(u)-ln,0),v); ice[y0:y1,x0:x1]+=np.clip((ra-d)/(1.2*f+ra*.35)+.0,0,1)*(.05+.55*(1-q)**2*rng.random())/(1+ra*.10/f)
o=o+ice[...,None]*np.float32([1.5,.98,.66])*.55
# glow of the lens, and the low sun spilling in from the right
br=np.minimum(np.maximum(o-1.35,0),6); g=sum(cv2.GaussianBlur(br,(0,0),w*f)*k for w,k in((8,.30),(32,.22),(110,.20))); o=o+g
fl=np.exp(-((xx/W-1.04)**2/.10+(yy/H-ce[1]*.72)**2/.16))[...,None]; o=o*(1-.10*fl)+fl*np.float32([1.35,.60,.26])*.42
o=np.maximum(o*ex,0); L=(o@np.float32([.25,.65,.10]))[...,None]; o=np.maximum(L+(o-L)*1.22,0); o=.18*(o/.18)**1.16   # colour, then contrast round mid grey
o=o*np.where(1,1,1); vg=1-.42*np.clip(((xx/W-.5)**2+(yy/H-.46)**2)*1.7,0,1)[...,None]; o=enc(aces(o*vg)).astype('f4')
L=o.mean(-1,keepdims=True); o=o+(1-L)**3*np.float32([-.006,.002,.018])+L**2*np.float32([.012,.002,-.016])
bl=cv2.GaussianBlur(o,(0,0),1.3*f); o=o+(o-bl)*.45; o=o+rng.standard_normal((H,W,1)).astype('f4')*.009
im=(np.clip(o,0,1)[...,::-1]*255).round().astype('u1'); cv2.imwrite(out+'.png',im)
from PIL import Image; Image.fromarray(im[...,::-1]).save(out+'.webp',quality=int(sys.argv[11]) if len(sys.argv)>11 else 74,method=6); import os; print(out,im.shape,os.path.getsize(out+'.webp')//1000,'KB')
