# Real wrinkles for the suit: its top as a sheet of nylon cut a little too large, sewn down at the seams, held by the
# body and blown up from inside, relaxed until it buckles (position-based cloth on a grid). Needs top.npz (height H and
# distance to the nearest seam Q, seen from above, +-1 m). Writes cloth.npy: height of the folds, in metres.
import numpy as np,sys,time
from scipy.ndimage import gaussian_filter,zoom,binary_erosion,binary_closing,distance_transform_edt,map_coordinates
Z=np.load('top.npz'); H=Z['H']; ok=binary_closing(H>-9,iterations=3); near=distance_transform_edt(H<=-9,return_indices=True)[1]; H=H[near[0],near[1]]; Q=np.where(Z['Q']<9,Z['Q'],.03)[near[0],near[1]]
H=gaussian_filter(H,2.5); PR,KS,EX=[float(a) for a in (sys.argv[2:5] or (.0008,.0004,.04))]; BD=float(sys.argv[6]) if len(sys.argv)>6 else .3; rng=np.random.default_rng(4); t0=time.time()
def level(n):
    c=(np.arange(n)+.5)/n*1000-.5; g=np.stack(np.meshgrid(c,c,indexing='ij')); s=lambda a,o=1:map_coordinates(a.astype(float),g,order=o,mode='nearest'); return s(H),s(Q),s(ok)>.5
def noise(n,k): return zoom(rng.standard_normal((k,k)),n/k,order=3)[:n,:n]
def relax(n,D,its,ex):
    h,q,m=level(n); d=2/n; y,x=np.mgrid[:n,:n]; X=np.stack([(x+.5)*d-1,h+D,(y+.5)*d-1],-1); base=X.copy(); base[...,1]=h
    seam=np.clip(1-q/.005,0,1); edge=~binary_erosion(m,iterations=max(1,round(.006/d))); w=np.where(m&~edge,1-.97*seam,0.); 
    # slack: more across the wind than along it, uneven like real sewing, gathered along the seams
    v=1+.35*noise(n,9); body=gaussian_filter(np.clip((h-gaussian_filter(h,.09/d))*18,0,1),.02/d); ez=ex*v*(1.15+1.3*np.exp(-(q/.018)**2)); exx=ex*v*(.75+.5*body)
    fam=[]
    for (a,b),e in (((0,1),exx),((1,0),ez),((1,1),(exx+ez)/2),((1,-1),(exx+ez)/2)): fam.append((a,b,e,1.)) 
    for (a,b) in (((0,2),(2,0)) if d>.006 else ((0,2),(2,0),(0,4),(4,0),(3,3),(3,-3))): fam.append((a,b,None,.05 if d>.006 else BD)) # nylon is stiff: it bends in broad folds
    V=np.zeros_like(X); X[...,1]+=noise(n,60)*.0006*(w>0)*(n<300); con=[]
    for a,b,e,k in fam:
        ya=slice(0,n-a); yb=slice(a,n); xa,xb=(slice(0,n-b),slice(b,n)) if b>=0 else (slice(-b,n),slice(0,n+b)); r=np.linalg.norm(base[yb,xb]-base[ya,xa],axis=-1)
        if e is not None: r=r*(1+e[ya,xa])
        W_=w[ya,xa]+w[yb,xb]; act=(W_>0)&m[ya,xa]&m[yb,xb]; con.append(((ya,xa),(yb,xb),r,np.where(act,k/np.maximum(W_,1e-6),0),e is None))
    for it in range(its):
        P=X.copy(); X+=V*.94; gy=np.gradient(X[...,1],d); nn=np.stack([-gy[1],np.ones((n,n)),-gy[0]],-1); X+=nn*(w*d*(PR*(1.2-.9*body)-KS*(X[...,1]-h)/.01))[...,None]
        for A,B,r,k,far in con:
            u=X[B]-X[A]; l=np.linalg.norm(u,axis=-1)+1e-9; c=k*(l-r)/l; 
            if far: c=np.minimum(c,0)
            c=(c*.42)[...,None]*u; X[A]+=c*w[A][...,None]; X[B]-=c*w[B][...,None]
        lo=h-.004-.006*(1-body); X[...,1]=np.clip(X[...,1],lo,h+.030); V=np.clip(X-P,-d*.2,d*.2)
    # back onto the grid as a height
    from scipy.interpolate import griddata
    return X,h,m,d
D=0
top=int(sys.argv[1]) if len(sys.argv)>1 else 700
for n,its in [q for q in ((250,500),(500,150),(700,170)) if q[0]<=top]:
    if not np.isscalar(D): D=zoom(D,n/len(D),order=1)
    X,h,m,d=relax(n,D,its,EX); D=np.where(m,X[...,1]-h,0); print(n,round(time.time()-t0,1),D[m].std().round(5),np.percentile(D[m],[1,50,99]).round(4),flush=True); np.save(sys.argv[5] if len(sys.argv)>5 else 'cloth.npy',D.astype('f4'))
