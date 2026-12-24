"""The flying pilot. A body sculpted as a distance field, a wingsuit cut as two sheets sewn along ribs and hems, inflated and
draped over it by a small cloth solver, and helmet, pack, gloves and boots. x across, y up, -z forward. Writes flyer.npz."""
import numpy as np, sys
from scipy.spatial import Delaunay, cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
from matplotlib.path import Path
out=sys.argv[1]; H=float(sys.argv[2]) if len(sys.argv)>2 else .0115; IT=int(sys.argv[3]) if len(sys.argv)>3 else 900; SC=float(sys.argv[4]) if len(sys.argv)>4 else 1
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def cone(p,a,b,ra,rb,sy=1): # round cone, sy<1 flattens it in y
    a,b=np.array(a,float),np.array(b,float);d=b-a;q=p-a;t=np.clip(q@d/(d@d),0,1);e=q-t[...,None]*d;return np.sqrt(e[...,0]**2+(e[...,1]/sy)**2+e[...,2]**2)-(ra+(rb-ra)*t)
def ell(p,c,s,pitch=0):
    q=p-np.array(c);cs,sn=np.cos(pitch),np.sin(pitch);y=q[...,1]*cs-q[...,2]*sn;z=q[...,1]*sn+q[...,2]*cs;k0=np.sqrt((q[...,0]/s[0])**2+(y/s[1])**2+(z/s[2])**2);k1=np.sqrt((q[...,0]/s[0]**2)**2+(y/s[1]**2)**2+(z/s[2]**2)**2)+1e-9;return k0*(k0-1)/k1
def box(p,c,s,rd): q=np.abs(p-np.array(c))-np.array(s)+rd;return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-rd
SH,EL,WR=(.178,.005,-.515),(.505,.012,-.420),(.800,.006,-.315); HP,KN,AN=(.092,-.004,.115),(.158,-.018,.545),(.226,.004,.930)
def body(P): # symmetric: x is folded
    p=P.copy();p[...,0]=np.abs(p[...,0])
    d=ell(p,(0,.010,-.370),(.182,.118,.215));d=su(d,ell(p,(0,.004,-.130),(.150,.100,.200)),.07);d=su(d,ell(p,(0,.008,.065),(.172,.112,.150)),.07);d=su(d,ell(p,(.082,.030,.105),(.085,.086,.110)),.05)
    d=su(d,cone(p,(.05,.022,-.56),SH,.075,.074,.9),.06);d=su(d,ell(p,(.193,.012,-.515),(.076,.070,.074)),.04);d=su(d,cone(p,SH,EL,.060,.047),.04);d=su(d,cone(p,(.25,.030,-.50),(.42,.020,-.445),.036,.032),.03);d=su(d,cone(p,EL,WR,.049,.031),.03)
    d=su(d,cone(p,HP,KN,.092,.061),.05);d=su(d,cone(p,KN,AN,.058,.040),.03);d=su(d,ell(p,(.182,.026,.665),(.052,.050,.120)),.03);d=su(d,cone(p,(0,.03,-.60),(0,.045,-.72),.068,.062),.04);return d
