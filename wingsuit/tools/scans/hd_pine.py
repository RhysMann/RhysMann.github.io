# scanned pines (Poly Haven pine_tree_01, CC0) into light game trees: curved needle cards, a rebuilt trunk, thinned limbs, baked shade
import sys,struct,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as CC
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
rng=np.random.default_rng(3); out=[]
def comps(V,I):
    key=np.unique(np.round(V*2000).astype('i8'),axis=0,return_inverse=True)[1].ravel(); K=key[I]; n=key.max()+1
    e=np.concatenate([K[:,[0,1]],K[:,[1,2]]]); _,l=CC(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False); return np.unique(l[K[:,0]],return_inverse=True)[1].ravel()
def decimate(V,I,U,ratio):
    m=bpy.data.meshes.new('d'); used,J=np.unique(I,return_inverse=True); m.from_pydata(V[used].tolist(),[],J.reshape(-1,3).tolist()); u=m.uv_layers.new(); u.data.foreach_set('uv',U.reshape(-1).astype('f4')) if len(m.loops)==len(I)*3 else None
    o=bpy.data.objects.new('d',m); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o; md=o.modifiers.new('x','DECIMATE'); md.ratio=ratio; md.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); v=np.array([q.co[:] for q in e.vertices]); t=np.array([q.vertices[:] for q in e.loop_triangles]); lp=np.array([q.loops[:] for q in e.loop_triangles]); uu=np.array([q.uv[:] for q in e.uv_layers[0].data])[lp]; bpy.data.objects.remove(o); return v,t,uu
