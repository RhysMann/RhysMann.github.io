"""Long gliding routes with set-piece corners. Beam search over position, heading and altitude: bends and climbs are hard-limited,
'T' legs hold one steady arc, and a route may never come back within 210 m of itself."""
import numpy as np, json, sys
from multiprocessing import Pool
from long import H
OLD=json.load(open('old_courses.json'));DS=48.;MAXT=DS/480;RC=300.
# ('go',x,z) fly to; ('T',degrees) a held corner, either way round
R={'mannlichen':[('go',-1500,-2600),('go',-1500,-1300),('T',165),('go',-2300,-300),('go',-2100,900),('T',170),('go',-3000,1300),('T',150),('go',-3760,-1500),('go',-3700,-3600),('T',150),('go',-3500,-5900)],
'valley':[('go',-1300,2300),('go',-1000,1200),('T',165),('go',-1900,300),('T',170),('go',-2700,1300),('T',165),('go',-3500,-300),('go',-3700,-3000),('T',160),('go',-3500,-6000)],
'jungfrau':[('go',300,2600),('go',700,1300),('T',170),('go',-900,1000),('T',165),('go',-2100,0),('T',175),('go',-2400,-2200),('T',160),('go',-3700,-3200),('T',150),('go',-3400,-6000)],
'eiger':[('go',4800,-900),('go',3500,-1700),('T',165),('go',2200,-1500),('T',170),('go',1400,-2700),('T',165),('go',2700,-3500),('go',3500,-4400),('T',150),('go',4700,-5000),('go',5900,-3900)]}
def solve(k,L=None):
    o=OLD[k];y0=o[1];A=np.linspace(-MAXT,MAXT,5);G=np.array([-.22,-.10,-.03,0,.03,.10,.22]);aa,gg=[q.ravel() for q in np.meshgrid(A,G)]
    m=48;st=np.zeros((m,6));st[:,0]=o[0];st[:,1]=y0-10;st[:,2]=o[2];st[:,3]=np.linspace(-np.pi,np.pi,m,endpoint=False);st[:,4]=-.7
    cost=np.zeros(m);way=st[:,None,:3].astype(np.float32).copy();cor=np.zeros((m,1),np.int8);L=L or R[k];K=900
    def grow(aset,gset,w,target,force):
        nonlocal st,cost,way,cor
        m=len(st);na=len(aset);par=np.repeat(np.arange(m),na);q=st[par].copy();a=np.tile(aset,m);g=np.tile(gset,m)
        if force: a=q[:,5]*(DS/RC)
        q[:,3]+=a;q[:,4]+=g;ok=(q[:,4]<=.02)&(q[:,4]>=-.75);q,a,g,par=q[ok],a[ok],g[ok],par[ok]
        q[:,0]+=np.sin(q[:,3])*DS;q[:,2]-=np.cos(q[:,3])*DS;q[:,1]+=q[:,4]*DS;ok=(abs(q[:,0])<6300)&(abs(q[:,2])<6300);q,a,g,par=q[ok],a[ok],g[ok],par[ok]
        t=q[:,1]-H(q[:,0],q[:,2]);c=np.clip((t-40)/25,0,6)**2+np.clip((-60-t)/32,0,6)**2+(0 if force else (a/MAXT)**2*.10)+(g/.1)**2*.05
        if way.shape[1]<7:c=c*.15
        # keep height in hand for the rest of the run
        c=c+np.clip((-.16-q[:,4])/.2,0,3)*1.2
        cc=cost[par]+c;D=np.hypot(q[:,0]-target[0],q[:,2]-target[1]);f=cc+D/DS*3
        key=((np.floor(q[:,0]/50).astype(np.int64)+200)*400+np.floor(q[:,2]/50).astype(np.int64)+200)*4000+np.floor(q[:,3]%6.2832/.25).astype(np.int64)*60+np.clip(np.floor((t+200)/16),0,40).astype(np.int64)
        od=np.argsort(f)[:50000];_,u=np.unique(key[od],return_index=True);od=od[u];od=od[np.argsort(f[od])][:K+900]
        if way.shape[1]>16:
            W=way[par[od]][:,:-12:2][:,:,[0,2]];d=np.sqrt(((W-q[od][:,None,[0,2]])**2).sum(-1)).min(1);od=od[d>185]
        od=od[:K];st,cost=q[od],cc[od];way=np.concatenate([way[par[od]],st[:,None,:3].astype(np.float32)],1);cor=np.concatenate([cor[par[od]],np.full((len(od),1),1 if force else 0,np.int8)],1);return D[od]
    for w,l in enumerate(L):
        if l[0]=='T':
            nx=next(q for q in L[w+1:] if q[0]=='go');n=len(st);st=np.concatenate([st,st]);st[:n,5]=1;st[n:,5]=-1;cost=np.tile(cost,2);way=np.tile(way,(2,1,1));cor=np.tile(cor,(2,1))
            for _ in range(int(round(np.radians(l[1])*RC/DS))):
                grow(np.zeros(len(np.unique(gg))),np.unique(gg),w,nx[1:],True)
                if not len(st): return k,None,None,f'corner {w} boxed in'
            continue
        last=w==len(L)-1;rad=140 if last else 380;first=None
        for step in range(170):
            D=grow(aa,gg,w,l[1:],False)
            if not len(st): return k,None,None,f'leg {w} boxed in'
            hit=D<rad
            if hit.any() and first is None:first=step
            if hit.sum()>(0 if last else 300) or (first is not None and step>first+7 and hit.any()):
                st,cost,way,cor=st[hit],cost[hit],way[hit],cor[hit];break
        else:i=int(D.argmin());return k,None,None,f"leg {w} not reached D {D.min():.0f} at {st[i,:3].round()} ground {H(st[i:i+1,0],st[i:i+1,2])}"
    j=int(cost.argmin());p=way[j].astype(float);ag=p[:,1]-H(p[:,0],p[:,2]);sl=np.diff(p[:,1])/DS
    old=sum(np.hypot(o[i+3]-o[i],o[i+5]-o[i+2]) for i in range(0,len(o)-3,3))
    return k,p,cor[j],f'len {len(p)*DS/1000:.1f} km (live {old/1000:.1f}, x{len(p)*DS/old:.1f}) corners {int((np.diff(cor[j])==1).sum())} cost {cost[j]:.0f} end {p[-1].round()} agl {np.percentile(ag,[2,10,50,90,98]).round()} slope {np.percentile(sl,[5,50,95]).round(2)}'
