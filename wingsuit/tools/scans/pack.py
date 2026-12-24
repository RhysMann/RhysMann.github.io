import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import gaussian_filter as gf
A='../../assets/'
def pack_layers():
    # (scan, target mean linear colour, how much of its own hue to keep, detrend)
    L=[('marble_cliff_04',(.27,.255,.235),.30),('marble_cliff_06',(.25,.235,.215),.35),('aerial_rocks_01',(.20,.195,.165),.75),('aerial_rocks_04',(.115,.120,.065),.8),('rocky_terrain_02',(.075,.105,.030),.9),('snow_02',(.86,.89,.93),.1)]
    def one(t):
        i,(n,c,s)=t;d=(np.asarray(Image.open(n+'_d.jpg').convert('RGB').resize((1024,1024)))/255.)**2.2;lo=np.stack([gf(d[...,k],150,mode='wrap') for k in range(3)],-1);d=d/(lo**.7)*lo.mean((0,1))**.7
        l=d@[.3,.59,.11];g=l[...,None]*np.array(c)/(l.mean()*np.dot(c,[.3,.59,.11]))*np.dot(c,[.3,.59,.11]);own=d/d.mean((0,1))*np.array(c);d=g*(1-s)+own*s
        if n in('rocky_terrain_02','aerial_rocks_04'):
            lm=d@[.3,.59,.11];d=d*np.minimum(1,lm.mean()*1.7/lm)[...,None];g=d[...,1];d[...,2]=np.minimum(d[...,2],g*.42);d[...,0]=np.minimum(d[...,0],g*1.02);d=d/d.mean((0,1))*np.array(c)
        h=np.asarray(Image.open(n+'_h.jpg').convert('L').resize((1024,1024)))/255.;h=h-gf(h,120,mode='wrap');h=np.clip(h/(h.std()*5)+.5,0,1)
        N=np.asarray(Image.open(n+'_n.jpg').convert('RGB').resize((1024,1024),Image.LANCZOS)).copy();N[...,2]=h*255
        Image.fromarray((np.clip(d,0,1)**(1/2.2)*255).astype('u1')).save(f'{A}m{i}_d.webp',quality=80,method=5);Image.fromarray(N).save(f'{A}m{i}_n.webp',quality=82,method=5)
        return n,d.mean((0,1)).round(3)
    with ThreadPoolExecutor(3) as p: print(list(p.map(one,enumerate(L))))
def trees():
    for k,name in((0,'fir'),(1,'fir_n')):
        W=np.zeros((2304,2048,4),np.float32)
        for t in(0,1):
            for r,e in enumerate((5,30,62)):
                for a in range(8):
                    im=np.asarray(Image.open(f'im_t{t}_{e}_{a}_{k}.png').convert('RGBA'),np.float32)/255;al=im[...,3:];rgb=im[...,:3]
                    pm=(rgb*al).reshape(384,2,256,2,3).mean((1,3));m=al.reshape(384,2,256,2,1).mean((1,3))
                    c=pm.copy();w=m.copy()   # bleed colour into transparent texels
                    out=np.where(w>0,c/np.maximum(w,1e-4),0)
                    for s in(2,6,18,50):
                        gc=np.stack([gf(c[...,q],s) for q in range(3)],-1);gw=gf(w[...,0],s)[...,None];out=np.where((w>.05)|(out.sum(-1,keepdims=True)>0),out,np.where(gw>1e-4,gc/np.maximum(gw,1e-4),0))
                    y=(t*3+r)*384;W[y:y+384,a*256:a*256+256]=np.concatenate([out,m],-1)
        im=(W.clip(0,1)*255).astype('u1')
        if k==0: Image.fromarray(im).save(A+'fir.webp',quality=82,alpha_quality=80,method=4,exact=True);v=im[...,:3]*(im[...,3:]/255)+110*(1-im[...,3:]/255);Image.fromarray(v.astype('u1')).resize((1024,1152)).save('firs.jpg')
        else: Image.fromarray(im[...,:3]).save(A+'fir_n.webp',quality=80,method=4)
if __name__=='__main__':
    import sys;(pack_layers if sys.argv[1]=='m' else trees)()
