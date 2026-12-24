# scan -> welded, upright, front towards +d ; four detail levels as split-vertex arrays (u along, h up, d out, uv)
import bpy,sys,numpy as np,time
n=sys.argv[1]; L=[int(x) for x in sys.argv[2].split(',')]; t=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{n}/{n}.gltf')
M=[o for o in bpy.context.scene.objects if o.type=='MESH']; bpy.ops.object.select_all(action='DESELECT')
for o in M: o.select_set(True)
bpy.context.view_layer.objects.active=M[0]
if len(M)>1: bpy.ops.object.join()
o=bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.object.mode_set(mode='OBJECT')
for k,tr in enumerate(L):
    c=len(o.data.polygons)
    if tr<c: m=o.modifiers.new('d','DECIMATE'); m.ratio=tr/c; bpy.ops.object.modifier_apply(modifier='d')
    me=o.data; me.calc_loop_triangles(); T=np.empty(len(me.loop_triangles)*3,'i4'); me.loop_triangles.foreach_get('loops',T); V=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',V); P=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); U=np.empty(len(me.loops)*2,'f4'); me.uv_layers[0].data.foreach_get('uv',U); U=U.reshape(-1,2)
    vi=V[T]; key=np.c_[vi,np.round(U[T]*65535).astype('i4')]; _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    p=P[vi[first]]; np.savez(f'pc/{n}_{k}.npz',P=np.c_[p[:,0],p[:,2],-p[:,1]].astype('f4'),U=U[T][first],I=inv.reshape(-1,3).astype('u4'),W=vi[first].astype('u4')); print(n,k,len(inv)//3,len(first),round(time.time()-t),flush=True)
