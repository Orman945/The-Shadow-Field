"""Dragon, stage 3: skeleton, horns, teeth, claws, spines, eyes, wing skin, saddle, materials -> build/dragon/dragon.blend"""
import sys,pickle,math; sys.path.insert(0,'tools')
from kit import *
import dragon_shape as ds
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw
sys.setrecursionlimit(9999); LITE=len(sys.argv)>2; OUT='build/dragon_lite/' if LITE else 'build/dragon/'; rg=np.random.default_rng(5); d=pickle.load(open(OUT+'skin.pkl','rb')); K=pickle.load(open(OUT+'shape.pkl','rb')); NAMES=K['NAMES']; B=K['B']; PK=ds.pack(K['PR']); H,Jw,HS=ds.H,ds.Jw,ds.HS
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; nrm=lambda a:a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12); lerp=lambda a,b,t:a+(b-a)*t
def nodes(m): return m.node_tree.nodes,m.node_tree.links,next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
def tex(m,f,data=False,**k):
    N,L,p=nodes(m); t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(OUT+f,check_existing=True)
    if data: t.image.colorspace_settings.name='Non-Color'
    return t
def textured(name,c,n,orm):
    m=mat(name); N,L,p=nodes(m); L.new(tex(m,c).outputs[0],p.inputs['Base Color']); nm=N.new('ShaderNodeNormalMap'); L.new(tex(m,n,1).outputs[0],nm.inputs['Color']); L.new(nm.outputs[0],p.inputs['Normal'])
    if orm: sp=N.new('ShaderNodeSeparateColor'); L.new(tex(m,orm,1).outputs[0],sp.inputs[0]); L.new(sp.outputs[1],p.inputs['Roughness'])
    return m
def colmat(name,r,m_=0,**k):
    m=mat(name,(.5,.5,.5),m_,r); N,L,p=nodes(m); a=N.new('ShaderNodeVertexColor'); a.layer_name='Col'; L.new(a.outputs[0],p.inputs['Base Color']); return m
SKIN=textured('dragon_skin','skin_col.png','skin_nrm.png','skin_orm.png'); HORN=colmat('dragon_horn',.52); EYE=colmat('dragon_eye',.06); GUM=colmat('dragon_tongue',.25); LEA=colmat('saddle_leather',.55); MET=mat('saddle_metal',(.30,.22,.12),1,.38)
def weights(o,W):                                                       # W: n x bones or a bone name
    if isinstance(W,str): o.vertex_groups.new(name=W).add(list(range(len(o.data.vertices))),1,'REPLACE'); return
    top=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,top,1); w4[w4<.03]=0; w4/=w4.sum(1,keepdims=True)
    for i in np.unique(top[w4>0]):
        vg=o.vertex_groups.new(name=NAMES[i]); r,c=np.where((top==i)&(w4>0))
        for a,b in zip(r,c): vg.add([int(a)],float(w4[a,b]),'REPLACE')
def colour(o,C):
    a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[np.broadcast_to(C,(len(o.data.vertices),3)),np.ones(len(o.data.vertices))].ravel().astype('f'))
# ---- skin
me=bpy.data.meshes.new('dragon_body'); v,f=d['p'],d['f']; me.vertices.add(len(v)); me.vertices.foreach_set('co',g2b(v).ravel().astype('f')); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index',f.ravel().astype('i')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,len(f)*3,3)); me.update(calc_edges=True)
u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',d['uv'][f.ravel()].ravel().astype('f')); me.polygons.foreach_set('use_smooth',[True]*len(f)); me.normals_split_custom_set_from_vertices([tuple(x) for x in g2b(d['n'])]); me.materials.append(SKIN)
body=bpy.data.objects.new('dragon_body',me); S.collection.objects.link(body); weights(body,d['W'].copy()); parts=[]
tree=cKDTree(v); wt_at=lambda p:d['W'][tree.query(p)[1]]
# ---- horn material pieces
def horn(pts,r,bone,flat=1.,seg=10,c0=(.040,.031,.024),c1=(.20,.150,.105),pw=1.6,ridge=0,nr=14,name='horn',raw=0):
    if LITE and not raw: nr=nr if ridge else max(5,int(nr*.62)); seg=max(5,int(seg*.7))
    pts=ds.crv(pts,np.linspace(0,1,nr)); t=np.linspace(0,1,nr); r=np.interp(t,np.linspace(0,1,len(r)),r); 
    if ridge: r=r*(1+ridge*(np.arange(nr)%2)*(1-t))
    o=tube(name,pts,r,HORN,seg,flat,base=not raw); n=len(o.data.vertices); tt=np.repeat(t,seg)[:n]**pw; g=1-.35*ridge*8*(np.repeat(np.arange(nr)%2,seg)[:n]==0)*(ridge>0); colour(o,(V(c0)+(V(c1)-V(c0))*tt[:,None])*np.clip(g,.3,1)[:,None]*rg.uniform(.85,1.15,(n,1)))
    if isinstance(bone,str): weights(o,bone)
    else: weights(o,np.repeat(bone[None],n,0))
    parts.append(o); return o
