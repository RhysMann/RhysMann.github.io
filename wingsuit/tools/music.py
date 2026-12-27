"""The score: 172 bpm, D minor, 32 bars, written here note by note. Three layers of equal length that loop without a seam:
pulse (strings, tension), drive (drums, bass), soar (chords, hook, brass) and the rise that carries the leap into the first bar. usage: music.py outdir"""
import numpy as np, sys, subprocess, os
from scipy.signal import butter, sosfilt, sosfiltfilt
from scipy.io import wavfile
SR=44100; BPM=172; BAR=4*60/BPM; NB=32; N=int(round(NB*BAR*SR)); S16=BAR/16; rng=np.random.default_rng(7); PAD=int(.2*SR)
hz=lambda m:440*2**((m-69)/12)
def T(d): return np.arange(int(d*SR))/SR
def filt(x,f,kind='low',o=2): return sosfilt(butter(o,np.clip(np.array(f)/(SR/2),1e-4,.98),kind,output='sos'),x)
def saw(f,t,ph=0.):  # band-limited by polyBLEP
    dt=f/SR; p=(f*t+ph)%1; y=2*p-1; a=p<dt; y[a]-=(2*(p[a]/dt)-(p[a]/dt)**2-1); b=p>1-dt; q=(p[b]-1)/dt; y[b]-=(q*q+2*q+1); return y
def adsr(n,a,d,s,r):
    t=np.arange(n)/SR; L=n/SR; e=np.where(t<a,t/a,s+(1-s)*np.exp(-(t-a)/d)); return e*np.clip((L-t)/r,0,1)
class Bus:
    def __init__(s): s.b=np.zeros((N,2))
    def add(s,x,at,g=1.,pan=0.):
        i=int(round(at*SR))%N; x=np.asarray(x); x=x[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])*1.414 if x.ndim==1 else x
        k=0
        while k<len(x): m=min(N-i,len(x)-k); s.b[i:i+m]+=x[k:k+m]*g; k+=m; i=0   # tails wrap round to the start
def room(x,sec,bright,seed):  # circular reverb: the loop's end rings into its beginning
    r=np.random.default_rng(seed); n=int(sec*SR); h=np.zeros((N,2)); e=np.exp(-np.arange(n)/SR*6.9/sec); 
    for c in(0,1): h[:n,c]=filt(filt(r.standard_normal(n),bright),180,'high')*e
    h[:n]*=np.minimum(1,np.arange(n)/SR/.012)[:,None]; h/=np.sqrt((h**2).sum(0)); return np.fft.irfft(np.fft.rfft(x,axis=0)*np.fft.rfft(h,axis=0),N,axis=0)
def cfilt(x,f,kind,o=2):  # filter a loop as a loop
    y=np.concatenate([x[-SR:],x]); return sosfilt(butter(o,np.array(f)/(SR/2),kind,output='sos'),y,axis=0)[SR:]
# ---- harmony: two bars each. root, chord
PH=[[(38,(62,65,69)),(34,(62,65,70)),(41,(60,65,69)),(36,(60,64,67))],[(38,(62,65,69)),(34,(62,65,70)),(41,(60,65,69)),(36,(60,64,67))],[(43,(62,67,70)),(34,(62,65,70)),(38,(62,65,69)),(33,(61,64,69))],[(38,(62,65,69)),(34,(62,65,70)),(41,(60,65,69)),(33,(61,64,69))]]
CH=[c for p in PH for c in p]
kicks=[]  # for the pumping
# ---- drums
def kick():
    t=T(.32); f=48+190*np.exp(-t*42); return np.tanh((np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*10)+.9*filt(rng.standard_normal(len(t)),[1200,6000],'band')*np.exp(-t*160))*2.1)*.9
def snare(v=1):
    t=T(.30); n=rng.standard_normal(len(t)); b=np.sin(2*np.pi*(196*t+1.6*(1-np.exp(-t*60))))*np.exp(-t*24)+.5*np.sin(2*np.pi*331*t)*np.exp(-t*34); return np.tanh((b*.9+filt(n,[900,9500],'band')*np.exp(-t*17)*.95+filt(n,6000,'high')*np.exp(-t*60)*.6)*1.7*v)*.8
