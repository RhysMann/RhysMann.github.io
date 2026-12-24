# Six scanned boulders, thinned with Blender for standing rocks. Run beside the unpacked rock_moss_set_01 glTF.
import bpy,sys,numpy as np,struct
A=sys.argv[-1]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='rock_moss_set_01/rock_moss_set_01.gltf'); out=[]; P=[];I=[];b=0
for o in sorted((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:o.name):
    bpy.context.view_layer.objects.active=o; m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,5200/len(o.data.polygons)); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); uv=e.uv_layers.active.data; M=np.array(o.matrix_world)
    V={};pos=[];ix=[]
    for t in e.loop_triangles:
        for l,v in zip(t.loops,t.vertices):
            u=tuple(round(x,5) for x in uv[l].uv); n=e.corner_normals[l].vector; k=(v,u)
            if k not in V: V[k]=len(pos); c=e.vertices[v].co; pos.append((*c,*n,*u))
            ix.append(V[k])
    a=np.array(pos,np.float32); x=a[:,:3]@M[:3,:3].T.astype('f4'); n=a[:,3:6]@M[:3,:3].T.astype('f4'); x=x[:,[0,2,1]]*[1,1,-1]; n=n[:,[0,2,1]]*[1,1,-1]
    lo,hi=x.min(0),x.max(0); c=(lo+hi)/2; h=(hi[1]-lo[1]); r=np.hypot(x[:,0]-c[0],x[:,2]-c[2]).max(); x=(x-[c[0],lo[1]+h*.12,c[2]])/[r,h*.88,r]; n=n*[r,h*.88,r]; n/=np.linalg.norm(n,axis=1,keepdims=True)
    g=np.concatenate([x,n,a[:,6:]],1).astype('<f4'); out.append((len(g),len(ix))); P.append(g); I.append(np.array(ix,'<u2')); print(o.name,out[-1],'r/h',round(r/h,2))
with open(A+'/rocks.bin','wb') as f:
    f.write(struct.pack('<I',len(out))); [f.write(struct.pack('<II',*q)) for q in out]
    for g in P: f.write(g.tobytes())
    for i in I: f.write(i.tobytes())
