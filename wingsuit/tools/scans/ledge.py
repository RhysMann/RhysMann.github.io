"""Launch ledge: photo-scanned boulders (Poly Haven, CC0) assembled into one outcrop. -z is out over the drop, origin is where the pilot stands."""
import numpy as np, struct
from PIL import Image
import fast_simplification as fs
from gl2bin import load
P,N,U,I=load('namaqualand_boulder_04'); C=P.mean(0); P=P-C
# weld for simplification while keeping uv seams: simplify on split vertices, seams stay put
def simp(t):
    v,f=fs.simplify(P.astype(np.float32),I.reshape(-1,3).astype(np.int32),target_reduction=t); 
    from scipy.spatial import cKDTree
    _,k=cKDTree(P).query(v);return v,f,U[k]
hi=simp(.62);lo=simp(.86);print(len(hi[0]),len(hi[1]),len(lo[0]),len(lo[1]))
def rot(y,x=0,z=0):
    cy,sy,cx,sx,cz,sz=np.cos(y),np.sin(y),np.cos(x),np.sin(x),np.cos(z),np.sin(z)
    return np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
inst=[(hi,(3.0,2.2,3.4),rot(.5),(0,-2.0,1.6)),(lo,(2.6,2.4,2.4),rot(2.2,.2),(4.6,-3.0,3.2)),(lo,(2.7,2.3,2.8),rot(3.9,-.15),(-4.7,-2.7,3.4)),(lo,(3.6,2.6,3.0),rot(1.3,.1),(.6,-1.9,7.4)),(lo,(3.0,4.2,2.2),rot(5.1,0,.1),(-1.7,-6.4,1.3)),(lo,(2.8,4.4,2.4),rot(.9,.1),(2.6,-7.4,1.7)),(lo,(1.0,.8,1.1),rot(2.9),(3.2,-.2,4.6))]
V=[];F=[];T=[];k=0
for (v,f,u),sc,R,t in inst:
    q=(v*np.array(sc))@R.T+np.array(t);V.append(q);F.append(f+k);T.append(u);k+=len(q)
V=np.concatenate(V);F=np.concatenate(F);T=np.concatenate(T)
# foot point: highest support near the front lip of the main boulder
tri=V[F]
def top(x,z):
    a,b,c=tri[:,0],tri[:,1],tri[:,2];d=(b[:,2]-c[:,2])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,2]-c[:,2]);d=np.where(abs(d)<1e-9,1e-9,d);l=((b[:,2]-c[:,2])*(x-c[:,0])+(c[:,0]-b[:,0])*(z-c[:,2]))/d;m=((c[:,2]-a[:,2])*(x-c[:,0])+(a[:,0]-c[:,0])*(z-c[:,2]))/d;n=1-l-m;ok=(l>=0)&(m>=0)&(n>=0);return (l*a[:,1]+m*b[:,1]+n*c[:,1])[ok].max() if ok.any() else -99
best=None
for x in np.arange(-1.6,1.7,.2):
    zs=np.arange(-3.4,3,.1);h=np.array([top(x,z) for z in zs]);
    for i in range(6,len(zs)-6):
        if h[i]<h.max()-1.1:continue
        flat=np.ptp([top(x+dx,zs[i]+dz) for dx in(-.2,0,.2) for dz in(-.12,.12)]);drop=h[i]-h[i-6]
        s=flat*3-min(drop,2)*.6+max(0,.0)
        if drop>.7 and (best is None or s<best[0]):best=(s,x,h[i],zs[i],flat,drop)
print('foot',best);V=V-np.array(best[1:4])
nrm=np.zeros_like(V);fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);[np.add.at(nrm,F[:,i],fn) for i in range(3)]
# weld normals across uv seams
from collections import defaultdict
key=np.round(V*400).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();acc=np.zeros((inv.max()+1,3));np.add.at(acc,inv,nrm);nrm=acc[inv];nrm/=np.linalg.norm(nrm,axis=1,keepdims=True)+1e-9
print(V.min(0),V.max(0),len(V),len(F))
with open('../../../wingsuit_tmp' if 0 else '/home/user/RhysMann.github.io/wingsuit/assets/ledge.bin','wb') as o:
    o.write(struct.pack('<II',len(V),F.size));o.write(np.clip(np.round(V*2000),-32767,32767).astype('<i2').tobytes());o.write(np.round(nrm*127).astype('i1').tobytes());o.write((b'\0'*((-(len(V)*9+8))%4)));o.write(np.round(np.mod(T,1.0001)*65535).astype('<u2').tobytes());o.write(F.astype('<u4').tobytes())
a='namaqualand_boulder_04/textures/namaqualand_boulder_04_';d=(np.asarray(Image.open(a+'diff_1k.jpg').convert('RGB'))/255.)**2.2;g=(d@[.3,.59,.11])[...,None];d=g+(d-g)*.28;d=d/d.mean((0,1))*np.array([.235,.222,.205]);d=np.clip(d,0,1)**(1/2.2)
ao=np.asarray(Image.open(a+'arm_1k.jpg').convert('RGB'))[...,0]
Image.fromarray(np.dstack([d*255,ao]).astype(np.uint8)).save('/home/user/RhysMann.github.io/wingsuit/assets/ledge_d.webp',quality=86)
Image.open(a+'nor_gl_1k.jpg').convert('RGB').save('/home/user/RhysMann.github.io/wingsuit/assets/ledge_n.webp',quality=88)
