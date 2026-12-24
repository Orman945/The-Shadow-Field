import bpy, math
from mathutils import Vector, Matrix
SW='/mnt/project-files/dragon-knight-sword/dragon_knight_sword.blend'
bpy.ops.wm.open_mainfile(filepath=SW); bpy.ops.wm.save_as_mainfile(filepath='build/b53/dragon_knight_sword_5.3.1.blend',compress=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.name='Shadow Field models'
def load(path,col,keep):
    with bpy.data.libraries.load(path,link=False) as (a,b): b.objects=list(a.objects)
    c=bpy.data.collections.new(col); S.collection.children.link(c); out=[]
    for o in b.objects:
        if o is None: continue
        if o.type in keep: c.objects.link(o); out.append(o)
        else: bpy.data.objects.remove(o)
    return c,out
def group(name,obs,col):
    e=bpy.data.objects.new(name,None); e.empty_display_type='CIRCLE'; e.empty_display_size=.4; col.objects.link(e)
    for o in obs:
        if o.parent is None or o.parent not in obs: o.parent=e; o.matrix_parent_inverse=Matrix()
    return e
kc,ko=load('build/knight.blend','Knight',{'MESH','EMPTY'}); k=group('Knight',ko,kc)
sc,so=load(SW,'Dragon sword',{'MESH','EMPTY','CURVE','SURFACE'}); print('sword objs',[(o.name,o.type,o.parent.name if o.parent else None,[round(x,2) for x in o.dimensions],[round(x,2) for x in o.location]) for o in so])
s=group('Dragon sword',so,sc)
ac,ao=load('build/shadow_animals.blend','Shadow animals',{'MESH','ARMATURE'})
for n,x,y,r in(('wolf',2.0,.3,-.35),('boar',3.6,.2,-.35),('stag',-2.2,.6,.4),('bear',-4.2,.5,.4)):
    a=bpy.data.objects[n+'_rig']; a.location=(x,y,0); a.rotation_euler.z=r; a.hide_viewport=False; a.show_in_front=False
# knight materials: worn metal driven by the baked edge-wear colour
def nodes(m): return m.node_tree.nodes,m.node_tree.links,next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
spec=dict(steel=((.022,.021,.020),(.26,.245,.225)),trim=((.30,.19,.07),(.62,.45,.22)),mail=((.05,.05,.05),(.18,.17,.16)))
for m in bpy.data.materials:
    b=m.name.split('.')[0]
    if b in spec:
        N,L,p=nodes(m); at=N.new('ShaderNodeVertexColor'); at.layer_name='Col'; sp=N.new('ShaderNodeSeparateColor'); nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=14; nz.inputs['Detail'].default_value=8
        rp=N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color=(*spec[b][0],1); rp.color_ramp.elements[1].color=(*spec[b][1],1); rp.color_ramp.elements[0].position=.55; rp.color_ramp.elements[1].position=1.0
        ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; L.new(at.outputs['Color'],sp.inputs[0]); L.new(sp.outputs[0],ad.inputs[0]); ad.inputs[1].default_value=.8; L.new(nz.outputs[0],ad.inputs[2]); L.new(ad.outputs[0],rp.inputs[0]); L.new(rp.outputs[0],p.inputs['Base Color'])
        mr=N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=.22; mr.inputs['To Max'].default_value=.6; L.new(nz.outputs[0],mr.inputs['Value']); L.new(mr.outputs[0],p.inputs['Roughness'])
        m.diffuse_color=(*[x**.6 for x in spec[b][0]],1)
    elif b=='eye': _,_,p=nodes(m); p.inputs['Emission Color'].default_value=(1,.35,.08,1); p.inputs['Emission Strength'].default_value=12; m.diffuse_color=(1,.4,.1,1)
    elif b=='shadow': nodes(m)[2].inputs['Base Color'].default_value=(.002,.002,.003,1); nodes(m)[2].inputs['Specular IOR Level'].default_value=.15; m.diffuse_color=(.01,.01,.015,1)
bpy.context.view_layer.update()
# sword into the right hand
s.rotation_euler=(math.pi/2,0,0); s.location=(-.205,0,.812); bpy.context.view_layer.update()
g=[o for o in so if o.name.startswith('Grip_Scales')][0]; bb=[g.matrix_world@Vector(c) for c in g.bound_box]; mid=(min(v.y for v in bb)+max(v.y for v in bb))/2; print('grip y range',min(v.y for v in bb),max(v.y for v in bb)); s.location.y-=mid+.02
# ground, sun, sky, camera
me=bpy.data.meshes.new('Ground'); me.from_pydata([(-12,-12,0),(12,-12,0),(12,12,0),(-12,12,0)],[],[(0,1,2,3)]); o=bpy.data.objects.new('Ground',me); gm=bpy.data.materials.new('ground'); 
gm.use_nodes=True; nodes(gm)[2].inputs['Base Color'].default_value=(.10,.12,.05,1); nodes(gm)[2].inputs['Roughness'].default_value=1; gm.diffuse_color=(.3,.34,.2,1); me.materials.append(gm); st=bpy.data.collections.new('Stage'); S.collection.children.link(st); st.objects.link(o)
l=bpy.data.lights.new('Sun','SUN'); l.energy=4; l.color=(1,.87,.7); l.angle=.02; lo=bpy.data.objects.new('Sun',l); lo.rotation_euler=(math.radians(55),0,math.radians(-35)); st.objects.link(lo)
w=bpy.data.worlds.new('Sky'); S.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(.42,.56,.75,1); bg.inputs[1].default_value=.8
c=bpy.data.cameras.new('Camera'); c.lens=38; co=bpy.data.objects.new('Showcase camera',c); co.location=(0,-10.2,2.3); co.rotation_euler=(math.radians(83),0,0); st.objects.link(co); S.camera=co
S.render.resolution_x=1600; S.render.resolution_y=800; S.render.engine='CYCLES'; S.cycles.samples=24; S.cycles.use_denoising=False
S.view_settings.view_transform='AgX'; bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath='build/b53/shadow_field_models_5.3.1.blend',compress=True)
S.render.resolution_percentage=75; S.render.image_settings.file_format='JPEG'; S.render.filepath='build/show.jpg'; bpy.ops.render.render(write_still=True)
co.location=(-1.9,-2.5,1.5); co.rotation_euler=(math.radians(83),0,math.radians(-37)); S.render.filepath='build/show2.jpg'; bpy.ops.render.render(write_still=True)