def hat(o): t=T(.05+.16*o); return filt(filt(rng.standard_normal(len(t)),7500,'high'),14000)*np.exp(-t*(70-52*o))
def crash(d=2.6): t=T(d); n=rng.standard_normal((len(t),2)); return np.stack([filt(filt(n[:,c],3200,'high'),13000) for c in(0,1)],1)*np.exp(-t*2.0)[:,None]*.6
def taiko(f=62): t=T(1.1); x=np.sin(2*np.pi*np.cumsum(f+70*np.exp(-t*30))/SR)*np.exp(-t*4.6); return np.tanh((x+filt(rng.standard_normal(len(t)),900)*np.exp(-t*38)*.9)*1.6)*.8
drum=Bus(); dsend=Bus(); K=kick(); SN=[snare(1),snare(1.05),snare(.95)]; GH=snare(.45); TK=[taiko(58),taiko(66),taiko(80)]
for b in range(NB):
    t0=b*BAR; fill=b%8==7; half=16<=b<20
    ks=[0,10] if b%2==0 else [0,7,10]
    if half: ks=[0]; 
    for k in ks: drum.add(K,t0+k*S16,.95); kicks.append(t0+k*S16)
    for k in ([8] if half else [4,12]): drum.add(SN[(b+k)%3],t0+k*S16,.80); dsend.add(SN[0],t0+k*S16,.30)
    if not half:
        for k,g in ((7,.20),(9,.26),(15,.22)) if b%2 else ((6,.18),(9,.26)): drum.add(GH,t0+k*S16,g*1.5,pan=.15)
    for k in range(16):
        if half and k%4: continue
        drum.add(hat(0),t0+k*S16+(.004 if k%2 else 0),(.30 if k%4==2 else .16)*(.85+.3*rng.random()),pan=.25-.5*(k%2))
    for k in (2,6,10,14): drum.add(hat(1),t0+k*S16,.15,pan=-.2)
    if fill:
        for j,k in enumerate(range(8,16)): drum.add(SN[j%3],t0+k*S16,.30+.055*j,pan=(j%2-.5)*.5); 
        for j,k in enumerate((8,10,12,13,14,15)): dsend.add(TK[2-j%3],t0+k*S16,.4,pan=(j%3-1)*.5)
    if b%8==0: drum.add(crash(),t0,.42); dsend.add(TK[0],t0,.9)
    if b%4==2: dsend.add(TK[1],t0+8*S16,.35,pan=-.3); dsend.add(TK[2],t0+11*S16,.3,pan=.3)
def pump(depth,rel=.17):
    e=np.ones(N); t=T(rel*2.2); d=1-depth*np.exp(-t/rel*2.2)
    for k in kicks: i=(int(k*SR)+np.arange(len(t)))%N; e[i]=np.minimum(e[i],d)
    return e[:,None]
# ---- bass: a growling reese over a clean sub
bass=Bus(); sub=Bus()
BR=[(0,3),(3,3),(6,2),(8,2),(10,3),(13,3)]
for i,(r,ch) in enumerate(CH):
    for bb in range(2):
        for j,(k,l) in enumerate(BR):
            n=r+(12 if j==3 and bb else 0)+(0 if not(bb and j==5) else (-2 if r>34 else 2)); d=l*S16*.96; t=T(d); f=hz(n); x=sum(saw(f*(1+c),t,rng.random()) for c in(-.011,-.004,.005,.012))/4
            ct=240+1500*np.exp(-t*7)*(1 if j%2==0 else .5)+260*(.5+.5*np.sin(2*np.pi*t*BPM/60*2)); y=np.zeros_like(x); lp=bp=0.; g=2*np.sin(np.pi*np.minimum(ct,5000)/SR)
            for q in range(len(x)): lp+=g[q]*bp; hp=x[q]-lp-.55*bp; bp+=g[q]*hp; y[q]=lp
            y=np.tanh(y*2.6)*adsr(len(t),.004,.5,.8,.012); st=np.stack([y,np.roll(y,int(.0007*SR))],1); bass.add(st,(i*2+bb)*BAR+k*S16,.42)
            sub.add(np.sin(2*np.pi*f*t)*adsr(len(t),.006,1,.9,.02),(i*2+bb)*BAR+k*S16,.42)
gr=np.tanh(cfilt(np.tanh(bass.b*3.5),[420,3600],'band')*5)*.24 # grit a phone's speaker can carry
bs=(cfilt(bass.b,95,'high')+gr)*pump(.65)+sub.b*.8*pump(.75)
drive=np.tanh((drum.b+cfilt(room(dsend.b,1.3,5200,3),140,'high')*.35+dsend.b*.55)*.95)*.92+bs*.80
# ---- pulse: driven low strings, a ticking clock of plucks, slow swell beneath
st=Bus(); OST=[0,12,0,7,0,12,3,0,12,0,7,0,12,0,10,7]
for i,(r,ch) in enumerate(CH):
    rr=r+12
    for bb in range(2):
        for k in range(16):
            o=OST[k]; o=next(q for q in(3,4) if (r+q)%12 in [c%12 for c in ch]) if o==3 else o; o=7 if o==10 else o; d=S16*1.5; t=T(d); f=hz(rr+o); acc=1. if k%4==0 else .72 if k%2==0 else .5
            for v in range(4): x=saw(f*(1+rng.normal()*.0035),t+rng.random()*.01,rng.random())+filt(rng.standard_normal(len(t)),[1800,5000],'band')*.22*np.exp(-t*50); st.add(filt(x,1300+1900*acc)*adsr(len(t),.007,.10,.35,.05),(i*2+bb)*BAR+k*S16+rng.random()*.006,.125*acc,pan=(v-1.5)*.45)