# ------------------------------------------------ cut of the suit (right half, mirrored)
curve=lambda pts,n=60:(lambda t,P:np.stack([np.interp(np.linspace(0,1,n),t,P[:,i]) for i in(0,1)],1))(np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.array(pts),axis=0),axis=1))]/np.linalg.norm(np.diff(np.array(pts),axis=0),axis=1).sum(),np.array(pts))
def bez(a,b,c,n=30): t=np.linspace(0,1,n)[:,None];a,b,c=map(np.array,(a,b,c));return a*(1-t)**2+2*b*t*(1-t)+c*t*t
R=np.concatenate([bez((0,-.655),(.060,-.655),(.100,-.625),12),bez((.100,-.625),(.19,-.605),(.30,-.565)),bez((.30,-.565),(.62,-.480),(.845,-.385)),bez((.845,-.385),(.925,-.355),(.935,-.285),14),bez((.935,-.285),(.925,-.150),(.840,-.105),18),bez((.840,-.105),(.58,.010),(.395,.215)),bez((.395,.215),(.262,.38),(.250,.56)),bez((.250,.56),(.262,.78),(.298,.905)),bez((.298,.905),(.300,.955),(.262,.962),8),bez((.262,.962),(.12,.880),(0,.868))])
R=R[np.r_[True,np.linalg.norm(np.diff(R,axis=0),axis=1)>1e-6]]; O=np.concatenate([R,R[::-1][1:-1]*[-1,1]]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[O,O[:1]],axis=0),axis=1))]; nb=int(L[-1]/H); t=np.arange(nb)/nb*L[-1]; B=np.stack([np.interp(t,L,np.r_[O[:,i],O[0,i]]) for i in(0,1)],1); poly=Path(O)
# seams: arm ribs fan out from the shoulder, leg ribs run along the tail wing
arm=[((.265+.112*k,-.60+.034*k),(.235+.108*k+.010*k*k*.4,.42-.085*k)) for k in range(6)]; leg=[((0,.33),(0,.90)),((.052,.40),(.088,.92))]; side=[((.205,-.44),(.205,.20))]
segs=[(a,b,1) for a,b in arm]+[(a,b,2) for a,b in leg]
bt=cKDTree(B); pts=[B]; kind=[np.zeros(len(B),int)]
for a,b,k in segs:
    a,b=np.array(a),np.array(b);n=int(np.linalg.norm(b-a)/H);q=a+(b-a)*(np.arange(n)+.5)[:,None]/n
    for s in((1,-1) if a[0]>1e-6 else (1,)): w=q*[s,1];w=w[poly.contains_points(w)];w=w[bt.query(w)[0]>H*.7];pts.append(w);kind.append(np.full(len(w),k))
