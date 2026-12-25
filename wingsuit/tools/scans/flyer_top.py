# assets/flyer.bin -> top.npz for flyer_cloth.py: height of the suit's upper side and distance to the nearest seam, seen from above, +-1 m at 2 mm
import numpy as np,sys
b=open(sys.argv[1],'rb').read(); nv,ni=np.frombuffer(b,'u4',2); o=8
def at(t,n):
    global o; a=np.frombuffer(b,t,nv*n,o).reshape(nv,n); o+=a.nbytes; return a
P=at('i2',3)/25000; L=at('i2',2); N=at('i1',3)/127; M=at('u1',1)[:,0]; A=at('u1',1); S=at('u1',1)[:,0]; o=(o+3)//4*4; I=np.frombuffer(b,'u4',ni,o).reshape(-1,3)
T=P[I]; m=(M[I]==0).all(1)&(N[I][:,:,1].mean(1)>.05); T=T[m]; s=S[I][m]/255*.03; W=1000; H=np.full((W,W),-9.); Q=np.full((W,W),9.)
for a in np.linspace(0,1,14):
    for c in np.linspace(0,1-a,max(1,int(14*(1-a))+1)):
        w=np.array([a,c,1-a-c]); p=(T*w[None,:,None]).sum(1); i,j=[np.clip(((p[:,k]+1)/2*W).astype(int),0,W-1) for k in(2,0)]; np.maximum.at(H,(i,j),p[:,1]); np.minimum.at(Q,(i,j),s@w)
np.savez('top.npz',H=H,Q=Q)
