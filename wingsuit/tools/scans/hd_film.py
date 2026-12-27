import os; HERE=os.path.dirname(os.path.abspath(__file__))
import bpy,sys,numpy as np,json,math,time,mathutils
from hd_layout import *
out,W0,H0,SPP=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); cs=float(sys.argv[5]) if len(sys.argv)>5 else .4; t0=time.time(); DET=os.environ.get('DET')
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'
b=lambda X:np.stack([X[...,0]-1800,-X[...,2],X[...,1]-2250],-1) # game -> blender, near the origin
def mesh(name,X,I,U=None,mat=None,smooth=True):
    me=bpy.data.meshes.new(name); me.vertices.add(len(X)); me.vertices.foreach_set('co',b(X).astype('f4').ravel()); me.loops.add(I.size); me.loops.foreach_set('vertex_index',I.astype('i4').ravel()); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start',np.arange(0,I.size,3,dtype='i4')); 
    if U is not None: me.uv_layers.new().data.foreach_set('uv',U[I.ravel()].astype('f4').ravel())
    me.update(); me.validate(); 
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(len(I),bool))
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
DT=sorted(x for x in os.listdir(HERE+'/../rk') if x.endswith('_d.jpg'))
def det(N,L,h,p,sc=.32):
    # close grain: a tiling rock scan laid on from three sides, kept neutral so the big photo keeps its colour
    im=N.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(HERE+'/../rk/'+DET); im.projection='BOX'; im.projection_blend=.35; im.image.colorspace_settings.name='Non-Color'; g=N.new('ShaderNodeNewGeometry'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(sc,)*3; L.new(g.outputs['Position'],mp.inputs[0]); L.new(mp.outputs[0],im.inputs[0]); bw=N.new('ShaderNodeRGBToBW'); L.new(im.outputs[0],bw.inputs[0])
    r=N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=.15; r.inputs['From Max'].default_value=.75; r.inputs['To Min'].default_value=.45; r.inputs['To Max'].default_value=1.5; L.new(bw.outputs[0],r.inputs[0]); mx=N.new('ShaderNodeVectorMath'); mx.operation='SCALE'; L.new(h.outputs[0],mx.inputs[0]); L.new(r.outputs[0],mx.inputs['Scale']); L.new(mx.outputs[0],p.inputs['Base Color'])
    b=N.new('ShaderNodeBump'); b.name='Bump'; b.inputs['Strength'].default_value=.7; b.inputs['Distance'].default_value=.06; L.new(bw.outputs[0],b.inputs['Height'])
def rock(n,tint,sat):
    m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; d=N.new('ShaderNodeTexImage'); d.image=bpy.data.images.load(HERE+f'/hi/{n}_diff_4k.jpg'); h=N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=sat; h.inputs['Value'].default_value=tint; L.new(d.outputs[0],h.inputs['Color']); det(N,L,h,p); p.inputs['Roughness'].default_value=.85
    q=N.new('ShaderNodeTexImage'); q.image=bpy.data.images.load(HERE+f'/hi/{n}_nor_gl_4k.jpg'); q.image.colorspace_settings.name='Non-Color'; k=N.new('ShaderNodeNormalMap'); L.new(q.outputs[0],k.inputs['Color']); L.new(k.outputs[0],p.inputs['Normal']); b2=N['Bump']; L.new(k.outputs[0],b2.inputs['Normal']); L.new(b2.outputs[0],p.inputs['Normal']); return m
M={'coastal_cliff_02':rock('coastal_cliff_02',1.05,.75),'namaqualand_cliff_02':rock('namaqualand_cliff_02',1.0,.38),'coastal_cliff_04':rock('coastal_cliff_04',1.05,.7)}
tr=min(J['tr'],key=lambda r:abs(r[8]-cs)); s=S[tr[0]]; a,z=s-60,s+330
for i,p in enumerate(pieces(7980,8920)):
    w=FC[p['k']][2]*p['sc']/2
    if p['s']+w<a or p['s']-w>z: continue
    d=abs(p['s']-s-20); X,U,I,_=place(p,0 if d<90 and p['h']<50 else 1 if d<200 else 2); mesh(f'c{i}',X,I,U,M[p['k']])
# dark rock behind, so no sky shows through a gap
fill=bpy.data.materials.new('f'); fill.use_nodes=True; fill.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.07,.065,.06,1); fill.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=1
ss=np.arange(a-40,z+40,6.); hs=np.r_[-6:96:6.]; 
for sd in(0,1):
    q=C(ss); G=np.stack([world(ss,np.full_like(ss,h),q[:,6 if sd else 5]+lean(ss,np.full_like(ss,h))+10,sd) for h in hs],1); k=len(hs); id=np.array([[i*k+j,i*k+j+1,(i+1)*k+j] for i in range(len(ss)-1) for j in range(k-1)]+[[i*k+j+1,(i+1)*k+j+1,(i+1)*k+j] for i in range(len(ss)-1) for j in range(k-1)]); mesh(f'fill{sd}',G.reshape(-1,3),id,None,fill)
