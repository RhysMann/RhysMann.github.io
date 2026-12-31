"""The pilot for the Unreal version: a body in a tight suit, thin wings pulled into creases, harness, pack, helmet, gloves
and boots with tread. Everything is a distance field turned into triangles. x across, y up, -z forward. pilot.py [cell size]"""
import numpy as np, sys, os
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
from matplotlib.path import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb
CELL = float(sys.argv[1]) if len(sys.argv) > 1 else .004
WEB = sys.argv[2] if len(sys.argv) > 2 else ''  # out.npz triangles: the same pilot, light enough for the browser game
CUT = int(sys.argv[3]) / 385000 if WEB else 1; TOP = {}
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def cone(p,a,b,ra,rb,sy=1): # round cone, sy<1 flattens it in y
    a,b=np.array(a,float),np.array(b,float);d=b-a;q=p-a;t=np.clip(q@d/(d@d),0,1);e=q-t[...,None]*d;return np.sqrt(e[...,0]**2+(e[...,1]/sy)**2+e[...,2]**2)-(ra+(rb-ra)*t)
def ell(p,c,s,pitch=0):
    q=p-np.array(c);cs,sn=np.cos(pitch),np.sin(pitch);y=q[...,1]*cs-q[...,2]*sn;z=q[...,1]*sn+q[...,2]*cs;k0=np.sqrt((q[...,0]/s[0])**2+(y/s[1])**2+(z/s[2])**2);k1=np.sqrt((q[...,0]/s[0]**2)**2+(y/s[1]**2)**2+(z/s[2]**2)**2)+1e-9;return k0*(k0-1)/k1
def box(p,c,s,rd): q=np.abs(p-np.array(c))-np.array(s)+rd;return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-rd
SH,EL,WR=(.178,.005,-.515),(.505,.012,-.420),(.800,.006,-.315); HP,KN,AN=(.092,-.004,.115),(.158,-.018,.545),(.226,.004,.930)
def body(P): # symmetric: x is folded
    p=P.copy();p[...,0]=np.abs(p[...,0])
    d=ell(p,(0,.010,-.370),(.182,.118,.215));d=su(d,ell(p,(0,.004,-.130),(.150,.100,.200)),.07);d=su(d,ell(p,(0,.008,.065),(.172,.112,.150)),.07);d=su(d,ell(p,(.082,.030,.105),(.085,.086,.110)),.05)
    d=su(d,cone(p,(.05,.022,-.56),SH,.075,.074,.9),.06);d=su(d,ell(p,(.193,.012,-.515),(.076,.070,.074)),.04);d=su(d,cone(p,SH,EL,.060,.047),.04);d=su(d,cone(p,(.25,.030,-.50),(.42,.020,-.445),.036,.032),.03);d=su(d,cone(p,EL,WR,.049,.031),.03)
    d=su(d,cone(p,HP,KN,.092,.061),.05);d=su(d,cone(p,KN,AN,.058,.040),.03);d=su(d,ell(p,(.182,.026,.665),(.052,.050,.120)),.03);d=su(d,cone(p,(0,.03,-.60),(0,.045,-.72),.068,.062),.04);return d
