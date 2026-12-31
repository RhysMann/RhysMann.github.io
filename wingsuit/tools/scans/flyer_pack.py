"""flyer.npz -> assets/flyer*.bin, with the soft shadow of every fold (occlusion, Cycles) baked per vertex."""
import bpy,sys,struct,numpy as np
z=np.load(sys.argv[1]);V,F,M,L,S=z['V'],z['F'],z['M'],z['L'],z['S']
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=48;sc.world=bpy.data.worlds.new('w');sc.world.light_settings.distance=.35
me=bpy.data.meshes.new('p');me.from_pydata(np.c_[V[:,0],-V[:,2],V[:,1]].tolist(),[],F.tolist());me.polygons.foreach_set('use_smooth',np.ones(len(F),bool));o=bpy.data.objects.new('p',me);sc.collection.objects.link(o);me.materials.append(bpy.data.materials.new('m'));me.color_attributes.new('A','FLOAT_COLOR','POINT');me.color_attributes.active_color=me.color_attributes['A'];o.select_set(True);bpy.context.view_layer.objects.active=o
sc.render.bake.target='VERTEX_COLORS';bpy.ops.object.bake(type='AO');a=np.empty(len(me.vertices)*4,'f4');me.color_attributes['A'].data.foreach_get('color',a);ao=a.reshape(-1,4)[:,0]
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V);[np.add.at(N,F[:,i],fn) for i in range(3)];N=np.where(np.linalg.norm(z['N'],axis=1,keepdims=True)>.5,z['N'],N) if 'N' in z.files else N;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
nv=len(V);b=struct.pack('<II',nv,F.size)+np.round(V*25000).astype('<i2').tobytes()+np.round(L*25000).astype('<i2').tobytes()+np.round(N*127).astype('i1').tobytes()+M.astype('u1').tobytes()+np.round(np.clip(ao,0,1)*255).astype('u1').tobytes()+np.round(np.clip(S/.03,0,1)*255).astype('u1').tobytes()
b+=b'\0'*(-len(b)%4)+F.astype('<u4').tobytes();open(sys.argv[2],'wb').write(b);print('packed',nv,len(F),len(b)//1000,'KB ao',np.percentile(ao,[5,50,95]).round(2))
