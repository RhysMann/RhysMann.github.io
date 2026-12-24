# Close-up limestone grain: red/green = surface direction, blue = light and dark. python3 grain.py <assets dir>, beside get.py tex 2k:marble_rock_01
import sys,numpy as np,cv2; from PIL import Image
n='marble_rock_01'; R=lambda a:cv2.resize(a,(1024,1024),interpolation=cv2.INTER_AREA)
l=R((cv2.imread(n+'_d.jpg')/255.).astype('f4')**2.2)@np.float32([.11,.59,.3]); p=np.pad(l,256,'wrap'); l=l/cv2.GaussianBlur(p,(0,0),60)[256:-256,256:-256]; l=l/l.mean()
N=R(cv2.imread(n+'_n.jpg').astype('f4')/255.)[...,::-1]; Image.fromarray(np.stack([N[...,0]*255,N[...,1]*255,np.clip(l*.5,0,1)*255],-1).astype('u1')).save(sys.argv[1]+'/grain.webp',quality=84,method=6)
