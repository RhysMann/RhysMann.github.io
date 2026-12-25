# cloth.npy + top.npz -> assets/cloth.webp: slopes of the folds (r: across, g: along, 0.5 = flat) and how deep in a fold (b); seen from above, +-1 m
import numpy as np,sys
from PIL import Image
from scipy.ndimage import zoom,gaussian_filter,distance_transform_edt
D=np.load('cloth.npy').astype(float); H=np.load('top.npz')['H']; D=zoom(D,1024/len(D),order=3); m=zoom((H>-9).astype(float),1.024,order=1)>.5; d=2/1024
i=distance_transform_edt(~m,return_indices=True)[1]; D=gaussian_filter(D[i[0],i[1]],1.5); g=np.gradient(D,d); ed=np.clip(distance_transform_edt(m)*d/.02,0,1)
cav=sum(np.clip((gaussian_filter(D,s)-D)/(s*d*k),0,1)*w for s,k,w in((3,.30,.45),(8,.22,.55),(22,.16,.45))); o=np.stack([.5+g[1]*ed/3,.5+g[0]*ed/3,1-np.clip(cav,0,1)*.9],-1); print('slope 95%',np.percentile(np.abs(g),95).round(2),'cavity',cav[m].mean().round(2))
Image.fromarray((np.clip(o,0,1)*255).round().astype('u1')).save(sys.argv[1],quality=90,method=6)
