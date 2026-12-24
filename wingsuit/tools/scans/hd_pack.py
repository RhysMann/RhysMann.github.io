# models (4 detail levels), baked light, course frame and flying room -> wingsuit/hd. Run in the folder with pc/ and bk/.
import sys,os,glob,gzip,json,numpy as np
sys.path.insert(0,'.')
from layout import *
from scipy.spatial import cKDTree
import scipy.sparse as sp
out=sys.argv[1]; AP=pieces(*RANGE); KS=['coastal_cliff_02','namaqualand_cliff_02']; meta=dict(models=[],pieces=[])
def octa(n):
    n=n/np.abs(n).sum(1,keepdims=True); x,y=n[:,0].copy(),n[:,1].copy(); m=n[:,2]<0; a=(1-np.abs(y))*np.where(x>=0,1,-1); b=(1-np.abs(x))*np.where(y>=0,1,-1); return np.clip(np.c_[np.where(m,a,x),np.where(m,b,y)]*127,-127,127).round().astype('i1')
math_sin=lambda d:float(np.sin(np.radians(d)))
gz=lambda n,b:open(f'{out}/{n}','wb').write(gzip.compress(b,9))
info={}
for mi,k in enumerate(KS):
    m2=model(k,2); w,first,inv=np.unique(m2['W'],return_index=True,return_inverse=True); P2=m2['P'][first]; I2=inv.reshape(-1)[m2['I']]; lo=np.min([model(k,l)['P'].min(0) for l in(1,2,3,4)],0); hi=np.max([model(k,l)['P'].max(0) for l in(1,2,3,4)],0); tr=cKDTree(P2); n=len(P2)
    e=np.concatenate([I2[:,[0,1]],I2[:,[1,2]],I2[:,[2,0]]]); G=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); G.data[:]=1; info[k]=dict(G=G,n=n,P=P2)
    f,c,wd=FC[k]; b=b''; L=[]
    for l in(1,2,3,4):
        m=model(k,l); P,I=m['P'],m['I']; W=m['W']; a=P[I[:,0]]; fn=np.cross(P[I[:,1]]-a,P[I[:,2]]-a); N=np.zeros((W.max()+1,3)); [np.add.at(N,W[I[:,q]],fn) for q in range(3)]; N=N[W]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
        dd,ii=tr.query(P,3); wt=1/(dd+.02); wt/=wt.sum(1,keepdims=True); v=np.zeros(len(P),dtype=[('p','<u2',3),('w','u1',2),('uv','<u2',2),('n','i1',2),('i','<u2',3),('_','u1',2)]); v['p']=((P-lo)/(hi-lo)*65535).round(); v['w']=(wt[:,:2]*255).round(); v['uv']=(np.clip(m['U'],0,1)*65535).round(); v['n']=octa(N); v['i']=ii
        L.append([len(b),len(P),len(I)*3]); b+=v.tobytes()+I.astype('<u4').tobytes()
    gz('ab'[mi]+'.bin',b); meta['models'].append(dict(lo=lo.tolist(),hi=hi.tolist(),f=f,c=c,w=wd,h=float(hi[1]),lods=L)); print(k,L)
Z={}
for f in glob.glob('bk/*.npz'):
    z=np.load(f)
    if 'ids' not in z: continue
    for i,o in zip(z['ids'],z['off']): Z[int(i)]=(f,int(o))
