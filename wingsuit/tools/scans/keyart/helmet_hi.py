"""The helmet and goggles, sculpted once as a signed distance field and fitted to every pilot: assets/flyer.bin, flyer_s.bin (flying), pilot.bin (standing).
head frame: x across, f towards the face, c towards the crown, metres. materials: 1 painted shell, 2 mirror lens, 4 rubber and padding, 8 carbon, 9 goggle strap"""
import numpy as np, struct, sys, fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
R=.00145; lo=np.array([-.150,-.180,-.150]); hi=np.array([.150,.185,.182]); n=np.ceil((hi-lo)/R).astype(int)
X,F,C=np.meshgrid(*[np.arange(k,dtype='f4')*R+l for k,l in zip(n,lo)],indexing='ij'); A=abs(X)
def sm(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def sx(a,b,k): return -su(-a,-b,k)
def ell(c,s,p=2.): c,s=np.array(c),np.array(s); q=(abs((X-c[0])/s[0])**p+abs((F-c[1])/s[1])**p+abs((C-c[2])/s[2])**p)**(1/p); return (q-1)*s.min()
def rbox(u,v,hu,hv,r): a=abs(u)-hu+r; b=abs(v)-hv+r; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
def true(d): g=np.gradient(d,R); return d/np.maximum(np.sqrt(sum(q*q for q in g)),.35)  # back to real distances
# --- shell: long skull, tapered tail, pushed-out chin bar
S=ell((0,-.012,.018),(.119,.150,.144),2.25); S=su(S,ell((0,-.098,.020),(.078,.078,.078),2.2),.05); S=su(S,ell((0,.070,-.074),(.080,.092,.050),2.5),.045)
E0=true(S); S=np.maximum(S,-(C+.120+.22*np.maximum(-F-.02,0)*0+.24*np.maximum(-F-.03,0))); S=true(S)
S0=S.copy()
# sculpting: two crown ribs with a channel between them, brow edge, flared tail, jaw step
along=sm(.125,.06,F)*sm(-.165,-.10,F); rib=np.exp(-((A-.041-.10*np.maximum(-F-.02,0)*.35)/.0085)**2)*along*sm(.05,.09,C); chan=sm(.034,.024,A)*along*sm(.055,.09,C)
S=S-.0062*rib+.0040*chan
S=S-.0060*np.exp(-((C-(.052+.10*(F+.10)))/.010)**2)*sm(-.085,-.125,F)*sm(.085,.055,A)          # tail lip
S=S-.0048*np.exp(-((C-.083)/.007)**2)*sm(.07,.10,F)*sm(.10,.07,A)                                # brow over the goggles
S=S-.0030*sm(-.052,-.060,C)*sm(.0,.03,F)                                                        # jaw step
# ear panel: carbon plate let into the side, a groove all round it
ep=rbox(F+.018+.25*(C+.02),C+.030,.046,.040,.017); side=sm(.05,.075,A); S=S+.0032*np.exp(-(ep/.0020)**2)*side
S=S-.0026*sm(.001,-.002,ep)*side
# --- goggles: outline measured round the face, notch for the nose
th=np.arctan2(X,F+.035)*.150; g2=rbox(th,C-.020+.10*A*0,.107,.047,.036); g2=np.maximum(g2,-(np.hypot(th/1.25,C+.043)-.021)); g2=g2-.0
port=rbox(th,C-.018,.119,.056,.036); port=np.where(F>-.045,port,1)
face=np.hypot(X/1.0,F+.035)-(.1745-.55*np.maximum(abs(C-.020)-.0,0)**2/.10*1.0)      # curved front of the lens
frame=sx(sx(abs(g2)-.0072,face-.0030,.004),-(face+.030),.003); frame=np.where(F>-.03,frame,1)
lens=np.maximum(np.maximum(g2+.0045,face+.0012),-(face+.0052)); lens=np.where(F>-.03,lens,1)
foam=np.maximum(np.maximum(abs(g2)-.0105,face+.026),-(face+.062)); foam=np.where(F>-.045,foam,1)
# outriggers and strap; the strap lies on the shell and dips towards the back
yk=.018-.16*np.maximum(-F-.02,0); st=np.maximum(abs(C-yk)-.0185,np.maximum(-(np.minimum(S0,S)+.001),np.minimum(S0,S)-.0046)); st=np.maximum(st,F-.052); st=np.maximum(st,-(np.maximum(S,S0*0-1)+9))
rg=np.sin((C-yk)*0+ (F-.0)*0); outr=sx(sx(abs(C-.018)-.021,abs(F-.050)-.017,.006),np.maximum(S0-.0085,-(S0+.004)),.003); clip=sx(sx(abs(C-yk)-.0215,abs(F+.004)-.0060,.002),np.maximum(S0-.0066,-S0),.002)
# --- openings, with dark padding behind them
def slot(u,v,hu,hv,r): return rbox(u,v,hu,hv,r)
V=np.minimum.reduce([np.where(C>.06,slot(A-.0195,F-.050,.0065,.022,.006),1),np.where(C>.06,slot(A-.0195,F+.012,.0065,.024,.006),1),np.where((C>.02)&(F<0),slot(A-.0195,F+.082,.0065,.022,.006),1),
  np.where((C>.045)&(F>.02),slot(A-.066-.0,F-.040,.0055,.024,.005),1), np.where(F>.05,slot(A-.0,C+.083,.026,.0135,.008),1), np.where(F>.04,slot(A-.050-.25*(C+.083),C+.085,.0085,.017,.006),1)])
inner=S0+.0075
sh=np.maximum(S,-np.maximum(port,-(S0+.05))); sh=np.maximum(sh,-(V)); sh=np.maximum(sh,-inner); sh=np.maximum(sh,-ell((0,0,-.135),(.088,.110,.05)))
trim=np.maximum(np.maximum(abs(S-.0002)-.0030,abs(port)-.0036),-C*0-9); trim=np.where(F>-.045,trim,1)
nc=C+.1175+.24*np.maximum(-F-.03,0); neck=np.hypot(np.where(1,E0+.0035,0),nc)-.0068
bars=np.where((F>.05)&(abs(C+.083)<.014),np.maximum(np.maximum(abs(S0+.0045)-.0014,rbox(X,C+.083,.026,.0135,.008)),np.minimum(abs(((X+C)*150)%1-.5)/150*1.0-.0009,abs(((X-C)*150)%1-.5)/150-.0009)),1)
head=np.maximum(inner+.004,-(face+.045)*0-1); head=np.maximum(head,-np.maximum(port-.002,-(S0+.030)))  # padding and shadowed face behind the openings
# --- action camera on its mount
def bx(c,s,r): q=[abs(X-c[0])-s[0]+r,abs(F-c[1])-s[1]+r,abs(C-c[2])-s[2]+r]; return np.sqrt(sum(np.maximum(k,0)**2 for k in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
cam=bx((-.1335,.012,.066),(.0125,.0175,.0225),.004) if 0 else bx((-.1300,.004,.074),(.0135,.0185,.0215),.0038); ring=np.maximum(np.hypot(X+.1300,C-.081)-.0098,abs(F-.0235)-.0035); ringh=np.maximum(np.hypot(X+.1300,C-.081)-.0074,abs(F-.0268)-.0022); ring=np.maximum(ring,-ringh); glass=np.maximum(np.hypot(X+.1300,C-.081)-.0072,abs(F-.0246)-.0012); mount=bx((-.1150,.004,.066),(.0100,.0130,.0095),.003)
parts=[(sh,1),(lens,2),(frame,8),(foam,4),(trim,4),(neck,4),(bars,8),(head,4),(st,9),(outr,8),(clip,8),(np.minimum(np.minimum(cam,ring),mount),4),(glass,2)]
D0=np.minimum.reduce([p for p,_ in parts]); smp=lambda D,p:map_coordinates(D,((p-lo)/R).T,order=1,mode='nearest')
ao=gaussian_filter((D0<0).astype('f4'),3.2); ao2=gaussian_filter((D0<0).astype('f4'),9)
def build(target):
    VV=[];FF=[];NN=[];MM=[];AA=[];o=0; made=[]
    for d,m in parts:
        d=gaussian_filter(np.clip(d,-.02,.02),.95 if m!=8 or d is frame else .4); d[[0,-1]]=.02; d[:,[0,-1]]=.02; d[:,:,[0,-1]]=.02
        if d.min()>=0: continue
        v,f,_,_=marching_cubes(d,0,spacing=(R,)*3); made.append((v+lo,f,m,d))
    w=[len(q[1])*(1.0 if q[2]!=4 else .55) for q in made]
    for (v,f,m,d),k in zip(made,w):
        t=max(60,int(target*k/sum(w)))
        if t<len(f): v,f=fs.simplify(v.astype('f4'),f.astype('i4'),target_count=t)
        e=R*1.7; g=lambda q:np.stack([smp(d,q+np.eye(3)[i]*e)-smp(d,q-np.eye(3)[i]*e) for i in range(3)],1)
        for _ in range(5): G=g(v); L=np.linalg.norm(G,axis=1,keepdims=True)+1e-9; v=v-np.clip(smp(d,v)[:,None]*2*e/np.maximum(L,.6*e),-R*.4,R*.4)*G/L   # back onto the true surface: no ragged edges
        N=g(v); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
        if (fn*N[f[:,0]]).sum()<0: f=f[:,[0,2,1]]
        a=np.clip(1.18-1.05*np.maximum(smp(ao,v+N*.004)-.10,0)*1.3-.65*np.maximum(smp(ao2,v+N*.012)-.15,0),.12,1)
        VV.append(v);FF.append(f+o);NN.append(N);MM.append(np.full(len(v),m));AA.append(a);o+=len(v)
    return np.concatenate(VV),np.concatenate(FF),np.concatenate(NN),np.concatenate(MM),np.concatenate(AA)
def keep(mask,F): k=np.flatnonzero(mask); rm=np.full(len(mask),-1); rm[k]=np.arange(len(k)); f=rm[F]; return k,f[(f>=0).all(1)]
def old(P,F,M,isold):  # the previous helmet, whole pieces only
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    _,u=np.unique(np.round(P*20000).astype(int),axis=0,return_inverse=True); u=u.ravel(); g=u[F]; k=u.max()+1; c=cc(coo_matrix((np.ones(len(g)*2),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,2]])),shape=(k,k)))[1][u]
    bad=np.zeros(len(P),bool); ok=isold(P); cnt=np.bincount(c); good=np.bincount(c,ok)==cnt; return (M==1)|(M==2)|(((M==4)|(M>7))&good[c])
