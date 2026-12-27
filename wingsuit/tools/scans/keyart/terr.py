"""The real Jungfrau massif (Copernicus survey, 6.8 m grid) brought up to 3.4 m with gullies that run down the true slope. -> terr.npz"""
import numpy as np,sys; from scipy.ndimage import map_coordinates,gaussian_filter,zoom
D=np.load('../geo/dem_in.npy').astype('f4'); PX=14000/2048; x0,x1,z0,z1=-3600,4700,-600,6900; d=3.6
xs=np.arange(x0,x1,d,dtype='f4'); zs=np.arange(z0,z1,d,dtype='f4'); X,Z=np.meshgrid(xs,zs); H=map_coordinates(D,[Z/PX+1024,X/PX+1024],order=3,mode='nearest').astype('f4'); H=gaussian_filter(H,1.5)
rng=np.random.default_rng(7); R=rng.random((512,512,2)).astype('f4')
def gully(X,Z,gx,gz,w):  # stripes across the fall line, blended cell by cell
    u,v=X/w,Z/w; iu,iv=np.floor(u).astype('i4'),np.floor(v).astype('i4'); fu,fv=u-iu,v-iv; l=np.hypot(gx,gz)+1e-5; cx,cz=-gz/l,gx/l; a=b=s=0
    for i in(-1,0,1):
        for j in(-1,0,1):
            r=R[(iv+j)%512,(iu+i)%512]; dx,dz=fu-i-r[...,0],fv-j-r[...,1]; q=np.exp(-2.2*(dx*dx+dz*dz)); p=(dx*cx+dz*cz)*6.283*.95+6.283*r[...,0]*3; a=a+q*np.cos(p); b=b+q*np.sin(p); s=s+q
    return a/s,b/s
out=H.copy(); amp=.11
for w in(330,165,82,41,20,11):
    k=max(w/d*.10,.6); S=gaussian_filter(out,k); gz,gx=np.gradient(S,d); sl=np.hypot(gx,gz); c,s=gully(X,Z,gx,gz,w); m=np.hypot(c,s)+1e-4; c=c/np.maximum(m,.35); st=np.clip((sl-.35)/.9,0,1)**1.0
    out+=(np.abs(c)*-1+.45)*w*amp*st if w<100 else (c)*w*amp*.8*st; print(w,flush=True)
# strata: hard bands stand out, soft ones wear back
gz,gx=np.gradient(out,d); sl=np.hypot(gx,gz); n=gaussian_filter(rng.standard_normal(out.shape).astype('f4'),40); n/=n.std(); b=out*.045+n*.8+X*.0012; out+=np.sin(b*6.283)*1.6*np.clip((sl-.9)/.8,0,1)
f=gaussian_filter(rng.standard_normal(out.shape).astype('f4'),1); out+=f/f.std()*.45*np.clip((sl-.7)/.6,0,1)
np.savez('terr.npz',H=out,x0=x0,z0=z0,d=d); print(out.shape,out.max())
import cv2; gz,gx=np.gradient(out,d); nn=1/np.sqrt(1+gx**2+gz**2); sh=np.clip((-gx*.7*-1+gz*.0*-1+.45)*nn,0,1); cv2.imwrite('hs.png',cv2.resize((sh*255).astype('u1'),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
