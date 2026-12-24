# Grows Norway spruce branches out of single scanned shoots (Poly Haven fir_tree_01, CC0) and bakes them to card textures.
import numpy as np,cv2,sys
from scipy.spatial import cKDTree
import br
rng=np.random.default_rng(5)
m=br.load('b'); P,U,I=m['twig']; c,l=br.comps(P,I,False)
lo=np.full((c,3),9e9);hi=-lo.copy(); np.minimum.at(lo,l,P);np.maximum.at(hi,l,P); ext=np.linalg.norm(hi-lo,axis=1); st=np.where((ext>.22)&(ext<.5))[0]
tl=l[I[:,0]]; ce=P[I].mean(1); order=np.argsort(tl,kind='stable'); start=np.searchsorted(tl[order],np.arange(c+1))
tex=cv2.imread('fir_tree_01/textures/fir_tree_01_twig_diff_1k.jpg').astype('f4')
nd=np.where(ext<.2)[0]; base=np.zeros((c,3)); np.add.at(base,l,P); base/=np.bincount(l)[:,None]; T=cKDTree(base[nd])
shoots=[]
for s in rng.permutation(st)[:400]:
    V=P[l==s]; q=V-V.mean(0); w,e=np.linalg.eigh(q.T@q); 
    if np.sqrt(w[1]/w[2])>.05: continue                       # straight ones only
    X=e[:,2]; t=q@X; L=np.ptp(t); A=V.mean(0)+X*t.min(); 
    ids=nd[np.unique(np.concatenate(T.query_ball_point(A+X*np.linspace(0,L,14)[:,None],.045)).astype(int))]
    if len(ids)<90: continue
    # which end is the tip: needles lean towards it
    far=[]; 
    for k in ids[:60]:
        W=P[l==k] if False else P[I[order[start[k]:start[k+1]]].ravel()]; r=np.linalg.norm((W-A)-((W-A)@X)[:,None]*X,axis=1); far.append((W[r.argmax()]-W[r.argmin()])@X)
    if np.mean(far)<0: A=A+X*L; X=-X
    Y=np.cross(X,[.1,.9,.2]);Y/=np.linalg.norm(Y);Z=np.cross(X,Y); R=np.stack([X,Y,Z],1)
    tr=np.concatenate([order[start[k]:start[k+1]] for k in [s,*ids]]); col=tex[((U[I[tr]].mean(1)%1)[:,1]*1023).astype(int),((U[I[tr]].mean(1)%1)[:,0]*1023).astype(int)]
    shoots.append(((P[I[tr]]-A)@R/L,col,np.r_[np.ones(start[s+1]-start[s]),np.zeros(len(tr)-(start[s+1]-start[s]))],len(ids),L))
print(len(shoots)); shoots.sort(key=lambda s:-s[3]/s[4]); shoots=shoots[4:20]
def frame(X,up):
    X=X/np.linalg.norm(X); Y=np.cross(up,X); Y/=np.linalg.norm(Y)+1e-9; return np.stack([X,Y,np.cross(X,Y)],0)