def bez(a,b,c,n=30): t=np.linspace(0,1,n)[:,None];a,b,c=map(np.array,(a,b,c));return a*(1-t)**2+2*b*t*(1-t)+c*t*t
R=np.concatenate([bez((0,-.655),(.060,-.655),(.100,-.625),12),bez((.100,-.625),(.19,-.605),(.30,-.565)),bez((.30,-.565),(.62,-.480),(.845,-.385)),bez((.845,-.385),(.925,-.355),(.935,-.285),14),bez((.935,-.285),(.925,-.150),(.840,-.105),18),bez((.840,-.105),(.58,.010),(.395,.215)),bez((.395,.215),(.262,.38),(.250,.56)),bez((.250,.56),(.262,.78),(.298,.905)),bez((.298,.905),(.300,.955),(.262,.962),8),bez((.262,.962),(.12,.880),(0,.868))])
R=R[np.r_[True,np.linalg.norm(np.diff(R,axis=0),axis=1)>1e-6]]; fold=lambda p:np.concatenate([np.abs(p[...,:1]),p[...,1:]],-1)
PT=.42 # the head is tipped back to look ahead
def hp(p): q=p-np.array((0,.072,-.785));c,s=np.cos(PT),np.sin(PT);return np.stack([q[...,0],q[...,1]*c+q[...,2]*s,-q[...,1]*s+q[...,2]*c],-1) # head frame: -z towards the crown
def helmet(p0):
    q=hp(p0);x_,fc,cr=q[...,0],-q[...,1],-q[...,2];ax_=np.abs(x_);w=np.stack([x_,fc,cr],-1) # fc towards the face, cr towards the crown
    w=w/.93;s=ell(w,(0,-.010,.025),(.120,.146,.140));s=su(s,ell(w,(0,.066,-.066),(.082,.078,.064)),.055);s=np.maximum(s,-(cr+.118));s=np.maximum(s,-ell(w,(0,-.01,-.13),(.088,.10,.06)))
    port=np.maximum(np.abs(cr-.022)-.052+.10*np.maximum(ax_-.04,0),.012-fc+.55*np.maximum(ax_-.085,0));vis=np.maximum(s+.003,port+.003);shell=np.maximum(s,-port);gask=np.maximum(np.abs(s)-.004,np.abs(port)-.0035);ridge=np.maximum(np.abs(s-.001)-.0025,np.minimum(np.abs(ax_-.046)-.004,9))*1.;ridge=np.maximum(ridge,.05-cr);vent=np.maximum(np.abs(s)-.004,box(np.stack([ax_,fc,cr],-1),(.026,.135,-.075),(.013,.05,.006),.004));shell=np.maximum(shell,-vent);shell=np.minimum(shell,ridge)
    cam=box(w,(-.128,.010,.050),(.016,.034,.023),.005);lens=np.linalg.norm((w-np.array((-.128,.047,.055)))*np.array((1,.8,1)),axis=-1)-.0125;mount=box(w,(-.115,.010,.045),(.014,.020,.014),.004);return [shell,vis,gask,np.minimum(cam,mount),lens]

def pack(p0):
    p=fold(p0);y0=.150-.05*np.maximum(p[...,2]+.35,0);q=p.copy();q[...,1]-=.030-.10*p[...,0]**2/.13*.6-.075*(p[...,2]+.31)
    a=box(q,(0,.142,-.455),(.128,.052,.105),.042);b=box(q,(0,.146,-.245),(.134,.058,.120),.046);c=box(q,(0,.128,-.135),(.120,.036,.060),.030);k=su(np.minimum(a,b),c,.02);k=k+.0035*np.sin(p[...,0]*46+4*np.sin(p[...,2]*19))*np.sin(p[...,2]*37+1.3)+.002*np.sin(p[...,0]*90+p[...,2]*70)
    fl=[np.maximum(np.abs(k)-.0045,box(q,(0,.20,-.505),(.082,.06,.050),.02)),np.maximum(np.abs(k)-.0045,box(q,(0,.21,-.245),(.074,.07,.082),.02))];pin_=np.maximum(np.abs(k)-.007,box(q,(0,.21,-.232),(.020,.07,.030),.006));yoke=np.maximum(np.abs(body(p0)-.027)-.006,np.maximum(np.abs(p[...,0]-.108+.10*(p[...,2]+.5))-.022,np.abs(p[...,2]+.52)-.10));lat=np.maximum(np.abs(body(p0)-.027)-.005,np.abs(p[...,2]+.150+.35*(p[...,0]-.12))-.019);lat=np.maximum(lat,p[...,0]-.26)
    hnd=cone(p0,(.150,.075,-.085),(.150,.085,-.02),.012,.013)
    bk=box(p,(.108,.135,-.560),(.026,.02,.018),.006);return [k,*fl,pin_,np.minimum(yoke,lat),hnd,bk]