def build(k,lite):
    z=np.load(f'sc/pine_{k}2.npz',allow_pickle=True); V=z['V'].astype(float); I=z['I']; M=z['M']; U=z['U'][0].reshape(-1,3,2); names=list(z['mats']); mid=lambda s:[i for i,n in enumerate(names) if s in n][0]; H=V[:,2].max()
    P=[];N=[];UV=[];K=[];F=[]; add=lambda p,n,u,b,f:(F.append(f+sum(map(len,P))),P.append(p),N.append(n),UV.append(u),K.append(np.full(len(p),b)))
    # trunk: centre and radius by height
    T=V[np.unique(I[M==mid('trunk')])]; hs=np.r_[-.3,.1,.35,.8,1.6,3.2,5.5,8,11,14,17,20]; hs=np.r_[hs[hs<H-1],H-.25]; S=6 if lite else 10; pr=[]
    for h in hs: q=T[np.abs(T[:,2]-h)<(.08 if h<1 else .4)]; q=q if len(q)>8 else T[np.argsort(np.abs(T[:,2]-h))[:60]]; c=(q[:,:2].min(0)+q[:,:2].max(0))/2 if h>1 else np.median(T[(T[:,2]>.6)&(T[:,2]<1.2)][:,:2],0); pr.append((c,np.median(np.linalg.norm(q[:,:2]-c,axis=1))))
    r1=pr[4][1]; pr=[(c,min(r,r1*w)) for (c,r),w in zip(pr,[2.3,1.9,1.45,1.18]+[9]*20)]
    a=np.linspace(0,2*np.pi,S+1); p=np.concatenate([np.c_[c[0]+np.cos(a)*r*1.02,c[1]+np.sin(a)*r*1.02,np.full(S+1,h)] for (c,r),h in zip(pr,hs)]); f=np.array([t for i in range(len(hs)-1) for j in range(S) for q in [i*(S+1)+j] for t in((q,q+1,q+S+1),(q+1,q+S+2,q+S+1))]); add(p,np.tile(np.c_[np.cos(a),np.sin(a),a*0+.05],(len(hs),1)),np.c_[np.tile(a/6.2832*1.0,len(hs)),p[:,2]/1.2],1,f); ax=np.array([c for c,_ in pr]); cen=lambda h:np.c_[np.interp(h,hs,ax[:,0]),np.interp(h,hs,ax[:,1])]
    # limbs and dead branches
    for nm,rt in(('pine_tree_01_bark',.03 if lite else .06),('dead',.08 if lite else .16)):
        w=M==[i for i,n in enumerate(names) if n==nm or (nm=='dead' and 'dead' in n)][0]; J=I[w]; u=U[w]; c=comps(V,J)
        if lite: # the big ones only
            sz=np.zeros(c.max()+1); lo=np.full((len(sz),3),9e9); hi=-lo; np.minimum.at(lo,c,V[J].min(1)); np.maximum.at(hi,c,V[J].max(1)); sz=np.linalg.norm(hi-lo,axis=1); g=sz[c]>(1.3 if nm!='dead' else .9); J=J[g]; u=u[g]
        v,t,uu=decimate(V,J,u,rt); ed=np.linalg.norm(v[t]-v[t[:,[1,2,0]]],axis=2); al=np.linalg.norm(np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]),axis=1)/(ed.max(1)+1e-9); g=al<.11; t=t[g]; uu=uu[g]; n=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; vn=np.zeros_like(v); [np.add.at(vn,t[:,i],n) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-9
        vu=np.zeros((len(v),2)); vu[t.ravel()]=uu.reshape(-1,2); add(v,vn,vu,1,t)
    # needles: every scanned twig as one curved card laid through its own shape
    w=M==mid('twig'); q0=U.min(1); q1=U.max(1); w&=((q0[:,0]>.62)&(q0[:,1]>.46)&(q1[:,1]<.70))|((q1[:,0]<.25)&(q0[:,1]>.54)); J=I[w]; u=U[w]; c=comps(V,J); nc=c.max()+1; order=np.argsort(c,kind='stable'); st=np.searchsorted(c[order],np.arange(nc+1)); cnt=0; mn=np.full((nc,3),9e9); mx=-mn; np.minimum.at(mn,c,V[J].min(1)); np.maximum.at(mx,c,V[J].max(1)); un=np.full((nc,2),9e9); ux=-un; np.minimum.at(un,c,u.min(1)); np.maximum.at(ux,c,u.max(1)); ar=np.prod(np.sort(mx-mn,1)[:,1:],1)*((ux-un).min(1)>.02); kn=(520,430) if lite else (2100,1750); kn=kn[k!='a']; pick=np.argsort(-np.log(rng.random(nc)+1e-12)/(ar**1.3+1e-9))[:kn]; big=min(2.3,(ar.sum()/ar[pick].sum())**.5*.86); print('area',np.percentile(ar[ar>0],[10,50,90]).round(3),'scale',round(big,2)); pick=set(pick.tolist())
    for q in range(nc):
        r=order[st[q]:st[q+1]]; pp=V[J[r]].reshape(-1,3); uv=u[r].reshape(-1,2); ext=np.ptp(uv,axis=0)
        if q not in pick or ext.min()<.02: continue
        b0=uv.min(0); s=(uv-b0)/ext; A=np.c_[np.ones(len(s)),s,s[:,0]**2,s[:,1]**2,s[:,0]*s[:,1]]; reg=A.T@A+np.eye(6)*np.array([0,1e-3,1e-3,.02,.02,.02])*len(s)*.2; X=np.linalg.solve(reg,A.T@pp)
        gx=[0,.5,1]; gy=[0,1]; G=np.array([(x,y) for y in gy for x in gx]); Q=np.c_[np.ones(len(G)),G,G[:,0]**2,G[:,1]**2,G[:,0]*G[:,1]]@X
        d0=np.linalg.norm(pp[:,:2]-cen(pp[:,2]),axis=1); root=pp[d0.argmin()]; Q=root+(Q-root)*(big*rng.uniform(.94,1.06)); m=Q.mean(0); rad=np.r_[m[:2]-cen(m[2:3])[0],0]; rad/=np.linalg.norm(rad)+1e-9; nn=np.tile(rad*.62+[0,0,.62],(len(Q),1))+(Q-m)*.35; nn/=np.linalg.norm(nn,axis=1,keepdims=True)
        w3=3; f=np.array([t for y in range(len(gy)-1) for x in range(2) for i in [y*w3+x] for t in((i,i+1,i+w3),(i+1,i+w3+1,i+w3))]); add(Q,nn,b0+G*ext,0,f); cnt+=1
    P,N,UV,K,F=map(np.concatenate,(P,N,UV,K,F))
    # shade: how much sky each point sees through the crown
    g=J; tree=BVHTree.FromPolygons(V.tolist(),g[::2].tolist()); D=rng.normal(size=(14,3)); D/=np.linalg.norm(D,axis=1,keepdims=True); D[:,2]=np.abs(D[:,2])*.8+.05; D/=np.linalg.norm(D,axis=1,keepdims=True); ao=np.zeros(len(P)); key,inv=np.unique(np.round(P*4),axis=0,return_inverse=True); inv=inv.ravel(); val=[]
    for p in key/4:
        t=0
        for d in D:
            o=Vector(p)+Vector(d)*.25; n=0
            while n<5:
                h=tree.ray_cast(o,Vector(d),9)
                if h[0] is None: break
                n+=1; o=h[0]+Vector(d)*.3
            t+=np.exp(-.42*n)
        val.append(t/len(D))
    ao=np.array(val)[inv]; ao=.18+.82*np.clip((ao-.12)/.75,0,1)
    sw=np.where(K>.5,.25,1)*np.linalg.norm(P[:,:2]-cen(P[:,2]),axis=1)/H; Y=lambda q:np.c_[q[:,0],q[:,2],-q[:,1]]
    print(k,lite,'H %.1f'%H,'verts',len(P),'tris',len(F),'cards',cnt,'ao',np.percentile(ao,[5,50,95]).round(2),'rad',np.abs(P[:,:2]).max().round(2),flush=True); return (Y(P)/H).astype('<f4'),(np.clip(Y(N),-1,1)*127).round().astype('i1'),UV.astype('<f4'),np.c_[K,ao,np.clip(sw*2,0,1)],F
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); hd=[];body=b''
    for lite in (0,1):
        for k in 'ac':
            P,N,U,K,F=build(k,lite); assert len(P)<65536; q=np.clip((P+[.25,.02,.25])/[.5,1.04,.5],0,1); uq=np.clip((U+1)/18 if 0 else U,-2,14)
            v=np.zeros(len(P),dtype=[('p','<u2',3),('n','i1',3),('k','u1',3),('u','<i2',2)]); v['p']=(q*65535).round(); v['n']=N; v['k']=(K*255).round(); v['u']=np.clip(U*2000,-32767,32767).round(); hd.append([len(P),len(F)*3]); body+=v.tobytes()+F.astype('<u2').tobytes()
            while len(body)%4: body+=b'\0'
    open('sc/pines.bin','wb').write(struct.pack('<8I',*sum(hd,[]))+body); print(hd,len(body)/1e6)
