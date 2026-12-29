"""Pulls the suit taut: flattens the lumps modelled into the back and tail and sews even ribs there instead. flyer_taut.py in.bin out.bin"""
import sys,gzip,struct,numpy as np
from scipy.ndimage import gaussian_filter as gf,grey_closing,distance_transform_edt as edt,map_coordinates as mc
b=gzip.decompress(open(sys.argv[1],'rb').read()); nv,ni=struct.unpack('<II',b[:8]); o=8
def at(t,n):
    global o
    a=np.frombuffer(b,t,nv*n,o).reshape(nv,n).copy(); o+=a.nbytes; return a
P,L,N,M,A,S=at('<i2',3),at('<i2',2),at('i1',3),at('u1',1),at('u1',1),at('u1',1); o=-(-o//4)*4; I=np.frombuffer(b,'<u4',ni,o).reshape(-1,3)
V=P/25000.; top=(M[:,0]==0)&(N[:,1]>0); n=400; g=lambda v:(v+1)/2*n-.5; ix=np.clip(np.round(g(V[:,2])).astype(int),0,n-1),np.clip(np.round(g(V[:,0])).astype(int),0,n-1)
H=np.full((n,n),-9.); np.maximum.at(H,(ix[0][top],ix[1][top]),V[top,1]); k=H>-9; near=edt(~k,return_indices=True); H=H[near[1][0],near[1][1]]; k=near[0]<4; k=edt(k)>2
z,x=np.mgrid[:n,:n]; x=(x+.5)/n*2-1; z=(z+.5)/n*2-1; ax=np.abs(x); ss=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1))
def blur(h,s): w=gf(k.astype(float),s)+1e-6; return gf(np.where(k,h,0),s)/w
body=1-ss(.20,.30,ax); C=grey_closing(np.where(k,H,H[k].min()),size=(31,31)); B=blur(H,8)*(1-body)+blur(np.maximum(C,H),13)*body; d=H-B; keep=.62*(1-body)+.10*body
rib=np.abs(np.sin(np.pi*x/.082))**.6-.6; tail=ss(.12,.36,z)*(1-ss(.27,.33,ax)); quilt=(np.abs(np.sin(np.pi*z/.062))**.5-.7)*body*(1-tail)*ss(-.36,-.26,z)
R=B+d*keep+.0105*rib*tail+.0032*quilt; R=gf(R,.8); w=ss(1,9,edt(k)) # the hems stay where they are
def pick(f): return mc(f,[g(V[:,2]),g(V[:,0])],order=1,mode='nearest')
dy=(pick(R)-pick(gf(H,.8)))*pick(w); new=V[:,1]+np.where(top,dy,0); V2=V.copy(); V2[:,1]=new; ch=pick(w)*pick(body)*top
fn=np.cross(V2[I[:,1]]-V2[I[:,0]],V2[I[:,2]]-V2[I[:,0]]); Q=np.zeros_like(V2); [np.add.at(Q,I[:,i],fn) for i in range(3)]; Q/=np.linalg.norm(Q,axis=1,keepdims=True)+1e-12; mv=np.abs(dy*top)>1e-5; N[mv]=np.round(Q[mv]*127)
ao=A[:,0]/255.; ao=1-(1-ao)*(1-.8*np.clip(ch,0,1))*(1-.35*np.clip(pick(w)*top,0,1)); print(nv,'moved',mv.sum(),'dy',np.percentile(dy[top],[1,50,99]).round(3))
c=b[:8]+np.round(V2*25000).astype('<i2').tobytes()+L.tobytes()+N.tobytes()+M.tobytes()+np.round(ao*255).astype('u1').tobytes()+S.tobytes(); c+=b'\0'*(-len(c)%4)+I.tobytes(); assert len(c)==len(b)
gzip.GzipFile(filename='',fileobj=open(sys.argv[2],'wb'),mode='wb',compresslevel=9,mtime=0).write(c)