def glove(p0):
    p=fold(p0);d=cone(p,(.815,.006,-.312),(.850,.008,-.300),.037,.036);d=su(d,ell(p,(.893,.010,-.288),(.048,.024,.044)),.02)
    for i,(a,l) in enumerate(((-.030,.070),(-.011,.080),(.009,.075),(.027,.060))): o=np.array((.925,.010,-.288+a));m=o+np.array((l*.52,.006-.004*i,.012));e=m+np.array((l*.30,-.022,.014));d=su(d,np.minimum(cone(p,o,m,.0118,.0108),cone(p,m,e,.0108,.0092)),.007)
    d=su(d,cone(p,(.875,-.004,-.326),(.925,-.018,-.350),.0145,.0115),.012);cuff=np.maximum(np.abs(cone(p,(.79,.006,-.319),(.865,.008,-.296),.040,.039)),np.abs((p[...,0]-.838)*.94+(p[...,2]+.305)*.34)-.014)-.0035;return [d,cuff]
def boot(p0):
    p=fold(p0);b=su(cone(p,(.226,.006,.900),(.240,.004,.975),.050,.048),cone(p,(.240,.012,.965),(.252,-.052,1.085),.047,.033,.9),.03);b=su(b,ell(p,(.241,.022,.985),(.038,.040,.046)),.02);n_=np.array((0,.86,.51));h=(p-np.array((.246,.0,1.02)))@n_;sole=np.maximum(su(cone(p,(.240,.034,.990),(.254,-.036,1.100),.045,.039),b,.01),-(h-.022));sole=np.maximum(sole,h-.046);b=np.maximum(b,h-.026);b=np.minimum(b,sole+0);tr=np.maximum(np.abs(np.sin((p[...,2]*.86-p[...,1]*.51)*210))*.0-.0,0);lc=np.maximum(np.abs(b)-.004,np.minimum.reduce([np.abs((p[...,2]-.985)+.6*p[...,1]*0-.018*i)-.0032 for i in range(4)]));lc=np.maximum(lc,np.abs(p[...,0]-.246)-.024);lc=np.maximum(lc,p[...,1]);return [b,lc]

# ---------------------------------------------------------------- the suit
rng = np.random.default_rng(11); _n = [gaussian_filter(rng.standard_normal((64, 64, 64)), 1., mode='wrap') for _ in range(4)]; _n = [a / a.std() for a in _n]
def noise(p, f, k=0): return map_coordinates(_n[k], [(p[..., i] * f[i] + 7.3 * k) for i in range(3)], order=1, mode='grid-wrap')
def line(p, c, turns, k, r0=0.):  # creases that run out from a point where the cloth is pulled
    dx, dz = p[..., 0] - c[0], p[..., 2] - c[1]; a = np.arctan2(dz, dx); r = np.hypot(dx, dz); return map_coordinates(_n[k][:, :, 5], [a * turns, r * 9 + a * 2], order=1, mode='grid-wrap')
