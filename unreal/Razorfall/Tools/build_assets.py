"""Runs inside Unreal: imports land, scans and pilot, and builds the materials.  Parts: ground terrain scans pilot mats (all if none given in RF_PARTS)"""
import unreal, os, glob
R = os.path.abspath(unreal.Paths.project_dir()); I = R + '/Import/'; PARTS = (os.environ.get('RF_PARTS') or 'ground terrain scans pilot mats').split(); say = lambda *a: unreal.log('RF ' + ' '.join(map(str, a)))
AT = unreal.AssetToolsHelpers.get_asset_tools(); EL = unreal.EditorAssetLibrary; ME = unreal.MaterialEditingLibrary
def imp(files):
    ts = []
    for f, d in files: t = unreal.AssetImportTask(); t.filename = f; t.destination_path = d; t.automated = True; t.replace_existing = True; t.save = False; ts.append(t)
    AT.import_asset_tasks(ts)
def under(p, c): return [a for a in (EL.load_asset(x) for x in EL.list_assets(p, True)) if isinstance(a, c)]
def nanite(p, keep=0, field=True):
    LIB = unreal.EditorStaticMeshLibrary
    for m in under(p, unreal.StaticMesh):
        if not field: b = LIB.get_lod_build_settings(m, 0); b.set_editor_property('distance_field_resolution_scale', 0); LIB.set_lod_build_settings(m, 0, b)
        s = m.get_editor_property('nanite_settings'); s.enabled = True; s.fallback_percent_triangles = .02; s.set_editor_property('shape_preservation', unreal.NaniteShapePreservation.PRESERVE_AREA) if keep else None; m.set_editor_property('nanite_settings', s)
def save(p): EL.save_directory(p, only_if_is_dirty=False, recursive=True)
def tidy(): unreal.SystemLibrary.collect_garbage()
if 'ground' in PARTS:
    imp([(f, '/Game/Ground') for f in sorted(glob.glob(I + 'ground/*'))])
    for t in under('/Game/Ground', unreal.Texture2D):
        k = t.get_name()[-1]; t.set_editor_property('srgb', k == 'd'); t.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_NORMALMAP if k == 'n' else unreal.TextureCompressionSettings.TC_DEFAULT if k == 'd' else unreal.TextureCompressionSettings.TC_MASKS); t.set_editor_property('lod_group', unreal.TextureGroup.TEXTUREGROUP_WORLD)
    save('/Game/Ground'); say('ground', len(under('/Game/Ground', unreal.Texture2D))); tidy()
if 'pilot' in PARTS:
    if EL.does_directory_exist('/Game/Pilot'): EL.delete_directory('/Game/Pilot')
    imp([(R + '/Data/pilot.glb', '/Game/Pilot'), (R + '/Data/suit.png', '/Game/Pilot')]); nanite('/Game/Pilot'); save('/Game/Pilot'); say('pilot', EL.list_assets('/Game/Pilot', True)); tidy()
if 'terrain' in PARTS:
    F = sorted(glob.glob(I + 'terrain/*.glb'))
    for k in range(0, len(F), 16): imp([(f, '/Game/Terrain') for f in F[k:k + 16]]); say('land', k); tidy()
    nanite('/Game/Terrain', 0, False); save('/Game/Terrain'); say('terrain', len(under('/Game/Terrain', unreal.StaticMesh)), 'of', len(F)); tidy()
if 'scans' in PARTS:
    for f in sorted(glob.glob(I + 'scans/*/' + (os.environ.get('RF_ONLY') or '*') + '/*.gltf')): kind, n = f.split('/')[-3:-1]; d = f'/Game/Scans/{kind}/{n}'; imp([(f, d)]); nanite(d, kind in ('grass', 'shrub', 'tree')); save(d); say(kind, n, [(m.get_name(), round(m.get_bounding_box().max.z - m.get_bounding_box().min.z)) for m in under(d, unreal.StaticMesh)]); tidy()