S0=np.concatenate(pts);K0=np.concatenate(kind);rng=np.random.default_rng(5)
gx,gz=np.meshgrid(np.arange(-.96,.96,H),np.arange(-.68,.98,H*.866));gx=gx+(np.arange(gx.shape[0])%2)[:,None]*H/2;G=np.stack([gx.ravel(),gz.ravel()],1)+rng.normal(0,H*.08,(gx.size,2));G=G[poly.contains_points(G)];G=G[cKDTree(S0).query(G)[0]>H*.72]
Q=np.r_[S0,G];K=np.r_[K0,np.zeros(len(G),int)];n=len(Q);nB=len(B);T=Delaunay(Q).simplices;c=Q[T].mean(1);T=T[poly.contains_points(c)]
a=Q[T[:,1]]-Q[T[:,0]];b=Q[T[:,2]]-Q[T[:,0]];cr=a[:,0]*b[:,1]-a[:,1]*b[:,0];T=T[np.abs(cr)>1e-7];cr=cr[np.abs(cr)>1e-7];T[cr>0]=T[cr>0][:,[0,2,1]] # up side out on top
# body on a grid, and its upper and lower heights
g=.008;lo=np.array([-1.,-.22,-.80]);nn=np.array([251,56,226]);C=lo+np.stack(np.meshgrid(*[np.arange(k)*g for k in nn],indexing='ij'),-1);D=body(C).astype('f4');Gr=np.stack(np.gradient(D,g),0)
sdf=lambda p:map_coordinates(D,((p-lo)/g).T,order=1,mode='nearest');grad=lambda p:np.stack([map_coordinates(Gr[i],((p-lo)/g).T,order=1,mode='nearest') for i in range(3)],1)
ins=D<.012;yy=lo[1]+np.arange(nn[1])*g;top=np.where(ins.any(1),np.where(ins,yy[None,:,None],-9).max(1),0);bot=np.where(ins.any(1),np.where(ins,yy[None,:,None],9).min(1),0)
hm=lambda m,q:map_coordinates(gaussian_filter(m,1.2),((q-lo[[0,2]])/g).T,order=1,mode='nearest')
x,z=np.abs(Q[:,0]),Q[:,1];de=bt.query(Q)[0] # distance to the hem
lead=-.60+.27*np.clip((x-.2)/.7,0,1);ch=np.clip((z-lead)/(.10+.62*(1-np.clip((x-.2)/.75,0,1))+.02),0,1) # 0 leading edge .. 1 trailing edge
armt=.092*(1-.45*np.clip((x-.25)/.7,0,1))*np.clip(ch/.10,0,1)**.5*(1-ch)**.8;legt=.080*sm(.18,.42,z)*(1-.80*sm(.45,.93,z));th=np.where(z<.33,armt,np.maximum(legt,armt*0));edge=np.clip(de/.035,0,1)**.5;th=np.maximum(th,.010)*edge
up=np.maximum(hm(top,Q),th*.62)*edge;dn=np.minimum(hm(bot,Q),-th*.38)*edge
ar=.028*(1-(x/.95)**2)*(x>.2)*0
X=np.concatenate([np.c_[Q[:,0],up,Q[:,1]],np.c_[Q[:,0],dn,Q[:,1]]]);bi=np.arange(n)+n;bi[:nB]=np.arange(nB);F=np.r_[T,bi[T][:,[0,2,1]]];
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0);rest=np.linalg.norm(X[E[:,0]]-X[E[:,1]],axis=1)
bw=np.clip(-hm((D.min(1)).astype('f8'),Q)/.03,-1,1);foot=sm(-.35,.35,bw) # 1 where the body is, 0 out on the wings
def lf(sc,seed): r=np.random.default_rng(seed);a=gaussian_filter(r.standard_normal((200,180)),sc);return map_coordinates(a/a.std(),np.stack([(Q[:,0]+1)*100,(Q[:,1]+.8)*100]),order=1)
ex=1.040+.016*lf(6,1)+.045*(foot)+.022*np.exp(-((z-.545)/.07)**2)*(x<.27)+.028*np.exp(-((z-.16)/.06)**2)*(x<.25)+.025*np.exp(-(((x-.24)/.07)**2+((z+.40)/.10)**2))+.022*np.exp(-(((x-.505)/.06)**2+((z+.42)/.08)**2))+.03*np.exp(-((z-.88)/.05)**2)*(x>.13)
ex=np.r_[ex,ex];seamv=np.r_[K>0,K>0];sf=np.where(seamv[E].all(1),.975,1.);rest*=np.clip(ex[E].mean(1),1.005,1.13)*sf
hem=(E<nB).all(1);rest[hem]*=.955 # elastic hems pull in: the scalloped edge
ri=np.where(K>0)[0];ri=ri[ri>=nB];rth=np.maximum(th[ri]*.80,.008);bh=hm(top,Q[ri])-hm(bot,Q[ri]);rth=np.maximum(rth,bh+.022)
val=np.bincount(E.ravel(),minlength=2*n).astype(float);val[val==0]=1
XP=X.copy();act=val>.5;act[n:n+nB]=False;pin=np.zeros(2*n,bool);cuffs=np.r_[(x>.80)&(z<-.26),(x>.80)&(z<-.26)]|np.r_[(x>.15)&(z>.925),(x>.15)&(z>.925)]
import scipy.sparse as sp
Inc=sp.coo_matrix((np.r_[np.ones(len(E)),-np.ones(len(E))],(np.r_[E[:,0],E[:,1]],np.r_[np.arange(len(E))]*2 if 0 else np.r_[np.arange(len(E)),np.arange(len(E))])),shape=(2*n,len(E))).tocsr()
Adj=sp.coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(2*n,2*n)).tocsr();Fi=sp.coo_matrix((np.ones(F.size),(F.ravel(),np.repeat(np.arange(len(F)),3))),shape=(2*n,len(F))).tocsr();ar0=H*H*.43
X0=X.copy();ft=np.r_[foot,foot];slack=np.r_[.016+.009*np.clip(lf(5,7),-1.2,1.6),.013+.007*np.clip(lf(5,8),-1.2,1.6)];pr=1-.90*ft;windn=np.random.default_rng(3).standard_normal(2*n);windn=(Adj@(Adj@windn));windn/=windn.std()
for it in range(IT):
    k=it/IT;fn=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]);N=Fi@fn/(ar0*6*2);v=(X-XP)*(.93 if k<.7 else .85);XP=X.copy()
    amp=1.1e-4*(1+.25*np.sin(it*.05)) if k<.8 else 1.1e-4;X=X+v+N*(amp*(pr+.35*ft*windn*(k<.6)))[:,None];X[:,2]+=1.2e-5;X[:n,1]+=1.0e-5
    for _ in range(3):
        d=X[E[:,0]]-X[E[:,1]];l=np.linalg.norm(d,axis=1)+1e-9;e=l-rest;e=np.where(e>0,e,e*.10);X=X-(Inc@(d*(e/l*.5)[:,None]))/val[:,None]*2.1
    a,b=X[ri],X[ri+n];d=a[:,1]-b[:,1];o=np.maximum(0,d-rth)*.5;X[ri,1]-=o;X[ri+n,1]+=o;m=(X[ri]+X[ri+n])[:,[0,2]]*.5;X[ri[:,None],[0,2]]+=(m-X[ri][:,[0,2]])*.3;X[ri[:,None]+n,[0,2]]+=(m-X[ri+n][:,[0,2]])*.3
    lap=Adj@X/val[:,None]-X;X[act]+=lap[act]*(.019-.008*ft[act])[:,None] # stiffness of coated nylon: no creases finer than a couple of centimetres
    if it%2==0:
        s=sdf(X);h=s<.006;gg=grad(X[h]);X[h]+=gg/(np.linalg.norm(gg,axis=1,keepdims=True)+1e-9)*(.006-s[h])[:,None];h=(ft>.6)&(s>slack);gg=grad(X[h]);X[h]-=gg/(np.linalg.norm(gg,axis=1,keepdims=True)+1e-9)*((s[h]-slack[h])*.5*(ft[h]-.6)/.4)[:,None];q=X[:n,1]<X[n:,1]+.002;q[:nB]=False;m=(X[:n,1]+X[n:,1])[q]*.5;w=np.where(q)[0];X[w,1]=m+.0012;X[w+n,1]=m-.0012
    X[cuffs]+=(X0[cuffs]-X[cuffs])*.06
