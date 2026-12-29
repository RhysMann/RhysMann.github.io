import bpy,sys,numpy as np
bpy.ops.wm.open_mainfile(filepath=sys.argv[1],use_scripts=False)
for k in 'abc':
    for lod in (2,):
        m=bpy.data.objects['pine_tree_01_%s_LOD%d'%(k,lod)].data; m.calc_loop_triangles(); n=len(m.loop_triangles); V=np.empty(len(m.vertices)*3,'f4'); m.vertices.foreach_get('co',V); V=V.reshape(-1,3)
        I=np.empty(n*3,'i4'); m.loop_triangles.foreach_get('vertices',I); L=np.empty(n*3,'i4'); m.loop_triangles.foreach_get('loops',L); M=np.empty(n,'i4'); m.loop_triangles.foreach_get('material_index',M); U=[]
        at=[(a.name,a.data_type,a.domain) for a in m.attributes]
        for u in m.attributes:
            if u.domain=='CORNER' and u.data_type in('FLOAT2','FLOAT_VECTOR'): d=2 if u.data_type=='FLOAT2' else 3; a=np.empty(len(m.loops)*d,'f4'); u.data.foreach_get('vector',a); U.append(a.reshape(-1,d)[L][:,:2])
        N=np.empty(len(m.corner_normals)*3,'f4'); m.corner_normals.foreach_get('vector',N)
        print(k,lod,n,at,len(U),[(round(float(u.min()),2),round(float(u.max()),2)) for u in U],[(s.name,int((M==i).sum())) for i,s in enumerate(m.materials)],V.min(0),V.max(0)); np.savez('sc/pine_%s%d.npz'%(k,lod),V=V,I=I.reshape(-1,3),M=M,U=np.stack(U),N=N.reshape(-1,3)[L],mats=[s.name for s in m.materials])
