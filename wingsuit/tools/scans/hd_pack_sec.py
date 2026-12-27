# One river gorge (SEC=a|b|d) -> wingsuit/hd/<SEC>/: pieces, course frame, flying room and its light as smooth pictures.
# Every piece is a tile, 128 wide, whose pixels are the model's points sorted by place, so neighbours in the picture are
# neighbours on the rock and the pictures pack small. sky.webp: open sky; noon/set/rise.webp: bounced light above, sun below.
# "models" as second argument also writes the cliff models (hd/a.bin, b.bin; for ice i0.bin, i1.bin) and hd.json. Run in the folder with pc/ and bk_*/.
import sys,os,glob,gzip,json,numpy as np
sys.path.insert(0,'.')
from hd_layout import *
from scipy.spatial import cKDTree
from scipy.ndimage import minimum_filter1d,gaussian_filter
from PIL import Image
import scipy.sparse as sp
root=sys.argv[1]; out=f'{root}/{SEC}'; os.makedirs(out,exist_ok=True); AP=pieces(*RANGE); KS=['ice_0','ice_1'] if ICE else ['coastal_cliff_02','namaqualand_cliff_02']; K0=2 if ICE else 0; TW=128
def octa(n):
    n=n/np.abs(n).sum(1,keepdims=True); x,y=n[:,0].copy(),n[:,1].copy(); m=n[:,2]<0; a=(1-np.abs(y))*np.where(x>=0,1,-1); b=(1-np.abs(x))*np.where(y>=0,1,-1); return np.clip(np.c_[np.where(m,a,x),np.where(m,b,y)]*127,-127,127).round().astype('i1')
gz=lambda n,b:open(n,'wb').write(gzip.compress(b,9,mtime=0))
info={}; models=[]
for mi,k in enumerate(KS):
    m2=model(k,2); w,first,inv=np.unique(m2['W'],return_index=True,return_inverse=True); P2=m2['P'][first]; I2=inv.reshape(-1)[m2['I']]; n=len(P2); rows=-(-n//TW)
    e=np.concatenate([I2[:,[0,1]],I2[:,[1,2]],I2[:,[2,0]]]); G=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); G.data[:]=1
    o=np.argsort(P2[:,0],kind='stable'); px=np.empty(n,int)
    for c in range(TW): q=o[c*rows:(c+1)*rows]; q=q[np.argsort(P2[q,1],kind='stable')]; px[q]=np.arange(len(q))*TW+c
    info[k]=dict(G=G,n=n,px=px,rows=rows)
TH=max(v['rows'] for v in info.values())
if 'models' in sys.argv:
    for mi,k in enumerate(KS):
        m2=model(k,2); first=np.unique(m2['W'],return_index=True)[1]; P2=m2['P'][first]; lo=np.min([model(k,l)['P'].min(0) for l in(1,2,3,4)],0); hi=np.max([model(k,l)['P'].max(0) for l in(1,2,3,4)],0); tr=cKDTree(P2); f,c,wd=FC[k]; b=b''; L=[]
        for l in(1,2,3,4):
            m=model(k,l); P,I=m['P'],m['I']; W=m['W']; a=P[I[:,0]]; fn=np.cross(P[I[:,1]]-a,P[I[:,2]]-a); N=np.zeros((W.max()+1,3)); [np.add.at(N,W[I[:,q]],fn) for q in range(3)]; N=N[W]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
            dd,ii=tr.query(P,3); wt=1/(dd+.02); wt/=wt.sum(1,keepdims=True); v=np.zeros(len(P),dtype=[('p','<u2',3),('w','u1',2),('uv','<u2',2),('n','i1',2),('i','<u2',3),('_','u1',2)]); v['p']=((P-lo)/(hi-lo)*65535).round(); v['w']=(wt[:,:2]*255).round(); v['uv']=(np.clip(m['U'],0,1)*65535).round(); v['n']=octa(N); v['i']=info[k]['px'][ii]
            L.append([len(b),len(P),len(I)*3]); b+=v.tobytes()+I.astype('<u4').tobytes()
        gz(f"{root}/{('i0','i1')[mi] if ICE else 'ab'[mi]}.bin",b); models.append(dict(lo=lo.tolist(),hi=hi.tolist(),f=f,c=c,w=wd,h=float(hi[1]),lods=L))
    if ICE: models=json.load(open(f'{root}/hd.json'))['models'][:2]+models
    json.dump(dict(models=models),open(f'{root}/hd.json','w'),separators=(',',':'))
SUN=('noon','set','rise'); dirs=[f'bk_{SEC}']+(['bk3'] if SEC=='a' else []); Z={}
for d in dirs:
    for f in glob.glob(d+'/[0-9]*.npz'):
        z=np.load(f); zz={k:z[k] for k in z.files if k not in('ids','off')}
        for i,o in zip(z['ids'],z['off']): Z.setdefault(int(i),{}).update({k:(v,int(o)) for k,v in zz.items()})
