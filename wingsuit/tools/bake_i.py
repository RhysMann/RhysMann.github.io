import numpy as np
from scipy.ndimage import gaussian_filter as gf, zoom
from PIL import Image
import json
A='../assets/'
def go(k,px):
    a=np.median(np.load(f'img_{k}.npy'),0)/10000.; h=np.load(f'dem_{k}.npy')
    if k=='out': h=zoom(h,2,order=1)
    gy,gx=np.gradient(gf(h,1.5 if k=='in' else .8),px); N=np.sqrt(1+gx**2+gy**2)
    ze=np.radians(29);az=np.radians(147) # sun: from SE. east=+x, south=+row
    S=(np.sin(ze)*np.sin(az),-np.sin(ze)*np.cos(az),np.cos(ze))
    ci=np.clip((-gx*S[0]-gy*S[1]+S[2])/N,0,1); c=.3
    corr=np.clip((np.cos(ze)+c)/(ci+c),.72,2.1)
    ndvi=(a[...,3]-a[...,0])/(a[...,3]+a[...,0]+1e-3); g=a[...,1]
    snow=np.clip((g-.22)/.25,0,1)*np.clip((.25-ndvi)/.15,0,1)
    veg=np.clip((ndvi-.25)/.3,0,1)
    nir=a[...,3]*corr
    forest=np.clip((.33-nir)/.07,0,1)*np.clip((ndvi-.62)/.1,0,1)*np.clip((.062-g*corr)/.018,0,1)*np.clip((2150-h)/200,0,1)
    shade=np.clip((a[...,2]/(a[...,0]+1e-3)-1.05)/.25,0,1)*np.clip((.16-g)/.06,0,1)*(1-veg)
    alb=a[...,:3]*corr[...,None]
    rock=gf(np.where((veg<.2)&(snow<.05)&(shade<.05),1.,0),12)+1e-4
    rc=np.stack([gf(alb[...,i]*((veg<.2)&(snow<.05)&(shade<.05)),12)/rock for i in range(3)],-1)
    sh=np.clip(gf(shade,1.5)*1.6,0,1)[...,None]
    if k=='in': alb=alb*(1-sh)+np.where(rc>0.02,rc,[.17,.155,.14])*sh
    alb=alb*(1-snow[...,None])+snow[...,None]*np.clip(alb,.6,.92)
    return a,h,np.clip(alb,0,.95),snow,forest,ndvi,N,shade
def save(alb,name,q,size=None):
    im=Image.fromarray((np.clip(alb,0,1)**(1/2.2)*255).astype('u1'))
    if size: im=im.resize((size,size),Image.LANCZOS)
    im.save(A+name,quality=q,subsampling=1,optimize=True)
a,h,alb,snow,forest,ndvi,N,shade=go('in',14000/2048); save(alb,'sat.jpg',88)
sl=np.sqrt(N*N-1)
forest=np.clip(gf(forest,.7),0,1)
rock=np.clip((.42-ndvi)/.25,0,1)*(1-snow); rock=np.maximum(rock,np.clip((sl-1.1)/.5,0,1)*(1-snow))
Image.fromarray((np.stack([gf(snow,.6),forest,gf(rock,.6)],-1)*255).clip(0,255).astype('u1')).save(A+'mask.jpg',quality=74,subsampling=0)
# chalets from built-up spectral signature
b=(ndvi<.62)&(ndvi>.05)&(a[...,0]>.055)&(sl<.42)&(h<1720)&(snow<.05)&(forest<.2)
den=gf(b.astype(float),7); rng=np.random.default_rng(3); pts=[]; occ=set()
ys,xs=np.nonzero(b&(den>.3)); o=rng.permutation(len(ys))
for i in o:
    y,x=ys[i],xs[i];c=(y//3,x//3)
    if min(y,x)<40 or max(y,x)>2007 or any((c[0]+u,c[1]+v) in occ for u in(0,) for v in(-1,0,1)): continue
    occ.add(c); g=np.gradient(h[y-2:y+3,x-2:x+3]);ang=np.arctan2(g[0][2,2],g[1][2,2])
    pts.append([round((x+rng.random())*14000/2048-7000),round((y+rng.random())*14000/2048-7000),round(float(ang+rng.normal(0,.2))*100)])
    if len(pts)>=3800: break
json.dump([v for p in pts for v in p],open(A+'chalets.json','w'),separators=(',',':')); print('chalets',len(pts),'forest',forest.mean())
_,_,alo,*_=go('out',31.25); save(alo,'sat_far.jpg',86)
W=Image.new('RGB',(2100,700))
W.paste(Image.open(A+'sat.jpg').resize((700,700)),(0,0));W.paste(Image.open(A+'mask.jpg').resize((700,700)),(700,0))
f=np.zeros((2048,2048),'u1')
for p in pts: f[int((p[1]+7000)/6.836)][int((p[0]+7000)/6.836)]=255
W.paste(Image.fromarray(f).resize((700,700),Image.BOX).point(lambda v:min(255,v*6)),(1400,0));W.save('bi.jpg')