def both(fn,pts,r,bone,**k):
    for s in(1,-1): fn([(p[0]*s,p[1],p[2]) for p in pts],r,bone[:-1]+('L' if s>0 else 'R') if bone[-1]=='L' else bone,**k)
hh=lambda P:[H(p) for p in P]; sc=lambda R:[x*HS for x in R]
both(horn,hh([(.066,.085,-.03),(.100,.140,-.105),(.138,.200,-.195),(.158,.275,-.260),(.152,.355,-.285),(.128,.425,-.265)]),sc([.050,.046,.037,.027,.015,.002]),'head',ridge=.16,nr=34,seg=14,pw=2.2)
for i,(z,y,x,l) in enumerate(((.00,.130,.090,.088),(.055,.130,.098,.080),(.108,.126,.100,.066),(.158,.112,.092,.050),(.205,.092,.080,.036))): both(horn,hh([(x,y-.012,z),(x+.012,y+l*.45,z-l*.35),(x+.014,y+l*.75,z-l*1.0)]),sc([.018,.012,.0015]),'head',nr=7,seg=8)   # brow
for z,x,l in((.16,.045,.040),(.22,.040,.036),(.28,.036,.030),(.34,.032,.026)): both(horn,hh([(x,.088-.10*(z-.10),z),(x+.008,.088-.10*(z-.10)+l*.7,z-l*.5),(x+.010,.088-.10*(z-.10)+l,z-l*1.2)]),sc([.012,.008,.0015]),'head',nr=6,seg=7)
for z,l in((.06,.062),(.11,.056),(.17,.048),(.24,.042),(.31,.036),(.38,.036)): horn(hh([(0,.075-.09*(z-.10),z),(0,.075-.09*(z-.10)+l*.8,z-l*.4),(0,.075-.09*(z-.10)+l*1.1,z-l*1.1)]),sc([.013,.009,.0015]),'head',nr=6,seg=8)
jj=lambda P:[Jw(p) for p in P]
both(horn,jj([(.055,-.135,.07),(.066,-.165,.035),(.070,-.185,-.01)]),sc([.015,.011,.002]),'jaw',nr=8)
for z,x,l in((.13,.052,.060),(.20,.046,.052),(.27,.038,.046),(.33,.031,.046),(.385,.022,.052)): both(horn,jj([(x,-.128,z),(x+.012,-.140-l*.5,z-l*.35),(x+.013,-.140-l*.95,z-l*.95)]),sc([.015,.010,.0015]),'jaw',nr=6,seg=7)
horn(jj([(0,-.140,.43),(0,-.190,.452),(0,-.245,.440)]),sc([.024,.016,.002]),'jaw',nr=8,c1=(.10,.08,.06))
# teeth
IV=((.30,.21,.11),(.62,.54,.40)); lipU=lambda z:np.interp(z,[.09,.30,.44,.49],[.066,.050,.036,.014]); lipL=lambda z:np.interp(z,[.05,.20,.42,.455],[.066,.057,.033,.014])
zu=np.r_[np.linspace(.115,.43,12),.465,.492]; lu=np.array([.018,.022,.026,.021,.034,.040,.026,.022,.030,.046,.060,.034,.036,.026])
for z,l in zip(zu,lu): both(horn,hh([(lipU(z),-.058,z),(lipU(z)+.004,-.066-l*.6,z+.001),(lipU(z)+.001,-.066-l,z-l*.28)]),sc([.0050+l*.07,.0036+l*.045,.0005]),'head',nr=7,seg=7,c0=IV[0],c1=IV[1],pw=.7,name='tooth')
zl=np.r_[np.linspace(.10,.40,11),.432,.455]; ll=np.array([.016,.019,.022,.026,.020,.030,.024,.020,.028,.036,.052,.034,.022])
for z,l in zip(zl,ll): both(horn,jj([(lipL(z),-.088,z),(lipL(z)+.003,-.076+l*.6,z),(lipL(z),-.076+l,z-l*.28)]),sc([.0050+l*.07,.0036+l*.045,.0005]),'jaw',nr=7,seg=7,c0=IV[0],c1=IV[1],pw=.7,name='tooth')
# tongue
tp=ds.crv(jj([(0,-.085,.06),(0,-.070,.16),(0,-.060,.27),(0,-.070,.36),(0,-.055,.41)]),np.linspace(0,1,16)); o=tube('tongue',tp,np.interp(np.linspace(0,1,16),[0,.5,.85,1],[.030,.027,.019,.004])*HS,GUM,12,.38); colour(o,(.26,.045,.040)); weights(o,'jaw'); parts.append(o)
# claws
for bone,p,dr,l,r in K['CLAWS']:
    dn=V([0,-1.,0]) if bone[0]!='w' else V([0,-.4,.4]); P=[p-dr*.3*l,p+dr*.30*l+V([0,.12*l,0]),p+dr*.72*l+V([0,.02*l,0])*1+dn*.10*l,p+dr*1.02*l+dn*.42*l]; both(horn,P,[r*1.0,r*1.02,r*.62,r*.05],bone,flat=1.25,nr=10,c0=(.018,.015,.014),c1=(.16,.13,.10),pw=1.2,name='claw')
