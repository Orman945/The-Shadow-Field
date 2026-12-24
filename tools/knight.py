import sys; sys.path.insert(0,'tools')
from kit import *
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=np.random.default_rng(7); PI=math.pi
STEEL=mat('steel',(.09,.09,.1),1,.42); TRIM=mat('trim',(.33,.25,.14),1,.4); MAIL=mat('mail',(.1,.1,.11),1,.55)
LEATHER=mat('leather',(.07,.045,.03),0,.7); HAIR=mat('hair',(.5,.49,.47),0,.6); VOID=mat('void',(.004,.004,.005),0,1); SKIN=mat('skin',(.35,.22,.17),0,.6)
J=dict(hips=(0,.98,0),spine=(0,1.10,0),chest=(0,1.26,0),neck=(0,1.53,-.01),head=(0,1.62,0))
P=dict(hips=None,spine='hips',chest='spine',neck='chest',head='neck')
for s,k in((1,'L'),(-1,'R')):
    J.update({'pauld'+k:(s*.195,1.46,-.01),'arm'+k:(s*.195,1.46,-.01),'fore'+k:(s*.205,1.17,-.015),'hand'+k:(s*.205,.90,0),'thigh'+k:(s*.105,.95,0),'shin'+k:(s*.11,.52,.01),'foot'+k:(s*.115,.09,-.01)})
    P.update({'pauld'+k:'chest','arm'+k:'chest','fore'+k:'arm'+k,'hand'+k:'fore'+k,'thigh'+k:'hips','shin'+k:'thigh'+k,'foot'+k:'shin'+k})
parts={b:[] for b in J}
def add(b,o): parts[b].append(o); return o
def plate(b,rings,a0=-180,a1=180,m=STEEL,seg=28,thick=.0045,rim=.0048,rims=(1,1,1),axis='y',subs=1,flute=0):
    """rings: (center,rx,rz,{opts})"""
    full=a1-a0>=359.9; th=np.radians(np.linspace(a0,a1,seg,endpoint=not full))
    R=np.stack([ring(r[0],r[1],r[2],th,axis=axis,**(r[3] if len(r)>3 else {})) for r in rings])
    if flute:
        n=len(rings); w=np.sin(np.linspace(0,PI,n))[:,None,None]; c=R.mean(1,keepdims=True); d=R-c; R=c+d*(1+flute*w*np.abs(np.cos(th*4))[None,:,None])
    n,mm=R.shape[:2]; o=obj('p',R.reshape(-1,3),grid_faces(n,mm,full),m)
    x=o.modifiers.new('s','SUBSURF'); x.levels=subs; x.render_levels=subs; x.boundary_smooth='PRESERVE_CORNERS'
    x=o.modifiers.new('t','SOLIDIFY'); x.thickness=thick; x.offset=0
    add(b,apply(o))
    if rim:
        def rb(L): add(b,tube('rim',L,rim,TRIM if m is STEEL and rim>.0055 else m,6))
        clos=lambda q: np.concatenate([q,q[:2]]) if full else q
        if rims[0]: rb(clos(R[0]))
        if rims[1]: rb(clos(R[-1]))
        if rims[2] and not full: rb(R[:,0]); rb(R[:,-1])
def rivets(b,pts,r=.006,m=TRIM):
    for p in pts: add(b,ellipsoid('rv',p,(r,r,r),m,8))
r=lambda y,rx,rz,z=0,x=0,**k:((x,y,z),rx,rz,k)
# ---- torso
plate('chest',[r(1.17,.150,.112,.0,ex=.85),r(1.24,.168,.135,.008,ex=.85,ridge=.012),r(1.33,.186,.150,.008,ex=.85,ridge=.018),r(1.42,.178,.138,.0,ex=.88,ridge=.014),r(1.485,.140,.105,-.008),r(1.525,.098,.085,-.01)],seg=40,rim=.0058,flute=.018)
for i,a in enumerate((-1,1)): plate('chest',[((a*.135,1.50,.03),.03,.035),((a*.135,1.515,0),.032,.04),((a*.135,1.50,-.04),.03,.035)],-90,90,LEATHER,8,axis='z',rim=0)
plate('spine',[r(1.02,.152,.112,ex=.88),r(1.10,.147,.108,ex=.88),r(1.19,.150,.112,ex=.88)],m=MAIL,rim=0)
for i in range(3):
    y=1.13-i*.05; k=.158+i*.012
    plate('spine' if i<1 else 'hips',[r(y+.03,k-.008,k-.045,ex=.9),r(y-.002,k,k-.036,ex=.9),r(y-.032,k+.006,k-.03,ex=.9)],seg=32)
