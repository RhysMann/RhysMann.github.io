import numpy as np, json, sys
from rasterio.warp import transform
from multiprocessing import Pool
h=np.load('h_final.npy');n=2048;P=14000/n
def H(x,z):
    u=np.clip((x+7000)/P-.5,0,n-2.001);v=np.clip((z+7000)/P-.5,0,n-2.001);i=u.astype(int);j=v.astype(int);a=u-i;b=v-j
    return (h[j,i]*(1-a)+h[j,i+1]*a)*(1-b)+(h[j+1,i]*(1-a)+h[j+1,i+1]*a)*b
def ll(lon,lat):
    x,y=transform('EPSG:4326','EPSG:32632',[lon],[lat]);return x[0]-420200,-(y[0]-5158700)
def peak(x,z,r,gx=0,gz=0):
    a=np.arange(-r,r+1,7.);X,Z=np.meshgrid(x+a,z+a);q=H(X,Z);L=np.hypot(gx-x,gz-z);q=q+3*np.minimum(q-H(X+(gx-x)/L*36,Z+(gz-z)/L*36),70);k=q.argmax();return X.flat[k],Z.flat[k]
C=[('mannlichen',(7.9406,46.6135),(7.9035,46.6120),250,36),('valley',(7.9300,46.5480),(7.9088,46.5950),150,30),
('eiger',(8.0053,46.5776),(8.0290,46.6205),120,26),('jungfrau',(7.9625,46.5368),(7.9045,46.5560),350,26)]
def solve(c):
    name,s,g,r,T=c; rng=np.random.default_rng(1); gx,gz=ll(*g); sx,sz=peak(*ll(*s),r,gx,gz); gh=H(np.array([gx]),np.array([gz]))[0]
    ds=36.; hd=np.linspace(-np.pi,np.pi,72,endpoint=False)
    k=len(hd); st=np.zeros((k,6)); st[:,0]=sx;st[:,1]=H(np.array([sx]),np.array([sz]))[0]+4;st[:,2]=sz;st[:,3]=hd;st[:,4]=-.75;st[:,5]=34
    cost=np.zeros(k); hist=[(st[:,:3].copy(),None)]; best=None
    dY=np.array([-.14,-.07,0,.07,.14]);dG=np.array([-.12,-.05,0,.05,.12])
    A,B=[q.ravel() for q in np.meshgrid(dY,dG)]
    for step in range(330):
        m=len(st); par=np.repeat(np.arange(m),25); q=st[par]; a=np.tile(A,m);b=np.tile(B,m)
        q[:,3]+=a; q[:,4]=np.clip(q[:,4]+b,-1.0,-.08); cg=np.cos(q[:,4])
        q[:,0]+=np.sin(q[:,3])*cg*ds;q[:,2]-=np.cos(q[:,3])*cg*ds;q[:,1]+=np.sin(q[:,4])*ds
        dt=ds/q[:,5]; q[:,5]+=(-9.81*np.sin(q[:,4])-.0011*q[:,5]**2)*dt
        agl=q[:,1]-H(q[:,0],q[:,2]); rx,rz=np.cos(q[:,3]),np.sin(q[:,3]); 
        side=np.minimum(q[:,1]-H(q[:,0]+rx*18,q[:,2]+rz*18),q[:,1]-H(q[:,0]-rx*18,q[:,2]-rz*18))
        mn=0 if step<3 else 13
        D=np.hypot(q[:,0]-gx,q[:,2]-gz); need=(q[:,1]-gh)
        ok=(agl>mn)&(side>(-20 if step<4 else 6))&(q[:,5]>40-(10 if step<5 else 0))&(np.abs(q[:,0])<6800)&(np.abs(q[:,2])<6800)&(need>D*.2-15)
        near=np.clip((np.minimum(agl,side+8)-T)/40,-1,2.2)
        cc=cost[par]+near**2*1.0+ (a/.14)**2*.22+(b/.12)**2*.12
        q,cc,par,D,agl=q[ok],cc[ok],par[ok],D[ok],agl[ok]
        if len(q)==0: print(name,'died',step);return name,np.zeros((1,3))
        f=cc+D/ds*1.05
        key=(np.floor(q[:,0]/45).astype(np.int64)*4000+np.floor(q[:,2]/45).astype(np.int64))*4000+np.floor(q[:,3]%6.2832/.35).astype(np.int64)*100+np.floor(np.clip(agl,0,300)/14).astype(np.int64)
        o=np.argsort(f);_,u=np.unique(key[o],return_index=True);o=o[u];o=o[np.argsort(f[o])][:6000]
        st,cost=q[o],cc[o]; hist.append((st[:,:3].copy(),par[o]))
        w=np.nonzero((D[o]<110)&(agl[o]<75))[0]
        if len(w):
            j=w[cost[w].argmin()]; best=(step+1,j,cost[j],st[j]);break
    if not best: 
        j=0;print(name,'NO FINISH',step,D.min(),agl[D.argmin()]);best=(len(hist)-1,0,0,st[0])
    t,j=best[0],best[1];pts=[]
    while t>=0: pts.append(hist[t][0][j]); j=hist[t][1][j] if t>0 else 0; t-=1
    p=np.array(pts[::-1]);ag=p[:,1]-H(p[:,0],p[:,2])
    print(name,'steps',len(p),'len',len(p)*ds,'drop',p[0,1]-p[-1,1],'agl pct',np.percentile(ag,[5,25,50,75,95]).round(),'start',p[0].round(),'v end',best[3][5] if best[2] else '')
    return name,p
if __name__=='__main__':
    with Pool(4) as pool: R=pool.map(solve,C)
    json.dump({k:[round(float(v),1) for q in p for v in q] for k,p in R},open('../assets/courses.json','w'),separators=(',',':'))