# elbow and heel spikes, wing thumb is in CLAWS
both(horn,[tuple(ds.ly(q)) for q in((.40,.955,.18),(.405,1.0,.10),(.41,1.02,.0))],[.026,.018,.003],'flL'); both(horn,[tuple(ds.ly(q)) for q in((.39,.53,-1.10),(.39,.57,-1.16),(.39,.585,-1.22))],[.024,.016,.003],'hlL')
# ---- spines along the back, found by marching up out of the body
SP,UP,TG,ss=d['SP'],d['UP'],d['TG'],d['ss']
def topof(i):
    t=np.linspace(0,.6,240); q=SP[i]+UP[i]*t[:,None]; s=ds.many(q,*PK); return q[np.argmax(s>0)]
iz=lambda z:int(np.argmin(np.abs(SP[:,2]-z)+(np.abs(SP[:,0]))))
a=.10; seatA,seatB=ss[iz(-.02)],ss[iz(.98)]; end=ss[np.argmin(np.linalg.norm(SP-V(H((0,-.02,-.02))),axis=1))]
BX=V([1.,0,0]); CS=dict(c0=(.034,.026,.020),c1=(.235,.170,.112),pw=1.25)
def outof(c,dr,t1=.62):                                                 # where a ray from inside leaves the body
    t=np.linspace(0,t1,200); s_=ds.many(c+dr*t[:,None],*PK); return c+dr*t[int(np.argmax(s_>0))]
def spike(p,out,back_,l,r,w,bend=.5,seg=5,nr=4,**k):                    # one thorn: leaves the skin along out, bends towards back_
    q=nrm(out*(1-bend)+back_*bend); e=nrm(out*(1-bend)*.45+back_*bend*1.3); horn([p-out*r*1.1,p+q*l*.36,p+q*l*.60+e*l*.12,p+q*l*.66+e*l*.40],[r,r*.74,r*.42,r*.04],w,seg=seg,nr=nr,raw=1,**{**CS,**k})
while a<end:
    i=min(int(np.searchsorted(ss,a)),len(ss)-1); h=np.interp(a,[0,.5,2.0,3.6,4.4,seatA,seatB,seatB+.4,end-.3,end],[.10,.11,.135,.18,.20,.13,.12,.21,.27,.25])
    if not seatA<a<seatB:
        p=topof(i); w=wt_at(p); tg,up=TG[i],UP[i]; h*=rg.uniform(.80,1.22); P=[p-up*.04,p+up*h*.40-tg*h*.16,p+up*h*.80-tg*h*.46,p+up*h*.98-tg*h*.86]
        o=horn(P,[h*.36,h*.29,h*.15,h*.01],w,seg=6,nr=5,raw=1,name='spine',**CS); q=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',q); q=q.reshape(-1,3); q[:,0]*=.36; o.data.vertices.foreach_set('co',q.ravel())
        for s_ in(1,-1):                                                # a lower row on each side, out of step
            i2=min(i+7,len(ss)-1); dr=nrm(UP[i2]+BX*s_*rg.uniform(.55,.80)); p2=outof(SP[i2],dr); l=h*rg.uniform(.42,.62)
            spike(p2,dr,-TG[i2],l,l*.21,wt_at(p2),.55)
    a+=h*.66+.012
# ---- the mane: rows of thorns round the neck, longest behind the skull
nk0=int(np.argmin(np.linalg.norm(SP-V(ds.crv(ds.NECK,.40)[0]),axis=1))); nk1=int(np.argmin(np.linalg.norm(SP-V(ds.crv(ds.NECK,.97)[0]),axis=1))); row=0; i=nk1
while i>nk0:
    t=(i-nk0)/(nk1-nk0); L0=.12+.24*t; n_=6 if row%2 else 5; amax=math.radians(70+36*t)
    for s_ in(1,-1):
        for k in range(n_):
            an=amax*(k+(.55 if row%2 else 1.05))/(n_+.55); an*=1+rg.uniform(-.05,.05); dr=nrm(UP[i]*math.cos(an)+BX*s_*math.sin(an)); p=outof(SP[i],dr); l=L0*(1-.42*(an/math.radians(108))**1.5)*rg.uniform(.74,1.2)
            spike(p,dr,-TG[i],l,l*.115+.006,wt_at(p),.60,nr=5)
    i-=int((.085+.035*(1-t))/(ss[1]-ss[0])); row+=1
# ---- crown and cheeks: a fan of thorns swept back from the face
hv=lambda a_,b_:nrm(V(H(tuple(a_+b_)))-V(H(tuple(a_)))); hb=hv(V([0,0,0]),V([0,0,-.1]))
for z,l0,a0,a1,n_ in((.045,.075,62,128,5),(-.015,.125,20,136,8),(-.075,.185,10,138,9),(-.130,.225,6,132,8)):
    for s_ in(1,-1):
        for k in range(n_):
            an=math.radians(a0+(a1-a0)*(k+rg.uniform(-.12,.12))/(n_-1)); c_=V([0,.0,z]); d2=V([s_*math.sin(an),math.cos(an),0]); g_=V(H(tuple(c_))); dr=hv(c_,d2*.1); p=outof(g_,dr,.5); l=l0*HS*rg.uniform(.78,1.15)*(1.12 if 60<math.degrees(an)<115 else .85)
            if .10<p[1]-g_[1] and z<-.09 and math.degrees(an)<42: l*=.8
            spike(p,dr,hb,l,l*.085+.0085,'head',.56,seg=6,nr=5)
