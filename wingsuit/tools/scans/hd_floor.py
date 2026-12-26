# the forest floor: scanned moss, needles and twigs (Poly Haven forest_leaves_02, CC0); height goes in the normal map's blue
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2,glob,sys,numpy as np
D=sys.argv[1]+'/forest_leaves_02/textures/'; f=lambda k:glob.glob(D+'*'+k+'*')[0]
d=cv2.resize(cv2.imread(f('diff')),(1024,1024),interpolation=cv2.INTER_AREA).astype('f4')/255; lin=d**2.2; g=cv2.GaussianBlur(lin,(0,0),130,borderType=cv2.BORDER_WRAP if 0 else cv2.BORDER_REFLECT); m=lin.mean((0,1)); lin=lin*(m/g)**.6; print('mean rgb',(lin.mean((0,1))[::-1]).round(4))
import bpy; im=bpy.data.images.load(f('nor')); im.colorspace_settings.name='Non-Color'; n=np.empty(im.size[0]*im.size[1]*4,'f4'); im.pixels.foreach_get(n); n=n.reshape(im.size[1],im.size[0],4)[::-1,:,2::-1].copy(); n=cv2.resize(n,(1024,1024),interpolation=cv2.INTER_AREA)
h=cv2.imread(f('disp'),-1).astype('f4'); h=h if h.ndim==2 else h[...,0]; h=cv2.resize(h,(1024,1024),interpolation=cv2.INTER_AREA); h-=cv2.GaussianBlur(h,(0,0),60); h=.5+np.clip(h/h.std()*.13,-.45,.45)
W=sys.argv[2]; cv2.imwrite(W+'m1_d.webp',(np.clip(lin,0,1)**(1/2.2)*255).round().astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,86]); cv2.imwrite(W+'m1_n.webp',(np.dstack([h,n[...,1],n[...,2]])*255).round().clip(0,255).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,88])
