# Builds clumps from scanned plants and photographs them from two heights: python3 plants.py <clump 0-7>, then python3 plants.py pack
import sys,math,random,os
C=[[('grass_medium_02','de',70,.75,1.35)],[('grass_medium_02','cde',46,.7,1.2),('weed_plant_02','abc',16,.7,1.4),('shrub_03','abcd',7,.6,.9)],[('fern_02','bc',5,.55,1.0),('grass_medium_02','de',14,.7,1.)],[('wild_rooibos_bush','abc',6,.5,1.1),('grass_medium_02','de',16,.7,1.)],
   [('shrub_02','a',1,0,.62),('grass_medium_02','de',14,.7,1.1)],[('shrub_02','c',1,0,.55),('fern_02','ab',3,.6,.8)],[('shrub_03','abcd',34,.6,1.3),('grass_medium_02','de',40,.7,1.1)],[('grass_medium_02','ab',90,.7,1.5),('weed_plant_02','abcde',34,.7,1.8)]]
PX=512
if sys.argv[1]!='pack':
    import bpy,mathutils
    i=int(sys.argv[1]); random.seed(i+3); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
    for k,vs,n,r,s in C[i]:
        o0=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{k}/{k}.gltf'); new=[o for o in bpy.data.objects if o not in o0]; src=[o for o in new if o.type=='MESH' and o.name.replace('_LOD0','').split('.')[0][-1] in vs]
        for q in range(n):
            a=random.random()*6.283; d=r*math.sqrt(random.random()); m=src[q%len(src)]; o=bpy.data.objects.new('c',m.data); S.collection.objects.link(o); ss=s*random.uniform(.75,1.2)*(1-.35*d/max(r,.01)*(n>8)); o.scale=[ss]*3; o.location=(math.cos(a)*d,math.sin(a)*d,0); o.rotation_euler=(m.rotation_euler if m.rotation_mode!='QUATERNION' else m.rotation_quaternion.to_euler()); o.rotation_euler[2]+=random.random()*6.283
        for o in new: bpy.data.objects.remove(o)
    bpy.context.view_layer.update(); P=[o.matrix_world@mathutils.Vector(c) for o in S.objects for c in o.bound_box]; H=max(p[2] for p in P); print('@@',i,'height',round(H,2),'reach',round(max(math.hypot(p[0],p[1]) for p in P),2))
    for m in bpy.data.materials: m.use_backface_culling=False
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.clip_end=40
    W=bpy.data.worlds.new('w'); S.world=W; W.light_settings.distance=.5; S.render.engine='CYCLES'; c=S.cycles; c.samples=24; c.use_denoising=False; c.max_bounces=0; S.render.film_transparent=True; S.render.resolution_x=S.render.resolution_y=PX; S.render.threads_mode='FIXED'; S.render.threads=1; S.view_settings.view_transform='Raw'
    v=S.view_layers[0]; v.use_pass_diffuse_color=v.use_pass_normal=v.use_pass_ambient_occlusion=True; S.render.image_settings.media_type='MULTI_LAYER_IMAGE'; S.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth='16'
    for e in (15,50):
        t=math.radians(e); D=mathutils.Vector((0,-math.cos(t),math.sin(t))); co.location=mathutils.Vector((0,0,.5))+D*15; co.rotation_euler=(math.pi/2-t,0,0); S.render.filepath=os.path.abspath(f'p{i}_{e}.exr'); bpy.ops.render.render(write_still=True)
else:
    import OpenEXR,numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
    c=256; A=np.zeros((c*2,c*8,4),'f4'); B=np.zeros((c*2,c*8,3),'f4')
    for i in range(8):
        for r,e in enumerate((15,50)):
            ch={k:v.pixels.astype('f4') for p in OpenEXR.File(f'p{i}_{e}.exr',separate_channels=True).parts for k,v in p.channels.items()}; g=lambda n:ch['ViewLayer.'+n]
            al=g('Combined.A')[...,None]; al=np.clip(al,0,1); al[:6]=al[-6:]=0; al[:,:6]=al[:,-6:]=0; col=np.stack([g('Diffuse Color.'+x) for x in 'RGB'],-1); n=np.stack([g('Normal.X'),g('Normal.Z'),-g('Normal.Y')],-1); ao=g('Ambient Occlusion.R')[...,None]
            col=np.nan_to_num(col); f=n[...,2:]<0; n=np.where(f,-n,n); dn=lambda x:x.reshape(c,2,c,2,-1).mean((1,3)); a=dn(al)
            def bleed(x):
                x=dn(x*al); o=np.where(a>.02,x/np.maximum(a,1e-3),0); d=a>.02
                for s in(1.5,5,16,60):
                    w=gf(a[...,0],s)[...,None]; o=np.where(d,o,np.where(w>1e-4,np.stack([gf(x[...,q],s) for q in range(x.shape[-1])],-1)/np.maximum(w,1e-4),0)); d=d|(w>1e-3)
                return o
            C3=bleed(np.minimum(col*(np.array([5.,6.5,3.]) if i==3 else 1),.5)*(.35+.65*ao)); N=bleed(n); A[r*c:r*c+c,i*c:i*c+c]=np.concatenate([np.clip(C3,0,1)**(1/2.2),a],-1); B[r*c:r*c+c,i*c:i*c+c]=np.clip(N*.5+.5,0,1)
    out=sys.argv[2]; Image.fromarray((A*255).astype('u1')).save(out+'/plants.webp',quality=86,alpha_quality=85,exact=True); Image.fromarray((B*255).astype('u1')).save(out+'/plants_n.webp',quality=82); v=A[...,:3]*A[...,3:]+.5*(1-A[...,3:]); Image.fromarray((v*255).astype('u1')).save('v.png')
