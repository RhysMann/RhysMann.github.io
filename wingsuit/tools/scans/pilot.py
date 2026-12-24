"""Standing wingsuit pilot, sculpted as a signed distance field. y up, soles at y=0, facing -z. Baked: normals, occlusion, material, suit-pattern coordinates, arm weight."""
import numpy as np, struct, fast_simplification as fs
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
r=.0072;lo=np.array([-.80,-.03,-.36]);hi=np.array([.80,1.92,.42]);n=np.ceil((hi-lo)/r).astype(int)
X,Y,Z=np.meshgrid(*[np.arange(k,dtype=np.float32)*r+l for k,l in zip(n,lo)],indexing='ij');A=np.abs(X)
def cap(a,b,ra,rb,sx=1,sz=1):
    a,b=np.array(a),np.array(b);d=b-a;px,py,pz=A-a[0],Y-a[1],Z-a[2];t=np.clip((px*d[0]+py*d[1]+pz*d[2])/(d@d),0,1);return np.sqrt(((px-d[0]*t)/sx)**2+(py-d[1]*t)**2+((pz-d[2]*t)/sz)**2)-(ra+(rb-ra)*t)
def ell(c,s,sym=True):
    q=np.sqrt((((A if sym else X)-c[0])/s[0])**2+((Y-c[1])/s[1])**2+((Z-c[2])/s[2])**2);return (q-1)*min(s)