# ---- rough plates: small thorns on shoulders, thighs, forelegs and neck, so the outline is never smooth
smp=[]; Fv=d['p'][d['f']]; fa=np.linalg.norm(np.cross(Fv[:,1]-Fv[:,0],Fv[:,2]-Fv[:,0]),axis=1); fc_=Fv.mean(1); fn_=nrm(np.cross(Fv[:,1]-Fv[:,0],Fv[:,2]-Fv[:,0])); fw_=d['W'][d['f'][:,0]]; ix0={n:i for i,n in enumerate(NAMES)}
col=lambda *n:sum(fw_[:,ix0[k]] for k in n); lm=lambda *n:col(*[k+s_ for k in n for s_ in 'LR'])
want=np.clip(lm('hu')*1.0+lm('fu')*.9+lm('hl','fl')*.8+lm('wa')*.45+lm('wb')*.5+col('neck1','neck2','neck3','neck4')*.45+col('chest')*.5+col('root','tail1','tail2','tail3')*.45,0,1)
outw=np.where(lm('hu','fu','hl','fl')>.5,np.sign(fc_[:,0])*fn_[:,0]-fn_[:,2]*.35,fn_[:,1]*.9+.25); want*=np.clip(outw*1.6,0,1); seatz=(np.abs(fc_[:,2]-.30)<.62)&(fc_[:,1]>1.05)&(np.abs(fc_[:,0])<.62); want[seatz]=0
rs=np.random.default_rng(11); pk=rs.choice(len(fa),6000,p=want*fa/(want*fa).sum()); keep=[]
for t in pk:
    q=fc_[t]; r=.085 if len(keep)<400 else 9
    if all(np.sum((q-fc_[k])**2)>r*r for k in keep): keep.append(t)
    if len(keep)>=300: break
for t in keep:
    q=fc_[t]; nn_=fn_[t]; bk=V([0,-1.,-.35]) if lm('hu','fu','hl','fl')[t]>.5 else V([0,-.1,-1.]); bk=nrm(bk-nn_*bk.dot(nn_)); l=rs.uniform(.045,.085); spike(q,nn_,bk,l,l*.42,wt_at(q),.62,seg=4,nr=3,c0=(.040,.033,.027),c1=(.16,.125,.09))
print('plates',len(keep))
# ---- tail end: a burst of long thorns
for i_,l0 in((2,.30),(18,.30),(36,.27),(56,.22),(78,.17)):
    p0=SP[i_]
    for k in range(5):
        an=math.radians(-100+50*k+(25 if i_ in(18,56) else 0)); dr=nrm(UP[i_]*math.cos(an)+BX*math.sin(an)); p=outof(p0,dr,.2); l=l0*rg.uniform(.8,1.2); spike(p,dr,-TG[i_],l,l*.085+.004,wt_at(p),.62,nr=5)
# ---- eyes
(ex,ey,ez),er=K['EYE']; 
for s in(1,-1):
    look=nrm(V([1.,.02,.42])); a1=nrm(np.cross(V([0,1.,0]),look)); a2=np.cross(look,a1); th=np.r_[np.linspace(0,.95,20),np.linspace(1.05,1.7,3)]; vs=[];cs=[]; M=18 if LITE else 40
    for t in th:
        for j in range(M):
            c=2*math.pi*j/M; x,y=math.sin(t)*math.cos(c),math.sin(t)*math.sin(c); q=look*math.cos(t)+a1*x+a2*y; e=V([ex,ey,ez])+q*er*(1+.03*math.exp(-(t/.5)**2)); g=H(tuple(e)); vs.append((g[0]*s,g[1],g[2]))
            slit=abs(x)/(.115*math.sqrt(max(1-(y/.70)**2,1e-4))) if abs(y)<.70 else 9; rr=t/.92; fib=.75+.5*abs(math.sin(c*13)+.5*math.sin(c*29+1))*.6
            C=V([1.0,.30,.02])*(1-rr)+V([.62,.06,.006])*rr; C=C*fib if rr<1 else V([.05,.02,.015]); C=C*(.25 if .88<rr<1 else 1); C=V([.002,.002,.002]) if slit<1 else C; cs.append(C)
    fs=grid_faces(len(th),M,True); o=obj('eye',vs,fs if s<0 else [q[::-1] for q in fs],EYE); colour(o,np.array(cs)); weights(o,'head'); parts.append(o)
