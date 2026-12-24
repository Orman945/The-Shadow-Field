"""Presentation renders. args: samples scale shot..."""
import sys,math,pickle; sys.path.insert(0,'tools')
from kit import *
from mathutils import Matrix, Quaternion
OUT='build/dragon/'; smp=int(sys.argv[1]); pct=int(sys.argv[2]); todo=sys.argv[3:]
bpy.ops.wm.open_mainfile(filepath=OUT+'dragon.blend'); S=bpy.context.scene; rig=bpy.data.objects['dragon_rig']; rig.data.display_type='STICK'
G=lambda p:Vector((p[0],-p[2],p[1]))
def nodes(m): return m.node_tree.nodes,m.node_tree.links,next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
# light through the wing skin
N,L,p=nodes(bpy.data.materials['dragon_wing']); out=next(n for n in N if n.type=='OUTPUT_MATERIAL'); tr=N.new('ShaderNodeBsdfTranslucent'); ti,to=[next(n for n in N if n.type=='TEX_IMAGE' and k in n.image.name) for k in('wing_col','wing_orm')]; ss_=N.new('ShaderNodeSeparateColor'); L.new(to.outputs[0],ss_.inputs[0]); g=N.new('ShaderNodeMix'); g.data_type='RGBA'; g.inputs[6].default_value=(.012,.003,.002,1); g.inputs[7].default_value=(.36,.050,.022,1); pw=N.new('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=1.7; L.new(ss_.outputs[0],pw.inputs[0]); L.new(pw.outputs[0],g.inputs[0]); L.new(g.outputs[2],tr.inputs[0]); mx=N.new('ShaderNodeMixShader'); mx.inputs[0].default_value=.36; L.new(p.outputs[0],mx.inputs[1]); L.new(tr.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],out.inputs[0]); GLOW=p.inputs['Emission Strength']
GY=.312
# ---- posing: rotations are given in game axes (x: nose down +, y: turn, z: roll), in degrees
def pose(R,loc=(0,0,0),head=(0,0,0)):
    for b in rig.pose.bones: b.rotation_mode='QUATERNION'; b.rotation_quaternion=(1,0,0,0); b.location=(0,0,0)
    A={}
    for n,r in R.items():
        if n[-1]=='*': A[n[:-1]+'L']=r; A[n[:-1]+'R']=(r[0],-r[1],-r[2])
        else: A[n]=r
    for n,(x,y,z) in A.items():
        b=rig.pose.bones[n]; q=Matrix.Rotation(math.radians(x),3,'X')@Matrix.Rotation(math.radians(y),3,'Z')@Matrix.Rotation(-math.radians(z),3,'Y'); M=b.bone.matrix_local.to_3x3(); b.rotation_quaternion=(M.inverted()@q@M).to_quaternion()
    b=rig.pose.bones['root']; b.location=b.bone.matrix_local.to_3x3().inverted()@G(loc); bpy.context.view_layer.update()
JAWSHUT=(-23,0,0)
STAND={'jaw':(-15,0,0),'neck1':(-3,5,0),'neck3':(3,9,0),'neck5':(3,9,0),'head':(4,10,0),'wa*':(0,8,24),'wb*':(0,-10,4),'f1a*':(0,0,-4),'f1b*':(0,0,-9),'f2b*':(0,0,-10),'f3b*':(6,0,-6),'f4b*':(8,0,0),'tail2':(0,7,0),'tail3':(0,9,0),'tail4':(0,10,0),'tail5':(-3,9,0),'tail6':(-4,8,0),'fuL':(-9,0,0),'flL':(6,0,0),'ffL':(3,0,0),'huL':(8,0,0),'hlL':(-5,0,0),'hfL':(-3,0,0)}
FOLD={**{k:v for k,v in STAND.items() if k[0] not in 'wf' or k[:2] in('fu','fl','ff')},'wa*':(0,28,42),'wb*':(0,-62,6),'wc*':(0,72,0),'f1a*':(0,8,-2),'f2a*':(0,-12,0),'f3a*':(0,-34,0),'f4a*':(0,-52,0)}
FLY={'jaw':(4,0,0),'neck1':(16,0,0),'neck2':(16,0,0),'neck3':(8,2,0),'neck4':(-8,3,0),'neck5':(-16,3,0),'head':(-20,3,0),'wa*':(0,4,20),'wb*':(0,2,2),'f1b*':(0,0,-10),'f2b*':(0,0,-12),'f3b*':(0,0,-10),'fu*':(62,0,0),'fl*':(-58,0,0),'ff*':(38,0,0),'ft*':(38,0,0),'hu*':(72,0,0),'hl*':(-20,0,0),'hf*':(48,0,0),'ht*':(45,0,0),'tail1':(-10,0,0),'tail2':(-6,4,0),'tail3':(-3,6,0),'tail4':(0,7,0),'tail5':(4,5,0),'tail6':(3,-5,0),'tail7':(0,-6,0)}
# ---- knight in the saddle
def knight():
    f='build/b53/shadow_field_models_5.3.1.blend'
    with bpy.data.libraries.load(f,link=False) as (a,b): b.collections=[c for c in a.collections if c in('Knight','Dragon sword')]
    for c in b.collections: S.collection.children.link(c)
    O=bpy.data.objects; bpy.context.view_layer.update(); D=lambda n,x=0,y=0,z=0: setattr(O[n],'rotation_euler',(Matrix.Rotation(math.radians(x),3,'X')@Matrix.Rotation(math.radians(y),3,'Z')@Matrix.Rotation(-math.radians(z),3,'Y')).to_euler())
    sw=O['Dragon sword']; h=O['handR']; rel=h.matrix_world.inverted()@sw.matrix_world; sw.parent=h; sw.matrix_parent_inverse=Matrix(); sw.matrix_basis=rel
    for s,k in((1,'L'),(-1,'R')): D('thigh'+k,-62,0,0); O['thigh'+k].rotation_euler=(Matrix.Rotation(math.radians(s*30),3,'Y').inverted()@Matrix.Rotation(math.radians(-58),3,'X')).to_euler(); D('shin'+k,84); D('foot'+k,-24)
    D('spine',4); D('chest',4); D('armL',-34,0,6); D('foreL',-42); D('armR',-20,0,-16); D('foreR',-62); D('head',4)
    e=O['Knight']; bpy.context.view_layer.update(); hz=O['hips'].matrix_world.translation.z; b=rig.pose.bones['chest']; M=rig.matrix_world@b.matrix@b.bone.matrix_local.inverted(); e.matrix_world=M@Matrix.Translation(G((0,1.925-GY-hz,.33))); bpy.context.view_layer.update(); print('KN',M.to_translation(),hz,[(n,[round(x,2) for x in O[n].matrix_world.translation]) for n in('Knight','hips','head','footL','shinL','handL')]); return e
# ---- meadow, sky, sun
def field(cam,n=70000,R=26):
    rg=np.random.default_rng(2); bl=[]
    for k in range(6):
        h=rg.uniform(.16,.34); b=rg.uniform(.05,.16); w=.0045; me=bpy.data.meshes.new('blade'); q=[]
        for i in range(5): t=i/4; q+=[(-w*(1-t*.95),b*t*t,h*t),(w*(1-t*.95),b*t*t,h*t)]
        vs=[];fs=[]
        for c in range(7):
            a=rg.uniform(0,6.3); ox,oy=rg.normal(0,.05,2); s=rg.uniform(.6,1.2); o0=len(vs); vs+=[(ox+(x*math.cos(a)-y*math.sin(a))*s,oy+(x*math.sin(a)+y*math.cos(a))*s,z*s) for x,y,z in q]; fs+=[(o0+2*i,o0+2*i+1,o0+2*i+3,o0+2*i+2) for i in range(4)]
        me.from_pydata(vs,[],fs); me.materials.append(GR); o=bpy.data.objects.new('blade',me); bl.append(o)
    c=bpy.data.collections.new('blades'); [c.objects.link(o) for o in bl]
    cx,cy=cam[0],-cam[2]; r=R*rg.random(n)**.75; a=rg.uniform(0,6.283,n); x=cx+r*np.cos(a); y=cy+r*np.sin(a); me=bpy.data.meshes.new('pts'); me.vertices.add(n); me.vertices.foreach_set('co',np.stack([x,y,x*0],1).ravel().astype('f')); o=bpy.data.objects.new('grass',me); S.collection.objects.link(o)
    ng=bpy.data.node_groups.new('g','GeometryNodeTree'); ng.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry'); ng.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry'); A=ng.nodes.new; i_=A('NodeGroupInput');o_=A('NodeGroupOutput'); ip=A('GeometryNodeInstanceOnPoints'); ci=A('GeometryNodeCollectionInfo'); ci.inputs[0].default_value=c; ci.inputs[1].default_value=True; ci.inputs[2].default_value=True; rv=A('FunctionNodeRandomValue'); rv.data_type='FLOAT_VECTOR'; rv.inputs[1].default_value=(.12,.12,6.28); rs=A('FunctionNodeRandomValue'); rs.data_type='FLOAT'; [setattr(k,'default_value',{'Min':.55,'Max':1.25}[k.name]) for k in rs.inputs if k.type=='VALUE' and k.name in('Min','Max')]; pt=lambda n,t:next(k for k in n.outputs if k.type==t)
    K=ng.links.new; K(i_.outputs[0],ip.inputs['Points']); K(ci.outputs[0],ip.inputs['Instance']); ip.inputs['Pick Instance'].default_value=True; K(pt(rv,'VECTOR'),ip.inputs['Rotation']); K(pt(rs,'VALUE'),ip.inputs['Scale']); K(ip.outputs[0],o_.inputs[0]); m=o.modifiers.new('g','NODES'); m.node_group=ng
