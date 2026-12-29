# Dense scrub photographed from scanned bushes, two heights each: bushes.py <0-3>, then bushes.py pack <assets folder>. Same method as plants.py
import sys,math,random,os
C=[[('searsia_lucida','abcd',5,.45,1.)],[('searsia_burchellii','lm',4,.40,1.)],[('tree_small_02','2',2,.25,1.)],[('searsia_lucida','abcdef',9,.62,.72)]]
PX=640
def key(k,o):
    n=o.name.replace('_LOD0','').split('.')[0]; return n[len(k)+1:][:1] if len(n)>len(k) else '2'
if sys.argv[1]!='pack':
    import bpy,mathutils
    i=int(sys.argv[1]); random.seed(i+5); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
    for k,vs,n,r,s in C[i]:
        o0=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{k}/{k}.gltf'); new=[o for o in bpy.data.objects if o not in o0]; src=[o for o in new if o.type=='MESH' and key(k,o) in vs]; assert src,[o.name for o in new]
        for q in range(n):
            m=src[q%len(src)]; bb=[mathutils.Vector(c) for c in m.bound_box]; big=max(m.dimensions); a=q*2.4+random.random(); d=r*math.sqrt((q+.3)/n); o=bpy.data.objects.new('c',m.data); S.collection.objects.link(o); o.scale=[s*random.uniform(1.0,1.35)/big]*3; o.rotation_euler=(m.rotation_euler if m.rotation_mode!='QUATERNION' else m.rotation_quaternion.to_euler()); o.rotation_euler[2]+=random.random()*6.283; o.location=(math.cos(a)*d,math.sin(a)*d,0)
        for o in new: bpy.data.objects.remove(o)
    bpy.context.view_layer.update(); P=[o.matrix_world@mathutils.Vector(c) for o in S.objects for c in o.bound_box]; H=max(p[2] for p in P); print('@@',i,'height',round(H,2),'reach',round(max(math.hypot(p[0],p[1]) for p in P),2))
    for m in bpy.data.materials: m.use_backface_culling=False
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.1; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.clip_end=40
    W=bpy.data.worlds.new('w'); S.world=W; W.light_settings.distance=.35; S.render.engine='CYCLES'; c=S.cycles; c.samples=24; c.use_denoising=False; c.max_bounces=0; c.transparent_max_bounces=24; S.render.film_transparent=True; S.render.resolution_x=S.render.resolution_y=PX; S.render.threads_mode='FIXED'; S.render.threads=1; S.view_settings.view_transform='Raw'
    v=S.view_layers[0]; v.use_pass_diffuse_color=v.use_pass_normal=v.use_pass_ambient_occlusion=True; S.render.image_settings.media_type='MULTI_LAYER_IMAGE'; S.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth='16'
    for e in (15,50):
        t=math.radians(e); D=mathutils.Vector((0,-math.cos(t),math.sin(t))); co.location=mathutils.Vector((0,0,.5))+D*15; co.rotation_euler=(math.pi/2-t,0,0); S.render.filepath=os.path.abspath(f'b{i}_{e}.exr'); bpy.ops.render.render(write_still=True)
else:
    import OpenEXR,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
    c=512; A=np.zeros((c*2,c*4,4),'f4'); B=np.zeros((c*2,c*4,3),'f4')
    for i in range(4):
        for r,e in enumerate((15,50)):
            ch={k:v.pixels.astype('f4') for p in OpenEXR.File(f'b{i}_{e}.exr',separate_channels=True).parts for k,v in p.channels.items()}; g=lambda n:ch['ViewLayer.'+n]
            al=np.clip(g('Combined.A')[...,None],0,1); al[:6]=al[-6:]=0; al[:,:6]=al[:,-6:]=0; col=np.nan_to_num(np.stack([g('Diffuse Color.'+x) for x in 'RGB'],-1)); n=np.stack([g('Normal.X'),g('Normal.Z'),-g('Normal.Y')],-1); ao=g('Ambient Occlusion.R')[...,None]; n=np.where(n[...,2:]<0,-n,n)
            def dn(x): return np.stack([np.asarray(Image.fromarray(x[...,q]).resize((c,c),Image.BOX)) for q in range(x.shape[-1])],-1)
            a=dn(al)
            def bleed(x):
                x=dn(x*al); o=np.where(a>.02,x/np.maximum(a,1e-3),0); d=a>.02
                for s in(1.5,5,16,60):
                    w=gf(a[...,0],s)[...,None]; o=np.where(d,o,np.where(w>1e-4,np.stack([gf(x[...,q],s) for q in range(x.shape[-1])],-1)/np.maximum(w,1e-4),0)); d=d|(w>1e-3)
                return o
            C3=bleed(np.minimum(col,.5)*(.22+.78*ao)); C3=C3*.085/((C3*a).sum((0,1))@[.3,.6,.1]/a.sum()); N=bleed(n); print(i,e,'mean',(C3*a).sum((0,1))/a.sum(),'cover',a.mean()); A[r*c:r*c+c,i*c:i*c+c]=np.concatenate([np.clip(C3,0,1)**(1/2.2),a],-1); B[r*c:r*c+c,i*c:i*c+c]=np.clip(N*.5+.5,0,1)
    out=sys.argv[2]; Image.fromarray((A*255).astype('u1')).save(out+'/bush_d.webp',quality=84,alpha_quality=85,exact=True); Image.fromarray((B*255).astype('u1')).save(out+'/bush_n.webp',quality=78); v=A[...,:3]*A[...,3:]+.5*(1-A[...,3:]); Image.fromarray((v*255).astype('u1')).save('../sc/z.png')