def branch(seed,L=3.0,hang=.5):
    r=np.random.default_rng(seed); tris=[];cols=[]
    def put(p,d,ln):
        s=shoots[r.integers(len(shoots))]; F=frame(d,np.array([r.normal()*.5,r.normal()*.5,1.])); a=r.uniform(0,6.28); q=s[0].copy(); ca,sa=np.cos(a),np.sin(a); q[...,1],q[...,2]=q[...,1]*ca-q[...,2]*sa,q[...,1]*sa+q[...,2]*ca
        b=q.copy(); b[...,2]-=.10*q[...,0]**2; tris.append(b*np.array([ln,.30*1.0,.30*1.0])@F+p); cols.append(s[1]*r.uniform(.80,1.16)*np.array([r.uniform(.86,1.04),1,r.uniform(.94,1.08)]))
    def tube(pts,r0,r1):
        n=len(pts); 
        for i in range(n-1):
            F=frame(pts[i+1]-pts[i],np.array([0,0,1.])); a=np.linspace(0,2*np.pi,7); R0=r0+(r1-r0)*i/(n-1);R1=r0+(r1-r0)*(i+1)/(n-1)
            ra=np.outer(np.cos(a),F[1])+np.outer(np.sin(a),F[2]); A=pts[i]+ra*R0;B=pts[i+1]+ra*R1; t=np.concatenate([np.stack([A[:-1],A[1:],B[:-1]],1),np.stack([A[1:],B[1:],B[:-1]],1)]); tris.append(t); cols.append(np.tile(np.array([[52,66,84.]]),(len(t),1))*r.uniform(.7,1.1,(len(t),1)))
    x=np.linspace(0,1,20); wob=np.cumsum(r.normal(0,.012,20)); stem=np.stack([x*L,wob*L*.5,L*(.0*x)],1); tube(stem,.026,.005)
    at=lambda u:np.array([np.interp(u,x,stem[:,k]) for k in range(3)])
    u=.05
    while u<.985:
        for sd in (-1,1):
            w=L*.36*np.clip((u+.02)/.26,0,1)**.7*(1.03-u)**.62*r.uniform(.72,1.18); an=np.radians(r.uniform(44,62)*(1-.30*u)); d=np.array([np.cos(an),sd*np.sin(an),-r.uniform(.05,.25)*hang]); p0=at(u+r.uniform(-.008,.008))
            k=max(3,int(w/.07)); t=np.linspace(0,1,k); curve=p0+d*(t*w)[:,None]+np.array([.16,0,-.42*hang])*(t[:,None]**2)*w; tube(curve,.008,.003); 
            for j in range(k):
                if j==k-1: put(curve[j],curve[j]-curve[j-1],r.uniform(.17,.27)); continue
                dd=curve[j+1]-curve[j]; dd/=np.linalg.norm(dd); put(curve[j],dd,max(np.linalg.norm(curve[j+1]-curve[j])*1.8,.12))
                if j>0 or w<.2:
                    for s2 in (-1,1):
                        if r.random()<.62: a2=np.radians(r.uniform(38,60))*s2; q=np.array([dd[0]*np.cos(a2)-dd[1]*np.sin(a2),dd[0]*np.sin(a2)+dd[1]*np.cos(a2),dd[2]-r.uniform(.1,.9)*hang]); put(curve[j],q,r.uniform(.14,.30)*(1.1-.5*t[j])*min(1,w/.35+.4))
        u+=.043+.018*r.random()
    for a in np.linspace(.3,1,12): put(at(a),np.array([1,r.normal()*.05,.02]),.25)
    return np.concatenate(tris),np.concatenate(cols)
def bake(T,C,axes,box,W,H,ss=2):
    # axes: rows = image x, image y(down), toward viewer
    A=np.array(axes,float); q=T@A.T; w,h=W*ss,H*ss; px=np.stack([(q[...,0]-box[0])/(box[1]-box[0])*w,(q[...,1]-box[2])/(box[3]-box[2])*h],-1); d=q[...,2].mean(1); n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; n[n[:,2]<0]*=-1
    lay=np.clip((d-np.percentile(d,3))/(np.ptp(np.percentile(d,[3,97]))+1e-6),0,1)
    im=np.zeros((h,w,3),'u1'); al=np.zeros((h,w),'u1'); nm=np.zeros((h,w,3),'u1'); nm[:]=(255,128,128); c=C*(.50+.60*np.sqrt(lay)[:,None]); nn=np.c_[n[:,2]*.5+.5,-n[:,1]*.5+.5,n[:,0]*.5+.5]*255
    pi=(px*16).astype('i4')
    for k in np.argsort(d): t=pi[k]; cv2.fillConvexPoly(im,t,np.clip(c[k],0,255).tolist(),8,4); cv2.fillConvexPoly(al,t,255,8,4); cv2.fillConvexPoly(nm,t,nn[k].tolist(),8,4)
    # bleed colour under the cut-out edge
    k=al>0; idx=cv2.distanceTransformWithLabels((~k).astype('u1'),cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL)[1]; lut=np.zeros((idx.max()+1,),'i8'); yy,xx=np.where(k); lut[idx[yy,xx]]=yy*w+xx; f=lut[idx]; far=cv2.blur(im,(1,1)); im=im.reshape(-1,3)[f]; nm=nm.reshape(-1,3)[f]
    R=lambda a:cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA); return R(im),R(nm),R(al)
if __name__=='__main__':
    i=int(sys.argv[1]); W,H=1024,512; sd,hg=((1,.35),(2,.35),(3,.5),(4,1.5))[i]; T,C=branch(sd,3.,hg)
    r=bake(T,C,[[1,0,0],[0,1,0],[0,0,1]],(-.02,3.28,-1.05,1.05),W,H) if i<3 else bake(T,C,[[1,0,0],[0,0,-1],[0,1,0]],(-.02,3.28,-.35,1.30),W,H); print(len(T),(r[2]>128).mean()); np.savez(f'card{i}.npz',im=r[0],nm=r[1],al=r[2])
