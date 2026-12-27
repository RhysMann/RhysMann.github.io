# open ground: sharper scans (Poly Haven, CC0) matched to the colour of the ones they replace; height in the normal map's blue
import bpy,cv2,glob,sys,numpy as np
from PIL import Image
D,A,W=sys.argv[1:4]
for i,a,ch in ((0,'leafy_grass',.8),(2,'grass_path_2',1.),(3,'aerial_rocks_02',.8)):
    f=lambda k:glob.glob(f'{D}/{a}/textures/*{k}*')[0]; rs=lambda x:cv2.resize(x,(1024,1024),interpolation=cv2.INTER_AREA)
    old=(np.array(Image.open(f'{A}/m{i}_d.webp').convert('RGB')).astype('f4')/255)**2.2; om=old.mean((0,1)); lin=(rs(np.array(Image.open(f('diff')).convert('RGB')).astype('f4'))/255)**2.2
    w=lin.mean((0,1)); big=cv2.blur(np.tile(lin,(3,3,1)),(301,301))[1024:2048,1024:2048]; lin=lin*(w/big)**.5; l=lin.mean(2,keepdims=True); lin=l+(lin-l)*ch; lin*=.35*om.mean()/lin.mean()+.65*om/lin.mean((0,1)); print(a,om.round(3),lin.mean((0,1)).round(3),'contrast',(old.std()/old.mean()).round(2),(lin.std()/lin.mean()).round(2))
    im=bpy.data.images.load(f('nor')); im.colorspace_settings.name='Non-Color'; n=np.empty(im.size[0]*im.size[1]*4,'f4'); im.pixels.foreach_get(n); n=rs(n.reshape(im.size[1],im.size[0],4)[::-1,:,:3].copy())
    h=cv2.imread(f('disp'),-1).astype('f4'); h=rs(h if h.ndim==2 else h[...,0]); h-=cv2.GaussianBlur(h,(0,0),70); h=.5+np.clip(h/h.std()*.14,-.45,.45)
    Image.fromarray((np.clip(lin,0,1)**(1/2.2)*255).round().astype('u1')).save(f'{W}m{i}_d.webp',quality=86,method=5); Image.fromarray((np.dstack([n[...,0],n[...,1],h])*255).round().clip(0,255).astype('u1')).save(f'{W}m{i}_n.webp',quality=86,method=5)