O2 = np.concatenate([R, R[::-1][1:-1] * [-1, 1]]); O2 = np.concatenate([np.linspace(O2[i], O2[(i + 1) % len(O2)], 12, endpoint=False) for i in range(len(O2))]); shape = Path(O2); tree = cKDTree(O2)
pull = lambda r, w: np.exp(-r / w) * (1 - np.exp(-(r / .07) ** 2))
def suit(p):
    q = fold(p); x, y, z = q[..., 0], p[..., 1], p[..., 2]; b = body(p)
    joint = lambda c, r: np.exp(-((q - np.array(c)) ** 2).sum(-1) / r ** 2)
    f = 1 - np.abs(noise(p, (26, 26, 60), 0)); g = 1 - np.abs(noise(p + .02 * noise(p, (9, 9, 9), 1)[..., None], (14, 14, 34), 2)); fold_ = .0030 * f + .0075 * g
    amt = .35 + 1.1 * (joint(EL, .10) + joint(KN, .12) + joint(HP, .13) + joint(SH, .11) + joint(AN, .10) + .8 * joint((0, 0, -.06), .20)); b = b - .010 - fold_ * np.minimum(amt, 1.5)
    # wings: two skins held together by ribs, breathing out between them
    f2 = np.stack([p[..., 0], z], -1); s2 = f2[:, 0, :] if f2.ndim == 4 else f2; flat = s2.reshape(-1, 2); de = tree.query(flat)[0] * np.where(shape.contains_points(flat), 1, -1); de = de.reshape(s2.shape[:-1])[:, None, :]
    lead = -.60 + .27 * np.clip((x - .2) / .7, 0, 1); ch = np.clip((z - lead) / (.72 - .62 * np.clip((x - .2) / .75, 0, 1)), 0, 1); tail = sm(.16, .34, z)
    mid = .012 + (.050 * np.sin(np.pi * np.clip(ch, 0, 1)) * sm(.16, .34, x)) * (1 - tail) + tail * .045 * np.sin(np.pi * np.clip((z - .2) / .72, 0, 1)) * (1 - sm(.14, .26, x))
    rib = np.abs(np.sin(np.pi * (x - .20 + .10 * (z + .5)) / .118)); ribt = np.abs(np.sin(np.pi * x / .070)); rb = (rib * (1 - tail) + ribt * tail) ** .55
    th = (.006 + .021 * rb * (1 - ch) ** .7 * np.clip(ch / .08, 0, 1) ** .5) * (1 - tail) + tail * (.006 + .013 * rb)
    side = np.sign(p[..., 0]); w = np.stack([np.abs(p[..., 0]), y, z], -1); kk = np.where(side > 0, 0., 40.); w2 = w + kk[..., None] * .01
    cre = np.abs(line(w2, (.80, -.31), 13, 0)) * pull(np.hypot(x - .80, z + .31), .42) + np.abs(line(w2, (.20, .16), 11, 1)) * pull(np.hypot(x - .20, z - .16), .36) + np.abs(line(w2, (.215, .90), 10, 2)) * pull(np.hypot(x - .215, z - .90), .34) + .6 * np.abs(line(w2, (.18, -.50), 9, 3)) * pull(np.hypot(x - .18, z + .50), .30)
    mid = mid + .019 * (cre - .45) * np.clip(de / .05, 0, 1); hemp = .004 * np.exp(-((de - .016) / .006) ** 2)
    wing = np.maximum(np.abs(y - mid) - (th * np.clip(de / .03, .35, 1) + .0028 - hemp * .4), -de) * .85
    return su(b, wing, .030)
def paint(p):  # the cut and colours of the suit seen from above, linear
    x, z = np.abs(p[:, 0]), p[:, 2]; tail = z > .27; up = np.ones(len(p), bool)
    black, red, white, teal = [np.array(c) for c in ((.018, .019, .022), (.50, .022, .012), (.70, .70, .67), (.02, .22, .30))]
    # a long red flash from shoulder to wing tip, black behind it, thin pale piping between
    e = z - (-.300 + .12 * x - .10 * sm(.5, .9, x)); c = np.where((e < 0)[:, None], red, black); c = np.where((np.abs(e) < .006)[:, None], white, c)
    k = x - (.115 + .10 * sm(-.5, .2, z)); c = np.where(((k < 0) & (z < .3))[:, None], black, c); c = np.where(((np.abs(k) < .005) & (e < 0) & up)[:, None], white, c)
    t = z - (.60 + 1.1 * np.abs(x - .0)); tr = tail & (x < .20) & (t > 0); c = np.where(tr[:, None], red, c); c = np.where((tail & (x < .21) & (np.abs(t) < .007))[:, None], white, c)
    leg = (z > .20) & (np.abs(x - (.150 + .085 * (z - .2))) < .0045) & up; c = np.where(leg[:, None], teal, c); 
    seam = np.minimum(np.abs((x - .20 + .10 * (z + .5)) / .118 - np.round((x - .20 + .10 * (z + .5)) / .118)) * .118 + (tail | (x < .19)) * 9, np.abs(x / .070 - np.round(x / .070)) * .070 + (~tail | (x > .22)) * 9); c = c * (1 - .55 * np.exp(-(seam / .0016) ** 2) - .25 * np.exp(-((seam - .006) / .0008) ** 2) * (np.sin(p[:, 0] * 900) * np.sin(z * 900 + p[:, 0] * 300) > -.2))[:, None]
    rip = np.minimum(np.abs((p[:, 0] / .0065) % 1 - .5), np.abs((z / .0065) % 1 - .5)) < .08; return c * np.where(rip, 1.35, 1.)[:, None]