pd=Bus()
for i,(r,ch) in enumerate(CH):
    d=2*BAR+.5; t=T(d)
    for m in (r+12,r+19,*ch):
        for c,p in((-.006,-.8),(.0,0),(.006,.8)): pd.add(filt(saw(hz(m)*(1+c),t,rng.random()),750)*np.minimum(1,t/.35)*np.clip((d-t)/.5,0,1),i*2*BAR,.034,pan=p)
tk=Bus()
for b in range(NB):
    for k in range(0,16,2): t=T(.09); tk.add(np.sin(2*np.pi*(1450 if k%4 else 1090)*t)*np.exp(-t*75),b*BAR+k*S16,.07 if k%4 else .11,pan=.5 if k%4 else -.5)
    if b%4==0: tk.add(TK[0],b*BAR,.50)
    if b%4==3: tk.add(TK[1],b*BAR+10*S16,.26); tk.add(TK[1],b*BAR+13*S16,.34)
pulse=st.b+room(st.b,1.7,4200,5)*.30+pd.b+room(pd.b,2.8,2600,6)*.4+tk.b+room(tk.b,2.2,3500,8)*.22
# ---- soar: wide chords that breathe with the kick, a singing hook, brass on the turns
sup=Bus(); arp=Bus(); lead=Bus(); br=Bus()
for i,(r,ch) in enumerate(CH):
    d=2*BAR; t=T(d); big=i>=12 or 4<=i<8
    for m in (*ch,ch[0]+12,*( (ch[1]+12,) if big else ())):
        for v in range(7): c=(v-3)*.0042; sup.add(filt(saw(hz(m)*(1+c),t,rng.random()),5200 if big else 3400)*adsr(len(t),.01,3,.85,.03),i*2*BAR,.030,pan=(v-3)/3*.95)
    seq=[ch[0]+12,ch[1]+12,ch[2]+12,ch[0]+24,ch[2]+12,ch[1]+12]
    for k in range(32):
        t=T(.20); f=hz(seq[k%6]); arp.add(filt(saw(f,t)+.5*saw(f*1.005,t,.3),4200)*np.exp(-t*17),i*2*BAR+k*S16,.11*(1 if k%3==0 else .65),pan=np.sin(k*1.9)*.7)
# hook: (bar, sixteenth, length, midi)
H1=[(0,0,6,74),(0,6,6,77),(0,12,4,81),(1,0,10,79),(1,10,6,77),(2,0,6,74),(2,6,6,77),(2,12,4,82),(3,0,10,81),(3,10,6,77),(4,0,6,77),(4,6,6,81),(4,12,4,84),(5,0,10,81),(5,10,3,79),(5,13,3,77),(6,0,12,79),(6,12,4,76),(7,0,8,72),(7,8,4,76),(7,12,4,79)]
H2=[(0,0,12,79),(0,12,4,82),(1,0,12,81),(1,12,4,79),(2,0,12,77),(2,12,4,79),(3,0,16,74),(4,0,12,77),(4,12,4,81),(5,0,12,86),(5,12,4,84),(6,0,16,85),(7,0,8,81),(7,8,8,85)]
def voice(m,d,up):
    t=T(d); vib=1+.0045*np.sin(2*np.pi*5.6*t)*np.clip((t-.12)/.2,0,1); f=hz(m); p=np.cumsum(f*vib*(1-.03*np.exp(-t*70)))/SR; x=sum(((p*(1+c)+o)%1)*2-1 for c,o in((0,0),(.0045,.3),(-.0045,.6)))/3+(.4*(((p*2)%1)*2-1) if up else 0); return filt(filt(x,5600),220,'high')*adsr(len(t),.008,.8,.72,.04)
for p0,H,g,up in ((8,H1,.21,0),(16,H2,.17,0),(24,H1,.24,1)):
    for b,k,l,m in H: lead.add(voice(m,l*S16*.98,up),(p0+b)*BAR+k*S16,g)
