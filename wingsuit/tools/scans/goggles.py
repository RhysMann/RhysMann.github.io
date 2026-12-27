"""The view from inside the goggles: foam, frame and nose bridge built as relief and lit in Cycles. Writes assets/gog_w.webp (sideways) and gog_t.webp (upright): colour with a soft see-through middle."""
import bpy, numpy as np, sys, os
from PIL import Image
from scipy.ndimage import gaussian_filter
def rbox(u,v,hu,hv,r): a=abs(u)-hu+r; b=abs(v)-hv+r; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def sm(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def make(W,H,out,samples):
    asp=W/H; hx=asp if asp>1 else 1.; hy=1. if asp>1 else 1/asp; k=1. # half sizes, short side = 1
    n=1350; nx,ny=(n,int(n/asp)) if asp>1 else (int(n*asp),n); x,y=np.meshgrid(np.linspace(-hx,hx,nx)*1.04,np.linspace(hy,-hy,ny)*1.04)
    mx,mt,mb=(.135,.095,.13) if asp>1 else (.085,.12,.15)
    y0=y; y=y+(.10*(x/hx)**2*np.sign(y)*(.6+.4*(y>0)) if asp>1 else .05*(x/hx)**2*np.sign(y)) # the outline bows, like the real thing
    d=rbox(x,y-(mb-mt)/2,hx-mx,hy-(mt+mb)/2,.62 if asp>1 else .56)
    nose=np.hypot(x/1.15,(y+hy+.13)/1.0)-(.43 if asp>1 else .36); d=-su(-d,nose,.16) if 0 else np.where(1,-(lambda a,b:su(a,b,.14))(-d,nose),0)   # opening minus the bridge of the nose
    # relief: lens edge low, ribbed frame lip, then foam that swells towards the face
    rng=np.random.default_rng(2); fine=gaussian_filter(rng.standard_normal(d.shape),1.3); fine/=fine.std(); mid=gaussian_filter(rng.standard_normal(d.shape),4.2); mid/=mid.std(); big=gaussian_filter(rng.standard_normal(d.shape),42); big/=big.std()
    lip=.050*sm(0,.012,d)*sm(.050,.040,d); step=.020*sm(.044,.050,d); foam=.23*(1-np.exp(-np.maximum(d-.062,0)/.085))*sm(.058,.075,d); z=lip+step+foam+(fine*.0022+mid*.0036+big*.013)*sm(.07,.11,d)
    per=np.arctan2(y,x)*3.2+x*.0; vent=((abs(((x*5.2)%1)-.5)<.30)&(abs(d-.027)<.0075)&(abs(y)>hy*.45)); z=z-.030*gaussian_filter(vent.astype(float),.7); z-=.012*np.exp(-((d-.150)/.0045)**2)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=False; sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'
    V=np.stack([x,y0,z],-1).reshape(-1,3); i=np.arange(ny*nx).reshape(ny,nx); q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4); dq=d.reshape(-1)[q]; q=q[dq.max(1)>-.004]
    me=bpy.data.meshes.new('g'); me.from_pydata(V.tolist(),[],q.tolist()); me.polygons.foreach_set('use_smooth',np.ones(len(q),bool)); o=bpy.data.objects.new('g',me); sc.collection.objects.link(o)
    def mat(nm,c,r,sh=0.):
        m=bpy.data.materials.new(nm); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Sheen Weight'].default_value=sh; me.materials.append(m)
    mat('frame',(.022,.022,.026),.24); mat('foam',(.075,.073,.078),.95,.5); mat('edge',(.80,.13,.01),.35)
    dm=d.reshape(-1)[q].mean(1); me.polygons.foreach_set('material_index',np.where(dm>.056,1,np.where((dm>.038)&(dm<.047),2,0)).astype('i4'))
    # daylight comes in through the lens: a bright pane in the opening's plane, stronger from above
    def lamp(loc,rot,sx,sy,e,c): L=bpy.data.lights.new('l','AREA'); L.shape='RECTANGLE'; L.size=sx; L.size_y=sy; L.energy=e; L.color=c; a=bpy.data.objects.new('l',L); a.location=loc; a.rotation_euler=rot; sc.collection.objects.link(a)
    lamp((0,.15*hy,.62),(np.pi*0,0,0),hx*.9,hy*.9,0,(1,1,1)); lamp((0,hy*.55,.9),(-.9,0,0),hx*1.5,.5,34*hx,(1,.93,.84)); lamp((0,-hy*.5,.8),(.9,0,0),hx*1.3,.4,15*hx,(.55,.75,1)); lamp((-hx*.55,0,.7),(0,-1.0,0),.4,hy*1.3,13*hy,(.8,.88,1)); lamp((hx*.55,0,.7),(0,1.0,0),.4,hy*1.3,18*hy,(1,.88,.74))
    sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.02,.022,.026,1)
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=2*max(hx,hy); a=bpy.data.objects.new('c',c); a.location=(0,0,5); sc.collection.objects.link(a); sc.camera=a; t=os.path.abspath(out)+'.png'; sc.render.filepath=t; bpy.ops.render.render(write_still=True)
    im=np.asarray(Image.open(t).convert('RGBA')).astype('f4')/255; D=np.asarray(Image.fromarray(d.astype('f4')).resize((W,H),Image.BICUBIC)); Y=np.linspace(1,-1,H)[:,None]*np.ones((1,W)); X=np.ones((H,1))*np.linspace(-1,1,W)[None]
    al=im[...,3:]; rgb=im[...,:3]/np.maximum(al,1e-3)*(al>0)
    # on the pane itself: the frame's shadow at the rim, a breath of fog low down, a few fine scratches and ice crystals catching light
    r=np.random.default_rng(5); fog=sm(-.16,-.01,D)*sm(.15,-.85,Y)*.20; sh=sm(-.11,.0,D)*.62; g=np.zeros((H,W))
    from PIL import ImageDraw; G=Image.new('L',(W*2,H*2)); dr=ImageDraw.Draw(G)
    for _ in range(26): px,py=r.random()*W*2,r.random()*H*2; an=r.normal(.5,.5); l=r.uniform(20,150); dr.line((px,py,px+np.cos(an)*l,py+np.sin(an)*l),fill=int(r.uniform(18,70)),width=1)
    for _ in range(150):
        px,py=r.random()*W*2,r.random()*H*2; e=min(px/W/2,1-px/W/2,py/H/2,1-py/H/2); 
        if r.random()<e*5: continue
        for q_ in range(3): an=q_*np.pi/3+r.random(); l=r.uniform(2,6); dr.line((px-np.cos(an)*l,py-np.sin(an)*l,px+np.cos(an)*l,py+np.sin(an)*l),fill=int(r.uniform(60,170)),width=1)
    g=np.asarray(G.resize((W,H),Image.LANCZOS)).astype('f4')/255*(D<0); glare=(np.exp(-(((X*.8+Y*.6)+.62)/.055)**2)*.050+np.exp(-(((X*.8+Y*.6)+.46)/.018)**2)*.040)*sm(0,-.2,D)
    white=np.clip(fog+g*.75+glare,0,1); la=1-(1-sh)*(1-white); lc=(white[...,None]*np.array((.93,.95,1.)))/np.maximum(la,1e-3)[...,None]; A=al[...,0]+la*(1-al[...,0]); C=(rgb*al+lc*la[...,None]*(1-al))/np.maximum(A,1e-3)[...,None]
    Image.fromarray((np.dstack([np.clip(C,0,1),A])*255).round().astype('u1')).save(out,quality=86,alpha_quality=88,method=6); os.remove(t); print(out,W,H,os.path.getsize(out)//1000,'KB')
w=sys.argv[1]; make(1560,720,'assets/gog_w.webp',40) if w=='w' else make(720,1440,'assets/gog_t.webp',40)