# river
w=bpy.data.materials.new('w'); w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; p=N['Principled BSDF']; p.inputs['Base Color'].default_value=(.045,.145,.135,1); p.inputs['Roughness'].default_value=.06; p.inputs['IOR'].default_value=1.333
n1=N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=.55; n1.inputs['Detail'].default_value=6; n1.inputs['Roughness'].default_value=.62; tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],n1.inputs['Vector']); bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.55; bu.inputs['Distance'].default_value=.5; L.new(n1.outputs[0],bu.inputs['Height']); L.new(bu.outputs[0],p.inputs['Normal'])
G=np.stack([world(ss,np.full_like(ss,-.3),np.full_like(ss,o),1) for o in(-24,24)],1); id=np.array([[i*2,i*2+1,i*2+2] for i in range(len(ss)-1)]+[[i*2+1,i*2+3,i*2+2] for i in range(len(ss)-1)]); mesh('river',G.reshape(-1,3),id,None,w)
# sun and sky at the game's own angle
su=np.array(J['sun']); W=bpy.data.worlds.new('w'); sc.world=W; W.use_nodes=True; sk=W.node_tree.nodes.new('ShaderNodeTexSky'); el=math.asin(su[1]); az=math.atan2(su[0],-su[2]); sk.sun_elevation=el; sk.sun_rotation=az; sk.altitude=2200; W.node_tree.links.new(sk.outputs[0],W.node_tree.nodes['Background'].inputs[0]); W.node_tree.nodes['Background'].inputs[1].default_value=1
_,x,y,zz,yaw,gam,bank,v,_=tr; f=np.array([math.sin(yaw)*math.cos(gam),math.sin(gam),-math.cos(yaw)*math.cos(gam)]); P=np.array([x,y,zz]); cp=P-f*4.3+[0,1.06,0]; tg=P+f*16+[0,.9,0]
cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(cam); sc.camera=cam; bb=lambda X:mathutils.Vector(b(np.array(X)).tolist()); cam.location=bb(cp); R=(bb(tg)-bb(cp)).to_track_quat('-Z','Y'); cam.rotation_euler=(R@mathutils.Quaternion((0,0,1),-bank*.36)).to_euler(); cd.sensor_fit='VERTICAL'; cd.angle=math.radians(82); cd.clip_end=5000; cd.clip_start=.1
sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.cycles.max_bounces=5; sc.cycles.diffuse_bounces=4; sc.cycles.transmission_bounces=0; sc.cycles.use_adaptive_sampling=True; sc.render.resolution_x=W0; sc.render.resolution_y=H0; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=float(sys.argv[6]) if len(sys.argv)>6 else -3.2; sc.render.use_persistent_data=False
sc.render.filepath=HERE+'/'+out; print('built',round(time.time()-t0),sum(len(o.data.polygons) for o in sc.objects if o.type=='MESH')); bpy.ops.render.render(write_still=True); print('done',round(time.time()-t0))