print('cloth',n,len(F),'span',np.ptp(X[act],axis=0).round(3),'mean stretch',(np.linalg.norm(X[E[:,0]]-X[E[:,1]],axis=1)/rest).mean().round(3))
sd=np.full(n,9.)
for a,b,k in segs+[((.0,-.62),(.0,.30),3)]:
    a,b=np.array(a),np.array(b);qq=np.c_[x,z];tt=np.clip((qq-a)@(b-a)/((b-a)@(b-a)),0,1);sd=np.minimum(sd,np.linalg.norm(qq-a-tt[:,None]*(b-a),axis=1))
sd=np.minimum(sd,np.abs(de-.022));sd=np.r_[sd,sd]
use=np.unique(F);rm=np.full(2*n,-1);rm[use]=np.arange(len(use));CV=X[use];CF=rm[F];CL=np.r_[Q,Q][use];CS=sd[use]
# ------------------------------------------------ hard parts
from skimage.measure import marching_cubes
import fast_simplification as fs
parts=[]
def carve(f,lo,hi,r,mats,count,blur=.5):
    lo,hi=np.array(lo),np.array(hi);m=np.ceil((hi-lo)/r).astype(int);p=lo+np.stack(np.meshgrid(*[np.arange(k)*r for k in m],indexing='ij'),-1);res=[]
    for q,mt in zip(f(p),mats):
        D=np.asarray(q,'f4');D=gaussian_filter(D,blur)
        if D.min()>=0: continue
        D=np.pad(D,1,constant_values=.05);V,F,_,_=marching_cubes(D,0,spacing=(r,)*3);V=V+lo-r;res.append((V.astype('f4'),F.astype('i4'),mt,D,lo-r))
    tot=sum(len(q[1]) for q in res)
    for V,F,mt,D,l0 in res:
        c_=max(120,int(count*SC*len(F)/tot));
        if c_<len(F): V,F=fs.simplify(V,F,target_count=c_)
        a=V[F];fn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);e=.003;c=a.mean(1);gn=np.stack([map_coordinates(D,((c+np.eye(3)[i]*e-l0)/r).T,order=1,mode='nearest')-map_coordinates(D,((c-np.eye(3)[i]*e-l0)/r).T,order=1,mode='nearest') for i in range(3)],1)
        if (fn*gn).sum(1).mean()<0: F=F[:,[0,2,1]]
        parts.append((V,F,np.full(len(V),mt)))
