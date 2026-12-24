# Photographed skies: upper hemisphere, sun turned to a common heading, brightness range folded so 8 bits hold it
import sys,os,urllib.request as U,numpy as np,cv2
os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
k,out=sys.argv[1:3]; f=f'h/{k}_4k.hdr'
if not os.path.exists(f): open(f,'wb').write(U.urlopen(U.Request(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/{k}_puresky_4k.hdr',headers={'User-Agent':'asset-fetch/1.0'}),timeout=90).read())
a=cv2.imread(f,-1)[...,::-1].astype(np.float32); H,W=a.shape[:2]; L=a@np.float32([.2126,.7152,.0722]); y,x=np.unravel_index(cv2.GaussianBlur(L,(0,0),6).argmax(),L.shape); a=np.roll(a,W//2-x,1); L=np.roll(L,W//2-x,1)
el=90-y/H*180; up=a[:H//2+40]; m=np.median(L[H//8:H//2-60]); up=up/m; col=up/(up.max(-1,keepdims=True)+1e-6); mx=up.max(-1); t=mx/(1+mx*.25)/4   # range 0..4 * median ->
im=np.clip(col*np.sqrt(t)[...,None],0,1); np.random.seed(1); im=(im*255+np.random.rand(*im.shape[:2],1)).astype('u1')
from PIL import Image; Image.fromarray(im).save(out,quality=88,method=5); print(k,'sun el',round(el,1),'size',im.shape,os.path.getsize(out)>>10,'KB','zen/hor',up[200].mean(0).round(2),up[H//2-60].mean(0).round(2))
