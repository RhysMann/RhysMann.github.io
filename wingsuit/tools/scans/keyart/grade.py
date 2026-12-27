"""Air, glow and film look for the poster."""
import numpy as np,cv2
def aces(x): # filmic curve that keeps colour in the highlights
    a=np.array([[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]]); b=np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]]); v=np.maximum(x@a.T,0); v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return np.clip(v@b.T,0,1)
enc=lambda x:np.where(x<.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055)
def air(c,z,ray,alt,sund,near=(.23,.30,.50),glow=(1.0,.46,.24),k=1/9500.,hs=520.,mist=1/2100.,base=1500.):
    # ray: unit view directions (z up); height fog solved exactly along each ray, plus plain distance haze
    far=z>3e4; zz=np.minimum(z,3e4); dz=ray[...,2]; h0=np.exp(-(alt-base)/hs); t=dz*zz/hs; f=h0*np.where(abs(t)>1e-4,(1-np.exp(-np.clip(t,-30,30)))/np.where(abs(t)>1e-4,t,1),1)*zz*mist
    T=np.exp(-(zz*k+f)); T=np.where(far,1.,T)[...,None]; m=np.clip((ray@np.array(sund))*.5+.5,0,1)[...,None]; L=np.array(near)*(1-m**3)+np.array(glow)*m**3; return c*T+L*(1-T)
def rays(W,H,C,A,lens):
    v=np.array([A[0]-C[0],-(A[1]-C[1]),A[2]-C[2]],float); v/=np.linalg.norm(v); r=np.cross(v,(0,0,1)); r/=np.linalg.norm(r); u=np.cross(r,v); s=36/lens/2; sx,sy=(s,s*H/W) if W>H else (s*W/H,s); x=(np.arange(W)+.5)/W*2-1; y=1-(np.arange(H)+.5)/H*2; d=v+x[None,:,None]*sx*r+y[:,None,None]*sy*u; return d/np.linalg.norm(d,axis=-1,keepdims=True)