fold=lambda p:np.concatenate([np.abs(p[...,:1]),p[...,1:]],-1)
PT=.42 # the head is tipped back to look ahead
def hp(p): q=p-np.array((0,.072,-.785));c,s=np.cos(PT),np.sin(PT);return np.stack([q[...,0],q[...,1]*c+q[...,2]*s,-q[...,1]*s+q[...,2]*c],-1) # head frame: -z towards the crown
def helmet(p0):
    q=hp(p0);x_,fc,cr=q[...,0],-q[...,1],-q[...,2];ax_=np.abs(x_);w=np.stack([x_,fc,cr],-1) # fc towards the face, cr towards the crown
    w=w/.93;s=ell(w,(0,-.010,.025),(.120,.146,.140));s=su(s,ell(w,(0,.066,-.066),(.082,.078,.064)),.055);s=np.maximum(s,-(cr+.118));s=np.maximum(s,-ell(w,(0,-.01,-.13),(.088,.10,.06)))
    port=np.maximum(np.abs(cr-.022)-.052+.10*np.maximum(ax_-.04,0),.012-fc+.55*np.maximum(ax_-.085,0));vis=np.maximum(s+.003,port+.003);shell=np.maximum(s,-port);gask=np.maximum(np.abs(s)-.004,np.abs(port)-.0035);ridge=np.maximum(np.abs(s-.001)-.0025,np.minimum(np.abs(ax_-.046)-.004,9))*1.;ridge=np.maximum(ridge,.05-cr);vent=np.maximum(np.abs(s)-.004,box(np.stack([ax_,fc,cr],-1),(.026,.135,-.075),(.013,.05,.006),.004));shell=np.maximum(shell,-vent);shell=np.minimum(shell,ridge)
    cam=box(w,(-.128,.010,.050),(.016,.034,.023),.005);lens=np.linalg.norm((w-np.array((-.128,.047,.055)))*np.array((1,.8,1)),axis=-1)-.0125;mount=box(w,(-.115,.010,.045),(.014,.020,.014),.004);return [shell,vis,gask,np.minimum(cam,mount),lens]
carve(helmet,(-.17,-.13,-1.0),(.15,.27,-.60),.0036,[1,2,4,4,2],15000,.45)
nz=lambda p,f,s:np.sin(p[...,0]*f[0]+s)*np.sin(p[...,1]*f[1]+s*2)*np.sin(p[...,2]*f[2]+s*3)
def pack(p0):
    p=fold(p0);y0=.150-.05*np.maximum(p[...,2]+.35,0);q=p.copy();q[...,1]-=.030-.10*p[...,0]**2/.13*.6-.075*(p[...,2]+.31)
    a=box(q,(0,.142,-.455),(.128,.052,.105),.042);b=box(q,(0,.146,-.245),(.134,.058,.120),.046);c=box(q,(0,.128,-.135),(.120,.036,.060),.030);k=su(np.minimum(a,b),c,.02);k=k+.0035*np.sin(p[...,0]*46+4*np.sin(p[...,2]*19))*np.sin(p[...,2]*37+1.3)+.002*np.sin(p[...,0]*90+p[...,2]*70)
    fl=[np.maximum(np.abs(k)-.0045,box(q,(0,.20,-.505),(.082,.06,.050),.02)),np.maximum(np.abs(k)-.0045,box(q,(0,.21,-.245),(.074,.07,.082),.02))];pin_=np.maximum(np.abs(k)-.007,box(q,(0,.21,-.232),(.020,.07,.030),.006));yoke=np.maximum(np.abs(body(p0)-.027)-.006,np.maximum(np.abs(p[...,0]-.108+.10*(p[...,2]+.5))-.022,np.abs(p[...,2]+.52)-.10));lat=np.maximum(np.abs(body(p0)-.027)-.005,np.abs(p[...,2]+.150+.35*(p[...,0]-.12))-.019);lat=np.maximum(lat,p[...,0]-.26)
    hnd=cone(p0,(.150,.075,-.085),(.150,.085,-.02),.012,.013)
    bk=box(p,(.108,.135,-.560),(.026,.02,.018),.006);return [k,*fl,pin_,np.minimum(yoke,lat),hnd,bk]
