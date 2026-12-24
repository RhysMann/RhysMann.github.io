import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf
from PIL import Image
A='../assets/'; n=1024; rng=np.random.default_rng(5)
Y,X=np.mgrid[0:n,0:n]/n
fr=np.hypot(*np.meshgrid(np.fft.fftfreq(n)*n,np.fft.rfftfreq(n)*n,indexing='ij'))
def band(k,bw=.5):
    s=np.fft.rfft2(rng.standard_normal((n,n)));w=np.exp(-(np.log(np.maximum(fr,1e-6)/k)/bw)**2);w[0,0]=0;r=np.fft.irfft2(s*w,(n,n));return r/r.std()
def facet(c,sl,warp):
    p=rng.random((c,2));t=cKDTree(p,boxsize=1);wx=band(6)*warp;wy=band(6)*warp
    q=np.stack([(X+wx)%1,(Y+wy)%1],-1).reshape(-1,2);d,i=t.query(q,k=2,workers=4)
    v=(q-p[i[:,0]]+.5)%1-.5;s=rng.normal(0,sl,(c,2));o=rng.normal(0,1,c)
    cell=np.sqrt(1/c);h=(v*s[i[:,0]]).sum(1)/cell+o[i[:,0]]*.5
    crack=np.clip((d[:,1]-d[:,0])/cell*7,0,1);return h.reshape(n,n),crack.reshape(n,n)
def out(h,name,st,var):
    h=(h-h.min())/(h.max()-h.min()); gx=(np.roll(h,-1,1)-np.roll(h,1,1))*n/2*st;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*n/2*st
    l=np.sqrt(1+gx*gx+gy*gy); print(name,'slope rms',np.hypot(gx,gy).std())
    Image.fromarray((np.stack([-gx/l*.5+.5,-gy/l*.5+.5,np.clip(var,0,1)],-1)*255).astype('u1')).save(A+name,quality=74 if 'grass' in name else 88,subsampling=0)
    return h
h=0;cr=1
for c,a in((40,1.),(220,.5),(1200,.24),(6000,.11)):
    f,k=facet(c,1.0,.004);h=h+f*a;cr=cr*(1-(1-k**.6)*.38*a**.3);h=h-(1-k**.5)*a*.16
h=gf(h+band(60)*.05+band(160)*.02,.6,mode='wrap'); H=(h-h.min())/(h.max()-h.min())
v=.5+(gf(cr,.5,mode='wrap')-.8)*.7+band(12,.9)*.05+band(150)*.05+(H-.5)*.35
Hr=out(h,'rock.jpg',.10,v)
g=band(30,.8)*.35+np.abs(band(90))*.5+band(200)*.45; out(g,'grass.jpg',.028,.5+band(220)*.13+band(60)*.09+band(14)*.08)
s=band(10,.7)*1.+band(30)*.35+band(170)*.05
Y2=(Y*26+band(5)*.35); s=s+np.sin(Y2*2*np.pi)*.28; out(s,'snow.jpg',.022,.5+band(300)*.12+band(20)*.08)
# geometry displacement (0.3m texel, 160 m tile): rock blocks | gentle ground
g=band(7,.8)*.5+band(20)*.25
D=np.stack([gf(Hr,1.5,mode='wrap'),np.clip(g/6+.5,0,1),Hr*0],-1)[::2,::2]
Image.fromarray((D*255).round().astype('u1')).save(A+'detail.png',optimize=True)
# cloud/noise texture: tileable rgba-ish octaves
c=np.stack([band(4,.6)*.16+.5,band(12,.7)*.16+.5,band(40,.7)*.16+.5],-1).clip(0,1);Image.fromarray((c*255).astype('u1')).resize((512,512)).save(A+'noise.png')
Image.fromarray(np.hstack([np.asarray(Image.open(A+x+'.jpg')) for x in('rock','grass','snow')])).resize((1500,500)).save('bt.jpg')
