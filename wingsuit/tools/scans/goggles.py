"""The view from inside the goggles, built as the real thing: a tunnel swept round the lens opening (rubber lip, stepped frame, mesh vents, seams, layered foam)
and lit only by the daylight that falls in through the lens. python3 goggles.py w|t [samples] [scale] -> assets/gog_w.webp / gog_t.webp, colour with a clear middle."""
import bpy, numpy as np, sys, os, mathutils
from PIL import Image
from scipy.ndimage import gaussian_filter
def rbox(u,v,hu,hv,r): a=abs(u)-hu+r; b=abs(v)-hv+r; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def sm(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def field(asp,x,y): # distance to the edge of the view, short side = 1: the same opening the game has always had
    hx=asp if asp>1 else 1.; hy=1. if asp>1 else 1/asp; mx,mt,mb=(.135,.095,.13) if asp>1 else (.085,.12,.15)
    y=y+(.10*(x/hx)**2*np.sign(y)*(.6+.4*(y>0)) if asp>1 else .05*(x/hx)**2*np.sign(y)); d=rbox(x,y-(mb-mt)/2,hx-mx,hy-(mt+mb)/2,.62 if asp>1 else .56)
    nose=np.hypot(x/1.15,(y+hy+.13))-(.43 if asp>1 else .36); return -su(-d,nose,.16) if 0 else -su(-d,nose,.14),hx,hy
def outline(asp,n):
    from skimage.measure import find_contours
    m=900; hx=asp if asp>1 else 1.; hy=1. if asp>1 else 1/asp; xs=np.linspace(-hx*1.05,hx*1.05,int(m*hx)); ys=np.linspace(-hy*1.05,hy*1.05,int(m*hy)); X,Y=np.meshgrid(xs,ys); d,_,_=field(asp,X,Y); c=max(find_contours(gaussian_filter(d,3),0),key=len); p=np.stack([np.interp(c[:,1],np.arange(len(xs)),xs),np.interp(c[:,0],np.arange(len(ys)),ys)],1)[:-1]
    if ((p[:,0]*np.roll(p[:,1],-1)-np.roll(p[:,0],-1)*p[:,1]).sum())<0: p=p[::-1]
    p=np.roll(p,-int(np.argmax(p[:,0]-abs(p[:,1])*.01)),0); q=np.r_[p,p[:1]]; s=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; t=np.linspace(0,s[-1],n,endpoint=False); P=np.stack([np.interp(t,s,q[:,k]) for k in(0,1)],1); T=np.roll(P,-1,0)-np.roll(P,1,0)
    for _ in range(30): T=(T+np.roll(T,1,0)+np.roll(T,-1,0))/3
    T/=np.linalg.norm(T,axis=1,keepdims=True); return P,np.stack([T[:,1],-T[:,0]],1),t,s[-1]
def make(W,H,out,spp):
    asp=W/H; n=5200; P,N,t,LN=outline(asp,n); HC=2.1 # eye height over the lens
    # cross-section, from the lens towards the face: how far out, how near the eye, material (0 rubber, 1 frame, 2 foam, 3 piping)
    K=[(-.004,-.06,0),(-.010,-.012,0),(-.011,.004,0),(-.006,.016,0),(.004,.020,0),(.016,.018,0),(.020,.008,1),(.026,.004,1),(.044,.006,1),(.048,.018,1),(.052,.030,1),(.060,.036,1),(.070,.034,1),(.074,.046,1),(.076,.180,1),(.078,.210,1),(.070,.222,3),(.062,.232,3),(.060,.246,3),(.068,.258,3),(.076,.264,2),(.060,.290,2),(.040,.340,2),(.030,.400,2),(.034,.450,2),(.052,.480,2),(.058,.488,2),(.040,.505,2),(.012,.560,2),(-.006,.640,2),(-.008,.730,2),(.010,.820,2),(.05,.92,2)]
    K=np.array(K,float); u=np.r_[0,np.cumsum(np.hypot(*np.diff(K[:,:2],axis=0).T))]; uu=np.unique(np.r_[np.linspace(0,u[-1],420),u]); from scipy.interpolate import PchipInterpolator as I_
    o=I_(u,K[:,0])(uu); z=I_(u,K[:,1])(uu); mt=K[np.clip(np.searchsorted(u,uu,side='right')-1,0,len(K)-1),2].astype(int); mt=np.where((uu>u[5])&(uu<u[6]),0,mt)
    rng=np.random.default_rng(4); nz=lambda a,b:(lambda q:q/q.std())(gaussian_filter(rng.standard_normal((n,len(uu))),(a,b),mode='wrap')); soft=nz(60,16); mid=nz(9,5); th=t[:,None]; foam=(mt==2)[None]
    O=o[None]+foam*(soft*.0050+mid*.0002); Z=z[None]+foam*soft*.002
    xn=P[:,None,0]+N[:,None,0]*O; yn=P[:,None,1]+N[:,None,1]*O; f=1/HC # a point nearer the eye spreads outward by itself
    X=np.stack([xn,yn,Z-(.05*(xn/ (asp if asp>1 else 1))**2 if asp>1 else 0)],-1).reshape(-1,3)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; cy=sc.cycles; cy.samples=spp; cy.use_denoising=True; cy.max_bounces=6; sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.film_transparent=True; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=-1.0
    m=len(uu); i=np.arange(n)[:,None]; j=np.arange(m-1)[None]; i2=(i+1)%n; q=np.stack([i*m+j,i2*m+j,i2*m+j+1,i*m+j+1],-1).reshape(-1,4); me=bpy.data.meshes.new('g'); me.vertices.add(len(X)); me.vertices.foreach_set('co',X.astype('f4').ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.astype('i4').ravel()); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype='i4')); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(q),bool)); ob=bpy.data.objects.new('g',me); sc.collection.objects.link(ob)
    uv=me.uv_layers.new(); tu=np.r_[t,LN]; k=np.repeat(np.arange(n),m-1); jj=np.tile(np.arange(m-1),n); uv.data.foreach_set('uv',np.stack([np.stack([tu[k],uu[jj]],1),np.stack([tu[k+1],uu[jj]],1),np.stack([tu[k+1],uu[jj+1]],1),np.stack([tu[k],uu[jj+1]],1)],1).astype('f4').ravel())
    def mat(nm,c,r,coat=0,sheen=0):
        M=bpy.data.materials.new(nm); M.use_nodes=True; b=M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12; b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Sheen Roughness'].default_value=.45; me.materials.append(M); return M.node_tree.nodes,M.node_tree.links,b
    def bump(N_,L_,b,src,dist,prev=None):
        q=N_.new('ShaderNodeBump'); q.inputs['Distance'].default_value=dist; L_.new(src,q.inputs['Height']); 
        if prev: L_.new(prev.outputs[0],q.inputs['Normal'])
        L_.new(q.outputs[0],b.inputs['Normal']); return q
    def noise(N_,sc_,det=2,uvm=None):
        g=N_.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value=sc_; g.inputs['Detail'].default_value=det; return g
    A=mat('rubber',(.006,.006,.007),.62,0); A[2].inputs['Specular IOR Level'].default_value=.22; g=noise(A[0],260); bump(*A[:3],g.outputs[0],.0006)
    B=mat('frame',(.0095,.010,.012),.50,.04); g=noise(B[0],420); b1=bump(*B[:3],g.outputs[0],.0009)
    # vents: slots along the frame wall, a fine mesh across each, a little daylight behind
    N_,L_,b=B; tc=N_.new('ShaderNodeUVMap'); sx=N_.new('ShaderNodeSeparateXYZ'); L_.new(tc.outputs[0],sx.inputs[0])
    def op(k,a,b_=None,c_=None):
        q=N_.new('ShaderNodeMath'); q.operation=k
        for i_,v_ in enumerate((a,b_,c_)):
            if v_ is None: continue
            if isinstance(v_,(int,float)): q.inputs[i_].default_value=v_
            else: L_.new(v_,q.inputs[i_])
        return q.outputs[0]
    per=LN/round(LN/.235); a_=op('ABSOLUTE',op('SUBTRACT',op('FRACT',op('DIVIDE',sx.outputs[0],per)),.5)); a_=op('MULTIPLY',a_,per); v0=float(np.interp(.112,z[(uu>u[12])&(uu<u[15])],uu[(uu>u[12])&(uu<u[15])])); vv=op('ABSOLUTE',op('SUBTRACT',sx.outputs[1],v0)); ex=op('MAXIMUM',op('SUBTRACT',a_,.052),0.); ds=op('SUBTRACT',op('SQRT',op('ADD',op('MULTIPLY',ex,ex),op('MULTIPLY',vv,vv))),.030)
    ny_=me.attributes.new('ny','FLOAT','POINT'); ny_.data.foreach_set('value',np.repeat(sm(.80,.90,abs(N[:,1]))*sm(.20,.32,abs(P[:,0])),len(uu)).astype('f4')); na=N_.new('ShaderNodeAttribute'); na.attribute_name='ny'; ds=op('ADD',ds,op('MULTIPLY',op('SUBTRACT',1.,na.outputs['Fac']),.06))
    slot=op('SMOOTH_MIN',op('MAXIMUM',op('MULTIPLY',ds,-90.),0.),1.,.1); d1=op('ADD',sx.outputs[0],sx.outputs[1]); d2=op('SUBTRACT',sx.outputs[0],sx.outputs[1]); w=lambda s:op('ABSOLUTE',op('SUBTRACT',op('FRACT',op('MULTIPLY',s,95.)),.5)); th_=op('MAXIMUM',w(d1),w(d2)); net=op('GREATER_THAN',th_,.36); hole=op('MULTIPLY',slot,op('SUBTRACT',1.,net))
    rim=op('MAXIMUM',op('SUBTRACT',1.,op('MULTIPLY',op('ABSOLUTE',ds),160.)),0.); hh=op('ADD',op('MULTIPLY',slot,-1.),op('MULTIPLY',rim,.10)); hh=op('ADD',hh,op('MULTIPLY',op('MULTIPLY',slot,net),.5)); bump(N_,L_,b,hh,.012,b1)
    b.inputs['Emission Color'].default_value=(.60,.72,.95,1); L_.new(op('MULTIPLY',hole,.045),b.inputs['Emission Strength'])
    F=mat('foam',(.0045,.0044,.005),1.,0,.10); v=F[0].new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=150; g=noise(F[0],70,4); b3=bump(*F[:3],v.outputs['Distance'],.0016); bump(*F[:3],g.outputs[0],.002,b3)
    G=mat('piping',(.030,.030,.034),.6,0,.05); g=G[0].new('ShaderNodeTexWave'); uvn=G[0].new('ShaderNodeUVMap'); G[1].new(uvn.outputs[0],g.inputs[0]); g.inputs['Scale'].default_value=26; g.bands_direction='DIAGONAL'; bump(*G[:3],g.outputs[0],.004)
    me.polygons.foreach_set('material_index',np.tile(mt[:-1],n).astype('i4'))
    # the only light: a bright day outside the lens, sky above, warm ground below, sun high on one side
    hx,hy=(asp,1.) if asp>1 else (1.,1/asp)
    def lamp(loc,to,sx_,sy_,e,c): L=bpy.data.lights.new('l','AREA'); L.shape='RECTANGLE'; L.size=sx_; L.size_y=sy_; L.energy=e; L.color=c; a=bpy.data.objects.new('l',L); a.location=loc; a.rotation_euler=(mathutils.Vector(to)-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler(); a.visible_camera=False; sc.collection.objects.link(a)
    lamp((0,hy*.7,-.75),(0,-hy*.4,.5),hx*2.2,.9,26*hx,(.62,.78,1)); lamp((0,-hy*.75,-.7),(0,hy*.5,.5),hx*2.2,.7,20*hx,(1,.80,.60)); lamp((hx*.8,hy*.9,-1.3),(-hx*.4,-hy*.3,.4),.5,.5,95*hx,(1,.86,.66)); lamp((-hx*.9,0,-.7),(hx*.6,0,.5),.7,hy*1.6,11*hy,(.70,.82,1))
    sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.004,.0045,.006,1)
    c=bpy.data.cameras.new('c'); c.sensor_fit='HORIZONTAL' if W>H else 'VERTICAL'; c.sensor_width=c.sensor_height=36; c.lens=36*HC/(2*max(hx,hy)); c.dof.use_dof=True; c.dof.focus_distance=HC+.02; c.dof.aperture_fstop=.55; a=bpy.data.objects.new('c',c); a.location=(0,0,HC); sc.collection.objects.link(a); sc.camera=a; tmp=os.path.abspath(out)+'.png'; sc.render.filepath=tmp; bpy.ops.render.render(write_still=True)
    im=np.asarray(Image.open(tmp).convert('RGBA')).astype('f4')/255; os.remove(tmp); xx,yy=np.meshgrid(np.linspace(-hx,hx,W),np.linspace(hy,-hy,H)); D,_,_=field(asp,xx,yy); X_,Y_=xx/hx,yy/hy; al=im[...,3]; rgb=im[...,:3]
    # on the lens: a close shadow under the lip, the coating's colour right at the rim, one soft bar of glare
    r=np.random.default_rng(5); sh=sm(-.10,.0,D)**2*.88; coat=np.exp(-((D+.030)/.010)**2)*.16*sm(-.3,.9,Y_); glare=(np.exp(-(((X_*.8+Y_*.6)+.66)/.050)**2)*.030+np.exp(-(((X_*.8+Y_*.6)+.52)/.016)**2)*.022)*sm(0,-.2,D); fog=sm(-.10,-.02,D)*sm(-.1,-.9,Y_)*.05
    wh=np.clip(glare+fog,0,1); la=1-(1-sh)*(1-wh)*(1-coat); lc=(wh[...,None]*np.array((.93,.96,1.))+coat[...,None]*np.array((1.,.42,.12)))/np.maximum(la,1e-3)[...,None]; A_=al+la*(1-al); C=(rgb*al[...,None]+np.clip(lc,0,1)*(la*(1-al))[...,None])/np.maximum(A_,1e-3)[...,None]
    Image.fromarray((np.dstack([np.clip(C,0,1),A_])*255).round().astype('u1')).save(out,quality=84,alpha_quality=90,method=6); print(out,W,H,os.path.getsize(out)//1000,'KB')
if __name__=='__main__':
    k=float(sys.argv[3]) if len(sys.argv)>3 else 1; S=int(sys.argv[2]) if len(sys.argv)>2 else 160; o=os.environ.get('OUT','assets/'); make(int(2080*k),int(960*k),o+'gog_w.webp',S) if sys.argv[1]=='w' else make(int(960*k),int(1920*k),o+'gog_t.webp',S)