P = unreal.MaterialProperty
if 1:
    class G:  # a few words for wiring a material
        def __init__(s, name):
            p = '/Game/Mat/' + name
            if EL.does_asset_exist(p): EL.delete_asset(p)
            s.m = AT.create_asset(name, '/Game/Mat', unreal.Material, unreal.MaterialFactoryNew()); s.y = 0
        def n(s, c, ins={}, **kw):
            e = ME.create_material_expression(s.m, getattr(unreal, 'MaterialExpression' + c), -400, s.y); s.y += 60
            for k, v in kw.items(): e.set_editor_property(k, v)
            for k, v in ins.items(): o = v if isinstance(v, tuple) else (v, ''); ME.connect_material_expressions(o[0], o[1], e, k)
            return e
        def out(s, e, prop, o=''): ME.connect_material_property(e, o, prop)
        def c(s, v): return s.n('Constant', r=v) if isinstance(v, (int, float)) else s.n('Constant3Vector', constant=unreal.LinearColor(*v))
        def hlsl(s, code, ins, kind='CMOT_FLOAT3'):
            q = []
            for k in ins: i = unreal.CustomInput(); i.set_editor_property('input_name', k); q.append(i)
            e = s.n('Custom', code=code, output_type=getattr(unreal.CustomMaterialOutputType, kind), inputs=q)
            for k, v in ins.items(): o = v if isinstance(v, tuple) else (v, ''); ME.connect_material_expressions(o[0], o[1], e, k)
            return e
        def done(s): ME.recompile_material(s.m); EL.save_loaded_asset(s.m)
