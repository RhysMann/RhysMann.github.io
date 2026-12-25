# joins the air probes of hd_bake_air.py into hd/air.bin: sky, then noon, sunset and sunrise bounce (6 sides, rgb, square roots), then how far each sun reaches; arguments: folder to write to, folder of the bakes
import numpy as np,glob,os,sys,gzip
D=sys.argv[2]; Z=[np.load(f) for f in sorted(glob.glob(D+'/p*.npz') or glob.glob(D+'/[0-9]*.npz'),key=lambda f:int(os.path.basename(f)[:-4].lstrip('p')))]; g=lambda k:np.concatenate([z[k].reshape(len(z['s']),4,9,*z[k].shape[1:]) for z in Z])
s=np.concatenate([z['s'] for z in Z]); assert np.allclose(np.diff(s),3); sk=g('sky'); ok=sk.sum((-1,-2))>.12*np.median(sk.sum((-1,-2)),axis=2,keepdims=True)
def fill(a): # probes inside the rock take the nearest open neighbour's light, towards the middle
    a=a.copy()
    for side in(range(3,-1,-1),range(5,9)):
        for o in side: q=o+1 if o<4 else o-1; bad=~ok[:,:,o]; a[:,:,o][bad]=a[:,:,q][bad]
    k=a.copy(); k[1:-1]=(a[:-2]+2*a[1:-1]+a[2:])/4; return k
c=[np.sqrt(np.clip(fill(g(k)).reshape(-1,18)*m,0,1)) for k,m in(('sky',1),('noon_b',2),('set_b',2),('rise_b',2))]+[np.clip(fill(g(k)).reshape(-1,1),0,1) for k in('noon_s','set_s','rise_s')]
b=np.round(np.concatenate(c,1)*255).astype('u1'); open(sys.argv[1]+'/air.bin','wb').write(gzip.compress(b.tobytes(),9,mtime=0)); print('air',len(s),b.shape,s[0],s[-1],'in rock',(~ok).mean().round(3),os.path.getsize(sys.argv[1]+'/air.bin'))