def box(c,s,rd,sym=False):
    qx=abs((A if sym else X)-c[0])-s[0]+rd;qy=abs(Y-c[1])-s[1]+rd;qz=abs(Z-c[2])-s[2]+rd;return np.sqrt(np.maximum(qx,0)**2+np.maximum(qy,0)**2+np.maximum(qz,0)**2)+np.minimum(np.maximum(qx,np.maximum(qy,qz)),0)-rd
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def sm(a,b,v): t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
SH=(.185,1.43,.02);EL=(.40,1.20,.05);WR=(.55,.985,-.035)
# suit
s=cap((0,1.02,.0),(0,1.36,.01),.150,.165,1.08,.80);s=su(s,cap((.05,1.40,.015),SH,.105,.092),.06);s=su(s,cap((0,1.44,.01),(0,1.55,.0),.082,.074),.04)
s=su(s,cap((.085,.96,.01),(.135,.52,-.028),.122,.088),.07);s=su(s,cap((.135,.52,-.028),(.165,.13,.02),.090,.082),.05);s=su(s,ell((.095,.98,.075),(.11,.12,.09)),.06)
s=su(s,cap(SH,EL,.082,.064),.05);s=su(s,cap(EL,WR,.066,.046),.04)
# hanging arm wings: sheet between arm line and flank, billowing backwards, scalloped lower edge
ty=np.clip((SH[1]-Y)/(SH[1]-WR[1]),0,1.6);ax=np.where(ty<.52,SH[0]+(EL[0]-SH[0])*ty/.52,EL[0]+(WR[0]-EL[0])*(ty-.52)/.48);bx=.135+.02*ty;u=np.clip((A-bx)/np.maximum(ax-bx,.02),0,1.3)
low=.985-.33*np.clip(1-u,0,1)**1.25+.03*np.sin(u*9);fold=.020*np.sin(u*19+Y*5)*np.sqrt(np.maximum(np.sin(np.pi*np.clip(u,0,1)),0));zc=.03+.10*np.sin(np.pi*np.clip(u,0,1))*sm(1.42,.95,Y)+fold-.05*u*ty*.9
w=np.maximum.reduce([abs(Z-zc)*.8-.0125,A-ax,bx-.03-A,low-Y,Y-1.40]);s=su(s,w,.028)
# leg wing
ly=np.clip((.96-Y)/.8,0,1);lx=.085+.08*ly;v=np.clip(A/lx,0,1);zt=.03+.085*(1-v**2)*sm(.95,.3,Y)+.016*np.cos(v*11+Y*4)*(1-v);w=np.maximum.reduce([abs(Z-zt)*.8-.0125,A-lx,.17+.07*(1-v)-Y,Y-.95]);s=su(s,w,.03)
# cloth: folds gathering at elbows, knees, waist, crotch, ankles
rng=np.random.default_rng(4)
def noise(sc,seed): g=np.random.default_rng(seed).standard_normal(n//3+2);g=gaussian_filter(g,[q/r/3 for q in sc]);g/=g.std();return map_coordinates(g,np.indices(n).reshape(3,-1)/3.,order=1).reshape(n).astype(np.float32)
f1=1-abs(noise((.05,.016,.05),1));f2=1-abs(noise((.022,.010,.026),2));f3=noise((.03,.06,.03),3)
jt=np.exp(-((Y-.52)/.13)**2)+np.exp(-((Y-1.03)/.09)**2)+np.exp(-((Y-.20)/.09)**2)+np.exp(-((A-.40)**2+(Y-1.2)**2)/.014)+.55*np.exp(-((Y-1.33)/.1)**2)
s=s-.0085*f1*(.35+jt*.75)-.0045*f2*(.25+jt)-.004*f3
s=np.maximum(s,.105+.02*np.cos(A*60)*0-Y)
hipb=abs(Y-1.015)-.012 # waist webbing is part of the harness
H=ell((0,1.695,-.012),(.128,.150,.152),False);chin=ell((0,1.625,-.085),(.092,.072,.090),False);H=su(H,chin,.05);H=np.maximum(H,-(Y-1.545-.05*sm(.02,.12,Z)))
rimv=np.maximum.reduce([abs(Y-1.700)-.052+.6*np.maximum(A-.07,0)**1.0*.35,Z+.03]);visor=np.maximum(H-.004,rimv);H=np.maximum(H,-np.maximum(H+.004,rimv-.004));cam=box((.135,1.745,-.05),(.017,.022,.034),.008);cam=np.where(X>0,cam,1);vent=np.minimum(box((0,1.82,-.075),(.012,.02,.05),.006),1)
P=box((0,1.245,.205),(.148,.225,.082),.05);P=P-.004*f1-.003*f2;P=su(P,box((0,1.075,.205),(.135,.06,.075),.035),.015)
str_=np.maximum(cap((.095,1.46,-.0),(.105,1.02,-.0),.0215,.0215,1,9)-0,np.abs(s)-.011);str_=np.maximum(str_,-Z-.4);chest=np.maximum.reduce([abs(Y-1.30)-.013,abs(s)-.012,A-.10,Z]);legst=np.maximum.reduce([abs(Y-.90+.55*(A-.1)*0+.25*Z)-.018,abs(s)-.012,A-.24]);strap=np.minimum.reduce([str_,chest,legst])
buck=np.minimum(box((.100,1.30,-.135),(.024,.017,.012),.005,True),box((.102,1.12,-.13),(.020,.024,.012),.005,True))
B=su(cap((.168,.055,-.105),(.168,.060,.045),.046,.047),cap((.168,.09,.035),(.167,.19,.025),.056,.060),.03);B=np.maximum(B,.012-Y);sole=box((.168,.016,-.035),(.052,.016,.142),.012,True)-.012*0;B=np.minimum(B,sole)
G=su(ell((.565,.945,-.045),(.034,.050,.040)),cap((.572,.915,-.06),(.560,.875,-.080),.027,.022),.02);G=su(G,cap((.548,.945,-.075),(.545,.915,-.10),.014,.012),.012);G=su(G,cap(WR,(.560,.955,-.040),.040,.034),.02)
pull=np.minimum(cap((.10,1.05,.255),(.135,1.02,.265),.015,.015),1)
parts=[(s,0),(H,1),(visor,2),(P,3),(np.minimum(strap,buck),4),(B,4),(G,4),(cam,4),(pull,4)]
D=np.minimum.reduce([p for p,_ in parts]).astype(np.float32);D=gaussian_filter(D,.55)
V,F,_,_=marching_cubes(D,0,spacing=(r,)*3);V=V+lo;print('mc',len(V),len(F))
V,F=fs.simplify(V.astype(np.float32),F.astype(np.int32),target_count=52000)
def smp(g,p): return map_coordinates(g,((p-lo)/r).T,order=1,mode='nearest')
e=.004;N=np.stack([smp(D,V+np.eye(3)[i]*e)-smp(D,V-np.eye(3)[i]*e) for i in range(3)],1);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
if ((fn*N[F[:,0]]).sum(1)).mean()<0: F=F[:,[0,2,1]]
ao=np.ones(len(V))
for d,k in((.012,.8),(.03,.9),(.07,.8),(.14,.5)): ao-=k*np.clip(d-smp(D,V+N*d),0,d)/d*.42
ao=np.clip(ao,.18,1)
M=np.stack([smp(p.astype(np.float32),V-N*.002) for p,_ in parts]);M=np.array([m for _,m in parts])[M.argmin(0)]
a=np.abs(V[:,0]);y=V[:,1];sg=np.sign(V[:,0])
ty=np.clip((SH[1]-y)/(SH[1]-WR[1]),0,1.15);ax=np.where(ty<.52,SH[0]+(EL[0]-SH[0])*ty/.52,EL[0]+(WR[0]-EL[0])*(ty-.52)/.48);bx=.135+.02*ty;u=np.clip((a-bx)/np.maximum(ax-bx,.03),0,1);W=np.where((a>bx)&(y>.60),u**1.0*sm(1.46,1.36,y+0*a)*1.0,0);W=np.where((a>.18)&(y>1.30),np.maximum(W,sm(.17,.24,a)),W);W=np.where(M==4,np.where(a>.46,1,0),W);W=np.where((M==1)|(M==2)|(M==3),0,W);W=np.where(y<.62,0,W)
arm=np.clip(((a-SH[0])*(WR[0]-SH[0])+(SH[1]-y)*(SH[1]-WR[1]))/((WR[0]-SH[0])**2+(SH[1]-WR[1])**2),0,1.05)
zf=(1.50-y)*1.13-.66;L=np.stack([sg*np.where(W>0,a*(1-W)+W*(.17+.77*arm),a),V[:,2],np.where(W>0,zf*(1-W)+W*(-.52+.16*arm),zf)],1);hm=(M==1);L[hm,0]=V[hm,0]
# one material per face, so nothing blends across a seam
fm=np.sort(M[F],1)[:,1];key=F*8+fm[:,None];uq,inv=np.unique(key.ravel(),return_inverse=True);src=uq//8;V=V[src];N=N[src];ao=ao[src];W=W[src];L=L[src];M=uq%8;F=inv.reshape(-1,3)
print('final',len(V),len(F),'mats',np.bincount(M))
o=open('/home/user/RhysMann.github.io/wingsuit/assets/pilot.bin','wb');o.write(struct.pack('<II',len(V),F.size));o.write(np.round(V*16000).astype('<i2').tobytes());o.write(np.round(L*16000).astype('<i2').tobytes());o.write(np.round(N*127).astype('i1').tobytes());o.write(M.astype('u1').tobytes());o.write(np.round(ao*255).astype('u1').tobytes());o.write(np.round(np.clip(W,0,1)*255).astype('u1').tobytes());o.write(b'\0'*((-(8+len(V)*18))%4));o.write(F.astype('<u4').tobytes());o.close()