PT=.42; c_,s_=np.cos(PT),np.sin(PT); H0=np.array((0,.118,-.790)); K=1.0
def fly(h): q=h*K; return np.stack([q[:,0],-q[:,1]*c_+q[:,2]*s_,-q[:,1]*s_-q[:,2]*c_],1)
def flyer(name,target):
    b=open(name,'rb').read(); nv,ni=np.frombuffer(b,'<u4',2); o=8; r=[]
    for t,k in(('<i2',3),('<i2',2),('i1',3),('u1',1),('u1',1),('u1',1)): a=np.frombuffer(b,t,nv*k,o).reshape(nv,k); o+=a.nbytes; r.append(a)
    I=np.frombuffer(b,'<u4',ni,(o+3)//4*4).reshape(-1,3).astype(int); P=r[0]/25000; bad=old(P,I,r[3][:,0],lambda p:(p[:,2]<-.655)&(abs(p[:,0])<.175)); k,I=keep(~bad,I); r=[a[k].copy() for a in r]; Q=r[0]/25000; pk=(abs(Q[:,0])<.30)&(Q[:,2]>-.66)&(Q[:,2]<.27)&(Q[:,1]>.10)&((r[3][:,0]==3)|(r[3][:,0]==6)|(r[3][:,0]==4)); r[0][pk,1]=np.round((.10+(Q[pk,1]-.10)*.62)*25000) # a slimmer pack, so the helmet shows from behind
    v,f,N,M,ao=build(target); q=fly(v)+H0; nn=fly(N)/K; add=[np.round(q*25000).astype('<i2'),np.round(np.stack([v[:,0]*K,v[:,2]*K],1)*25000).astype('<i2'),np.round(nn*127).astype('i1'),M[:,None].astype('u1'),np.round(ao*255).astype('u1')[:,None],np.full((len(v),1),255,'u1')]
    r=[np.concatenate([a,b]) for a,b in zip(r,add)]; I=np.concatenate([I,f+len(k)]); b=struct.pack('<II',len(r[0]),I.size)+b''.join(a.tobytes() for a in r); b+=b'\0'*(-len(b)%4)+I.astype('<u4').tobytes(); open(name,'wb').write(b); print(name,'removed',bad.sum(),'now',len(r[0]),len(I),len(b)//1000,'KB')
def pilot(name,target):
    b=open(name,'rb').read(); nv,ni=np.frombuffer(b,'<u4',2); o=8; r=[]
    for t,k in(('<i2',3),('<i2',3),('i1',3),('u1',1),('u1',1),('u1',1)): a=np.frombuffer(b,t,nv*k,o).reshape(nv,k); o+=a.nbytes; r.append(a)
    I=np.frombuffer(b,'<u4',ni,(o+3)//4*4).reshape(-1,3).astype(int); M0=r[3][:,0]; P=r[0]/16000; bad=(M0==1)|(M0==2)|((M0==4)|(M0>7))&(P[:,1]>1.53)&(abs(P[:,0])<.2)&(P[:,2]<.2); k,I=keep(~bad,I); r=[a[k] for a in r]
    v,f,N,M,ao=build(target); w=lambda h:np.stack([h[:,0],h[:,2],-h[:,1]],1); q=w(v)*.95+np.array((0,1.688,-.004)); add=[np.round(q*16000).astype('<i2'),np.round(v*16000).astype('<i2'),np.round(w(N)*127).astype('i1'),M[:,None].astype('u1'),np.round(ao*255).astype('u1')[:,None],np.zeros((len(v),1),'u1')]
    f=f[:,[0,2,1]] if np.linalg.det(np.array([[1,0,0],[0,0,1],[0,-1,0]]))<0 else f
    r=[np.concatenate([a,b]) for a,b in zip(r,add)]; I=np.concatenate([I,f+len(k)]); b=struct.pack('<II',len(r[0]),I.size)+b''.join(a.tobytes() for a in r); b+=b'\0'*(-len(b)%4)+I.astype('<u4').tobytes(); open(name,'wb').write(b); print(name,'removed',bad.sum(),'now',len(r[0]),len(I),len(b)//1000,'KB')

v,f,N,M,ao=build(700000); q=fly(v)+H0; np.savez('helmet_hi.npz',P=q.astype('f4'),L=np.stack([v[:,0],v[:,2]],1).astype('f4'),N=fly(N).astype('f4'),M=M.astype('f4'),A=ao.astype('f4'),I=f.astype('i4')); print(len(v),len(f))