plate('hips',[r(1.055,.172,.138,ex=.9),r(1.018,.176,.142,ex=.9)],m=LEATHER,seg=32,thick=.009,rim=.004)
add('hips',tube('bk',[(.0+.032*math.cos(a),1.037+.026*math.sin(a),.148) for a in np.linspace(0,2*PI,17)],.006,TRIM))
plate('hips',[r(1.03,.150,.115),r(.93,.165,.13),r(.80,.185,.15,wave=.01)],m=MAIL,rim=0,seg=32)
for s in(1,-1):   # tassets
    for i in range(3):
        y=.985-i*.062; q=.006*i
        plate('thigh'+('L' if s>0 else 'R'),[r(y+.035,.088+q,.112+q,x=s*.115),r(y,.094+q,.118+q,x=s*.117),r(y-.035,.097+q,.12+q,x=s*.119)],*( (-35,125) if s>0 else (-125,35)),seg=16)
rivets('chest',[(s*.15*math.sin(a)*1.12,1.20,.135*math.cos(a)+.01) for s in(1,-1) for a in(.35,.7,1.05)])
# scabbard and pouch
add('hips',tube('scab',[(.205,1.02,.09),(.235,.88,-.02),(.265,.66,-.19),(.292,.46,-.35)],[.028,.027,.022,.014],LEATHER,10,.45))
add('hips',tube('scab2',[(.292,.46,-.35),(.299,.41,-.39)],[.018,.007],TRIM,8,.6)); add('hips',tube('scab3',[(.203,1.03,.10),(.212,.985,.062)],[.034,.031],TRIM,10,.55))
add('hips',ellipsoid('pouch',(-.175,.97,.055),(.03,.05,.045),LEATHER,14))
# ---- neck & head
plate('neck',[r(1.485,.135,.115,-.01),r(1.53,.10,.09,-.01),r(1.58,.079,.082,-.004)],m=STEEL,rim=.006,seg=26)
plate('neck',[r(1.50,.085,.08,-.01),r(1.62,.075,.08,-.005)],m=MAIL,rim=0)
add('head',ellipsoid('face',(0,1.695,.008),(.095,.125,.112),VOID,20))
sk=[r(1.875,.012,.014,-.012),r(1.868,.045,.052,-.012),r(1.838,.080,.097,-.008),r(1.79,.098,.118,-.004,ridge=.004,rw=.2),r(1.745,.102,.124,-.002,ridge=.006,rw=.2)]
plate('head',sk,seg=36,rims=(0,1,0),rim=.0055)
plate('head',[r(1.75,.103,.124,-.002),r(1.68,.101,.122,-.004),r(1.60,.096,.118,-.012),r(1.555,.112,.140,-.022)],70,290,seg=26,rim=.0055)
plate('head',[r(1.722,.108,.130,.0,ex=.95,ridge=.012,rw=.35),r(1.68,.108,.135,.004,ex=.95,ridge=.034,rw=.42),r(1.635,.102,.126,.006,ex=.95,ridge=.028,rw=.42),r(1.598,.092,.110,.004,ex=.95,ridge=.014,rw=.4)],-88,88,seg=30,rim=.0055)
plate('head',[r(1.772,.108,.131,.0,ridge=.012,rw=.3),r(1.742,.110,.134,.0,ridge=.016,rw=.3)],-84,84,seg=26,rim=.004)
rivets('head',[(s*.111,1.735,.012) for s in(1,-1)],.014)
for s in(1,-1):
    for i in range(3):
        for j in range(3): add('head',ellipsoid('h',(s*(.030+.019*i),1.662-.016*j,.158-.0135*i-.004*j-.004*i*i),(.0034,.0034,.006),VOID,6))