GR=mat('grass',(.13,.16,.035),0,.6); N,L,p=nodes(GR); oi=N.new('ShaderNodeObjectInfo'); rp=N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color=(.075,.105,.022,1); rp.color_ramp.elements[1].color=(.27,.22,.075,1); L.new(oi.outputs['Random'],rp.inputs[0]); L.new(rp.outputs[0],p.inputs['Base Color'])
me=bpy.data.meshes.new('Ground'); n=121; xs=np.sign(np.linspace(-1,1,n))*np.abs(np.linspace(-1,1,n))**2.6*5000; X,Y=np.meshgrid(xs,xs,indexing='ij'); dd=np.hypot(X,Y); Zz=(np.sin(X*.011+1)*np.cos(Y*.013)*14+np.sin(X*.004)*22)*np.clip((dd-60)/300,0,1); me.from_pydata(np.stack([X,Y,Zz],-1).reshape(-1,3).tolist(),[],grid_faces(n,n,False)); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); gd=bpy.data.objects.new('Ground',me); S.collection.objects.link(gd); gm=mat('ground',(.10,.11,.03),0,1); N,L,p=nodes(gm); nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.09; nz.inputs['Detail'].default_value=9; tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],nz.inputs['Vector']); rp=N.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color=(.045,.055,.016,1); rp.color_ramp.elements[1].color=(.17,.15,.055,1); rp.color_ramp.elements[0].position=.35; rp.color_ramp.elements[1].position=.68; L.new(nz.outputs[0],rp.inputs[0]); L.new(rp.outputs[0],p.inputs['Base Color']); me.materials.append(gm)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; bg=N['Background']; sk=N.new('ShaderNodeTexSky')
def sun(az,el,st=.16):                                                  # az: degrees from +z(game) towards +x
    sk.sun_elevation=math.radians(el); a=math.radians(az); dx,dy=math.sin(a),-math.cos(a); sk.sun_rotation=math.atan2(dx,dy); sk.sun_disc=False; bg.inputs[1].default_value=st; SL.rotation_euler=Vector((dx*math.cos(math.radians(el)),dy*math.cos(math.radians(el)),math.sin(math.radians(el)))).to_track_quat('Z','Y').to_euler()
