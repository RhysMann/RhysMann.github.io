"""Loads the game's finest flying pilot into Blender with real cloth, carbon and mirror materials. three.js axes (x, y up, -z ahead) -> blender (x, -z, y)."""
import bpy,numpy as np,os
A='/home/user/RhysMann.github.io/wingsuit/assets/'; HERE=os.path.dirname(os.path.abspath(__file__))
def load(sc,name='flyer.bin',cols=None):
    b=open(A+name,'rb').read(); nv,ni=np.frombuffer(b,'<u4',2); o=8; r=[]
    for t,k in(('<i2',3),('<i2',2),('i1',3),('u1',1),('u1',1),('u1',1)): a=np.frombuffer(b,t,nv*k,o).reshape(nv,k); o+=a.nbytes; r.append(a)
    I=np.frombuffer(b,'<u4',ni,(o+3)//4*4).reshape(-1,3).astype('i8'); P=r[0]/25000.; L=r[1]/25000.; N=r[2]/127.; m=r[3][:,0].astype('f4'); S=r[5][:,0]/255.; ao=r[4][:,0]/255.
    # the game's helmet sits last in the file: swap it for the fine one
    mx=np.maximum.accumulate(I.max(1)); mn=np.minimum.accumulate(I.min(1)[::-1])[::-1]; cut=np.flatnonzero(mx[:-1]<mn[1:])+1; cut=cut[np.argmin(abs(len(I)-cut-46000))]; n0=int(mn[cut]); h=np.load(HERE+'/helmet_hi.npz'); first=I.min(1)>=n0; print('body',n0,'of',nv,'helmet tris',first.sum())
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    J=I[~first]; _,u=np.unique(np.round(P[:n0]*8000).astype(int),axis=0,return_inverse=True); u=u.ravel(); g=u[J]; k=u.max()+1; lab=cc(coo_matrix((np.ones(len(g)*2),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,2]])),shape=(k,k)))[1][u]; cnt=np.bincount(lab)
    kill=[]
    for q in np.flatnonzero(cnt<4000):
        w=lab==q; c=P[:n0][w].mean(0); e=np.ptp(P[:n0][w],axis=0)
        if os.environ.get('PIECES'): print(q,cnt[q],'mat',m[:n0][w][0],c.round(2),e.round(2))
        if m[:n0][w][0]==4 and abs(c[0])<.3 and e[0]>.3 or m[:n0][w][0] in(4,6) and .08<abs(c[0])<.2 and c[1]<0: kill.append(q)
    J=J[~np.isin(lab[J[:,0]],kill)]
    P=np.r_[P[:n0],h['P']]; L=np.r_[L[:n0],h['L']]; N=np.r_[N[:n0],h['N']]; m=np.r_[m[:n0],h['M']]; S=np.r_[S[:n0],np.ones(len(h['P']))]; ao=np.r_[ao[:n0],h['A']]; I=np.r_[J,h['I']+n0]; nv=len(P); ni=I.size
    me=bpy.data.meshes.new('p'); me.vertices.add(nv); X=np.stack([P[:,0],-P[:,2],P[:,1]],1); me.vertices.foreach_set('co',X.astype('f4').ravel()); me.loops.add(ni); me.loops.foreach_set('vertex_index',I.astype('i4').ravel()); me.polygons.add(len(I)); me.polygons.foreach_set('loop_start',np.arange(0,ni,3,dtype='i4')); me.update()
    me.polygons.foreach_set('use_smooth',np.ones(len(I),bool)); Nb=np.stack([N[:,0],-N[:,2],N[:,1]],1); Nb/=np.linalg.norm(Nb,axis=1,keepdims=True)+1e-9; me.normals_split_custom_set_from_vertices(Nb.astype('f4'))
    gear=((m>.5)&(m<2.5))|(m>7.5); P0=np.stack([L[:,0],P[:,1],L[:,1]],1)
    def at(n,t,v,k): a=me.attributes.new(n,t,'POINT'); a.data.foreach_set(k,v.astype('f4').ravel())
    at('P0','FLOAT_VECTOR',P0,'vector'); at('M','FLOAT',m,'value'); at('seam','FLOAT',S,'value'); at('ao','FLOAT',ao,'value')
    ob=bpy.data.objects.new('pilot',me); sc.collection.objects.link(ob); me.materials.append(mat(cols)); return ob
