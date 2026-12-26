# Sculpts two pieces of glacier wall: fracture faces, serac columns, yearly layers, melt scallops, cracks, snow on the ledges.
# Surface = grid of points P(u,v), so colour, normal and mesh always agree. -> pc/ice_<k>_{1..4}.npz (as the scans), i<k>_{d,n}.png
import sys,numpy as np,time
from scipy.ndimage import gaussian_filter as G,zoom,map_coordinates
from scipy.spatial import cKDTree
from PIL import Image
k=int(sys.argv[1]); r=np.random.default_rng(40+k); NX,NY=4096,2048; Wd,Ht=40.,14.; t0=time.time()
x=np.linspace(0,Wd,NX,dtype='f4')[None]; y=np.linspace(0,Ht,NY,dtype='f4')[:,None]; X,Y=np.broadcast_arrays(x,y)
def up(a): return zoom(a,(NY/a.shape[0],NX/a.shape[1]),order=1,prefilter=False).astype('f4')
def noise(sx,sy,seed,n=1024): # smooth noise, features sx by sy units, about -1..1
    q=np.random.default_rng(1000*k+seed); gx,gy=int(Wd/sx)+4,int(Ht/sy)+4; a=q.normal(size=(gy,gx)); yy=np.linspace(1,1+Ht/sy,n//2)[:,None]; xx=np.linspace(1,1+Wd/sx,n)[None]; yy,xx=np.broadcast_arrays(yy,xx); return up(map_coordinates(a,[yy,xx],order=3,mode='nearest'))
def fbm(sx,sy,seed,o=4,g=.5): return sum(g**i*noise(sx/2**i,sy/2**i,seed+i*17,1024 if i<2 else 2048) for i in range(o))
def cells(sx,sy,seed,wx,wy,full=False): # broken blocks: per block a tilted plane; also distance to the crack between blocks
    q=np.random.default_rng(500*k+seed); n=int(Wd*Ht/sx/sy*1.6); c=np.c_[q.uniform(-1,Wd+1,n),q.uniform(-1,Ht+1,n)]; f=1 if full else 2
    A=(X+wx)[::f,::f].ravel(); B=(Y+wy)[::f,::f].ravel(); d,i=cKDTree(c/[sx,sy]).query(np.c_[A/sx,B/sy],2,workers=4); i0=i[:,0]; e=((d[:,1]-d[:,0])).reshape(NY//f,NX//f); tx,ty=q.normal(0,1,n),q.normal(0,1,n); h=q.uniform(-1,1,n)
    F=(h[i0]+tx[i0]*(A-c[i0,0])/sx+ty[i0]*(B-c[i0,1])/sy).reshape(NY//f,NX//f); return (F.astype('f4'),e.astype('f4')) if full else (up(F),up(e))
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
wx,wy=fbm(5,4,1)*.7,fbm(6,3,5)*.45
# columns split by vertical clefts
xs=np.cumsum(r.uniform(2.2,6.5,14))-1.5; xs=xs[xs<Wd+1]; cl=np.zeros_like(X); col=np.zeros_like(X); cw=X+wx*1.5+noise(3,9,60)*.35+(Y-7)*r.uniform(-.06,.06)
for a in xs: d=np.abs(cw-a); w=r.uniform(.12,.42); dp=r.uniform(.5,2.0)*sm(-.6,.5,noise(9,5,int(a*7)+90)); cl+=dp*np.exp(-(d/w)**1.1)
ci=np.searchsorted(xs,cw.ravel()).reshape(cw.shape); ch=r.uniform(-.75,.75,len(xs)+2); col=G(ch[ci].astype('f4'),14)
F1,E1=cells(3.4,2.6,3,wx,wy); F2,E2=cells(1.15,.8,7,wx*1.3,wy*1.2); F3,E3=cells(.38,.24,9,wx*1.6,wy*1.5,True); print('cells',round(time.time()-t0),flush=True)
# yearly layers, tilted and slightly folded; hard ones stand proud
yl=Y+(X-20)*[.05,-.035][k]+fbm(14,9,21,2)*.55+noise(2.5,1.4,24)*.06; T=np.linspace(-5,Ht+5,6000); q=np.random.default_rng(77+k); lay=sum(np.convolve(q.normal(size=6000),np.hanning(w)/np.sqrt(w),'same')*g for w,g in((14,.10),(45,.30),(160,.8),(420,1.3))); lay/=lay.std(); S=np.interp(yl,T,lay).astype('f4')
soft=sm(-.3,.7,fbm(8,5,31,3)+[-.25,.35][k]) # smooth melted ice here, sharp broken ice there
z=fbm(13,9,41,3)*.95+col+noise(4,14,44)*.4-cl; blk=F1*.42+F2*.13+F3*.028; blk-=.16*np.exp(-(E1/.05)**2)+.06*np.exp(-(E2/.05)**2); z=z+blk*(1-.75*soft)+S*(.05+.05*soft)
# melt scallops: cups with sharp rims
q2=np.random.default_rng(9+k); 
for s,g,sd in((.95,.17,1),(.42,.055,2)):
    c=np.c_[np.random.default_rng(sd+k*9).uniform(-1,Wd+1,int(Wd*Ht/s/s*1.5)),np.random.default_rng(sd+50+k).uniform(-1,Ht+1,int(Wd*Ht/s/s*1.5))]; d,_=cKDTree(c/[1.35,.8]).query(np.c_[((X+wx*.5)[::2,::2]/1.35).ravel(),((Y+wy*.5)[::2,::2]/.8).ravel()],1,workers=4); d=up((d.reshape(NY//2,NX//2)/s).astype('f4')); z+=g*soft*(np.minimum(d,1)**2*1.6-.5)
z+=fbm(.5,.35,51,3)*.02*(1.2-soft)
# snow: settles on what faces up, rounds it off
px=Wd/NX; zy=np.gradient(G(z,(16,26)),axis=0)/(Ht/NY); ledge=-zy; sn=sm(.75,1.5,ledge+fbm(2.2,1.6,61,3)*.22+sm(.86,1.,Y/Ht)*.8); sn=G(sn,6); zs=G(z,16)+.10; z=z*(1-sn*.85)+zs*sn*.85+noise(.5,.3,63,2048)*.006*sn
# borders fall back into the wall so neighbours grow into each other
bx=np.minimum(X,Wd-X)+fbm(2.5,2.5,71,3)*.8; by=np.minimum(Y+.4,Ht-Y)+fbm(3,2.5,73,3)*.5; z-=3.4*(1-sm(-.3,4.2,bx))**2+2.6*(1-sm(-.3,2.6,by))**2
z=np.maximum(z,-5.2); base=G(z,60); over=np.clip(z-base,-.6,1.2); P=np.stack([X+noise(2,2,81)*.12,Y-.42*over*(1-sn)-.07*S*(1-sn),z],-1).astype('f4'); print('shape',round(time.time()-t0),z.min(),z.max(),(sn>.5).mean().round(3),flush=True)
# colour: dense old ice is blue, bubbly ice and cracked edges white, dirt in a few layers
cav=np.clip((G(z,10)-G(z,70))*1.5,-1,1); deep=np.clip((G(z,3)-G(z,16))*7,-1,1); bub=np.clip(.46+.11*S+.13*fbm(5,3,91,5,.6)-.14*soft+.22*cav+.10*deep,0,1)[...,None]
blue=np.array([.09,.33,.50]); mid=np.array([.33,.60,.72]); wht=np.array([.74,.84,.88]); c=np.where(bub<.5,blue+(mid-blue)*bub*2,mid+(wht-mid)*np.clip(bub*2-1,0,1)**1.2)
fr=(np.exp(-(E2/.035)**2)*.5+np.exp(-(E3/.06)**2)*.35)*(1-.6*soft)*sm(-.2,.6,fbm(2.5,2,95,3)); c=c+(np.array([.82,.90,.94])-c)*np.clip(fr,0,.6)[...,None]
dirt=sm(1.55,2.3,np.interp(yl,T,np.roll(lay,1700)).astype('f4')+fbm(3,.5,97,3)*.35)*(1-soft*.4); grit=np.random.default_rng(5).random((NY,NX)); c=c*(1-(dirt*(.42+.35*G(grit,1.2)/.5*.5))[...,None]*np.array([.75,.82,.88])); c*=(1+.05*G(np.random.default_rng(6).normal(size=(NY,NX)),1.5)*4)[...,None]
c=c*(1-sn[...,None])+np.array([.80,.835,.88])*sn[...,None]; c*=np.clip(1+deep*.12,.7,1.15)[...,None]
Image.fromarray((np.clip(c,0,1)**(1/2.2)*255).astype('u1')[::-1]).save(f'i{k}_d.png')
def nrm(Q): a=np.gradient(Q,axis=1); b=np.gradient(Q,axis=0); n=np.cross(a,b); n/=np.linalg.norm(n,axis=-1,keepdims=True)+1e-12; return a,b,n
L=np.stack([G(P[...,i],(4,5)) for i in range(3)],-1); a,b,n0=nrm(L); _,_,n=nrm(P); a/=np.linalg.norm(a,axis=-1,keepdims=True); b=np.cross(n0,a); t=np.stack([(n*a).sum(-1),(n*b).sum(-1),(n*n0).sum(-1)],-1)
Image.fromarray(np.dstack([(t[...,0]*.5+.5)*255,(t[...,1]*.5+.5)*255,sn*255]).clip(0,255).round().astype('u1')[::-1]).save(f'i{k}_n.png'); print('pictures',round(time.time()-t0),flush=True)
import bpy
nx,ny=1025,449; iu=np.linspace(0,NX-1,nx); iv=np.linspace(0,NY-1,ny); gu,gv=np.meshgrid(iu,iv); V=np.stack([map_coordinates(L[...,i],[gv,gu],order=1) for i in range(3)],-1).reshape(-1,3); V[:,0]-=Wd/2; UV=np.c_[gu.ravel()/(NX-1),1-gv.ravel()/(NY-1)]
i=(np.arange(ny-1)[:,None]*nx+np.arange(nx-1)[None]).ravel(); I=np.concatenate([np.c_[i,i+1,i+nx+1],np.c_[i,i+nx+1,i+nx]])
def dec(V,I,UV,n):
    bpy.ops.wm.read_factory_settings(use_empty=True); me=bpy.data.meshes.new('m'); me.from_pydata([],[],[]); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype('f4').ravel()); me.loops.add(I.size); me.loops.foreach_set('vertex_index',I.astype('i4').ravel()); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start',np.arange(0,I.size,3,dtype='i4')); me.update(calc_edges=True); ul=me.uv_layers.new(name='u'); ul.data.foreach_set('uv',UV[I.ravel()].astype('f4').ravel()); o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=n/len(I); m.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); nv=len(e.vertices); X=np.empty(nv*3,'f4'); e.vertices.foreach_get('co',X); J=np.empty(len(e.loops),'i4'); e.loops.foreach_get('vertex_index',J); U=np.empty(len(e.loops)*2,'f4'); e.uv_layers[0].data.foreach_get('uv',U); W=np.zeros((nv,2)); W[J]=U.reshape(-1,2); return X.reshape(-1,3),J.reshape(-1,3),W
for l,n in((1,128000),(2,37500),(3,11800),(4,2800)):
    v,j,u=dec(V,I,UV,n); np.savez(f'pc/ice_{k}_{l}.npz',P=v,U=u.astype('f4'),I=j,W=np.arange(len(v))); print(l,len(v),len(j),v.min(0).round(1),v.max(0).round(1),round(time.time()-t0),flush=True)
