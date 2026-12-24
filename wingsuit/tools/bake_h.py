import numpy as np, sys
from scipy.ndimage import gaussian_filter as gf, map_coordinates
from PIL import Image
A='../assets/'
h=np.load('dem_in.npy').astype(np.float64); n=2048; px=14000/n; rng=np.random.default_rng(7)
f=np.hypot(*np.meshgrid(np.fft.fftfreq(n),np.fft.rfftfreq(n),indexing='ij'))
def noise(wl,bw=.55):  # band noise with wavelength wl texels
    s=np.fft.rfft2(rng.standard_normal((n,n)));k=np.exp(-(np.log(np.maximum(f,1e-9)*wl)/bw)**2);k[0,0]=0
    r=np.fft.irfft2(s*k,(n,n));return r/r.std()
hs=gf(h,1.2); gy,gx=np.gradient(gf(h,2),px); sl=np.hypot(gx,gy)
steep=np.clip((sl-.75)/.8,0,1); mid=np.clip((sl-.3)/.6,0,1)
# cliff steepening: pull height away from local mean where steep
b=gf(h,5); d=h-b; h2=hs+steep*np.clip(d,-60,60)*.9
# ridged gullies, warped so they run downslope
r=0
for wl,a in((36,17),(19,10),(10,5.5),(5.5,2.6)):
    nn=noise(wl); r=r+(1-np.abs(nn)*1.15)*a
h2+=steep*r*.85+mid*(1-steep)*r*.22
# strata terraces on the big walls
per=46.; w=gf(noise(60),2)*9; q=(h2+w)/per; fr=q-np.floor(q); t=fr*fr*fr*(fr*(6*fr-15)+10)
h2+=steep*(t-fr)*per*.42
h2+=noise(14)*.5+noise(6)*.22*(1+mid*2)
# keep border equal to raw dem
yy,xx=np.mgrid[0:n,0:n]; e=np.minimum.reduce([yy,xx,n-1-yy,n-1-xx])/60.; e=np.clip(e,0,1)
h2=h*(1-e)+h2*e
print('delta',np.percentile(h2-h,[0,1,50,99,100]),h2.min(),h2.max())
np.save('h_final.npy',h2.astype(np.float32))
def enc(a,name,q):
    v=np.round(a/q).astype(np.int64)
    p=np.zeros_like(v);p[1:,1:]=v[1:,:-1]+v[:-1,1:]-v[:-1,:-1];p[0,1:]=v[0,:-1];p[1:,0]=v[:-1,0]
    d=v-p; z=np.where(d>=0,2*d,-2*d-1); print(name,'max resid',z.max())
    z[0,0]=v[0,0]*2
    im=np.zeros(a.shape+(3,),np.uint8);im[...,0]=z&255;im[...,1]=(z>>8)&255
    Image.fromarray(im).save(A+name,optimize=True)
enc(h2,'height.png',.2); enc(np.load('dem_out.npy'),'height_far.png',1.)
gy,gx=np.gradient(h2,px);s=(gx*-.6+gy*-.6+.7)/np.sqrt(1+gx**2+gy**2)
Image.fromarray((np.clip(s,0,1)*255).astype('u1')[300:1300,500:1900]).save('hs.jpg')
