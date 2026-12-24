# Two close-up ground layers at true scale: m0 = turf, soil and stones (15 m across), m1 = grass and litter (2 m across).
# python3 turf.py <assets dir>, run beside the scans fetched with: get.py tex 2k:coast_sand_rocks_02 2k:forrest_ground_01
import sys,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
G=np.array([.3,.6,.1])
for i,(n,c,sm) in enumerate((('coast_sand_rocks_02',(.098,.098,.052),150),('forrest_ground_01',(.105,.108,.058),110))):
    d=(np.asarray(Image.open(n+'_d.jpg').convert('RGB').resize((1024,1024),Image.LANCZOS))/255.)**2.2
    lo=gf(d@G,sm,mode='wrap')[...,None]; d=d*(lo.mean()/lo)**.7; l=(d@G)[...,None]
    gr=np.clip((d[...,1:2]/np.maximum(d[...,:1],1e-3)-1.0)*2.2,0,1)                       # how much of this texel is living grass
    turf=l*np.array([1.02,1.10,.42]); earth=l*(.55*d/np.maximum(l,1e-3)+.45*np.array([1.06,1.,.84]))   # alpine olive green; soil and stone keep their own hue
    d=turf*gr*1.25+earth*(1-gr); m=d.mean((0,1)); d=d*(np.array(c)/m)**np.array([.8,.8,.8])*(np.dot(c,G)/(m@G))**.2
    h=np.asarray(Image.open(n+'_h.jpg').convert('L').resize((1024,1024)))/255.; h=h-gf(h,60,mode='wrap'); h=np.clip(h/(h.std()*5)+.5,0,1)
    N=np.asarray(Image.open(n+'_n.jpg').convert('RGB').resize((1024,1024),Image.LANCZOS)).copy(); N[...,2]=h*255
    o=(np.clip(d,0,1)**(1/2.2)*255).astype('u1'); Image.fromarray(o).save(f'{sys.argv[1]}/m{i}_d.webp',quality=84,method=5); Image.fromarray(N).save(f'{sys.argv[1]}/m{i}_n.webp',quality=82,method=5); Image.fromarray(o).save(f't{i}.png'); print(n,d.mean((0,1)).round(3),'grass share',gr.mean().round(2))