T = lambda n: EL.load_asset('/Game/Ground/' + n)
if 'mats' in PARTS:
    g = G('M_Land'); g.m.set_editor_property('tangent_space_normal', False); g.m.set_editor_property('used_with_nanite', True)
    wp = g.n('WorldPosition'); nm = g.n('VertexNormalWS'); far = g.n('PixelDepth'); UV = {}
    def uv(axis, size):  # world position, in metres / size
        k = (axis, size)
        if k not in UV: UV[k] = g.hlsl({'z': 'return P.xy/%f;', 'r': 'return float2(P.x*.81-P.y*.59,P.x*.59+P.y*.81)/%f;', 'x': 'return float2(P.y,-P.z)/%f;', 'y': 'return float2(P.x,-P.z)/%f;'}[axis] % (size * 100.), dict(P=wp), 'CMOT_FLOAT2')
        return UV[k]
    def tx(n, u): 
        k = {'d': 'COLOR', 'n': 'NORMAL', 'r': 'MASKS', 'h': 'MASKS'}[n[-1]]
        return (g.n('TextureSample', {'UVs': u}, texture=T(n), sampler_type=getattr(unreal.MaterialSamplerType, 'SAMPLERTYPE_' + k), sampler_source=unreal.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS), 'RGB')
    a = dict(N=nm, P=wp, D=far)
    for k, n, s in (('g', 'sparse_grass', 2.6), ('m', 'aerial_grass_rock', 17), ('s', 'rocky_terrain_02', 5.5), ('w', 'snow_02', 4)): a[k + 'd'] = tx(n + '_d', uv('z', s)); a[k + 'n'] = tx(n + '_n', uv('z', s))
    a['big'] = tx('aerial_grass_rock_d', uv('z', 143)); a['wide'] = tx('aerial_grass_rock_d', uv('r', 521)); a['turn'] = tx('aerial_grass_rock_d', uv('r', 61)); a['mid'] = tx('rocky_terrain_02_h', uv('z', 47)); a['sh'] = tx('rocky_terrain_02_h', uv('z', 5.5))
    for ax in 'xy':
        a['c' + ax] = tx('cliff_side_d', uv(ax, 61)); a['q' + ax] = tx('cliff_side_n', uv(ax, 61)); a['f' + ax] = tx('rock_face_03_d', uv(ax, 6)); a['e' + ax] = tx('rock_face_03_n', uv(ax, 6)); a['o' + ax] = tx('rock_face_03_d', uv(ax, 38)); a['u' + ax] = tx('cliff_side_d', uv(ax, 173))
    body = '''
float3 n=normalize(N); float h=P.z/100.; float lum=dot(big*.35+wide*.65,float3(.3,.6,.1)); float m1=mid.r-.5, far1=saturate(D/130000.);
float2 b=abs(n.xy); b=b*b; b/=max(b.x+b.y,1e-4);
float3 rock=(cx*b.x+cy*b.y); { float3 o1=ox*b.x+oy*b.y, u1=ux*b.x+uy*b.y; rock=lerp(rock,o1,smoothstep(.07,.19,lum)*.65); rock=lerp(rock,rock*(u1/max(dot(u1,.333),.05))*.5+u1*.5,.45); } float rl=dot(rock,float3(.3,.6,.1)); float3 rf=(fx*b.x+fy*b.y); rock=lerp(rock*(rf/max(dot(rf,.333),.05)),rock,far1); rock=lerp(rock,rl*float3(1.06,1.,.92),.62)*1.12*(.8+.5*mid.r);
md=lerp(md,(turn+wide)*.5,smoothstep(3000.,22000.,D)); gd=lerp(gd,md,smoothstep(1500.,9000.,D)*.8); float3 turf=lerp(gd,dot(gd,float3(.3,.6,.1)),.35)*float3(.62,.98,.42); turf*=lerp(1.,md/max(dot(md,.333),.03)*.5+.5,.6); turf*=lerp(float3(.75,.95,.70),float3(1.25,1.12,.85),smoothstep(.02,.16,lum)); turf*=lerp(.66,1.12,smoothstep(.30,.62,mid.r*.7+sh.r*.3)); turf=lerp(turf,lerp(md,dot(md,float3(.3,.6,.1)),.4)*float3(.60,.88,.42),saturate(D/9000.));
float steep=1.-n.z; float kc=smoothstep(.26,.40,steep+m1*.16+(rl-.2)*.25); float ks=.75*smoothstep(.15,.40,steep+m1*.12+(sh.r-.5)*.20)*(1.-kc); ks=max(ks,smoothstep(.40,.50,mid.r*.6+lum*1.2-.12)*.35*(1.-kc));
float ksn=smoothstep(-160.,160.,h-2620.+m1*700.)*smoothstep(.52,.72,n.z+m1*.2); ks=max(ks,smoothstep(2380.,2900.,h+m1*700.)*.8*(1.-kc));
'''
    alb = g.hlsl(body + 'float3 c=lerp(turf,sd*float3(.60,.56,.45),ks); c=lerp(c,rock,kc); c=lerp(c,wd,ksn); return c;', a); g.out(alb, P.MP_BASE_COLOR)
    nrm = g.hlsl(body + 'float3 t=lerp(lerp(gn,mn,.45),sn,ks); t.xy*=1.-.8*smoothstep(4000.,30000.,D); t=lerp(t,wn*float3(.6,.6,1.),ksn*(1.-kc)); float3 flat_=normalize(float3(n.xy+t.xy*n.z*1.1,n.z)); float3 X=qx+float3(ex.xy,0)*(1.-far1), Y=qy+float3(ey.xy,0)*(1.-far1); float3 rx=float3(0,X.x,-X.y), ry=float3(Y.x,0,-Y.y); float3 r=normalize(n+(rx*b.x+ry*b.y)*1.9); return normalize(lerp(flat_,r,kc));', a); g.out(nrm, P.MP_NORMAL)
    g.out(g.hlsl(body + 'return lerp(lerp(.88,.78,max(kc,ks)),.62,ksn);', a, 'CMOT_FLOAT1'), P.MP_ROUGHNESS); g.out(g.c(.25), P.MP_SPECULAR); g.done(); say('land', ME.get_statistics(g.m).num_pixel_shader_instructions)
    for name, ro, sp in (('M_Cloth', .78, .3), ('M_Shell', .22, .5), ('M_Visor', .05, 1)): g = G(name); g.m.set_editor_property('used_with_nanite', True); g.out(g.hlsl('float3 c=pow(saturate(C),2.2);' + ' return c;', dict(C=(g.n('VertexColor'), ''))), P.MP_BASE_COLOR); g.out(g.c(ro), P.MP_ROUGHNESS); g.out(g.c(sp), P.MP_SPECULAR); g.done()
    g = G('M_Suit'); g.m.set_editor_property('used_with_nanite', True); sx = g.n('TextureSample', texture=EL.load_asset('/Game/Pilot/suit'), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR); g.out(g.hlsl('return S*pow(saturate(C),2.2);', dict(S=(sx, 'RGB'), C=(g.n('VertexColor'), ''))), P.MP_BASE_COLOR); g.out(g.c(.52), P.MP_ROUGHNESS); g.out(g.c(.4), P.MP_SPECULAR); g.out(g.hlsl('float x=abs(U.x*2.-1.),z=U.y*2.-.8; float a=smoothstep(.24,.40,x)*smoothstep(-.42,-.12,z)*(1.-smoothstep(.72,.82,x)); float t=(1.-smoothstep(.12,.20,x))*smoothstep(.45,.88,z); float s=sign(U.x-.5)*1.7; return N*(a*.9+t*1.1)*(sin(T*71.+z*34.+x*21.+s)*.6+sin(T*113.-z*52.+x*37.+s*2.)*.4);', dict(U=g.n('TextureCoordinate'), N=g.n('VertexNormalWS'), T=g.n('Time'))), P.MP_WORLD_POSITION_OFFSET); g.done()
    for name, col in (('M_RingA', (.75, .11, .012)), ('M_RingB', (.8, .8, .78))): g = G(name); g.m.set_editor_property('used_with_instanced_static_meshes', True); g.out(g.c(col), P.MP_BASE_COLOR); g.out(g.c(tuple(15000 * v for v in col)), P.MP_EMISSIVE_COLOR); g.out(g.c(.45), P.MP_ROUGHNESS); g.done()
    for m in under('/Game/Pilot', unreal.StaticMesh):
        for k, s in enumerate(m.get_editor_property('static_materials')): m.set_material(k, EL.load_asset('/Game/Mat/' + dict(suit='M_Suit', cloth='M_Cloth', shell='M_Shell', visor='M_Visor').get(str(s.get_editor_property('material_slot_name')).lower(), 'M_Cloth')))
    save('/Game/Pilot')
