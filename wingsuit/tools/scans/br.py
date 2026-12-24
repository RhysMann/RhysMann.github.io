import numpy as np,cv2,json,time
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
g=json.load(open('fir_tree_01/fir_tree_01.gltf')); B=[np.memmap('fir_tree_01/'+b['uri'],'u1','r') for b in g['buffers']]
def acc(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t={5126:'f4',5125:'u4',5123:'u2'}[a['componentType']];n={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);return np.array(B[v['buffer']][o:o+a['count']*n*np.dtype(t).itemsize]).view(t).reshape(-1,n)
def load(k):
    r={}
    for nd in g['nodes']:
        if 'mesh' in nd and nd['name'][12]==k:
            for p in g['meshes'][nd['mesh']]['primitives']:
                r[g['materials'][p['material']]['name'][12:]]=(acc(p['attributes']['POSITION']),acc(p['attributes']['TEXCOORD_0']),acc(p['indices']).reshape(-1,3))
    return r
def comps(P,I,weld):
    q=np.unique(np.round(P,4),axis=0,return_inverse=True)[1].ravel() if weld else np.arange(len(P)); J=q[I]; n=q.max()+1
    c,l=connected_components(coo_matrix((np.ones(len(J)*2,'i1'),(np.r_[J[:,0],J[:,1]],np.r_[J[:,1],J[:,2]])),(n,n)),False); return c,l[q]
def branches(k):
    m=load(k); P,U,I=m['bark']; c,l=comps(P,I,True)
    ext=np.array([np.ptp(P[l==i],axis=0) for i in range(c)]); L=np.linalg.norm(ext,axis=1)
    big=np.where((L>1.1)&(np.hypot(ext[:,0],ext[:,2])>.7))[0]
    # drop the leader / anything as wide as the trunk
    pts=[P[l==b] for b in big]; T=cKDTree(np.concatenate(pts)); own=np.concatenate([np.full(len(p),i) for i,p in enumerate(pts)])
    # small stalks join the nearest main branch, needles join the nearest stalk
    sm=np.array([P[l==i][np.argmin(T.query(P[l==i])[0])] for i in range(c)]); sd,si=T.query(sm); so=np.where(sd<.15,own[si],-1); so[big]=np.arange(len(big))
    S=cKDTree(P); tP,tU,tI=m['twig']; ce=tP[tI].mean(1); d,j=S.query(ce,workers=-1); to=np.where(d<.5,so[l[j]],-1)
    return m,big,pts,l,so,to
if __name__=='__main__':
    t=time.time(); m,big,pts,l,so,to=branches('a'); print(len(big),time.time()-t)
    n=np.bincount(to[to>=0],minlength=len(big)); print(sorted(n)[::-1][:20])
    P,U,I=m['twig']; o=np.argsort(-n)[:12]; S=[]
    tex=cv2.imread('fir_tree_01/textures/fir_tree_01_twig_diff_1k.jpg')
    for b in o:
        T=I[to==b]; V=P[T]; p=pts[b]; ax=p[np.argsort(np.hypot(p[:,0],p[:,2]))]; r=ax[:30].mean(0); e=ax[-30:].mean(0); X=e-r; Ln=np.linalg.norm(X); X/=Ln; Z=np.cross(X,[0,1,0]); Z/=np.linalg.norm(Z); Y=np.cross(Z,X)
        im=np.full((300,500,3),200,'u1'); Q=V-r; s=460/(Ln*1.25); q=np.stack([20+Q@X*s,150+Q@Z*s],-1); dep=(Q@Y).mean(1); uv=U[T].mean(1)%1; col=tex[(uv[:,1]*1023).astype(int),(uv[:,0]*1023).astype(int)]
        for k in np.argsort(dep): cv2.fillConvexPoly(im,(q[k]*16).astype('i4'),col[k].tolist(),cv2.LINE_AA,4)
        cv2.putText(im,f'{b} L{Ln:.1f} n{n[b]}',(5,290),0,.5,(0,0,255)); S.append(im)
    cv2.imwrite('v.png',np.vstack([np.hstack(S[i*3:i*3+3]) for i in range(4)])); print(time.time()-t)