END={'mannlichen':[(-3700,-3600),(-3500,-5900)],'valley':[(-3600,-3000),(-3500,-6000)],'jungfrau':[(-3700,-3600),(-3450,-6000)],'eiger':[(3500,-4500),(5900,-4000)]}
def chain(k,g,nw):
    o=OLD[k];cur=np.array([o[0],o[2]],float);y=o[1]-60;pts=[cur];L=[];E=[np.array(e,float) for e in END[k]];dirp=None
    for i in range(nw):
        best=None
        for _ in range(160):
            r=g.uniform(1100,2600);t=g.uniform(0,2*np.pi);q=cur+r*np.array([np.sin(t),-np.cos(t)])
            if abs(q).max()>5700: continue
            h=H(q[:1],q[1:])[0]
            if not(y-600<h<y-30+0): continue
            u=np.linspace(0,1,24);m=(H(cur[0]+(q[0]-cur[0])*u,cur[1]+(q[1]-cur[1])*u)-(y+(h-y)*u)).max()
            if m>95: continue
            if min(np.hypot(*(q-p)) for p in pts)<900: continue
            de=np.hypot(*(q-E[0]));sc=(y-h)/250+max(0,m)/60+de/9000*(i+1)/nw*2+g.random()*1.6
            if best is None or sc<best[0]: best=(sc,q,h)
        if best is None: return None
        L.append(('go',float(best[1][0]),float(best[1][1])));cur=best[1];y=best[2]+20;pts.append(cur)
        if i>=1: L.append(('T',float(g.uniform(130,190))))
    u=np.linspace(0,1,30);
    if (H(cur[0]+(E[0][0]-cur[0])*u,cur[1]+(E[0][1]-cur[1])*u)-y).max()>110: return None
    return L+[('go',*map(float,E[0])),('go',*map(float,E[1]))]
def search(a):
    import time
    k,seed,T=a;g=np.random.default_rng(seed);t0=time.time();best=None;n=ok=gen=0
    while time.time()-t0<T:
        L=None
        if best is not None and g.random()<.45: L=[('T',float(np.clip(l[1]+g.normal()*15,125,195))) if l[0]=='T' else ('go',l[1]+g.normal()*220*(i<len(cur)-1),l[2]+g.normal()*220*(i<len(cur)-1)) for i,l in enumerate(cur)]
        while L is None and time.time()-t0<T: gen+=1;L=chain(k,g,NW[k]+g.integers(-1,1))
        if L is None: break
        r=solve(k,L);n+=1
        if r[1] is None: continue
        ok+=1;p=r[1];ln=len(p)*DS/1000;ag=p[:,1]-H(p[:,0],p[:,2]);nc=(np.diff(r[2])==1).sum();sc=float(np.mean(np.clip((ag-45)/40,0,3)**2+np.clip((-70-ag)/50,0,4)**2))*30+max(0,TG[k]-ln)*4+max(0,ln-TG[k]-3)*2-nc*1.2
        if best is None or sc<best[0]:best=(sc,r);cur=L
    return k,best,n,ok,gen
NW={'mannlichen':5,'valley':6,'jungfrau':7,'eiger':6}
TG={'mannlichen':14,'valley':18.6,'jungfrau':18,'eiger':17}
if __name__=='__main__':
    T=float(sys.argv[1]);sd=int(sys.argv[2])
    with Pool(4) as pool:
        for k,b,n,ok,f in pool.imap_unordered(search,[(k,sd,T) for k in (sys.argv[3:] or R)]):
            print(k,n,'tries',ok,'ok gen',f,flush=True)
            if b: print('  score %.1f'%b[0],b[1][3],flush=True);np.savez(f'l3_{k}_{sd}.npz',p=b[1][1],c=b[1][2],s=b[0])