def mat(cols=None):
    m=bpy.data.materials.new('suit'); m.use_nodes=True; N=m.node_tree.nodes; K=m.node_tree.links; p=N['Principled BSDF']
    s=N.new('ShaderNodeScript'); s.mode='EXTERNAL'; s.filepath=HERE+'/suit.osl'; s.update() if hasattr(s,'update') else None
    for n_,c_ in zip(('C1','C2','C3'),cols or ()): s.inputs[n_].default_value=(*c_,1)
    for n,i,k in(('P0','P0','Vector'),('M','M','Fac'),('seam','seam','Fac')): a=N.new('ShaderNodeAttribute'); a.attribute_name=n; K.new(a.outputs[k],s.inputs[i])
    b=N.new('ShaderNodeBump'); b.inputs['Distance'].default_value=1.; b.inputs['Strength'].default_value=1.; K.new(s.outputs['H'],b.inputs['Height'])
    # the draped folds, solved finer than the mesh
    c=np.load(HERE+'/../cloth.npy').astype('f4'); im=bpy.data.images.new('cloth',500,500,float_buffer=True,is_data=True); q=np.ones((500,500,4),'f4'); q[...,:3]=((c-c.min())/(c.max()-c.min()))[...,None]; im.pixels.foreach_set(q.ravel()); im.pack()
    a=N.new('ShaderNodeAttribute'); a.attribute_name='P0'; v=N.new('ShaderNodeVectorMath'); v.operation='MULTIPLY_ADD'; v.inputs[1].default_value=(.5,.5,.5); v.inputs[2].default_value=(.5,.5,.5); K.new(a.outputs['Vector'],v.inputs[0]); sx=N.new('ShaderNodeSeparateXYZ'); K.new(v.outputs[0],sx.inputs[0]); cb=N.new('ShaderNodeCombineXYZ'); K.new(sx.outputs[0],cb.inputs[0]); K.new(sx.outputs[2],cb.inputs[1])
    t=N.new('ShaderNodeTexImage'); t.image=im; t.interpolation='Cubic'; K.new(cb.outputs[0],t.inputs[0]); b2=N.new('ShaderNodeBump'); b2.inputs['Distance'].default_value=float(c.max()-c.min()); K.new(t.outputs[0],b2.inputs['Height'])
    lt=N.new('ShaderNodeMath'); lt.operation='LESS_THAN'; lt.inputs[1].default_value=.5; aM=N.new('ShaderNodeAttribute'); aM.attribute_name='M'; K.new(aM.outputs['Fac'],lt.inputs[0]); K.new(lt.outputs[0],b2.inputs['Strength']); K.new(b2.outputs[0],b.inputs['Normal']); K.new(b.outputs[0],p.inputs['Normal'])
    for o,i in(('Col','Base Color'),('Rough','Roughness'),('Metal','Metallic'),('Coat','Coat Weight'),('Sheen','Sheen Weight')): K.new(s.outputs[o],p.inputs[i])
    p.inputs['Coat Roughness'].default_value=.05; p.inputs['Sheen Roughness'].default_value=.4
    # thin nylon: a little of the sun glows through
    tr=N.new('ShaderNodeBsdfTranslucent'); K.new(s.outputs['Col'],tr.inputs[0]); K.new(b.outputs[0],tr.inputs['Normal']); mx=N.new('ShaderNodeMixShader'); K.new(s.outputs['Trans'],mx.inputs[0]); K.new(p.outputs[0],mx.inputs[1]); K.new(tr.outputs[0],mx.inputs[2]); K.new(mx.outputs[0],N['Material Output'].inputs[0]); return m