for i,(r,ch) in enumerate(CH):
    if i<4 or i>=12 or i in(8,9):
        for k,l in (((0,5),) if i%2 else ((0,3),(3,3),(6,6))):
            t=T(l*S16); 
            for m in (r+12,r+24,ch[0],ch[2]): x=sum(saw(hz(m)*(1+c),t,rng.random()) for c in(-.003,.003)); e=np.clip(t/.03,0,1); br.add((filt(x,900)*(1-e*.6)+filt(x,2600)*e*.6)*adsr(len(t),.02,.5,.6,.06),i*2*BAR+k*S16,.075)
dl=np.roll(lead.b,int(3*S16*SR),0)[:,::-1]*.33+np.roll(lead.b,int(6*S16*SR),0)*.17
soar=cfilt(sup.b,170,'high')*pump(.62)+room(sup.b,2.2,6000,9)*.16*pump(.4)+arp.b*pump(.35)+room(arp.b,1.8,6500,10)*.35+lead.b+dl+room(lead.b,2.4,5500,11)*.32+cfilt(br.b,120,'high')+room(br.b,1.8,3800,12)*.32
# ---- the rise: 4.5 s up to the first bar, then the blow and its long tail
R0=4.5; n=int((R0+3.5)*SR); t=np.arange(n)/SR; u=np.clip(t/R0,0,1); rise=np.zeros((n,2)); on=(t<R0-.05)
nz=rng.standard_normal((n,2)); 
for c in(0,1):
    a=np.zeros(n)
    for q in range(12): lo=200*1.38**q; a+=filt(nz[:,c],[lo,min(lo*1.5,17000)],'band')*np.exp(-((u*12-q)/2.2)**2)
    rise[:,c]+=a*u**2*1.5
for m,p in((50,-.6),(57,.6),(62,-.3),(65,.3),(69,0)):
    f=hz(m)*2**(u**2.2); ph=np.cumsum(f)/SR; x=sum(((ph*(1+c))%1)*2-1 for c in(-.006,0,.006)); x=filt(x,900)*(1-u)+filt(x,6000)*u; rise+=(x*u**1.3*.17*(1-.55*u*(.5+.5*np.sign(np.sin(2*np.pi*np.cumsum(4+18*u**2)/SR)))))[:,None]*np.array([1-p*.5,1+p*.5])
k=0.
while k<R0-.12:  # drum roll that tightens
    i=int(k*SR); x=TK[2]*(.10+.5*(k/R0)**2); rise[i:i+len(x)]+=x[:n-i,None]; k+=BAR/4 if k<R0*.45 else BAR/8 if k<R0*.75 else BAR/16
rise*=on[:,None]; h=int(R0*SR); m=n-h; tt=t[:m]; boom=np.tanh(np.sin(2*np.pi*np.cumsum(30+95*np.exp(-tt*5))/SR)*np.exp(-tt*1.9)*1.8)*.55; rise[h:]+=boom[:,None]; q=crash(3.2); rise[h:h+len(q)]+=q[:m]*1.5; rise[h:h+len(TK[0])]+=TK[0][:,None]*.8
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def save(x,nm,peak,loop=True,rate='128k'):
    x=x*peak/np.percentile(abs(x),99.95); x=np.where(abs(x)>.8,np.sign(x)*(.8+.18*np.tanh((abs(x)-.8)/.18)),x)
    if loop: x=np.concatenate([x[-PAD:],x,x[:PAD]])
    w=f'/tmp/{nm}.wav' if len(sys.argv)<3 else f'{sys.argv[2]}/{nm}.wav'; wavfile.write(w,SR,(x*32767).astype('i2')); subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-c:a','libmp3lame','-b:a',rate,f'{out}/{nm}.mp3'],check=True)
    X=abs(np.fft.rfft(x.mean(1)))**2; f=np.fft.rfftfreq(len(x),1/SR); tot=X.sum(); print(nm,'%.2fs'%(len(x)/SR),'rms %.1f dB'%(20*np.log10(np.sqrt((x**2).mean()))),'peak %.2f'%abs(x).max(),'low/mid/high/air %%: %s'%[round(100*X[(f>=a)&(f<b)].sum()/tot,1) for a,b in((20,150),(150,1000),(1000,5000),(5000,16000))],'clip',(abs(x)>.985).sum())
save(pulse,'pulse',.62); save(drive,'drive',.86); save(soar,'soar',.70); save(rise,'rise',.85,False,'112k'); print('loop',N/SR)
F=np.fft.rfft((pulse*.62/np.percentile(abs(pulse),99.95)+drive*.86/np.percentile(abs(drive),99.95)+soar*.7/np.percentile(abs(soar),99.95)).mean(1)); f=np.fft.rfftfreq(N,1/SR); A=abs(F)**2
print('together, dB per octave:',{int(c):round(float(10*np.log10(A[(f>=c/1.41)&(f<c*1.41)].sum()/A.sum())),1) for c in (31,62,125,250,500,1000,2000,4000,8000,14000)})