N,L,p_=nodes(EYE); a=next(n for n in N if n.type=='VERTEX_COLOR'); L.new(a.outputs[0],p_.inputs['Emission Color']); p_.inputs['Emission Strength'].default_value=.55
# ---- claws at the wing fingers' ends
for k,c in K['FC'].items():
    e=c[-1]; dr=nrm(c[-1]-c[-3]); both(horn,[e-dr*.06,e+dr*.07,e+dr*.15+V([0,-.025,0]),e+dr*.20+V([0,-.085,0])],[.0195,.025,.016,.0015],f'f{k}bL',nr=9,seg=8,c0=(.035,.029,.025),c1=(.13,.105,.08),name='claw')
# ---- wing skin
F=ds.FING; fc={k:ds.crv(F[k],np.linspace(0,1,41)) for k in F}; SH,EL,WR=[V(ds.L[n][0]) for n in('wa','wb','wc')]; ix={n:i for i,n in enumerate(NAMES)}
def bodyline(t):                                                        # where the wing skin meets the flank
    out=[]
    for u_ in np.atleast_1d(t):
        z=.02-1.08*u_; y=1.60-.10*u_; xs=np.linspace(0,.6,200); s=ds.many(np.stack([xs,np.full(200,y),np.full(200,z)],1),*PK); out.append((xs[np.argmax(s>0)]-.03,y,z))
    return np.array(out)
def wrow(*pairs):
    w=np.zeros(len(NAMES))
    for n,x in pairs: w[ix[n]]+=x
    return w
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def fw(k,u): t=float(sm(.38,.62,u)); return wrow((f'f{k}aL',1-t),(f'f{k}bL',t))
PH=iter(range(99))
def panel(A,Bc,wA,wB,nu,nv,sag,scal,base=None,pl=5,tears=5):
    r_=np.random.default_rng(40+next(PH)); f1,f2,f3=r_.uniform(0,6.28,3); nk_=int(tears); tv=(np.arange(nk_)+r_.uniform(.25,.75,nk_))/nk_*.84+.08; td=r_.uniform(.022,.06,nk_); td[r_.integers(nk_)]=.15; tw=.006+td*.13
    u=np.r_[np.linspace(0,.88,nu-4),.925,.955,.98,1]; v_=np.linspace(0,1,nv); v_=np.sort(np.r_[v_[[min(abs(v-tv))>.022 for v in v_]],tv-tw,tv,tv+tw*r_.uniform(.7,2.2,nk_)]); nv=len(v_); P=np.zeros((nu,nv,3)); W=np.zeros((nu,nv,len(NAMES))); wid=np.linalg.norm(A(1)-Bc(1)); tip=.985
    for i,uu in enumerate(u):
        for j,vv in enumerate(v_):
            sk=vv+.10*math.sin(math.pi*vv)*math.sin(f3); edge=scal*math.sin(math.pi*sk)**1.4+.012*math.sin(vv*17+f1)*math.sin(math.pi*vv)+.008*math.sin(vv*41+f2)*math.sin(math.pi*vv); tear=max(0.,float((td*np.clip(1-np.abs(vv-tv)/tw,0,1)).max())) if nk_ else 0; q=uu*(1-edge*uu**2.2)*tip-tear*uu**14; a=A(q); b=Bc(q); p=lerp(a,b,vv)
            if base is not None: p=p+(base(vv)-lerp(A(0),Bc(0),vv))*(1-uu)**2
            s1=math.sin(math.pi*vv); lw=np.linalg.norm(a-b); fold=math.sin(vv*math.pi*2*pl+1.2*math.sin(uu*5+f1)+f2)*s1**.6
            p=p+V([0,1.,0])*(sag*1.15*s1**.85*min(lw/wid+.15,1.1)*(1-.55*uu**5)+fold*(.004+.016*lw)*math.exp(-((uu-.30)/.38)**2)+.018*lw*math.sin(uu*9+vv*4+f3)*s1); P[i,j]=p; W[i,j]=(wA(q)*(1-vv)+wB(q)*vv)
    return P,W
at=lambda c:(lambda t:np.array([np.interp(t,np.linspace(0,1,len(c)),c[:,i]) for i in range(3)]))
G={k:at(fc[k]) for k in fc}; vl=at(ds.crv([tuple(EL),(1.08,1.84,-1.12),(.98,1.58,-2.16)],np.linspace(0,1,41))); bl=at(bodyline(np.linspace(0,1,41)))
wv_=lambda u:wrow(('wbL',.45*(1-u)),('waL',.55*(1-u)+.38*u),('f4aL',.17*u),('f4bL',.15*u),('root',.30*u))
def wbd(u): t=float(sm(.25,.75,u)); return wrow(('chest',(1-t)),('spine',t*(1-t)*1.5),('root',t))
NU,NV=(22,13) if LITE else (44,25)
PN=[panel(G[1],G[2],lambda u:fw(1,u),lambda u:fw(2,u),NU,NV,.15,.27,pl=5),panel(G[2],G[3],lambda u:fw(2,u),lambda u:fw(3,u),NU,NV,.17,.25,pl=5),panel(G[3],G[4],lambda u:fw(3,u),lambda u:fw(4,u),NU,NV,.18,.22,pl=5),
 panel(G[4],vl,lambda u:fw(4,u),wv_,NU,NV-2,.16,.18,base=lambda t:lerp(WR,EL,t),pl=6),panel(vl,bl,wv_,wbd,NU,NV,.17,.16,base=lambda t:lerp(EL,SH+V([-.05,-.03,-.05]),t),pl=6)]