parts = []
def mesh(f, lo, hi, r, mats, blur=.5, keep=0):
    lo, hi = np.array(lo, float), np.array(hi, float); m = np.ceil((hi - lo) / r).astype(int); fs = None; step = 40
    for i in range(0, m[0], step):
        p = lo + np.stack(np.meshgrid(np.arange(i, min(i + step, m[0])) * r, np.arange(m[1]) * r, np.arange(m[2]) * r, indexing='ij'), -1); q = f(p); q = q if isinstance(q, list) else [q]
        fs = fs or [[] for _ in q]; [a.append(np.asarray(v, 'f4')) for a, v in zip(fs, q)]
    for a, mt in zip(fs, mats):
        D = np.concatenate(a); D = gaussian_filter(D, blur) if blur else D
        if D.min() >= 0: continue
        D = np.pad(D, 1, constant_values=.05); V, F, N, _ = marching_cubes(D, 0, spacing=(r,) * 3)
        if WEB and mt == 0: ys = lo[1] + (np.arange(D.shape[1]) - 1) * r; ins = D < 0; j = D.shape[1] - 1 - ins[:, ::-1].argmax(1); any_ = ins.any(1); a, b_ = [np.take_along_axis(D, np.clip(j + q, 0, D.shape[1] - 1)[:, None], 1)[:, 0] for q in (0, 1)]; TOP.update(h=np.where(any_, ys[j] + r * a / (a - b_ - 1e-9), -9), lo=lo - r, r=r)
        keep = int((keep or 40000) * CUT) if WEB else keep
        if keep and len(F) > keep: import fast_simplification as fs; V, F = fs.simplify(V.astype('f4'), F.astype('i4'), target_count=keep)
        V = V + lo - r
        N = np.stack([map_coordinates(g_, ((V - lo + r) / r).T, order=1, mode='nearest') for g_ in np.gradient(D)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        if (fn * N[F].mean(1)).sum() < 0: F = F[:, ::-1]
        parts.append((V, F, N, mt))
boot0 = boot
def boot(p0):  # tread cut into the soles, which face the camera
    b, lc = boot0(p0); p = fold(p0); n_ = np.array((0, .86, .51)); h = (p - np.array((.246, .0, 1.02))) @ n_; u = p[..., 2] * .86 - p[..., 1] * .51; v = p[..., 0] - .246
    lug = np.maximum(np.abs(((u + np.abs(v) * .7) / .021) % 1 - .5) * .021 - .0068, np.maximum(-np.abs(v) + .003, np.abs(v) - .040)); under = np.maximum(b - .0055, -(h - .010)); under = np.maximum(under, h - .057); return [np.minimum(b, np.maximum(under, lug)), lc]
def straps(p0):
    p = fold(p0); b = body(p0) - .016; leg = np.maximum(np.abs(b - .004) - .0045, np.abs(p[..., 2] - .215 - .55 * (p[..., 0] - .10)) - .021); leg = np.maximum(leg, p[..., 0] - .21); bk = np.maximum(np.abs(b - .010) - .005, box(p, (.120, .10, .226), (.024, .10, .026), .006)); hole = box(p, (.120, .10, .226), (.012, .2, .013), .004); return [leg, np.maximum(bk, -hole)]
mesh(suit, (-.98, -.16, -.70), (.98, .20, 1.00), CELL, [0], .45, 260000)
f = min(1, CELL / .004); WEB or mesh(helmet, (-.17, -.13, -1.0), (.15, .27, -.60), .0028 * f, [1, 2, 4, 4, 2], .5, 26000); mesh(pack, (-.30, -.17, -.66), (.30, .27, .26), .0040 * f, [3, 3, 3, 6, 5, 6, 8], .6, 26000); mesh(straps, (-.24, -.16, .08), (.24, .20, .34), .0036 * f, [5, 8], .5, 9000)
for s in (-1, 1): mesh(glove, (.78 if s > 0 else -1.06, -.07, -.40), (1.06 if s > 0 else -.78, .08, -.20), .0030 * f, [4, 7], .5, 14000); mesh(boot, (.15 if s > 0 else -.33, -.14, .85), (.33 if s > 0 else -.15, .12, 1.17), .0026 * f, [9, 7], .5, 24000)
if WEB:
    MAP = {0: 0, 3: 3, 4: 4, 5: 5, 6: 6, 7: 6, 8: 7, 9: 4}; q = [a for a in parts if a[3] in MAP]; o = np.cumsum([0] + [len(a[0]) for a in q]); V, N = [np.concatenate([a[i] for a in q]) for i in (0, 2)]; M = np.concatenate([np.full(len(a[0]), MAP[a[3]]) for a in q]); x, z = np.abs(V[:, 0]), V[:, 2]; tail = z > .27; w = (x - .20 + .10 * (z + .5)) / .118; t = x / .070
    S = np.minimum(np.abs(w - np.round(w)) * .118 + (tail | (x < .19)) * 9, np.abs(t - np.round(t)) * .070 + (~tail | (x > .22)) * 9); np.savez(WEB, V=V, N=N, F=np.concatenate([a[1] + k for a, k in zip(q, o)]), M=M, L=V[:, [0, 2]], S=np.where(M == 0, S, 9), **TOP); print('web', len(V), o); sys.exit()
flat = {1: (.72, .72, .70), 2: (.02, .02, .025), 3: (.020, .021, .024), 4: (.016, .016, .018), 5: (.045, .047, .052), 6: (.75, .20, .01), 7: (.65, .17, .012), 8: (.42, .43, .45), 9: (.050, .048, .046)}
out = {'suit': [], 'cloth': [], 'shell': [], 'visor': []}
for V, F, N, mt in parts:
    c = np.tile(np.clip(.62 + .5 * (N[:, 1:2] > -.1), 0, 1) ** 2.2, (1, 3)) if mt == 0 else np.tile(flat[mt], (len(V), 1))
    if mt == 1: c = np.where((np.abs(np.abs(V[:, 0]) - .030) < .010)[:, None], (.50, .022, .012), c)
    out['visor' if mt == 2 else 'shell' if mt in (1, 8) else 'suit' if mt == 0 else 'cloth'].append((V, F, N, c))
P = []
for k, L in out.items():
    o = np.cumsum([0] + [len(a[0]) for a in L]); V = np.concatenate([a[0] for a in L]); C = np.concatenate([a[3] for a in L]); C = np.where(C < .0031308, C * 12.92, 1.055 * np.maximum(C, 1e-6) ** (1 / 2.4) - .055); P.append((k, V.astype('f4'), np.concatenate([a[2] for a in L]).astype('f4'), ((V[:, [0, 2]] + (1, .8)) / 2).astype('f4'), np.c_[np.clip(C, 0, 1) * 255, np.full(len(V), 255)].round(), np.concatenate([a[1] + q for a, q in zip(L, o)])))
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Data', 'pilot.glb'); glb.write(D, P); print('pilot', [len(p[5]) for p in P], os.path.getsize(D) >> 10, 'KB')
from PIL import Image
K = 4096; g = (np.arange(K) + .5) / K * 2; rows = []
for i in range(0, K, 256): zz, xx = np.meshgrid(g[i:i + 256] - .8, g - 1, indexing='ij'); rows.append(paint(np.stack([xx.ravel(), xx.ravel() * 0, zz.ravel()], 1)).reshape(-1, K, 3))
c = np.concatenate(rows); c = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); Image.fromarray((np.clip(c, 0, 1) * 255).round().astype('u1')).save(os.path.join(os.path.dirname(D), 'suit.png'), optimize=True)