carve(pack,(-.30,-.17,-.66),(.30,.27,.26),.0052,[3,3,3,6,4,6,6],17000,.6)
def glove(p0):
    p=fold(p0);d=cone(p,(.815,.006,-.312),(.850,.008,-.300),.037,.036);d=su(d,ell(p,(.893,.010,-.288),(.048,.024,.044)),.02)
    for i,(a,l) in enumerate(((-.030,.070),(-.011,.080),(.009,.075),(.027,.060))): o=np.array((.925,.010,-.288+a));m=o+np.array((l*.52,.006-.004*i,.012));e=m+np.array((l*.30,-.022,.014));d=su(d,np.minimum(cone(p,o,m,.0118,.0108),cone(p,m,e,.0108,.0092)),.007)
    d=su(d,cone(p,(.875,-.004,-.326),(.925,-.018,-.350),.0145,.0115),.012);cuff=np.maximum(np.abs(cone(p,(.79,.006,-.319),(.865,.008,-.296),.040,.039)),np.abs((p[...,0]-.838)*.94+(p[...,2]+.305)*.34)-.014)-.0035;return [d,cuff]
def boot(p0):
    p=fold(p0);b=su(cone(p,(.226,.006,.900),(.240,.004,.975),.050,.048),cone(p,(.240,.012,.965),(.252,-.052,1.085),.047,.033,.9),.03);b=su(b,ell(p,(.241,.022,.985),(.038,.040,.046)),.02);n_=np.array((0,.86,.51));h=(p-np.array((.246,.0,1.02)))@n_;sole=np.maximum(su(cone(p,(.240,.034,.990),(.254,-.036,1.100),.045,.039),b,.01),-(h-.022));sole=np.maximum(sole,h-.046);b=np.maximum(b,h-.026);b=np.minimum(b,sole+0);tr=np.maximum(np.abs(np.sin((p[...,2]*.86-p[...,1]*.51)*210))*.0-.0,0);lc=np.maximum(np.abs(b)-.004,np.minimum.reduce([np.abs((p[...,2]-.985)+.6*p[...,1]*0-.018*i)-.0032 for i in range(4)]));lc=np.maximum(lc,np.abs(p[...,0]-.246)-.024);lc=np.maximum(lc,p[...,1]);return [b,lc]
for s in(0,1):
    a=lambda v:(v if s else -v)
    carve(glove,((.78,-.07,-.40) if s else (-1.06,-.07,-.40)),((1.06,.08,-.20) if s else (-.78,.08,-.20)),.0032,[4,7],6500,.5);carve(boot,((.15,-.14,.85) if s else (-.33,-.14,.85)),((.33,.12,1.17) if s else (-.15,.12,1.17)),.0038,[4,7],5500,.5)
V=[CV];Fs=[CF];M=[np.zeros(len(CV),int)];Ls=[CL];Sd=[CS];o=len(CV)
for v,f,m in parts: V.append(v);Fs.append(f+o);M.append(m);Ls.append(v[:,[0,2]]);Sd.append(np.full(len(v),9.));o+=len(v)
np.savez(out,V=np.concatenate(V).astype('f4'),F=np.concatenate(Fs).astype('i4'),M=np.concatenate(M),L=np.concatenate(Ls).astype('f4'),S=np.concatenate(Sd).astype('f4'));print('total',o,sum(len(f) for f in Fs))