geo=N.new('ShaderNodeTexCoord'); cn=N.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value=2.2; cn.inputs['Detail'].default_value=10; cn.inputs['Roughness'].default_value=.58; mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,3.4); L.new(geo.outputs['Generated'],mp.inputs[0]); L.new(mp.outputs[0],cn.inputs['Vector']); cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=.50; cr.color_ramp.elements[1].position=.72; L.new(cn.outputs[0],cr.inputs[0]); cm=N.new('ShaderNodeMix'); cm.data_type='RGBA'; L.new(cr.outputs[0],cm.inputs[0]); L.new(sk.outputs[0],cm.inputs[6]); cm.inputs[7].default_value=(5.2,4.7,4.2,1); L.new(cm.outputs[2],bg.inputs[0])
l=bpy.data.lights.new('Sun','SUN'); l.energy=4.6; l.color=(1,.80,.58); l.angle=.012; SL=bpy.data.objects.new('Sun',l); S.collection.objects.link(SL)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co
S.render.engine='CYCLES'; S.cycles.samples=smp; S.cycles.use_denoising=True; S.cycles.max_bounces=5; S.cycles.transparent_max_bounces=12; S.render.resolution_x=1920; S.render.resolution_y=1080; S.render.resolution_percentage=pct; S.render.image_settings.file_format='JPEG'; S.render.image_settings.quality=92; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.15
def shot(n,p,t,lens,fs=None):
    p,t=G(p),G(t); co.location=p; co.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler(); c.lens=lens; c.dof.use_dof=fs is not None
    if fs: c.dof.focus_distance=(t-p).length; c.dof.aperture_fstop=fs
    S.render.filepath=OUT+n+'.jpg'; bpy.ops.render.render(write_still=True)
