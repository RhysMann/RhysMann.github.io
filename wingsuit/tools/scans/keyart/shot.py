"""Pilot in the light of the mountain: shot.py out W H spp <bg cam args as bg.py> ; pilot pose from env: PC,PA (camera round the pilot), PL lens, ROT, OFF (shift of the frame), PE"""
import sys,os; sys.path.insert(0,os.getcwd()); exec(open('bg.py').read().split("if __name__")[0])
from pilot import load; Q=lambda n,dv:eval(os.environ.get(n,dv))
pc,pa=mathutils.Vector(Q('PC','(.45,1.75,.15)')),mathutils.Vector(Q('PA','(-.05,.1,-.05)')); cm_=mathutils.Matrix.Translation(pc)@(pa-pc).to_track_quat('-Z','Y').to_matrix().to_4x4()
ob=load(sc); R=mathutils.Euler([math.radians(a) for a in Q('ROT','(18,-28,0)')]).to_matrix().to_4x4(); bpy.context.view_layer.update(); ob.matrix_world=k.matrix_world@cm_.inverted()@R
# the key: low sun wrapping round from the camera's right, for the pilots only, and a cool edge from the left
def lamp(at,size,e,col):
    L=bpy.data.lights.new('k','AREA'); L.size=size; L.energy=e; L.color=col; a=bpy.data.objects.new('k',L); a.matrix_world=k.matrix_world@mathutils.Matrix.Translation(at)@(mathutils.Vector((0,0,-1.8))-mathutils.Vector(at)).to_track_quat('-Z','Y').to_matrix().to_4x4(); a.visible_camera=False; sc.collection.objects.link(a)
lamp((3.2,.9,-.6),.7,Q('KEY','260'),(1,.55,.27)); lamp((-3.0,1.6,-3.6),1.2,Q('RIM','120'),(.45,.65,1))
RV=Q('RV','()'); SU=[((.0016,.0509,.2612),(.0063,.2404,.2927),(.3894,.3569,.0379)),((.3461,.3461,.3246),(.0045,.1494,.0465),(.3894,.0379,.1202))]
for (x_,y_,z_,rx,ry,rz),su in zip(RV,SU):
    b2=load(sc,cols=su); b2.matrix_world=k.matrix_world@mathutils.Matrix.Translation((x_,y_,z_))@mathutils.Matrix.Rotation(math.radians(rx-0),4,'X')@mathutils.Matrix.Rotation(math.radians(ry),4,'Y')@mathutils.Matrix.Rotation(math.radians(rz),4,'Z')@mathutils.Matrix.Rotation(math.pi/2*0,4,'X')@mathutils.Euler((0,0,0)).to_matrix().to_4x4()@mathutils.Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))@mathutils.Matrix.Rotation(math.pi,4,'Z')
f=Q('FS','0')
if f: cm.dof.use_dof=True; cm.dof.focus_distance=Q('FD','1.75'); cm.dof.aperture_fstop=f
for x_ in sc.objects:
    if x_.name.startswith('pilot'): x_.cycles.shadow_terminator_offset=.25; x_.cycles.shadow_terminator_geometry_offset=.35
cm.lens=Q('PL','24'); cm.shift_x,cm.shift_y=Q('OFF','(0,0)'); o.visible_camera=False; sc.render.film_transparent=True; c.max_bounces=8; c.use_denoising=True
if os.environ.get('CR'): x0_,x1_,y0_,y1_=eval(os.environ['CR']); r_=sc.render; r_.use_border=r_.use_crop_to_border=True; r_.border_min_x,r_.border_max_x,r_.border_min_y,r_.border_max_y=x0_,x1_,1-y1_,1-y0_
sc.render.image_settings.media_type='IMAGE'; sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='32'; sc.render.filepath=HERE+'/'+out; bpy.ops.render.render(write_still=True); print('done',out,round(time.time()-t0),flush=True)