ids=[i for i,p in enumerate(AP) if RANGE[0]-20<=p['s'] and (i in Z if SEC=='a' else p['s']<RANGE[1]+20)]; ids.sort(key=lambda i:AP[i]['s']); n=len(ids); H=-(-n//32)*TH; IM={k:np.zeros((H*(1 if k=='sky' else 2),4096),'u1') for k in('sky',)+SUN}; miss={}
sm=np.arange(RANGE[0]-40,RANGE[1]+(-60 if SEC=='a' else 20)*1.); CL=np.full((len(sm),2,30),9e3); PC=[]
for t,i in enumerate(ids):
    p=AP[i]; q=info[p['k']]; G=q['G']; m=q['n']; z=Z.get(i,{}); X0,Y0=t%32*TW,t//32*TH
    def put(k,a,top=0):
        T=np.zeros(TW*TH); T[q['px']]=a; T=T.reshape(TH,TW); T[q['rows']:]=T[q['rows']-1]; r=m-(TW-1)*q['rows']; 
        if r<q['rows']: T[r:,-1]=T[r:,-2]
        IM[k][top+Y0:top+Y0+TH,X0:X0+TW]=np.clip(T*255,0,255).round()
    def soft(a,lit):
        w=lit.astype(float)
        for _ in range(2): a=np.where(lit,(a*2+G@(a*w))/(2+G@w),a)
        # points buried in the rock never show: give them their neighbours' light, so the picture stays smooth
        for _ in range(6): g=G@w; b=G@(a*w); new=(w==0)&(g>0); a=np.where(new,b/np.maximum(g,1e-9),a); w=np.where(new,1,w)
        return np.where(w>0,a,.02)
    get=lambda k:z[k][0][z[k][1]:z[k][1]+m] if k in z else None
    sk=get('sky'); 
    if sk is None: miss['sky']=miss.get('sky',0)+1; sk=np.full(m,.2)
    lit=sk>.0015; put('sky',np.sqrt(np.clip(soft(np.clip(sk,0,None),lit),0,1)))
    for k in SUN:
        b=get(k+'_b')
        if b is None: miss[k]=miss.get(k,0)+1; continue
        l=get(k+'_n'); vis=np.clip(get(k+'_s')/np.maximum(l,.12),0,1); wv=np.clip(l,0,.3)*lit+1e-4; put(k,np.sqrt(np.clip(soft(np.clip(b,0,None),lit)*2,0,1)))
        for _ in range(3): vis=(vis*wv*3+G@(vis*wv))/(wv*3+G@wv)
        put(k,vis,H)
    PC.append([K0+KS.index(p['k']),p['sd'],p['s'],p['h'],p['sc'],p['m'],p['o'],t])
    mm=model(p['k'],3); fa,c,_=FC[p['k']]; m1=-1 if p['m'] else 1; ss=p['s']+(mm['P'][:,0]-c)*p['sc']*m1; hh=p['h']+mm['P'][:,1]*p['sc']; oo=lean(0,np.float64(p['h']+4))+p['o']-(mm['P'][:,2]-fa)*p['sc']; a=np.round(ss-sm[0]).astype(int); b=(hh//4).astype(int); k=(a>=0)&(a<len(sm))&(b>=0)&(b<30); np.minimum.at(CL,(a[k],p['sd'],b[k]),oo[k])
for k,a in IM.items(): Image.fromarray(a).save(f'{out}/{k}.webp',quality=int(os.environ.get('Q',82)),method=4)
CL=minimum_filter1d(CL,3,axis=0); gz(out+'/room.bin',np.clip(CL,-20,100).astype('<f4').tobytes())
P1=np.arange(RANGE[0]-40,RANGE[1]+(-59 if SEC=='a' else 41)*1.); q=C(P1); gz(out+'/path.bin',np.concatenate([np.c_[q[:,0],q[:,1],q[:,2],q[:,5]],np.c_[q[:,3],q[:,4],q[:,6],P1*0]]).astype('<f4').tobytes())
W=sorted(glob.glob(dirs[0]+'/w*.npz'),key=lambda f:int(os.path.basename(f)[1:-4])); w0=int(os.path.basename(W[0])[1:-4]) if W else 7946; M_=J['sun'][1]; rows=[]
for f in W:
    z=np.load(f); rows.append(np.stack([z['sky'],z['noon_b']*2,z['noon_s']/M_,z['set_b']*2,z['set_s']/math_sin(17) if 0 else z['set_s']/np.sin(np.radians(17)),z['rise_b']*2,z['rise_s']/np.sin(np.radians(24))],-1).reshape(-1,56,7))
wa=np.clip(gaussian_filter(np.concatenate(rows).transpose(1,0,2),(1,1,0)),0,1); wa[...,[0,1,3,5]]=np.sqrt(wa[...,[0,1,3,5]]); gz(out+'/water.bin',(wa*255).round().astype('u1').tobytes())
json.dump(dict(pieces=PC,H=H,TH=TH,s0=int(P1[0]),n=len(P1),room=len(sm),w0=w0,wn=wa.shape[1]),open(out+'/sec.json','w'),separators=(',',':'))
r=CL[60:-60,:,2:14]; print(SEC,'pieces',n,'missing',miss,'H',H,'TH',TH,'room p1/p10/p50',np.percentile(r[r<9e2],[1,10,50]).round(1),{f:os.path.getsize(f'{out}/{f}')//1000 for f in os.listdir(out)})
