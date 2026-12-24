# Photographs a scan straight on: colour, normal, depth and Cycles ambient occlusion
import bpy,sys,mathutils,math
k,px,name,box=sys.argv[-4:]; px=int(px); x0,x1,z0,z1=map(float,box.split(',')); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{k}/{k}.gltf'); S=bpy.context.scene
w,h=x1-x0,z1-z0; cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=max(w,h); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; co.location=((x0+x1)/2,-40,(z0+z1)/2); co.rotation_euler=(math.pi/2,0,0); cam.clip_end=100
for m in bpy.data.materials: m.use_backface_culling=False
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.light_settings.distance=1.5
S.render.engine='CYCLES'; c=S.cycles; c.samples=40; c.use_denoising=False; c.max_bounces=0; S.render.film_transparent=True; S.render.resolution_x=int(px*w/max(w,h)); S.render.resolution_y=int(px*h/max(w,h)); S.render.threads_mode='FIXED'; S.render.threads=2; S.view_settings.view_transform='Raw'
v=S.view_layers[0]; v.use_pass_diffuse_color=v.use_pass_normal=v.use_pass_z=v.use_pass_ambient_occlusion=True
S.render.image_settings.media_type='MULTI_LAYER_IMAGE'; S.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth='16'; S.render.filepath=f'/tmp/claude-0/s/354088243662/scratchpad/sc/b_{name}.exr'; bpy.ops.render.render(write_still=True)