light=[]; base=0; from collections import defaultdict; by=defaultdict(list); [by[f].append(i) for i,(f,_) in Z.items()]
sm=np.arange(7940,8860.); CL=np.full((len(sm),2,30),9e3) # flying room: how close the rock comes to the flight line, 1 m along, 4 m up
for f in sorted(by,key=lambda f:int(os.path.basename(f)[:-4])):
    z=np.load(f); al,sn,nl=z['al'],z['sn'],z['nl']
    for i in by[f]:
        p=AP[i]; q=info[p['k']]; o=Z[i][1]; n=q['n']; A=np.clip(al[o:o+n],0,None); s=sn[o:o+n]; l=nl[o:o+n]; G=q['G']; lit=(A.sum(1)>.004)|(s>.002)
        # light noise out along the surface, without letting buried points darken their neighbours; the sun as open/closed
        w=lit.astype(float)
        for _ in range(2): g=G@w; A=np.where(lit[:,None],(A*2+G@(A*w[:,None]))/(2+g)[:,None],A)
        vis=np.clip(s/np.maximum(l,.12),0,1); wv=np.clip(l,.0,.3)*w+1e-4
        for _ in range(2): vis=(vis*wv*3+G@(vis*wv))/(wv*3+G@wv)
        light.append(np.c_[np.sqrt(np.clip(A/16,0,1))*255,vis*255].round().astype('u1')); meta['pieces'].append([KS.index(p['k']),p['sd'],p['s'],p['h'],p['sc'],p['m'],p['o'],base]); base+=n
        X,_,_,_=place(p,3); m=model(p['k'],3); fa,c,_w=FC[p['k']]; m1=-1 if p['m'] else 1; ss=p['s']+(m['P'][:,0]-c)*p['sc']*m1; hh=p['h']+m['P'][:,1]*p['sc']; oo=lean(0,np.float64(p['h']+4))+p['o']-(m['P'][:,2]-fa)*p['sc']; a=np.round(ss-sm[0]).astype(int); b=(hh//4).astype(int); k=(a>=0)&(a<len(sm))&(b>=0)&(b<30); np.minimum.at(CL,(a[k],p['sd'],b[k]),oo[k])
T=4096; H=-(-base//T); L=np.zeros((H*T,4),'u1'); L[:base]=np.concatenate(light); gz('light.bin',L.tobytes())
sp1=np.arange(7940,8861.); q=C(sp1); gz('path.bin',np.concatenate([np.c_[q[:,0],q[:,1],q[:,2],q[:,5]],np.c_[q[:,3],q[:,4],q[:,6],sp1*0]]).astype('<f4').tobytes())
# other times of day: open sky, and for each sun its bounced light and where it shines; mixed with the hour's colours when the game loads
if glob.glob('bk3/*.npz'):
    O={k:np.zeros((H*T,)+((2,) if k!='sky' else ()),'u1') for k in('sky','set','rise')}; pos={(f,i):None for f in by for i in by[f]}; b0=0; miss=0; WA=np.zeros((5,56,900)); 
    for f in sorted(by,key=lambda f:int(os.path.basename(f)[:-4])):
        f3=f.replace('bk/','bk3/'); z=np.load(f3) if os.path.exists(f3) else None
        for i in by[f]:
            q=info[AP[i]['k']]; n=q['n']; G=q['G']; o=Z[i][1]
            if z is None: miss+=1; O['sky'][b0:b0+n]=130; O['set'][b0:b0+n]=[60,0]; O['rise'][b0:b0+n]=[60,0]; b0+=n; continue
            def soft(a,lit):
                w=lit.astype(float)
                for _ in range(2): a=np.where(lit,(a*2+G@(a*w))/(2+G@w),a)
                return a
            sk=np.clip(z['sky'][o:o+n],0,None); lit=sk>.0015; O['sky'][b0:b0+n]=np.round(np.sqrt(np.clip(soft(sk,lit),0,1))*255)
            for k in('set','rise'):
                bo=soft(np.clip(z[k+'_b'][o:o+n],0,None),lit); l=z[k+'_n'][o:o+n]; vis=np.clip(z[k+'_s'][o:o+n]/np.maximum(l,.12),0,1); wv=np.clip(l,0,.3)*lit+1e-4
                for _ in range(2): vis=(vis*wv*3+G@(vis*wv))/(wv*3+G@wv)
                O[k][b0:b0+n]=np.c_[np.sqrt(np.clip(bo/.5,0,1))*255,vis*255].round()
            b0+=n
    for k in O: gz(k+'.bin',O[k].tobytes())
    from scipy.ndimage import gaussian_filter
    for f in glob.glob('bk3/w*.npz'):
        z=np.load(f); i=int(os.path.basename(f)[1:-4])-7946
        for c,(k,m) in enumerate((('sky',1),('set_b',1),('set_s',math_sin(17)),('rise_b',1),('rise_s',math_sin(24)))): a=(z[k]/m).reshape(-1,56); e=min(len(a),900-i); WA[c][:,i:i+e]=a[:e].T
    WA=np.stack([gaussian_filter(a,1.) for a in WA]); WA=np.clip(WA,0,1); WA[[1,3]]=np.clip(WA[[1,3]]*2,0,1); WA[[0,1,3]]=np.sqrt(WA[[0,1,3]]); gz('water3.bin',np.moveaxis(WA*255,0,-1).round().astype('u1').tobytes()); print('times: pieces without light',miss)
from scipy.ndimage import minimum_filter1d; CL=minimum_filter1d(CL,3,axis=0); gz('room.bin',np.clip(CL,-20,100).astype('<f4').tobytes())
ws=np.arange(7946,8846.); WL=np.zeros((56,len(ws),4),'f4'); got=np.zeros(len(ws),bool)
for f in glob.glob('bk/w*.npz'):
    z=np.load(f); i=int(os.path.basename(f)[1:-4])-7946; a=np.c_[np.clip(z['al'],0,None),z['sn'][:,None]].reshape(-1,56,4); e=min(len(a),len(ws)-i); WL[:,i:i+e]=a[:e].transpose(1,0,2); got[i:i+e]=True
if got.any():
    from scipy.ndimage import gaussian_filter
    for c in range(3): WL[...,c]=gaussian_filter(WL[...,c],1.2)
    WL[:,~got]=WL[:,got].mean((0,1)); e=np.c_[np.sqrt(np.clip(WL[...,:3]/16,0,1)).reshape(-1,3),np.clip(WL[...,3]/.7314,0,1).reshape(-1,1)]*255; gz('water.bin',e.round().astype('u1').tobytes()); meta['water']=[len(ws),56,7946,8846]; print('water',got.mean().round(2),WL[...,:3].mean().round(2),WL[...,3].max().round(2))
meta.update(H=H,s0=7940,n=len(sp1),room=[len(sm),2,30]); json.dump(meta,open(f'{out}/hd.json','w'),separators=(',',':'))
r=CL[60:900,:,2:14]; print('pieces',len(meta['pieces']),'verts',base,'room p1/p10/p50',np.percentile(r[r<9e2],[1,10,50]).round(1),{f:os.path.getsize(f'{out}/{f}')//1000 for f in os.listdir(out)})
