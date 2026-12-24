import sys; sys.path.insert(0,'tools')
from kit import *
from skimage.measure import marching_cubes
bpy.ops.wm.read_factory_settings(use_empty=True)
SH=mat('shadow',(.01,.01,.012),0,.9); EYE=mat('eye',(1,.5,.2),0,.5)
def cone(p,a,ra,b,rb,sx):
    a=V(a,float);b=V(b,float); q=p-a; ba=b-a; L=ba.dot(ba)+1e-9
    t=np.clip(q@ba/L,0,1); d=q-t[:,None]*ba; 
    if sx!=1: d=d*V([1/sx,1,1])
    return (np.sqrt((d*d).sum(1))-(ra+(rb-ra)*t))*min(sx,1)
def build(name,bones,prims,vox,k,target,eyes,extra=(),fur=None,N=420):
    """bones: name->(pos,parent) ; prims: (bone,a,ra,b,rb,[sx]) ; bones ending in L get mirrored to R"""
    B={}; mir=lambda p:(-p[0],p[1],p[2])
    for n,(p,pa) in bones.items():
        B[n]=(p,pa)
        if n[-1]=='L': B[n[:-1]+'R']=(mir(p),pa[:-1]+'R' if pa[-1]=='L' else pa)
    def exp_(pr):
        out=[]
        for q in pr:
            b,a,ra,c,rb=q[:5]; sx=q[5] if len(q)>5 else 1; out.append((b,a,ra,c,rb,sx))
            if b[-1]=='L' or a[0]!=0 or c[0]!=0: out.append((b[:-1]+'R' if b[-1]=='L' else b,mir(a),ra,mir(c),rb,sx))
        return out
    objs=[]; names=list(B)
    for pr,vx,kk,tg in ((exp_(prims),vox,k,target),(exp_(extra),vox*.5,.006,int(target*.35))):
        if not pr: continue
        pts=V([q[1] for q in pr]+[q[3] for q in pr],float); R=max(max(q[2],q[4]) for q in pr)+.05
        lo,hi=pts.min(0)-R,pts.max(0)+R; ax=[np.arange(lo[i],hi[i],vx) for i in range(3)]
        G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3).astype('f4'); D=np.empty(len(G),'f4')
        for s in range(0,len(G),400000):
            P=G[s:s+400000]; acc=np.zeros(len(P))
            for q in pr: acc+=np.exp(-np.clip(cone(P,*q[1:])/kk,-40,40))
            D[s:s+400000]=-kk*np.log(acc+1e-30)
        v,f,_,_=marching_cubes(D.reshape([len(a) for a in ax]),0,spacing=(vx,)*3); v=v+lo
        o=obj('b',v,f,SH); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,tg/len(f)); apply(o)
        n=len(o.data.vertices); co=np.empty(n*3); o.data.vertices.foreach_get('co',co); co=co.reshape(-1,3); g=np.stack([co[:,0],co[:,2],-co[:,1]],-1)
        W=np.zeros((n,len(names)))
        for q in pr: i=names.index(q[0]); W[:,i]=np.maximum(W[:,i],np.exp(-np.maximum(cone(g,*q[1:]),-.0)/(.022 if kk>.01 else .004)))
        W/=W.sum(1,keepdims=True)+1e-12; top=np.argsort(-W,1)[:,:4]
        for i,nm in enumerate(names):
            vg=o.vertex_groups.new(name=nm)
            idx=np.where((top==i).any(1)&(W[:,i]>.02))[0]
            for j in idx: vg.add([int(j)],float(W[j,i]),'REPLACE')
        objs.append(o)
        if kk>.01 and fur:
            rg=np.random.default_rng(3); no=np.empty(n*3); o.data.vertices.foreach_get('normal',no); no=no.reshape(-1,3); no=np.stack([no[:,0],no[:,2],-no[:,1]],-1)
            ln=V([fur.get(names[i],(0,))[0] for i in top[:,0]]); pr_=ln*(1+.8*np.clip(no[:,1],0,1)); pick=rg.choice(n,N,replace=False,p=pr_/pr_.sum()); vs=[];fs=[];wt=[]
            for j in pick:
                L,fl=fur[names[top[j,0]]]; L=L*rg.uniform(.6,1.25); fl=V(fl,float); nn=no[j]; d=fl-nn*nn.dot(fl)*.9+nn*.42+rg.normal(0,.12,3); d/=np.linalg.norm(d); sd=np.cross(d,nn); sd/=np.linalg.norm(sd)+1e-6
                p=g[j]-nn*.012; w=L*.17; q=[p-sd*w,p+sd*w,p+nn*w*.9,p+d*L*.55-sd*w*.75-nn*.006,p+d*L*.55+sd*w*.75-nn*.006,p+d*L*.55+nn*w*.5,p+d*L-nn*L*.12]
                b0=len(vs); vs+=q; fs+=[tuple(b0+i for i in t) for t in((0,3,5,2),(2,5,4,1),(3,6,5),(5,6,4),(0,1,4,3),(3,4,6))]; wt+=[j]*7
            h=obj('fur',V(vs),fs,SH)
            for i,nm in enumerate(names):
                vg=h.vertex_groups.new(name=nm)
                for a,j in enumerate(wt):
                    if i in top[j] and W[j,i]>.02: vg.add([a],float(W[j,i]),'REPLACE')
            objs.append(h)
    for s in(1,-1):
        o=ellipsoid('eye',(s*eyes[0][0],eyes[0][1],eyes[0][2]),(eyes[1],)*3,EYE,8); vg=o.vertex_groups.new(name='head'); vg.add(list(range(len(o.data.vertices))),1,'REPLACE'); objs.append(o)
    o=join(objs,name)
    ar=bpy.data.armatures.new(name+'_rig'); ao=bpy.data.objects.new(name+'_rig',ar); bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
    for n,(p,pa) in B.items():
        e=ar.edit_bones.new(n); e.head=tuple(g2b(V(p,float))); e.tail=e.head+Vector((0,0,.08)); e.roll=0
        if pa: e.parent=ar.edit_bones[pa]
    bpy.ops.object.mode_set(mode='OBJECT'); o.parent=ao; m=o.modifiers.new('a','ARMATURE'); m.object=ao
    print(name,sum(len(p.vertices)-2 for p in o.data.polygons),'tris'); return ao
