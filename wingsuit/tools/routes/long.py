"""Long gliding routes: beam search over position, heading and altitude with a hard limit on bend and climb."""
import numpy as np, json, sys
from multiprocessing import Pool
h=np.load('h_final.npy');n=2048;P=14000/n
def H(x,z):
    u=np.clip((x+7000)/P-.5,0,n-2.001);v=np.clip((z+7000)/P-.5,0,n-2.001);i=u.astype(int);j=v.astype(int);a=u-i;b=v-j
    return (h[j,i]*(1-a)+h[j,i+1]*a)*(1-b)+(h[j+1,i]*(1-a)+h[j+1,i+1]*a)*b
OLD=json.load(open('/home/user/RhysMann.github.io/wingsuit/assets/courses.json'))
R={'mannlichen':[(-1700,-2000),(-1900,0),(-3450,1100),(-3760,-1500),(-3700,-3300)],
'valley':[(-3300,4400),(-4150,2600),(-3500,600),(-3800,-2000),(-3650,-5200)],
'jungfrau':[(-900,2700),(-900,900),(-2300,-300),(-2700,-2300),(-3700,-4300),(-3500,-6000)],
'eiger':[(4800,-1000),(3700,-2300),(1700,-2500),(1500,-4100),(3500,-5000),(5800,-4400)]}
DS=48.;MAXT=DS/470
def solve(k):
    o=OLD[k];W=np.array(R[k],float);sx,sz=o[0],o[2];y0=o[1]
    A=np.linspace(-MAXT,MAXT,5);G=np.array([-.22,-.10,-.03,0,.03,.10,.22]);aa,gg=[q.ravel() for q in np.meshgrid(A,G)];na=len(aa)
    m=48;st=np.zeros((m,5));st[:,0]=sx;st[:,1]=y0-10;st[:,2]=sz;st[:,3]=np.linspace(-np.pi,np.pi,m,endpoint=False);st[:,4]=-.7
    cost=np.zeros(m);hist=[(st[:,:3].copy(),None)];base=0
    for w,(gx,gz) in enumerate(W):
        last=w==len(W)-1;rad=130 if last else 330;first=None;acc=[]
        for step in range(130):
            m=len(st);par=np.repeat(np.arange(m),na);q=st[par];a=np.tile(aa,m);g=np.tile(gg,m)
            q[:,3]+=a;q[:,4]+=g;ok=(q[:,4]<=.03)&(q[:,4]>=-.8)
            q,a,g,par=q[ok],a[ok],g[ok],par[ok]
            q[:,0]+=np.sin(q[:,3])*DS;q[:,2]-=np.cos(q[:,3])*DS;q[:,1]+=q[:,4]*DS
            ok=(abs(q[:,0])<6350)&(abs(q[:,2])<6350);q,a,g,par=q[ok],a[ok],g[ok],par[ok]
            t=q[:,1]-H(q[:,0],q[:,2]);early=len(hist)<6
            c=np.clip((t-42)/25,0,6)**2+np.clip((-45-t)/28,0,6)**2+(a/MAXT)**2*.10+(g/.1)**2*.05
            if early:c*=.15
            cc=cost[par]+c;D=np.hypot(q[:,0]-gx,q[:,2]-gz);f=cc+D/DS*1.1
            key=((np.floor(q[:,0]/50).astype(np.int64)+200)*400+np.floor(q[:,2]/50).astype(np.int64)+200)*4000+np.floor(q[:,3]%6.2832/.25).astype(np.int64)*60+np.clip(np.floor((t+200)/16),0,40).astype(np.int64)
            od=np.argsort(f)[:60000];_,u=np.unique(key[od],return_index=True);od=od[u];od=od[np.argsort(f[od])][:3500]
            st,cost=q[od],cc[od];hist.append((st[:,:3].copy(),par[od]))
            hit=D[od]<rad
            if hit.sum()>(0 if last else 250) or (first is not None and step>first+6 and hit.any()):
                idx=np.nonzero(hit)[0];st,cost=st[idx],cost[idx];hist[-1]=(hist[-1][0][idx],hist[-1][1][idx]);break
            if hit.any() and first is None:first=step
        else: return k,None,f'leg {w} not reached, D {D.min():.0f}'
    j=int(cost.argmin());c=cost[j];t=len(hist)-1;pts=[]
    while t>=0: pts.append(hist[t][0][j]);j=hist[t][1][j] if t>0 else 0;t-=1
    p=np.array(pts[::-1]);ag=p[:,1]-H(p[:,0],p[:,2]);sl=np.diff(p[:,1])/DS
    return k,p,f'len {len(p)*DS/1000:.1f} km cost {c:.0f} drop {p[0,1]-p[-1,1]:.0f} end {p[-1].round()} agl pct {np.percentile(ag,[2,10,25,50,75,90,98]).round()} slope {np.percentile(sl,[5,50,95]).round(2)}'
if __name__=='__main__':
    ks=sys.argv[1:] or list(R)
    out={}
    with Pool(4) as pool:
        for k,p,s in pool.imap_unordered(solve,ks):
            print(k,s,flush=True)
            if p is not None: np.save(f'long_{k}.npy',p)
