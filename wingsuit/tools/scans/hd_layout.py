# Where every scanned piece goes, in corridor coordinates: s along the course, h above the river, o out from the flight line.
import json,os,numpy as np
from scipy.interpolate import CubicSpline
J=json.load(open('path.json')); n=J['gn']; T=np.array(J['tex'],'f4').reshape(4,n,4); A,B,E=T[0].astype(float),T[1].astype(float),T[2].astype(float); S=A[:,3]
SECS={'a':((7980,8920),3),'b':((9640,10440),5),'d':((15550,16415),7),
 'c':((6250,7030),9),'e':((11620,12440),11),'f':((12470,13130),12),'g':((14120,14740),13),'h':((3720,4560),17),'i':((840,1440),19),'j':((2220,2960),23),'k':((7050,7330),29),'l':((18390,19070),31),'m':((19760,20410),37)}; SEC=os.environ.get('SEC','a'); RANGE,SEED=SECS[SEC]; ICE=SEC in 'hijk'; DRY=ICE or SEC in 'cefglm' # h i j: glacier ice; c e f g: dry canyons; the rest river gorges; the draw order depends on range and seed (a: the approved frame)
_i=np.searchsorted(S,RANGE); K=slice(1240,1470) if SEC=='a' else slice(max(0,_i[0]-60),_i[1]+60); C=CubicSpline(S[K],np.c_[A[K,0],A[K,1],A[K,2],B[K,0],B[K,1],E[K]]) # x F z rx rz aL aR topL topR
def lean(s,h): return 3.4+15*(1-np.exp(-np.maximum(0,h)/75))
def world(s,h,o,sd):
    q=C(s); g=sd*2-1; return np.stack([q[...,0]+q[...,3]*o*g,q[...,1]+h,q[...,2]+q[...,4]*o*g],-1)
def floor(s,o): # dry canyons: rubble banked up against the walls; the same sum is in js/hd.js
    q=C(s); h=np.where(np.asarray(o)>0,q[...,6],q[...,5]); t=np.clip((np.abs(o)-.3*h)/(.8*h),0,1.4)
    return 4.6*t**1.7+.45*np.sin(s*.11+o*.23)+.3*np.sin(s*.27-o*.31+1)-.2
SC={'ice_0':dict(half=20.2,h=14.3),'ice_1':dict(half=20.2,h=14.3)} if ICE else {'coastal_cliff_02':dict(half=20.4,h=9.8),'namaqualand_cliff_02':dict(half=10.1,h=7.0),'coastal_cliff_04':dict(half=43,h=10.4)}
def face(n): # how far out the wall face stands, by height
    d=np.load(f'pc/{n}_2.npz')['P']; m=(d[:,1]>SC[n]['h']*.25)&(d[:,1]<SC[n]['h']*.7); return float(np.percentile(d[m,2],70)),float((d[:,0].min()+d[:,0].max())/2),float(np.ptp(d[:,0]))
FC={k:face(k) for k in SC}
def pieces(s0,s1,H=100,seed=SEED):
    r=np.random.default_rng(seed); out=[]
    if ICE:
        for sd in(0,1):
            h=-3.5
            while h<H:
                s=s0-r.uniform(0,50); rs=r.uniform(*{'i':(1.25,1.6),'j':(1.8,2.25)}.get(SEC,(1.45,1.85))); a=int(r.integers(2))
                while s<s1: k=f'ice_{a}'; a^=int(r.random()<.8); sc=rs*r.uniform(.92,1.1); w=FC[k][2]*sc; out.append(dict(k=k,sd=sd,s=round(s+w/2,2),h=round(h+r.uniform(-1.5,1.2),2),sc=round(sc,3),m=int(r.random()<.5),o=round(r.uniform(*((.6,2.8) if SEC=='j' else (0,2.4))),2))); s+=w*.66
                h+=rs*14.3*.58
        return out
    for sd in(0,1):
        h=-3.; row=0
        while h<H:
            s=s0-r.uniform(0,40); rs=r.uniform(1.9,2.4) if DRY else r.uniform(1.6,2.0)
            while s<s1:
                k=r.choice(list(SC),p=([.5,.5,0] if DRY else [.80,.20,0]) if row else ([.7,.3,0] if DRY else [.85,.15,0])); sc=rs*r.uniform(.94,1.08)*(1.45 if k[0]=='n' else 1); w=FC[k][2]*sc
                out.append(dict(k=k,sd=sd,s=round(s+w/2,2),h=round(h+r.uniform(-1.5,1.),2),sc=round(sc,3),m=int(r.random()<.5),o=round(r.uniform(*{'l':(1.1,3.1),'m':(2.,4.)}.get(SEC,(.2,2.2))) if DRY else r.uniform(-.7,1.1),2))); s+=w*.70
            h+=rs*9.8*.62; row+=1
    return out
_m={}
def model(k,lod):
    if (k,lod) not in _m:
        z=np.load(f"pc/{k}_{lod}.npz"); P=z['P'].astype(float); I=z['I'].astype('i8'); a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; n=np.cross(b-a,c-a); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; g=(a+b+c)/3; cut=np.zeros(len(I),bool); _m[k,lod]=dict(P=P,U=z['U'],I=I[~cut],W=z['W'])
    return _m[k,lod]
def place(p,lod):
    z=model(p['k'],lod); P=z['P']; I=z['I']; f,c,w=FC[p['k']]; m=-1 if p['m'] else 1; s=p['s']+(P[:,0]-c)*p['sc']*m; h=p['h']+P[:,1]*p['sc']; q=C(s); a=np.where(p['sd'],q[:,6],q[:,5]); a=np.interp(p['s'],[0,1],[0,1])*0+a; o=a+lean(s,np.full_like(h,p['h']+4))+p['o']-(P[:,2]-f)*p['sc']
    X=world(s,h,o,p['sd'])
    # keep faces turned out of the rock whatever was mirrored
    g=(1 if p['sd'] else -1)*m
    if g>0: I=I[:,::-1]
    return X,z['U'],I,z['W']