z0=(0,0,0)
def tufts(*a): return []
def _old(bone,pts,L,r,n,seed,dirv):
    rg=np.random.default_rng(seed); out=[]
    for i in range(n):
        t=rg.uniform(0,len(pts)-1); a=int(min(t,len(pts)-2)); p=V(pts[a],float)*(1-t+a)+V(pts[a+1],float)*(t-a); ang=rg.uniform(-1.1,1.1); w=rg.uniform(.6,1)
        s=p+V([math.sin(ang)*r*.8,math.cos(ang)*r*.85,0]); d=V(dirv,float)+V([math.sin(ang)*.5,math.cos(ang)*.35,0]); d/=np.linalg.norm(d); e=s+d*L*w
        out.append((bone,tuple(s),.022,tuple(e),.003))
    return out
# ============ WOLF  (a big one: .92 m at the shoulder)
wolf=dict(root=((0,.80,-.38),''),spine=((0,.82,-.08),'root'),chest=((0,.82,.22),'spine'),neck=((0,.88,.42),'chest'),head=((0,1.02,.66),'neck'),jaw=((0,.965,.71),'head'),
 tail1=((0,.80,-.56),'root'),tail2=((0,.66,-.72),'tail1'),tail3=((0,.50,-.82),'tail2'),
 fuL=((.11,.72,.30),'chest'),flL=((.115,.47,.22),'fuL'),ffL=((.115,.13,.25),'flL'),huL=((.10,.76,-.42),'root'),hlL=((.12,.48,-.34),'huL'),hfL=((.115,.27,-.58),'hlL'))
wp=[('root',(0,.79,-.50),.115,(0,.80,-.30),.135,.8),('spine',(0,.77,-.28),.135,(0,.75,-.02),.155,.8),('chest',(0,.74,.02),.175,(0,.74,.26),.185,.76),('chest',(0,.86,.10),.10,(0,.89,.34),.10,.7),
 ('neck',(0,.82,.32),.155,(0,.98,.56),.115,.82),('neck',(0,.74,.36),.12,(0,.88,.56),.09,.8),('head',(0,1.03,.62),.094,(0,1.035,.70),.082,.95),('head',(0,1.0,.74),.060,(0,.972,.90),.036,.85),('head',(0,.985,.905),.022,(0,.985,.915),.020),
 ('head',(.05,1.0,.66),.055,(.04,.98,.72),.045),('jaw',(0,.945,.70),.042,(0,.925,.86),.022,.8),('head',(.052,1.09,.60),.036,(.066,1.215,.585),.007,.8),
 ('tail1',(0,.80,-.54),.05,(0,.67,-.70),.075),('tail2',(0,.67,-.70),.078,(0,.50,-.82),.07),('tail3',(0,.50,-.82),.068,(0,.34,-.87),.010),
 ('fuL',(.10,.76,.26),.095,(.115,.49,.22),.058),('flL',(.115,.48,.22),.050,(.115,.15,.25),.030),('ffL',(.115,.13,.25),.033,(.115,.045,.275),.032),('ffL',(.115,.032,.28),.034,(.115,.026,.35),.026),
 ('huL',(.09,.76,-.42),.125,(.125,.50,-.34),.070,.8),('hlL',(.12,.49,-.35),.062,(.115,.29,-.57),.034),('hfL',(.115,.28,-.57),.033,(.115,.06,-.50),.028),('hfL',(.115,.032,-.49),.034,(.115,.026,-.42),.027)]