fr=ds.crv([tuple(WR),(1.35,2.03,.44),(.60,1.84,.34),(.22,1.70,.36)],np.linspace(0,1,24)); arm=np.array([lerp(WR,EL,t*2) if t<.5 else lerp(EL,SH,t*2-1) for t in np.linspace(0,1,24)]); PP=np.stack([lerp(fr,arm,t)+V([0,.03,0])*math.sin(math.pi*t) for t in np.linspace(0,1,8)]); WP=np.zeros((8,24,len(NAMES)))
for j,t in enumerate(np.linspace(0,1,24)): WP[:,j]=wrow(('wbL',float(1-sm(.40,.60,t))),('waL',float(sm(.40,.60,t))*(1-float(sm(.85,1,t))*.6)),('chest',float(sm(.85,1,t))*.6))
PN.append((PP,WP)); lo=V([.05,-3.05]); size=V([5.0,4.15])
vs=[];fs=[];ws=[]
for P,W in PN:
    n,m=P.shape[:2]; b=len(vs); vs+=list(P.reshape(-1,3)); ws+=list(W.reshape(-1,len(NAMES))); fs+=[tuple(b+i for i in q) for q in grid_faces(n,m,False)]
vs=np.array(vs); ws=np.array(ws); print('wing pts',len(vs),vs.min(0),vs.max(0))
# ---- wing texture. Vessels are shortest routes from the arm and fingers to every patch of skin, thicker where more patches share a route
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.ndimage import map_coordinates, zoom
TW=int(sys.argv[1]) if len(sys.argv)>1 else 4096; KS=TW/2048; px=lambda P:np.stack([(P[...,0]-lo[0])/size[0]*TW,(1-(P[...,2]-lo[1])/size[1])*TW],-1)
def layer(): i=Image.new('L',(TW,TW),0); return i,ImageDraw.Draw(i)
ve,dv=layer(); em,de=layer(); fb,dfb=layer(); pt,dp=layer(); rim,dr=layer(); msk,dm=layer()
for pi_,(P,_) in enumerate(PN):
    n,m=P.shape[:2]; XZ=P[:,:,[0,2]]; f_=lambda uv:np.stack([map_coordinates(XZ[:,:,c],[uv[:,0]*(n-1),uv[:,1]*(m-1)],order=1) for c in(0,1)],1); Qf=lambda uv:px(np.c_[f_(uv)[:,0],np.zeros(len(uv)),f_(uv)[:,1]])
    ar=np.linalg.norm(np.cross(np.r_[XZ[-1,0]-XZ[0,0],0],np.r_[XZ[-1,-1]-XZ[0,0],0]))+.3; N_=int(2600*ar) if pi_<5 else 900
    uv=rg.random((N_*4,2)); lw=np.linalg.norm(f_(np.c_[uv[:,0],uv[:,1]*0])-f_(np.c_[uv[:,0],uv[:,1]*0+1]),axis=1); uv=uv[rg.random(len(uv))<lw/lw.max()][:N_]; ne=70; eg=np.linspace(0,.97,ne); uv=np.concatenate([np.c_[eg,eg*0+.006],np.c_[eg,eg*0+.994],uv]) if pi_<5 else np.concatenate([np.c_[eg*0+.98,eg],np.c_[eg*0+.98,eg],uv]); xy=f_(uv); sz_=len(xy)
    dd,ii=cKDTree(xy).query(xy,k=9); c_=(dd[:,1:]**1.35)*rg.uniform(.6,1.7,dd[:,1:].shape); src=np.r_[np.arange(ne),np.arange(ne)]*1.0; Gm=csr_matrix((np.r_[c_.ravel(),(.05+.16*src/ne+rg.uniform(0,.05,2*ne))],(np.r_[np.repeat(np.arange(sz_),8),np.full(2*ne,sz_)],np.r_[ii[:,1:].ravel(),np.arange(2*ne)])),(sz_+1,sz_+1)); Gm=Gm.maximum(Gm.T)
    D_,pr=dijkstra(Gm,indices=sz_,return_predecessors=True); od=np.argsort(-D_); fl=np.ones(sz_+1)
    for i in od:
        if i<sz_ and pr[i]>=0: fl[pr[i]]+=fl[i]
    Q=Qf(uv); nd=D_[:sz_]/np.percentile(D_[:sz_][np.isfinite(D_[:sz_])],98)
    for i in od[::-1]:
        j=pr[i] if i<sz_ else -1
        if i>=sz_ or j<0 or j>=sz_ or (i<2*ne and j<2*ne): continue
        w=.75*fl[i]**.42*KS; a_=tuple(Q[j]); b_=tuple(Q[i]); wi=max(1,round(w)); dv.line([a_,b_],fill=int(min(255,70+34*w/KS)),width=wi)
        if fl[i]>5:
            g_=int(255*np.clip(1.10-nd[i]*.95,0,1)*min(1,.28+fl[i]/60)); de.line([a_,b_],fill=g_,width=max(1,round(w*.75)))
            if w>3: de.ellipse([b_[0]-w*.36,b_[1]-w*.36,b_[0]+w*.36,b_[1]+w*.36],fill=g_)
        if w>3: dv.ellipse([b_[0]-w/2,b_[1]-w/2,b_[0]+w/2,b_[1]+w/2],fill=int(min(255,70+34*w/KS)))
    t=np.linspace(0,1,60)
    for k in range(64):                                                  # elastic fibres across, as in a bat's wing
        u0=(k+rg.uniform(-.4,.4))/64; q=Qf(np.c_[np.clip(u0+.012*np.sin(t*9+k)+.006*np.sin(t*31+k*2),0,1),t]); dfb.line([tuple(x) for x in q],fill=int(rg.uniform(60,190)),width=max(1,round(rg.uniform(1.2,3)*KS)),joint='curve')
    for k in range(26):                                                  # gathered pleats, strongest near the wrist
        v0=(k+rg.uniform(-.4,.4))/26; e_=rg.uniform(.45,.95); q=Qf(np.c_[t*e_,np.clip(v0+.010*np.sin(t*11+k),0,1)]); 
        for i in range(59): dp.line([tuple(q[i]),tuple(q[i+1])],fill=int(200*(1-t[i])**.7),width=max(1,round((5-3*t[i])*KS)))
    if pi_<5: q=Qf(np.c_[t*0+1,t]); dr.line([tuple(x) for x in q],fill=255,width=round(7*KS),joint='curve')