def fire():
    b=rig.pose.bones['head']; M=rig.matrix_world@b.matrix@b.bone.matrix_local.inverted(); import dragon_shape as ds; HG=lambda p:G(V(ds.H(p))-V([0,GY,0])); a=M@HG((0,-.09,.40)); e=M@HG((0,-.32,1.6)); dr=(e-a).normalized(); Ln=7.5
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.name='flame'; q=dr.to_track_quat('X','Z'); o.matrix_world=Matrix.LocRotScale(a+dr*Ln/2,q,Vector((Ln,2.8,2.8))); bpy.ops.object.select_all(action='DESELECT')
    m=bpy.data.materials.new('flame'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; N.clear(); ot=N.new('ShaderNodeOutputMaterial'); tc=N.new('ShaderNodeTexCoord'); sx=N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'],sx.inputs[0])
    def ma(op,a,b=None,c_=None,cl=False):
        z=N.new('ShaderNodeMath'); z.operation=op; z.use_clamp=cl
        for i,k in enumerate((a,b,c_)):
            if k is None: continue
            if isinstance(k,(int,float)): z.inputs[i].default_value=k
            else: L.new(k,z.inputs[i])
        return z.outputs[0]
    x=ma('ADD',sx.outputs[0],.5); X_=ma('MULTIPLY',x,Ln); Y_=ma('MULTIPLY',sx.outputs[1],2.8); Z_=ma('MULTIPLY',sx.outputs[2],2.8)
    cb=N.new('ShaderNodeCombineXYZ'); L.new(ma('MULTIPLY',ma('POWER',x,.8),5.2),cb.inputs[0]); L.new(Y_,cb.inputs[1]); L.new(Z_,cb.inputs[2])
    def nz(s,d,r=.6): t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=s; t.inputs['Detail'].default_value=d; t.inputs['Roughness'].default_value=r; t.inputs['Distortion'].default_value=.7; L.new(cb.outputs[0],t.inputs['Vector']); return t
    n1=nz(1.15,3); n2=nz(3.6,6,.66); s1=N.new('ShaderNodeSeparateColor'); L.new(n1.outputs[1],s1.inputs[0]); wv=ma('MULTIPLY',ma('POWER',x,1.1),2.0); Y2=ma('ADD',Y_,ma('MULTIPLY',ma('SUBTRACT',s1.outputs[0],.5),wv)); Z2=ma('ADD',ma('SUBTRACT',Z_,ma('MULTIPLY',ma('POWER',x,2.),.55)),ma('MULTIPLY',ma('SUBTRACT',s1.outputs[1],.5),wv))
    r=ma('SQRT',ma('ADD',ma('MULTIPLY',Y2,Y2),ma('MULTIPLY',Z2,Z2))); Rr=ma('ADD',ma('MULTIPLY',ma('POWER',x,.72),.82),.035); core=ma('SUBTRACT',1.,ma('DIVIDE',r,Rr)); d=ma('ADD',core,ma('MULTIPLY',ma('SUBTRACT',n2.outputs[0],.52),ma('ADD',ma('MULTIPLY',x,3.4),.7))); d=ma('SUBTRACT',d,ma('MULTIPLY',ma('POWER',x,5.),1.6)); d=ma('MULTIPLY',d,1.5,cl=True)
    T=ma('MULTIPLY',d,ma('SUBTRACT',1.12,ma('MULTIPLY',x,.62)),cl=True); rp=N.new('ShaderNodeValToRGB'); E=rp.color_ramp.elements; E[0].color=(.35,.012,.0,1); E[0].position=.05; E[1].color=(1,.44,.07,1); E[1].position=.95; k=E.new(.35); k.color=(1,.10,.008,1); k=E.new(.65); k.color=(1,.28,.035,1); L.new(T,rp.inputs[0])
    em=N.new('ShaderNodeEmission'); L.new(rp.outputs[0],em.inputs[0]); L.new(ma('MULTIPLY',ma('POWER',T,1.8),9.),em.inputs[1]); ab=N.new('ShaderNodeVolumeAbsorption'); ab.inputs[0].default_value=(.10,.05,.03,1); L.new(ma('MULTIPLY',d,1.7),ab.inputs[1]); ad=N.new('ShaderNodeAddShader'); L.new(em.outputs[0],ad.inputs[0]); L.new(ab.outputs[0],ad.inputs[1]); L.new(ad.outputs[0],ot.inputs['Volume']); o.data.materials.clear(); o.data.materials.append(m)
    for i,(t,en) in enumerate(((.06,60),(.3,260),(.6,320))): pl=bpy.data.lights.new('fl','POINT'); pl.energy=en; pl.color=(1,.36,.08); pl.shadow_soft_size=.25+.4*t; po=bpy.data.objects.new('fl',pl); po.location=a+dr*Ln*t; S.collection.objects.link(po)
    S.cycles.volume_step_rate=.6 if hasattr(S.cycles,'volume_step_rate') else 1; return a,dr
TUCK={**{k:v for k,v in FOLD.items() if k[0] not in 'wf' or k[:2] in('fu','fl','ff')},'wa*':(0,44,16),'wb*':(0,-88,10),'wc*':(0,116,0),'f1a*':(0,0,0),'f2a*':(0,-34,0),'f3a*':(0,-54,0),'f4a*':(0,-74,0),'f1b*':(0,-12,0),'f2b*':(0,-6,0)}
bpy.context.view_layer.update()
for t in todo:
    if t=='hero': pose(STAND); GLOW.default_value=.16; sun(58,24); cam=(3.4,1.0,6.6); field(cam); shot('hero',cam,(.55,1.62,-.2),26)
    if t=='side': pose({**TUCK,'jaw':JAWSHUT}); GLOW.default_value=.16; sun(70,30); cam=(8.2,1.5,-.9); field(cam); shot('side',cam,(0,1.25,-1.05),30)
    if t=='wing': pose(FLY); GLOW.default_value=.06; rig.location=(0,0,3.6); sun(-140,34); shot('wing',(4.4,3.4,3.2),(2.45,6.0,-.75),31)
    if t=='wtop': pose(FLY); GLOW.default_value=.45; rig.location=(0,0,3.6); sun(75,38); shot('wtop',(5.6,7.6,2.6),(2.2,5.5,-.75),34)
    if t=='ride': pose({**TUCK,'jaw':JAWSHUT}); GLOW.default_value=.16; knight(); sun(60,26); cam=(5.0,1.55,3.9); field(cam); shot('ride',cam,(0,1.42,-.25),31)
    if t=='fire': pose(FLY); GLOW.default_value=2.2; rig.location=(0,0,4.6); rig.rotation_euler=(math.radians(6),math.radians(-10),0); bpy.context.view_layer.update(); knight(); fire(); sun(62,17,.075); SL.data.energy=2.6; S.view_settings.exposure=.1; cam=(7.6,7.0,6.6); field((0,0,2),200000,34); shot('fire',cam,(.35,5.9,1.9),27)
