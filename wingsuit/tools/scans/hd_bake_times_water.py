# light for every placed piece: sky + bounce (rgb, no direct sun) and sun visibility, one value per vertex of detail level 2
import os; HERE=os.path.dirname(os.path.abspath(__file__))
import bpy,sys,numpy as np,time,math
from layout import *
s0,s1,spp=float(sys.argv[1]),float(sys.argv[2]),int(sys.argv[3]); t0=time.time(); AP=pieces(*RANGE)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.render.threads_mode='FIXED'; sc.render.threads=int(os.environ.get('TH','4'))
b=lambda X:np.stack([X[...,0]-1800,-X[...,2],X[...,1]-2250],-1)
def mat(n,c):
    m=bpy.data.materials.new(n); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=1; p.inputs['Specular IOR Level'].default_value=0; return m
def mesh(name,X,I,m):
    me=bpy.data.meshes.new(name); me.vertices.add(len(X)); me.vertices.foreach_set('co',b(X).astype('f4').ravel()); me.loops.add(I.size); me.loops.foreach_set('vertex_index',I.astype('i4').ravel()); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start',np.arange(0,I.size,3,dtype='i4')); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(I),bool)); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); me.materials.append(m); return o
def merge(L,lod,keep):
    V=[];F=[];n=0;R=[]
    for i,p in L:
        X,U,I,W=place(p,lod); w=np.unique(W,return_index=True,return_inverse=True); X=X[w[1]]; I=w[2].reshape(-1)[I]; I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]; V.append(X);F.append(I+n);R.append((i,n,w[2].reshape(-1)));n+=len(X)
    return np.concatenate(V),np.concatenate(F),R
rk=mat('rock',(.62,)*3 if ICE else (.27,.25,.225)); wt=mat('water',(.06,.16,.15))
B=[(i,p) for i,p in enumerate(AP) if s0-130<p['s']<s1+130]; Y,G,_=merge(B,3,0); mesh('occ',Y,G,rk)
ss=np.arange(s0-160,s1+160,6.); hs=np.r_[-6:96:6.]; k=len(hs)
for sd in(0,1):
    q=C(ss); Z=np.stack([world(ss,np.full_like(ss,h),q[:,6 if sd else 5]+lean(ss,np.full_like(ss,h))+10,sd) for h in hs],1); mesh(f'fl{sd}',Z.reshape(-1,3),np.array([[i*k+j,i*k+j+1,(i+1)*k+j] for i in range(len(ss)-1) for j in range(k-1)]+[[i*k+j+1,(i+1)*k+j+1,(i+1)*k+j] for i in range(len(ss)-1) for j in range(k-1)]),rk)
if DRY:
    fo=np.arange(-24,25,3.); fk=len(fo); fs=np.arange(s0-160,s1+160,3.); Z=np.stack([world(fs,floor(fs,np.full_like(fs,x)),np.full_like(fs,x),1) for x in fo],1); mesh('floor',Z.reshape(-1,3),np.array([[i*fk+j,i*fk+j+1,(i+1)*fk+j] for i in range(len(fs)-1) for j in range(fk-1)]+[[i*fk+j+1,(i+1)*fk+j+1,(i+1)*fk+j] for i in range(len(fs)-1) for j in range(fk-1)]),mat('floor',((.78,)*3 if ICE else (.30,.265,.21))))
else: Z=np.stack([world(ss,np.full_like(ss,-.3),np.full_like(ss,x),1) for x in(-24,24)],1); mesh('river',Z.reshape(-1,3),np.array([[i*2,i*2+1,i*2+2] for i in range(len(ss)-1)]+[[i*2+1,i*2+3,i*2+2] for i in range(len(ss)-1)]),wt)
gs=np.arange(s0,s1,1.); go_=(np.arange(56)+.5)/56*56-28; ny=len(go_); X=np.stack([world(gs,floor(gs,np.full_like(gs,x))+.12 if DRY else np.full_like(gs,-.24),np.full_like(gs,x),1) for x in go_],1).reshape(-1,3); F=np.array([[i*ny+j,i*ny+j+1,(i+1)*ny+j] for i in range(len(gs)-1) for j in range(ny-1)]+[[i*ny+j+1,(i+1)*ny+j+1,(i+1)*ny+j] for i in range(len(gs)-1) for j in range(ny-1)]); o=mesh('recv',X,F,mat('fr',((.78,)*3 if ICE else (.30,.265,.21))) if DRY else wt)
su=np.array(J['sun']); W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; N=W.node_tree; sk=N.nodes.new('ShaderNodeTexSky'); sk.sun_elevation=math.asin(su[1]); sk.sun_rotation=math.atan2(su[0],-su[2]); sk.altitude=2200; sk.sun_disc=False; N.links.new(sk.outputs[0],N.nodes['Background'].inputs[0])
o.data.color_attributes.new('L','FLOAT_COLOR','POINT'); o.data.color_attributes.active_color=o.data.color_attributes['L']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
sc.cycles.max_bounces=4; sc.cycles.diffuse_bounces=4; bk=sc.render.bake; bk.target='VERTEX_COLORS'; bk.margin=0; bk.use_pass_color=False
def go(sp,d,i):
    sc.cycles.samples=sp; bk.use_pass_direct=d; bk.use_pass_indirect=i; bpy.ops.object.bake(type='DIFFUSE'); a=np.empty(len(o.data.vertices)*4,'f4'); o.data.color_attributes['L'].data.foreach_get('color',a); return a.reshape(-1,4)[:,:3].copy()
# the sun alone, against a black sky, so the two can be told apart
print('built',len(B),len(X),round(time.time()-t0),flush=True)
import mathutils
N.links.clear(); N.links.new(N.nodes['Background'].outputs[0],N.nodes['World Output'].inputs[0]); N.nodes['Background'].inputs[0].default_value=(1,1,1,1); N.nodes['Background'].inputs[1].default_value=1
R_={}; R_['sky']=go(spp,True,True).mean(1); print('sky',round(time.time()-t0),np.percentile(R_['sky'],[25,50,75]).round(2),flush=True); N.nodes['Background'].inputs[1].default_value=0
su_l=bpy.data.lights.new('s','SUN'); su_l.energy=math.pi; su_l.angle=.012; so=bpy.data.objects.new('s',su_l); sc.collection.objects.link(so); me=o.data; nn=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
M_=np.array(J['sun'])
for nm,el,az in(('noon',math.degrees(math.asin(M_[1])),math.degrees(math.atan2(M_[0],-M_[2]))),('set',17,248),('rise',24,75)):
    e_,a_=math.radians(el),math.radians(az); d=np.array([math.sin(a_)*math.cos(e_),math.cos(a_)*math.cos(e_),math.sin(e_)]); so.rotation_euler=mathutils.Vector(d).to_track_quat('Z','Y').to_euler()
    R_[nm+'_b']=go(spp*3//4,False,True).mean(1); R_[nm+'_s']=go(6,True,False)[:,0]; R_[nm+'_n']=np.maximum(0,nn@d); print(nm,round(time.time()-t0),np.percentile(R_[nm+'_b'],[50,75,95]).round(3),(R_[nm+'_s']>.1).mean().round(2),flush=True)
np.savez(HERE+f'/{os.environ["OUT"]}/w{int(s0)}.npz',**R_)
