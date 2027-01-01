"""The new pilot (unreal/Razorfall/Tools/pilot.py CELL out.npz N) with the browser game's own helmet: flyer_v2.py in.npz old.bin out.npz [cloth.webp]"""
import sys,gzip,struct,numpy as np
from scipy.ndimage import gaussian_filter as gf,map_coordinates as mc,distance_transform_edt as edt
z=np.load(sys.argv[1]); b=open(sys.argv[2],'rb').read(); b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b; nv,ni=struct.unpack('<II',b[:8]); o=8
def at(t,n):
    global o
    a=np.frombuffer(b,t,nv*n,o).reshape(nv,n); o+=a.nbytes; return a
P,L,N,M,A,S=at('<i2',3)/25000,at('<i2',2)/25000,at('i1',3)/127,at('u1',1)[:,0],at('u1',1),at('u1',1)[:,0]; o=-(-o//4)*4; I=np.frombuffer(b,'<u4',ni,o).reshape(-1,3)
f=I[np.isin(M[I[:,0]],(1,2,8,9))]; u,k=np.unique(f,return_inverse=True); n0=len(z['V']); print('helmet',len(f),'suit and kit',len(z['F']))
np.savez(sys.argv[3],V=np.r_[z['V'],P[u]],N=np.r_[z['N'],N[u]],F=np.r_[z['F'],k.reshape(-1,3)+n0],M=np.r_[z['M'],M[u]],L=np.r_[z['L'],L[u]],S=np.r_[z['S'],S[u]/255*.03])
if len(sys.argv)>4: # the creases too fine for the triangles, as a slope picture: red across, green along, blue how open the spot is
    from PIL import Image
    h,lo,r=z['h'],z['lo'],float(z['r']); ok=h>-9; near=edt(~ok,return_indices=True)[1]; h=h[near[0],near[1]]; g=(np.arange(1024)+.5)/1024*2-1; Z,X=np.meshgrid(g,g,indexing='ij'); q=[(X-lo[0])/r,(Z-lo[2])/r]; H=mc(h,q,order=3,mode='nearest'); K=np.clip(mc(edt(ok).astype(float),q,order=1)/5,0,1)
    d=np.clip(H-gf(H,11),-.02,.02)*K; d=gf(d,.7); gz,gx=np.gradient(d,2/1024); op=np.clip(.62+d/.010*.38,0,1); E=lambda v:np.clip(v/1.5*.5+.5,0,1); print('slope',np.percentile(np.abs(gx[K>.9]),[50,95]).round(3))
    Image.fromarray((np.stack([E(gx),E(gz),op],-1)*255).round().astype('u1')).save(sys.argv[4],quality=88,method=6)