# crest comb
add('head',tube('comb',[(0,1.79+.0,.118),(0,1.845,.082),(0,1.884,.02),(0,1.886,-.04),(0,1.85,-.095),(0,1.77,-.128)],[.004,.009,.012,.012,.010,.005],TRIM,8))
# hair falling from the back, long grey beard in front
def lock(p,d,L,r0,curl=.02,droop=1.0):
    p=V(p,float); d=V(d,float); pts=[p.copy()]; n=8; ph=rng.uniform(0,6.28)
    for i in range(n):
        d=d*(1-.25*droop)+V([0,-1,0])*.25*droop; d/=np.linalg.norm(d); p=p+d*L/n; pts.append(p+curl*(i/n)*V([math.sin(ph+i*.9),0,math.cos(ph+i*.8)]))
    return tube('lk',pts,r0*np.linspace(1,.0,n+1)**.6*np.r_[.6,np.ones(n)]+.0007,HAIR,5,.45)
for i in range(54):
    a=rng.uniform(-1.15,1.15); y=rng.uniform(1.55,1.60)
    add('head',lock((math.sin(a)*.095,y,-.02-.115*math.cos(a)),(math.sin(a)*.35,-.8,-.55),rng.uniform(.20,.36),rng.uniform(.007,.012)))
for i in range(60):
    a=rng.uniform(-.95,.95); q=1-abs(a)*.55
    add('head',lock((math.sin(a)*.074,rng.uniform(1.585,1.615),.02+.098*math.cos(a)),(math.sin(a)*.25,-.75,.6),rng.uniform(.17,.30)*q,rng.uniform(.006,.011),.014))
# ---- arms
def curved(c0,R,a0,a1,z,n=9,sx=1): return [(c0[0]+sx*R*math.cos(a),c0[1]+R*math.sin(a),z) for a in np.linspace(a0,a1,n)]
for s,k in((1,'L'),(-1,'R')):
    x=s*.195; side=(-20,200) if s>0 else (-200,20)
    b='pauld'+k; q=lambda y,rx,rz,dx=0,**o:((x+s*dx,y,-.008),rx,rz,o)
    plate(b,[q(1.578,.012,.014,-.03),q(1.572,.055,.066,-.022,tx=-s*.012),q(1.545,.092,.106,-.008,tx=-s*.02),q(1.505,.108,.122,.004,tx=-s*.025),q(1.462,.110,.126,.012,tx=-s*.03)],seg=30,rims=(0,1,0),rim=.0065,flute=.02)
    for i in range(3):
        y=1.452-i*.040; d=.010*i
        plate(b,[q(y+.028,.102-d,.114-d,.012,tx=-s*.02),q(y-.004,.106-d,.118-d,.014,tx=-s*.02),q(y-.030,.104-d,.115-d,.013,tx=-s*.02)],*side,seg=20,rim=.0045)
    rivets(b,[(x+s*.108*math.cos(a),1.468+.022*0,-.008+.118*math.sin(a)) for a in(-.9,0,.9)],.008)
    if 1:  # haute-piece guarding the neck
        plate(b,[q(1.535,.075,.10,-.028,tx=-s*.01),q(1.585,.082,.106,-.040,tx=-s*.012),q(1.605,.088,.112,-.05,tx=-s*.015)],*((-150,-50) if s>0 else (50,150)),seg=18,rim=.006)
    A=lambda y,rx,rz,z=0,**o:((x+s*.005,y,-.012+z),rx,rz,o)
    plate('arm'+k,[A(1.46,.055,.058),A(1.33,.052,.056),A(1.17,.046,.048)],m=MAIL,rim=0,seg=18)
    plate('arm'+k,[A(1.355,.060,.064),A(1.28,.060,.064),A(1.225,.055,.058)],seg=22)
    F=lambda y,rx,rz,z=0,**o:((s*.205,y,-.012+z*1.),rx,rz,o)
    add('fore'+k,ellipsoid('el',(s*.205,1.17,-.015),(.049,.052,.052),MAIL,16))
    plate('fore'+k,[F(1.215,.045,.050,-.006),F(1.19,.060,.066,-.012),F(1.165,.063,.072,-.014),F(1.135,.056,.062,-.008),F(1.115,.050,.055)],*((40,320)),seg=22,rim=.005)
    # couter wing
    wc=V([s*.268,1.167,-.02]); w=[wc]+[wc+V([s*.004*(1-abs(math.cos(a*2.5))),.050*math.sin(a),.060*math.cos(a)*(1+.18*math.cos(2*a+.9))]) for a in np.linspace(0,2*PI,30,endpoint=False)]
    o=obj('wing',w,[(0,1+i,1+(i+1)%30) for i in range(30)],STEEL); m_=o.modifiers.new('t','SOLIDIFY'); m_.thickness=.006; add('fore'+k,apply(o)); add('fore'+k,tube('wr',w[1:]+w[1:3],.0042,TRIM,6)); rivets('fore'+k,[tuple(wc+V([s*.005,0,0]))],.012)
    plate('fore'+k,[F(1.125,.052,.056),F(1.07,.055,.058),F(1.0,.047,.050),F(.945,.040,.043,.004)],seg=22)
    # gauntlet : hand grips a rod running along +z at y=.812
    H=lambda y,rx,rz,z=0,dx=0,**o:((s*(.205+dx),y,z),rx,rz,o)
    plate('hand'+k,[H(.985,.066,.068,-.004),H(.945,.054,.057,-.002),H(.905,.042,.046),H(.882,.040,.046)],seg=22,rim=.0055)
    c=V([s*.205,.812,0]); 
    add('hand'+k,ellipsoid('palm',(s*.216,.852,0),(.026,.040,.046),LEATHER,14))
    for i in range(3): # back of hand lames
        y=.888-.024*i; plate('hand'+k,[H(y+.016,.034,.050,dx=.010+.004*i),H(y-.014,.036,.052,dx=.013+.004*i)],*((5,175) if s>0 else (-175,-5)),seg=14,rim=.003)
    for i in range(4):
        z=-.036+.0235*i; R=.0315
        pts=[c+V([s*R*math.cos(a),R*math.sin(a),z]) for a in np.linspace(.75,-3.3,15)]
        add('hand'+k,tube('fg',pts,.0112,LEATHER,8))
        for a0 in(.45,-.45,-1.35,-2.2):
            pp=[c+V([s*(R+.0035)*math.cos(a),(R+.0035)*math.sin(a),z]) for a in np.linspace(a0+.38,a0-.38,5)]
            add('hand'+k,tube('fl',pp,[.0095,.0118,.0122,.0118,.0095],STEEL,8))
    add('hand'+k,tube('th',[(s*.205-s*.012,.868,.030),(s*.205-s*.034,.842,.044),(s*.205-s*.026,.806,.052),(s*.205+s*.002,.786,.052)],[.014,.0135,.0125,.009],STEEL,8))