if 'skins' in PARTS:  # the scanner's own pictures on every plant and rock
    import json
    MI = unreal.MaterialInstanceConstantFactoryNew()
    for name, leaf in (('M_Rock', 0), ('M_Leaf', 1)):
        g = G(name); m = g.m; [m.set_editor_property(k, True) for k in ('used_with_nanite', 'used_with_instanced_static_meshes')]
        if leaf: m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_MASKED); m.set_editor_property('two_sided', True); m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        d0, n0, r0 = [T('rocky_terrain_02_' + k) for k in 'dnr']; ST = unreal.MaterialSamplerType
        d = g.n('TextureSampleParameter2D', parameter_name='D', texture=d0, sampler_type=ST.SAMPLERTYPE_COLOR); n = g.n('TextureSampleParameter2D', parameter_name='N', texture=n0, sampler_type=ST.SAMPLERTYPE_NORMAL); r = g.n('TextureSampleParameter2D', parameter_name='R', texture=r0, sampler_type=ST.SAMPLERTYPE_MASKS); q = g.n('PerInstanceRandom')
        col = g.hlsl('float l=dot(D,float3(.3,.6,.1)); float3 c=D*(.75+.5*R);' + (' c*=lerp(float3(.75,1.05,.65),float3(1.45,1.02,.55),smoothstep(.55,.95,frac(R*7.3))*Y)*1.45*B;' if leaf else ' c=lerp(c,l*float3(1.04,1.,.93),.35)*1.15;') + ' return c;', dict(D=(d, 'RGB'), R=q, B=g.n('ScalarParameter', parameter_name='B', default_value=1.), Y=g.n('ScalarParameter', parameter_name='Y', default_value=1.))); g.out(col, P.MP_BASE_COLOR)
        g.out(g.hlsl('return normalize(float3(N.x,-N.y,N.z));', dict(N=(n, 'RGB'))), P.MP_NORMAL); g.out(g.hlsl('return clamp(R.g,.35,1.);', dict(R=(r, 'RGB')), 'CMOT_FLOAT1'), P.MP_ROUGHNESS); g.out(g.c(.3), P.MP_SPECULAR)
        if leaf: al = g.n('TextureSampleParameter2D', parameter_name='A', texture=r0, sampler_type=ST.SAMPLERTYPE_MASKS); g.out(g.hlsl('return A.r*saturate((F-D/100.)/(F*.4));', dict(A=(al, 'RGB'), D=g.n('PixelDepth'), F=g.n('ScalarParameter', parameter_name='F', default_value=1e6)), 'CMOT_FLOAT1'), P.MP_OPACITY_MASK); m.set_editor_property('opacity_mask_clip_value', .22); g.out(g.hlsl('return C*float3(.75,.9,.35);', dict(C=col)), P.MP_SUBSURFACE_COLOR)
        g.done()
    for f in sorted(glob.glob(I + 'scans/*/' + (os.environ.get('RF_ONLY') or '*') + '/*.gltf')):
        kind, n = f.split('/')[-3:-1]; d = f'/Game/Scans/{kind}/{n}'; J = json.load(open(f)); made = {}; H = os.path.dirname(f); imp([(x, d + '/Pics') for x in sorted(glob.glob(H + '/textures/*') + glob.glob(H + '/alpha/*'))]); tex = {t.get_name(): t for t in under(d + '/Pics', unreal.Texture2D)}; cut = tex.get(n + '_alpha')
        pic = lambda t: tex.get(os.path.splitext(os.path.basename(J['images'][J['textures'][t['index']]['source']]['uri']))[0]) if t else None
        for k in J['materials']:
            b = k.get('pbrMetallicRoughness', {}); x = dict(D=pic(b.get('baseColorTexture')), N=pic(k.get('normalTexture')), R=pic(b.get('metallicRoughnessTexture'))); leaf = bool(cut) and not any(w in k['name'] for w in ('branch', 'trunk', 'bark')); x['A'] = cut if leaf else None; nm = 'MI_' + k['name'].replace('.', '_').replace(' ', '_')
            if EL.does_asset_exist(f'{d}/{nm}'): EL.delete_asset(f'{d}/{nm}')
            for key, t in x.items():
                if t: t.set_editor_property('srgb', key == 'D'); t.set_editor_property('compression_settings', getattr(unreal.TextureCompressionSettings, dict(D='TC_DEFAULT', N='TC_NORMALMAP', R='TC_MASKS', A='TC_MASKS')[key])); key == 'A' and [t.set_editor_property('do_scale_mips_for_alpha_coverage', True), t.set_editor_property('alpha_coverage_thresholds', unreal.Vector4(.3, 0, 0, 0))]
            i = AT.create_asset(nm, d, unreal.MaterialInstanceConstant, MI); ME.set_material_instance_parent(i, EL.load_asset('/Game/Mat/' + ('M_Leaf' if leaf else 'M_Rock'))); [ME.set_material_instance_texture_parameter_value(i, key, t) for key, t in x.items() if t]; ME.set_material_instance_scalar_parameter_value(i, 'B', 2. if kind == 'grass' else 1.); ME.set_material_instance_scalar_parameter_value(i, 'Y', 0. if kind == 'tree' else 1.); ME.set_material_instance_scalar_parameter_value(i, 'F', dict(grass=390., shrub=1400.).get(kind, 1e6)); ME.update_material_instance(i); made[k['name']] = i; say('skin', n, k['name'], k.get('alphaMode'), {a: t.get_name() if t else None for a, t in x.items()})
        for m in under(d, unreal.StaticMesh):
            for s, sm in enumerate(m.get_editor_property('static_materials')):
                w = str(sm.get_editor_property('material_slot_name')); i = made.get(w) or next((v for a, v in made.items() if a.replace('.', '_') in w or w in a), None) or list(made.values())[0]; m.set_material(s, i)
        save(d); tidy()
say('done', *PARTS)