wp+=tufts('neck',[(0,.92,.36),(0,1.04,.56)],.13,.11,16,1,(0,.25,-1))+tufts('chest',[(0,.84,0),(0,.87,.34)],.12,.13,14,2,(0,.12,-1))+tufts('tail2',[(0,.70,-.66),(0,.5,-.82)],.10,.05,8,3,(0,-.7,-.6))+tufts('root',[(0,.82,-.5),(0,.84,-.2)],.08,.11,8,4,(0,.05,-1))
wp+=[('neck',(0,.68,.44),.05,(0,.58,.40),.006),('neck',(.05,.72,.46),.04,(.05,.60,.44),.006),('jaw',(.015,.93,.83),.0,(.02,.975,.835),.0)]
W=build('wolf',wolf,wp,.0105,.017,9000,((.050,1.045,.725),.0105),fur=dict(neck=(.13,(0,-.25,-1)),chest=(.12,(0,-.3,-1)),spine=(.07,(0,-.3,-1)),root=(.09,(0,-.4,-1)),tail1=(.12,(0,-1,-.6)),tail2=(.14,(0,-1,-.5)),tail3=(.12,(0,-1,-.3)),huL=(.06,(0,-1,-.6)),huR=(.06,(0,-1,-.6)),fuL=(.05,(0,-1,-.6)),fuR=(.05,(0,-1,-.6))),N=620)
# ============ BEAR (grizzly, 1.25 m shoulder)
bear=dict(root=((0,1.02,-.52),''),spine=((0,1.08,-.1),'root'),chest=((0,1.08,.32),'spine'),neck=((0,1.12,.62),'chest'),head=((0,1.10,.90),'neck'),jaw=((0,1.0,.98),'head'),tail1=((0,1.05,-.82),'root'),
 fuL=((.22,.98,.42),'chest'),flL=((.24,.56,.36),'fuL'),ffL=((.24,.14,.40),'flL'),huL=((.20,.95,-.56),'root'),hlL=((.24,.52,-.46),'huL'),hfL=((.235,.16,-.62),'hlL'))
bp=[('root',(0,1.0,-.62),.27,(0,1.0,-.35),.32,.88),('spine',(0,.98,-.3),.33,(0,.97,.05),.35,.88),('chest',(0,.98,.08),.34,(0,.98,.42),.31,.85),('chest',(0,1.22,.18),.18,(0,1.20,.44),.17,.8),
 ('neck',(0,1.08,.45),.26,(0,1.08,.80),.19,.9),('head',(0,1.10,.86),.165,(0,1.10,1.0),.145,1.0),('head',(0,1.06,1.05),.09,(0,1.035,1.22),.066,.9),('head',(0,1.055,1.25),.035,(0,1.055,1.262),.034),('jaw',(0,.985,1.0),.07,(0,.965,1.17),.04,.85),
 ('head',(.115,1.225,.88),.050,(.13,1.262,.875),.044),('tail1',(0,1.04,-.84),.06,(0,.98,-.91),.03),
 ('fuL',(.18,1.0,.38),.20,(.24,.60,.36),.135),('flL',(.24,.58,.36),.130,(.24,.18,.39),.092),('ffL',(.24,.08,.40),.088,(.24,.062,.52),.072),
 ('huL',(.16,.95,-.55),.25,(.23,.56,-.45),.155,.85),('hlL',(.235,.54,-.46),.145,(.235,.20,-.60),.095),('hfL',(.235,.08,-.60),.085,(.235,.062,-.42),.074)]
for i in range(4):
    bp+=[('ffL',(.195+.03*i,.05,.575),.016,(.195+.03*i,.018,.65),.003),('hfL',(.19+.03*i,.05,-.36),.014,(.19+.03*i,.018,-.30),.003)]