# ---- legs
for s,k in((1,'L'),(-1,'R')):
    x=s*.107; T=lambda y,rx,rz,z=0,**o:((x+s*.003,y,.0+z),rx,rz,o)
    plate('thigh'+k,[T(.97,.078,.088),T(.80,.077,.086),T(.62,.060,.066,.004),T(.52,.054,.058,.008)],m=MAIL,rim=0,seg=20)
    plate('thigh'+k,[T(.84,.086,.097,.002,ridge=.004),T(.74,.082,.092,.004,ridge=.006),T(.63,.070,.077,.008,ridge=.005),T(.585,.066,.072,.010)],-115,115,seg=26,rim=.0052)
    add('shin'+k,ellipsoid('kn',(s*.11,.52,.01),(.054,.056,.058),MAIL,16))
    plate('shin'+k,[T(.592,.058,.064,.014),T(.56,.066,.078,.016,ridge=.006),T(.525,.068,.084,.018,ridge=.010),T(.49,.064,.076,.016,ridge=.006),T(.455,.058,.066,.012)],-110,110,seg=24,rim=.005)
    wc=V([s*.178,.525,.005]); w=[wc]+[wc+V([0,.050*math.sin(a),.060*math.cos(a)*(1+.18*math.cos(2*a+.9))]) for a in np.linspace(0,2*PI,30,endpoint=False)]
    o=obj('wing',w,[(0,1+i,1+(i+1)%30) for i in range(30)],STEEL); m_=o.modifiers.new('t','SOLIDIFY'); m_.thickness=.006; add('shin'+k,apply(o)); add('shin'+k,tube('wr',w[1:]+w[1:3],.0042,TRIM,6)); rivets('shin'+k,[tuple(wc+V([s*.004,0,0]))],.012)
    plate('shin'+k,[T(.475,.058,.064,.010,ridge=.006,rw=.2),T(.39,.061,.070,-.004,ridge=.010,rw=.2),T(.28,.054,.060,-.006,ridge=.010,rw=.2),T(.17,.044,.047,-.006,ridge=.007,rw=.2),T(.115,.047,.052,-.006)],seg=28,rim=.0055)
    f='foot'+k; fx=s*.117
    plate(f,[T(.135,.043,.047,-.008),T(.06,.044,.052,-.012)],m=MAIL,rim=0,seg=18)
    Z=lambda z,rx,ry,y=0,**o:((fx+s*.10*max(z,0)*.35,y,z),rx,ry,o)
    zs=[(-.075,.034,.055),(-.045,.044,.088),(.0,.047,.108),(.045,.048,.092),(.09,.050,.072),(.135,.048,.055),(.18,.036,.040),(.215,.014,.024)]
    plate(f,[Z(*zs[i]) for i in(0,1,2)],-95,95,axis='z',seg=16,rim=.004)
    for i in range(2,7):
        a,b2=zs[i],zs[i+1]; plate(f,[Z(a[0]-.008,a[1]+.002,a[2]+.003),Z((a[0]+b2[0])/2,(a[1]+b2[1])/2+.002,(a[2]+b2[2])/2+.004),Z(b2[0]+.002,b2[1]+.001,b2[2]+.002)],-95,95,axis='z',seg=16,rim=.0032)
    sole=[(fx+s*.035*max(z,0)+sx*rx,0.006,z) for sx in(1,-1) for z,rx,_ in(zs if sx>0 else zs[::-1])]; n=len(sole)
    o=obj('sole',sole+[(p[0],-.004,p[2]) for p in sole],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],LEATHER,False); add(f,o)
