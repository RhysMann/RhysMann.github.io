import numpy as np, json, glob
from exlib import *
F={'mannlichen':'l3_mannlichen_1','eiger':'l3_eiger_1'}
F['valley']=max(['l4_valley_5','l3b_valley_9'],key=lambda f:len(np.load(f+'.npz')['p']));F['jungfrau']=max(['l4_jungfrau_5','l3b_jungfrau_9'],key=lambda f:len(np.load(f+'.npz')['p']))
out={}
for k in('mannlichen','valley','jungfrau','eiger'):
    z=np.load(F[k]+'.npz');p,c=z['p'],z['c'];top=p[0,1]+10;fr=[];i=0
    while i<len(c):
        if c[i]:
            j=i
            while j<len(c) and c[j]:j+=1
            fr.append(((i-1)/(len(c)-1),(j-1)/(len(c)-1)));i=j
        i+=1
    p=resample(p,24.);p[:,[0,2]]=blur(p[:,[0,2]],8);p=resample(p,24.);y=blur(p[:,1],7)
    s=np.arange(len(p))*24.;y=np.where(s<96,np.minimum(y,top-1.15*s),y);y[0]=top
    for i in range(1,len(y)):y[i]=max(y[i],y[i-1]-.95*24) if i>4 else y[i]
    for i in range(1,len(y)):y[i]=min(y[i],y[i-1]+.02*24)
    y[2:]=blur(y,4)[2:];p[:,1]=y;d=np.diff(p,axis=0);hd=np.unwrap(np.arctan2(d[:,0],-d[:,2]));cv=np.convolve(np.diff(hd)/24,np.ones(4)/4,'same');n=len(p);C=[[round(a*(n-1)),round(b*(n-1))] for a,b in fr]
    sd=min(np.hypot(p[i,0]-p[j,0],p[i,2]-p[j,2]) for i in range(0,n,4) for j in range(i+30,n,4))
    print(k,n,f'{n*24/1000:.1f}km Rmin {1/abs(cv).max():.0f} self {sd:.0f}',[f'{np.degrees(hd[min(b,len(hd)-1)]-hd[a]):.0f}deg/{(b-a)*24}m/R{(b-a)*24/abs(hd[min(b,len(hd)-1)]-hd[a]):.0f}' for a,b in C])
    out[k]=dict(path=[round(float(v),1) for q in p for v in q],corners=C)
json.dump(out,open('/home/user/RhysMann.github.io/wingsuit/assets/courses.json','w'),separators=(',',':'))
