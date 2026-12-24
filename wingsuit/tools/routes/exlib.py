import numpy as np, json
from long import H, DS
def blur(a,r):
    k=1+np.cos(np.arange(-r,r+1)/(r+1)*np.pi);k/=k.sum();m=len(a);o=a.copy()
    for i in range(1,m-1):
        R=min(r,i,m-1-i)
        if R: w=1+np.cos(np.arange(-R,R+1)/(R+1)*np.pi);o[i]=(a[i-R:i+R+1]*(w/w.sum())[:,None] if a.ndim>1 else a[i-R:i+R+1]*(w/w.sum())).sum(0)
    return o
def resample(p,ds):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,[0,2]],axis=0).T))];s=np.arange(0,d[-1],ds);return np.stack([np.interp(s,d,p[:,i]) for i in range(3)],1)