bone,db=layer(); tipd=np.zeros((TW//8,TW//8),'f4')
for c in list(fc.values())+[arm]:
    q=px(c)
    for i in range(len(q)-1): db.line([tuple(q[i]),tuple(q[i+1])],fill=255,width=int(np.interp(i/len(q),[0,1],[52,16])*KS))
A_=lambda i,g:gaussian_filter(np.asarray(i,'f4')/255,g*KS) if g<9 else zoom(gaussian_filter(np.asarray(i.resize((TW//8,TW//8),Image.BOX),'f4')/255,g*KS/8),8,order=1)
VE,VS=A_(ve,.9),A_(ve,3.2); EM,EB=A_(em,.8),A_(em,16); FB,PT,RM,BO,BW=A_(fb,1.3),A_(pt,3.4),A_(rim,2.4),A_(bone,8.9),A_(bone,40)
def noise(s_,o=4):
    r_=np.zeros((TW,TW),'f4'); a=.5
    for i in range(o): k=int(s_*2**i); r_+=a*np.asarray(Image.fromarray(rg.random((k,k)).astype('f4')).resize((TW,TW),Image.BICUBIC)); a*=.5
    return r_/(1-.5**o)
def mx(C,col,t): t=np.clip(t,0,1)[...,None]; return C*(1-t)+np.array(col,'f4')*t
n1,n2,n3=noise(6),noise(70),noise(500,3); mott=np.clip((noise(26,3)-.50)*6,0,1)
C=np.array([.215,.066,.030],'f4')*(.45+1.1*n1)[...,None]*(.70+.6*n2)[...,None]*(.8+.4*n3)[...,None]; C=mx(C,(.085,.028,.018),mott*.60); C=mx(C,(.150,.028,.012),VE*.80); C=mx(C,(.290,.115,.060),FB*.28*(1-VE)); C=mx(C,(.034,.028,.025),BO*1.25+BW*.62); C=mx(C,(.050,.022,.016),RM*.9+PT*.30)
HT=VS*.0036+VE*.0010+FB*.0016+PT*.0048+RM*.0035+BO*.011+n2*.0030+n3*.0016; mp=size[0]/TW; gx=(np.roll(HT,-1,1)-np.roll(HT,1,1))/2/mp; gy=-(np.roll(HT,-1,0)-np.roll(HT,1,0))/2/(size[1]/TW); NM=np.stack([-gx,-gy,np.ones_like(gx)],-1); NM/=np.linalg.norm(NM,axis=-1,keepdims=True)
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055); sv=lambda a,n:Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1')).save(OUT+n)
sv(srgb(C),'wing_col.png'); sv(NM*.5+.5,'wing_nrm.png'); thin=np.clip(1-BO*1.4-BW*.55-VE*.55-RM*.5-PT*.22-mott*.22+FB*.10,0,1)*(.75+.5*n1)
sv(np.stack([thin,np.clip(.50+.22*(n2-.5)+.10*mott-.10*VS,.2,1),np.zeros_like(thin)],-1),'wing_orm.png')
e1=np.clip(EM*1.15,0,1); GL=np.stack([np.clip(e1*1.0+EB*.55,0,1),e1**1.9*.36+EB*.045,e1**3.2*.07+EB*.004],-1)*(1-np.clip(BO*.6,0,1))[...,None]; sv(srgb(GL),'wing_glow.png')
WM=textured('dragon_wing','wing_col.png','wing_nrm.png','wing_orm.png'); N,L,p=nodes(WM); L.new(tex(WM,'wing_glow.png').outputs[0],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=.5
wings=[]
for s,nm in((1,'L'),(-1,'R')):
    o=obj('dragon_wing_'+nm,vs*V([s,1,1]),fs if s>0 else [q[::-1] for q in fs],WM); me=o.data; li=np.empty(len(me.loops),'i'); me.loops.foreach_get('vertex_index',li); uvw=np.stack([(vs[:,0]-lo[0])/size[0],(vs[:,2]-lo[1])/size[1]],1); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',uvw[li].ravel().astype('f'))
    W=ws.copy()
    if s<0:
        for n in NAMES:
            if n[-1]=='L' and n[:-1]+'R' in ix: W[:,ix[n[:-1]+'R']]=ws[:,ix[n]]; W[:,ix[n]]=0
    weights(o,W); wings.append(o)
# ---- saddle: leather laid on the back by projecting onto the sculpt
def skinpt(z,a,o_):                                                     # angle from straight up, around the trunk axis at height 1.40
    c=V([0,1.40+max(0,z-.45)*.55,z]); dr=V([math.sin(a),math.cos(a),0]); t=np.linspace(.05,.62,220); s=ds.many(c+dr*t[:,None],*PK); k=max(int(np.argmax(s>0))-1,0); return c+dr*(t[k]+o_)
def sheet(name,zz,aa,th,m,col,prof=None):
    nz,na=len(zz),len(aa); top=np.array([[skinpt(z,a,th+(prof(z,a) if prof else 0)) for a in aa] for z in zz]); bot=np.array([[skinpt(z,a,.004) for a in aa] for z in zz]); vs=np.concatenate([top.reshape(-1,3),bot.reshape(-1,3)]); q=grid_faces(nz,na,False); n=nz*na; fs=[t[::-1] for t in q]+[tuple(i+n for i in t) for t in q]
    rim=[i for i in range(na)]+[i*na+na-1 for i in range(1,nz)]+[(nz-1)*na+i for i in range(na-2,-1,-1)]+[i*na for i in range(nz-2,0,-1)]
    for i in range(len(rim)): a,b=rim[i],rim[(i+1)%len(rim)]; fs.append((a,b,b+n,a+n))
    o=obj(name,vs,fs,m); bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    colour(o,V(col)*rg.uniform(.8,1.2,(len(vs),1))) if m is LEA else None; weights(o,np.array([wt_at(p) for p in vs])*0+wrow(('chest',1.))); parts.append(o); return o
Z=np.linspace(.17,.68,16); Aa=np.linspace(-1.0,1.0,19); seat=lambda z,a:(.075*sm(.56,.66,z)*(1-sm(.0,.55,abs(a)))+.095*(1-sm(.18,.29,z))*(1-sm(.0,.75,abs(a)))+.018)
sheet('saddle_pad',np.linspace(.13,.71,10),np.linspace(-1.22,1.22,19),.014,LEA,(.055,.018,.014)); sheet('saddle_seat',Z,Aa,.018,LEA,(.040,.020,.011),seat)
sheet('girth',np.linspace(-.17,-.10,4),np.linspace(-math.pi,math.pi,40),.013,LEA,(.028,.015,.009)); sheet('girth2',np.linspace(.235,.285,4),np.linspace(-math.pi,math.pi,40),.016,LEA,(.028,.015,.009))
for s in(1,-1):
    o=sheet('strap',np.linspace(-.13,.24,14),np.linspace(s*.92,s*1.03,3),.016,LEA,(.028,.015,.009))
    a=skinpt(.40,s*.98,.03); a[0]+=s*.015; q=V([s*.505,1.44,.46]); o=tube('stirrup_strap',[a,a+(q-a)*.5+V([s*.012,0,0]),q],.011,LEA,8,2.0); colour(o,(.028,.015,.009)); weights(o,'chest'); parts.append(o)
    t=np.linspace(0,2*math.pi,25); o=tube('stirrup',[q+V([math.sin(x)*.062,-.066-.066*math.cos(x)*-1-.066,0])*1. for x in t],.0085,MET,8); weights(o,'chest'); parts.append(o)
# ---- skeleton
ar=bpy.data.armatures.new('dragon_rig'); ao=bpy.data.objects.new('dragon_rig',ar); S.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for n,(p,pa) in B.items():
    e=ar.edit_bones.new(n); e.head=tuple(g2b(V(p,float)-V([0,ds.GY,0]))); e.tail=e.head+Vector((0,0,.08)); e.roll=0
    if pa: e.parent=ar.edit_bones[pa]
bpy.ops.object.mode_set(mode='OBJECT')
by={}
for o in parts: by.setdefault('dragon_saddle' if o.name.split('.')[0].startswith(('saddle','girth','strap','stirrup')) else 'dragon_details',[]).append(o)
for n,os_ in by.items(): join(os_,n)
for o in S.objects:
    if o.type=='MESH': o.parent=ao; m=o.modifiers.new('rig','ARMATURE'); m.object=ao; print(o.name,sum(len(p.vertices)-2 for p in o.data.polygons),'tris')
from mathutils import Matrix
for o in S.objects:
    if o.type=='MESH': o.data.transform(Matrix.Translation((0,0,-ds.GY)))
bpy.ops.wm.save_as_mainfile(filepath=OUT+'dragon.blend')