# ---- vertex colour: R edge wear, G occlusion ; then parent to nodes
from scipy.spatial import cKDTree
allv=[]; empt={}
for b in J:
    e=bpy.data.objects.new(b,None); bpy.context.scene.collection.objects.link(e); e.empty_display_size=.05; empt[b]=e
    p=V(J[b]); 
    if P[b]: e.parent=empt[P[b]]; p=p-V(J[P[b]])
    e.location=tuple(g2b(p))
tri=0
for b,os in parts.items():
    if not os: continue
    o=join(os,'m_'+b); me=o.data; n=len(me.vertices); co=np.empty(n*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    no=np.empty(n*3); me.vertices.foreach_get('normal',no); no=no.reshape(-1,3)
    ed=np.empty(len(me.edges)*2,int); me.edges.foreach_get('vertices',ed); ed=ed.reshape(-1,2)
    acc=np.zeros((n,3)); cnt=np.zeros(n)
    for a,c in((0,1),(1,0)): np.add.at(acc,ed[:,a],co[ed[:,c]]); np.add.at(cnt,ed[:,a],1)
    d=(co-acc/np.maximum(cnt,1)[:,None]); L=np.linalg.norm(co[ed[:,0]]-co[ed[:,1]],axis=1); ml=np.zeros(n); np.add.at(ml,ed[:,0],L); np.add.at(ml,ed[:,1],L); ml/=np.maximum(cnt,1)
    curv=np.clip((d*no).sum(1)/(ml+1e-6)*1.6,0,1)
    t=cKDTree(co); q=t.query_ball_point(co+no*.016,.012,return_length=True); q2=t.query_ball_point(co,.012,return_length=True); occ=np.clip(1-q/(q2+4)*.7,.25,1)
    ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.stack([curv,occ,np.ones(n),np.ones(n)],1).ravel().astype('f'))
    co-=g2b(V(J[b])); me.vertices.foreach_set('co',co.ravel()); me.update(); o.parent=empt[b]; tri+=sum(len(p.vertices)-2 for p in me.polygons)
print('tris',tri)
bpy.ops.wm.save_as_mainfile(filepath='build/knight.blend')
bpy.ops.export_scene.gltf(filepath='assets/knight.glb',export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_animations=False,export_texcoords=False)