bp+=tufts('chest',[(0,1.12,.05),(0,1.16,.45)],.13,.24,26,5,(0,.15,-1))+tufts('neck',[(0,1.1,.5),(0,1.12,.78)],.11,.20,14,6,(0,.0,-1))+tufts('root',[(0,1.02,-.7),(0,1.02,-.3)],.11,.28,16,7,(0,-.2,-1))+tufts('spine',[(0,1.02,-.3),(0,1.02,.05)],.12,.30,14,8,(0,0,-1))
bp+=[('spine',(.1,.70,-.2+.09*i),.05,(.11,.58,-.24+.09*i),.006) for i in range(5)]
build('bear',bear,bp,.017,.030,10000,((.072,1.128,1.115),.0135),fur=dict(neck=(.13,(0,-.5,-1)),chest=(.15,(0,-.6,-1)),spine=(.14,(0,-.7,-1)),root=(.14,(0,-.8,-1)),huL=(.12,(0,-1,-.3)),huR=(.12,(0,-1,-.3)),fuL=(.12,(0,-1,-.3)),fuR=(.12,(0,-1,-.3)),flL=(.07,(0,-1,-.3)),flR=(.07,(0,-1,-.3))),N=760)
# ============ STAG (red deer, 1.3 m shoulder)
stag=dict(root=((0,1.18,-.50),''),spine=((0,1.20,-.12),'root'),chest=((0,1.18,.28),'spine'),neck=((0,1.28,.46),'chest'),head=((0,1.72,.72),'neck'),jaw=((0,1.66,.76),'head'),tail1=((0,1.22,-.70),'root'),
 fuL=((.12,1.02,.36),'chest'),flL=((.12,.70,.33),'fuL'),ffL=((.12,.22,.34),'flL'),huL=((.11,1.12,-.54),'root'),hlL=((.13,.78,-.44),'huL'),hfL=((.125,.52,-.70),'hlL'))
sp=[('root',(0,1.14,-.60),.155,(0,1.15,-.38),.18,.8),('spine',(0,1.10,-.35),.185,(0,1.08,.0),.195,.8),('chest',(0,1.08,.04),.205,(0,1.10,.32),.185,.74),('chest',(0,1.26,.10),.07,(0,1.27,.32),.08,.7),
 ('neck',(0,1.18,.36),.165,(0,1.42,.56),.115,.76),('neck',(0,1.42,.56),.115,(0,1.68,.68),.078,.8),('neck',(0,1.12,.42),.11,(0,1.42,.62),.08,.7),
 ('head',(0,1.735,.71),.078,(0,1.72,.80),.066,.85),('head',(0,1.70,.83),.052,(0,1.635,1.0),.034,.82),('head',(0,1.635,1.005),.024,(0,1.63,1.012),.022),('jaw',(0,1.655,.80),.035,(0,1.60,.96),.020,.8),
 ('head',(.055,1.775,.665),.022,(.11,1.80,.64),.032),('head',(.11,1.80,.64),.032,(.185,1.825,.61),.006),('tail1',(0,1.22,-.71),.035,(0,1.08,-.78),.02),
 ('fuL',(.10,1.06,.32),.11,(.12,.73,.33),.058),('flL',(.12,.70,.33),.048,(.12,.40,.335),.028),('flL',(.12,.40,.335),.027,(.12,.24,.34),.031),('ffL',(.12,.22,.34),.029,(.12,.08,.365),.024),('ffL',(.12,.06,.37),.030,(.12,.022,.40),.032,.8),
 ('huL',(.09,1.10,-.52),.165,(.13,.80,-.45),.082,.78),('hlL',(.13,.78,-.46),.068,(.125,.54,-.69),.036),('hfL',(.125,.52,-.69),.034,(.125,.24,-.62),.025),('hfL',(.125,.24,-.62),.026,(.125,.08,-.59),.024),('hfL',(.125,.06,-.585),.030,(.125,.022,-.555),.032,.8)]
