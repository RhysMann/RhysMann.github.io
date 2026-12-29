# Scanned stones, a fallen trunk and dead branches, thinned with Blender and packed on one picture. Run beside the unpacked Poly Haven glTFs: debris.py <hd folder>
import bpy,sys,numpy as np,struct,gzip,os
from PIL import Image
A=sys.argv[-1]; SETS=[('rock_moss_set_01',260,0),('rock_moss_set_02',260,1),('dead_tree_trunk_02',900,2),('dry_branches_medium_01',620,3)]; T=1024; out=[];P=[];I=[]; C=np.zeros((2*T,2*T,4),'u1'); N=np.zeros((2*T,2*T,3),'u1')
for name,tris,cell in SETS:
    ox,oy=cell%2,cell//2; tx=lambda k:Image.open([f'{name}/textures/{x}' for x in os.listdir(name+'/textures') if k in x][0]).convert('RGB').resize((T,T),3)
    d=np.asarray(tx('_diff_')); n=np.asarray(tx('_nor_gl_')); has=[x for x in os.listdir(name+'/textures') if '_arm_' in x]; ao=np.asarray(tx('_arm_'))[...,0] if has else np.full((T,T),235,'u1')
    C[oy*T:oy*T+T,ox*T:ox*T+T]=np.dstack([d,ao]); N[oy*T:oy*T+T,ox*T:ox*T+T]=n
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{name}/{name}.gltf')
    for o in sorted((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:o.name):
        w=o.modifiers.new('w','WELD'); w.merge_threshold=1e-5; m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,tris/len(o.data.polygons)); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); uv=e.uv_layers.active.data; M=np.array(o.matrix_world); V={};pos=[];ix=[]
        for t in e.loop_triangles:
            for l,v in zip(t.loops,t.vertices):
                u=tuple(round(x,5) for x in uv[l].uv); k=(v,u)
                if k not in V: V[k]=len(pos); pos.append((*e.vertices[v].co,*e.vertices[v].normal,*u))
                ix.append(V[k])
        a=np.array(pos,'f4'); x=a[:,:3]@M[:3,:3].T.astype('f4'); q=a[:,3:6]@M[:3,:3].T.astype('f4'); x=x[:,[0,2,1]]*[1,1,-1]; q=q[:,[0,2,1]]*[1,1,-1]
        lo,hi=x.min(0),x.max(0); c=(lo+hi)/2; r=max(hi[0]-lo[0],hi[2]-lo[2])/2; x=(x-[c[0],lo[1],c[2]])/r
        if hi[2]-lo[2]>hi[0]-lo[0]: x=x[:,[2,1,0]]*[1,1,-1]; q=q[:,[2,1,0]]*[1,1,-1] # long side along x
        u=a[:,6:]; print(o.name,len(a),len(ix)//3,'uv',u.min(0).round(2),u.max(0).round(2),'h/r',round(float(x[:,1].max()),2)); u=np.clip(u,.002,.998); u=np.stack([(u[:,0]+ox)/2,(1-u[:,1]+oy)/2],1)
        g=np.concatenate([x,q/np.linalg.norm(q,axis=1,keepdims=True),u],1).astype('<f4'); out.append((len(g),len(ix),cell)); P.append(g); I.append(np.array(ix,'<u2'))
b=struct.pack('<I',len(out))+b''.join(struct.pack('<III',*q) for q in out)+b''.join(g.tobytes() for g in P)+b''.join(i.tobytes() for i in I)
gzip.GzipFile(filename='',fileobj=open(A+'/debris.bin','wb'),mode='wb',compresslevel=9,mtime=0).write(b)
Image.fromarray(C).save(A+'/debris_d.webp',quality=82,method=6,exact=True); Image.fromarray(N).save(A+'/debris_n.webp',quality=80,method=6)