sp+=tufts('neck',[(0,1.12,.40),(0,1.36,.60)],.13,.10,18,9,(0,-1,-.1))+[('neck',(.03,1.12+.07*i,.50+.035*i),.04,(.03,1.0+.07*i,.50+.035*i),.006) for i in range(5)]
ant=[]; m=[(.035,1.80,.70),(.085,1.90,.66),(.19,2.02,.57),(.27,2.16,.53),(.29,2.32,.55),(.26,2.46,.61)]; rr=[.021,.019,.017,.0155,.013,.007]
ant+=[('head',m[i],rr[i],m[i+1],rr[i+1]) for i in range(5)]
def tine(a,b,c,r=.013): ant.extend([('head',a,r,b,r*.8),('head',b,r*.8,c,.003)])
tine((.05,1.83,.69),(.075,1.86,.80),(.085,1.95,.89)); tine((.10,1.92,.65),(.15,1.96,.74),(.17,2.06,.81)); tine((.235,2.09,.55),(.30,2.12,.63),(.335,2.22,.69)); tine((.29,2.30,.55),(.36,2.37,.54),(.40,2.48,.56)); tine((.285,2.36,.565),(.30,2.46,.50),(.32,2.56,.47))
build('stag',stag,sp,.0125,.019,9000,((.056,1.742,.795),.0115),ant,fur=dict(neck=(.13,(0,-1,-.15)),chest=(.05,(0,-.6,-1)),root=(.05,(0,-.8,-1))),N=300)
# ============ BOAR (.95 m shoulder)
boar=dict(root=((0,.68,-.38),''),spine=((0,.72,-.08),'root'),chest=((0,.72,.20),'spine'),neck=((0,.72,.40),'chest'),head=((0,.68,.56),'neck'),jaw=((0,.58,.60),'head'),tail1=((0,.74,-.60),'root'),
 fuL=((.13,.58,.24),'chest'),flL=((.135,.36,.20),'fuL'),ffL=((.135,.12,.22),'flL'),huL=((.12,.60,-.40),'root'),hlL=((.135,.38,-.34),'huL'),hfL=((.13,.20,-.48),'hlL'))
op=[('root',(0,.63,-.46),.175,(0,.65,-.26),.215,.80),('spine',(0,.64,-.24),.225,(0,.66,.0),.245,.78),('chest',(0,.67,.02),.25,(0,.68,.26),.235,.76),('chest',(0,.84,.02),.10,(0,.85,.24),.10,.6),
 ('neck',(0,.68,.28),.225,(0,.67,.50),.165,.78),('head',(0,.67,.54),.145,(0,.62,.70),.095,.78),('head',(0,.61,.70),.088,(0,.55,.88),.056,.82),('head',(0,.545,.895),.060,(0,.545,.902),.059,.9),('jaw',(0,.55,.64),.070,(0,.495,.82),.036,.75),
 ('head',(.075,.78,.52),.032,(.115,.90,.49),.008,.8),('tail1',(0,.72,-.62),.018,(0,.50,-.68),.010),('tail1',(0,.50,-.68),.018,(0,.42,-.68),.004),
 ('fuL',(.115,.60,.22),.115,(.135,.38,.20),.064),('flL',(.135,.36,.20),.054,(.135,.14,.22),.032),('ffL',(.135,.12,.22),.034,(.135,.03,.255),.034),('huL',(.10,.60,-.40),.15,(.135,.40,-.34),.078,.8),('hlL',(.135,.38,-.35),.062,(.13,.21,-.47),.036),('hfL',(.13,.20,-.47),.034,(.13,.03,-.42),.034)]
op+=tufts('chest',[(0,.80,-.02),(0,.86,.28)],.14,.10,26,11,(0,.75,-.8))+tufts('spine',[(0,.74,-.3),(0,.80,.0)],.11,.12,14,12,(0,.6,-1))+tufts('neck',[(0,.78,.28),(0,.74,.48)],.12,.11,14,13,(0,.8,-.7))
tk=[('head',(.050,.545,.86),.015,(.082,.575,.885),.014),('head',(.082,.575,.885),.014,(.088,.65,.87),.003),('head',(.045,.56,.80),.012,(.075,.60,.81),.008),('head',(.075,.60,.81),.008,(.078,.635,.80),.002)]
build('boar',boar,op,.012,.019,8500,((.070,.70,.655),.0095),tk,fur=dict(neck=(.12,(0,.1,-1)),chest=(.13,(0,.0,-1)),spine=(.10,(0,-.1,-1)),root=(.08,(0,-.4,-1)),fuL=(.05,(0,-1,-.6)),fuR=(.05,(0,-1,-.6)),huL=(.05,(0,-1,-.6)),huR=(.05,(0,-1,-.6))),N=620)
bpy.ops.wm.save_as_mainfile(filepath='build/shadow_animals.blend')
for n in('wolf','bear','stag','boar'):
    bpy.ops.object.select_all(action='DESELECT'); a=bpy.data.objects[n+'_rig']; a.select_set(True)
    for c in a.children: c.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'assets/{n}.glb',export_format='GLB',use_selection=True,export_animations=False,export_texcoords=False)
