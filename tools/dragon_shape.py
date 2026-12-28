"""Dragon, stage 1: the sculpt. Game axes: x left, y up, z forward, metres. Writes build/dragon/shape.npz"""
import numpy as np, math, numba as nb
from skimage.measure import marching_cubes
V=lambda *a:np.array(a if len(a)>1 else a[0],float)
def crv(P,t):                                   # catmull-rom through control points, t in 0..1
    P=np.asarray(P,float); n=len(P)-1; Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); t=np.atleast_1d(np.clip(t,0,1))*n; i=np.minimum(t.astype(int),n-1); u=(t-i)[:,None]
    a,b,c,d=Q[i],Q[i+1],Q[i+2],Q[i+3]; return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u**3)
# ---------------------------------------------------------------- skeleton
NECK=[(0,1.48,.62),(0,1.70,1.00),(0,1.98,1.29),(0,2.26,1.48),(0,2.48,1.67),(0,2.58,1.92)]
TAIL=[(0,1.36,-1.02),(0,1.24,-1.55),(0,1.02,-2.15),(0,.80,-2.80),(0,.64,-3.45),(0,.60,-4.10),(0,.68,-4.70),(0,.82,-5.25)]
HO=V(0,2.56,1.93); HP=math.radians(16)          # head origin and pitch
HS=1.38; HX=1.24                                 # head size, extra width
def H(p): x,y,z=[q*HS for q in p]; x*=HX; c,s=math.cos(HP),math.sin(HP); return (x,HO[1]+y*c-z*s,HO[2]+z*c+y*s)
JO=(0,-.055,.035); JA=math.radians(24)          # jaw hinge and bind opening
def Jw(p): x,y,z=p; y-=JO[1]; z-=JO[2]; c,s=math.cos(JA),math.sin(JA); return H((x,JO[1]+y*c-z*s,JO[2]+z*c+y*s))
B={'root':((0,1.40,-.80),''),'spine':((0,1.44,-.35),'root'),'chest':((0,1.46,.15),'spine')}
for i in range(5): B[f'neck{i+1}']=(tuple(crv(NECK,i/5)[0]),'chest' if i==0 else f'neck{i}')
B['head']=(tuple(HO),'neck5'); B['jaw']=(H(JO),'head')
for i in range(8): B[f'tail{i+1}']=(tuple(crv(TAIL,i/8)[0]),'root' if i==0 else f'tail{i}')
L=dict(fu=((.29,1.36,.50),'chest'),fl=((.40,.86,.30),'fu'),ff=((.40,.36,.50),'fl'),ft=((.41,.10,.58),'ff'),
 hu=((.24,1.30,-.78),'root'),hl=((.42,.86,-.42),'hu'),hf=((.39,.46,-1.02),'hl'),ht=((.40,.11,-.86),'hf'),
 wa=((.24,1.72,.12),'chest'),wb=((1.14,1.98,-.28),'wa'),wc=((2.10,2.16,.52),'wb'))
FING={1:[(2.10,2.16,.52),(3.35,2.22,.50),(4.95,2.06,-.22)],2:[(2.10,2.16,.50),(3.36,2.14,-.66),(4.42,1.86,-2.02)],3:[(2.09,2.15,.48),(2.80,2.06,-1.14),(3.22,1.76,-2.78)],4:[(2.06,2.14,.46),(2.04,2.00,-1.20),(1.92,1.70,-2.72)]}
for k,f in FING.items(): L[f'f{k}a']=(f[0],'wc'); L[f'f{k}b']=(f[1],f'f{k}a')
for n,(p,pa) in L.items():
    B[n+'L']=(p,pa+'L' if pa in L else pa); B[n+'R']=((-p[0],p[1],p[2]),pa+'R' if pa in L else pa)
LEG={'fu','fl','ff','ft','hu','hl','hf','ht'}; GY=.312                 # GY: new ground height in sculpt space, removed at the end
def ly(p): p=np.array(p,float); y=p[1]; p[1]=y+GY if y<=.2 else (np.interp(y,[.2,1.3],[.2+GY,1.3]) if y<1.3 else y); return p
for n in list(B):
    if n[:-1] in LEG and n[-1] in 'LR': B[n]=(tuple(ly(B[n][0])),B[n][1])
NAMES=list(B)
# ---------------------------------------------------------------- sculpt primitives: round cones, blended in order
PR=[]
def add(bone,a,ra,b,rb,k=.05,s=(1,1,1),op=0,mirror=None,where=PR):
    a,b=V(*a),V(*b)
    if bone[:-1] in LEG and bone[-1]=='L': a,b=ly(a),ly(b)
    side=bone[-1]=='L' and bone[:-1] in L
    where.append((NAMES.index(bone),a,ra,b,rb,k,s,op))
    if mirror if mirror is not None else (side or a[0]!=0 or b[0]!=0):
        m=V(-1,1,1); where.append((NAMES.index(bone[:-1]+'R' if side else bone),a*m,ra,b*m,rb,k,s,op))
def chain(bone,pts,r,k=.03,s=(1,1,1),op=0,**kw):
    for i in range(len(pts)-1): add(bone if isinstance(bone,str) else bone[i],pts[i],r[i],pts[i+1],r[i+1],k,s,op,**kw)
# trunk
add('chest',(0,1.40,.42),.330,(0,1.41,.05),.375,.06,(.80,1,1))
add('chest',(0,1.25,.54),.330,(0,1.18,.02),.305,.08,(.92,1,1)); add('chest',(.13,1.36,.66),.235,(.18,1.24,.42),.200,.09)            # keel
add('spine',(0,1.41,.05),.370,(0,1.42,-.42),.300,.08,(.80,1,1))
add('spine',(0,1.24,.0),.255,(0,1.33,-.48),.215,.08,(.82,1,1))
add('root',(0,1.42,-.42),.290,(0,1.40,-.92),.262,.08,(.86,1,1))
add('chest',(0,1.70,.50),.085,(0,1.76,.10),.080,.07); add('spine',(0,1.76,.10),.080,(0,1.70,-.45),.070,.07); add('root',(0,1.70,-.45),.070,(0,1.60,-1.0),.065,.07)
for i in range(7):                                                      # ribs just showing
    z=.22-.105*i; add('chest' if i<3 else 'spine',(.235,1.52,z),.026,(.256-.006*i,1.24+.012*i,z-.10),.014,.075)
# neck: core, throat, side muscles
T=crv(NECK,np.linspace(0,1,31)); R=np.interp(np.linspace(0,1,31),[0,.2,.45,.7,.9,1],[.410,.385,.335,.285,.235,.200])
nb_=[f'neck{min(5,int(i/6)+1)}' for i in range(30)]
chain(nb_,T,R,.012,(.84,1,1))
def off(c,t,x,up):                                                      # point beside a spine curve
    p=crv(c,t)[0]; d=crv(c,min(1,t+.01))[0]-crv(c,max(0,t-.01))[0]; d/=np.linalg.norm(d); u=np.cross(d,(1,0,0)); return p+V(x,0,0)+u*up
sg=1 if off(NECK,.5,0,1)[1]>crv(NECK,.5)[0][1] else -1
for j,(x,u) in enumerate(((.10,.05),(.085,-.07))):
    ts=np.linspace(.02,.92,22); chain([f'neck{min(5,int(t*5)+1)}' for t in ts],[off(NECK,t,x*np.interp(t,[0,1],[2.1,1.15]),sg*u) for t in ts],np.interp(ts,[0,.3,1],[.18,.135,.075]),.016)
add('neck1',(.15,1.42,.58),.21,(.11,1.66,.97),.15,.08)
# tail
n=56; ts=np.linspace(0,1,n); T=crv(TAIL,ts); R=np.interp(ts,[0,.08,.25,.5,.75,.95,1],[.275,.250,.200,.138,.088,.046,.020]); chain([f'tail{min(8,int(t*8)+1)}' for t in ts[:-1]],T,R,.010,(.9,1,1))
ts=np.linspace(0,.55,24); chain([f'tail{min(8,int(t*8)+1)}' for t in ts[:-1]],[off(TAIL,t,.12*(1-t*1.3),.03) for t in ts],np.interp(ts,[0,.55],[.15,.03]),.015)
# forelegs
A='fuL'; add('chest',(.17,1.60,.44),.130,(.31,1.34,.50),.180,.07); add(A,(.29,1.38,.50),.165,(.385,1.02,.36),.128,.06,(.86,1,1)); add(A,(.24,1.42,.34),.120,(.385,.93,.27),.080,.05); add(A,(.33,1.28,.58),.085,(.41,.98,.42),.062,.045)
add('flL',(.40,.89,.30),0.126,(.405,.80,.33),0.132,.04); add('flL',(.41,.82,.35),0.127,(.40,.52,.45),0.078,.04); add('flL',(.385,.80,.28),0.0719,(.39,.56,.41),0.0487,.035); add('flL',(.40,.52,.45),0.076,(.40,.36,.50),0.076,.03); add('flL',(.40,.90,.25),0.0464,(.40,.955,.17),0.0139,.03)
add('ffL',(.40,.37,.50),0.077,(.41,.15,.555),0.077,.03); add('ffL',(.41,.14,.555),0.0766,(.41,.085,.60),0.0673,.03)
# hind legs
A='huL'; add('root',(.14,1.48,-.74),.165,(.26,1.24,-.70),.205,.07); add(A,(.25,1.32,-.76),.245,(.39,.98,-.50),.162,.06,(.80,1,1)); add(A,(.23,1.24,-.92),.165,(.385,.92,-.62),.090,.06,(.82,1,1)); add(A,(.40,.92,-.42),.105,(.415,.86,-.42),.100,.05)
add('hlL',(.415,.86,-.45),0.136,(.40,.62,-.82),0.086,.04); add('hlL',(.41,.84,-.56),0.0951,(.395,.60,-.88),0.0510,.04); add('hlL',(.40,.62,-.82),0.083,(.39,.47,-1.02),0.070,.03); add('hlL',(.39,.48,-1.03),0.0522,(.39,.53,-1.10),0.0186,.03)
add('hfL',(.39,.46,-1.01),0.075,(.40,.19,-.92),0.074,.03); add('hfL',(.40,.17,-.91),0.0789,(.40,.09,-.86),0.0719,.03)
CLAWS=[]
def toes(bone,o,sc,zs):
    for dx,ang,l in((-.075,-.42,.92),(-.028,-.13,1.08),(.028,.14,1.05),(.078,.45,.88)):
        d=V(math.sin(ang),0,math.cos(ang)); p=V(*o)+V(dx*.72,-.015,.02); a=p+d*.085*l*sc+V(0,.012,0); b=p+d*.155*l*sc+V(0,-.012,0); c=p+d*.215*l*sc+V(0,-.012,0)
        chain(bone,[p,a,b,c],[.040*sc,.037*sc,.032*sc,.029*sc],.016); add(bone,a+V(0,.012,0),.026*sc,b+V(0,.004,0),.020*sc,.014); add(bone,b+V(0,-.018,0),.022*sc,c+V(0,-.012,0),.022*sc,.014)
        CLAWS.append((bone,ly(c+d*-.006+V(0,.004,0)),d,.140*sc*l,.0245*sc))
    d=V(-.35,0,-1); d/=np.linalg.norm(d); p=V(*o)+V(-.03,.0,-.03); q=p+d*.10*sc+V(0,-.012,0); chain(bone,[p,q],[.034*sc,.024*sc],.016); CLAWS.append((bone,ly(q),d,.075*sc,.018*sc))
toes('ftL',(.41,.080,.62),1.36,0); toes('htL',(.40,.083,-.83),1.44,0)
# wing shoulder mass on the body
add('chest',(.13,1.66,.30),.120,(.17,1.68,-.10),.135,.07); 
add('chest',(.20,1.42,.16),.13,(.20,1.68,.08),.10,.07)
# ---------------------------------------------------------------- head
h=lambda a,ra,b,rb,k=.02,s=(1,1,1),op=0,bone='head',f=H: add(bone,f(a),ra*HS,f(b),rb*HS,k*HS,s,op)
h((0,.012,-.05),.118,(0,.028,.10),.108,.05); h((0,.000,.10),.098,(0,-.008,.26),.080,.04); h((0,-.004,.26),.084,(0,-.006,.42),.078,.03,(1.05,1,1))
h((.080,-.026,-.03),.092,(.078,-.040,.09),.064,.03)                               # jaw muscle
h((0,.075,.10),.036,(0,.050,.30),.026,.03); h((0,.056,.30),.030,(0,.046,.45),.026,.02)    # nose bridge
h((.062,.100,.030),.038,(.086,.096,.135),.036,.022); h((.086,.096,.135),.034,(.062,.066,.270),.018,.018)  # brow
h((.055,.10,-.06),.045,(.062,.092,.045),.032,.03)
h((.098,.000,.06),.032,(.088,.000,.17),.026,.018); h((.088,.000,.17),.026,(.058,.002,.33),.016,.016)      # cheekbone
h((.030,.018,.455),.030,(.034,.010,.485),.027,.016); h((0,-.022,.45),.046,(0,-.030,.495),.036,.02)           # nose
h((0,-.040,.505),.028,(0,-.092,.515),.009,.012)                                     # beak hook
h((.070,-.052,.09),.024,(.054,-.054,.30),.019,.014); h((.054,-.054,.30),.021,(.036,-.056,.46),.022,.012); h((.036,-.056,.46),.022,(0,-.056,.502),.018,.012)  # upper lip
EYE=None
def set_eye():
    global EYE
    K=pack(PR); ec=(.044,.158); xs=np.linspace(.05,.14,300); d=many(np.array([H((x,ec[0],ec[1])) for x in xs]),*K); x0=xs[np.argmin(np.abs(d))]; r=.031; cx=x0-.017; EYE=((cx,ec[0],ec[1]),r)
    h((x0+.012,ec[0],ec[1]),.024,(x0-.004,ec[0],ec[1]),.026,.012,op=1)
    def lid(a,up):                              # points on a slightly larger sphere than the eye, almond opening
        z=.036*math.cos(a); y=(.0185 if up else -.0165)*abs(math.sin(a))**.8; x=math.sqrt(max(r*r*1.10-z*z*.62-y*y,1e-6)); return (cx+x,ec[0]+y+.10*z*(-1),ec[1]+z)
    for up in(1,0):
        q=[lid(math.pi*i/12,up) for i in range(13)]
        for i in range(12): h(q[i],.0085 if up else .0075,q[i+1],.0085 if up else .0075,.007)
        for i in range(12): m=[(p[0]-.004,p[1]+(.012 if up else -.011),p[2]) for p in q]; h(m[i],.010,m[i+1],.010,.010)
h((.034,.026,.500),.0105,(.043,.020,.480),.0125,.007,op=1); h((.040,.022,.486),.009,(.026,.012,.44),.005,.006,op=1)  # nostrils
h((0,-.082,.44),.022,(0,-.070,.12),.040,.02,(1.35,1,1),op=1)                          # palate
j=lambda a,ra,b,rb,k=.02,s=(1,1,1),op=0: h(a,ra,b,rb,k,s,op,'jaw',Jw)
j((.070,-.088,.03),.050,(.058,-.112,.20),.038,.025); j((.058,-.112,.20),.038,(.032,-.102,.43),.027,.016); j((.032,-.102,.43),.027,(0,-.100,.468),.028,.014)
j((.030,-.122,.06),.040,(.022,-.120,.38),.020,.03); j((0,-.122,.05),.050,(0,-.118,.40),.022,.03); j((0,-.128,.39),.026,(0,-.160,.450),.014,.016)
j((0,-.070,.40),.016,(0,-.066,.10),.030,.014,(1.5,1,1),op=1)
h((0,-.075,.14),.034,(0,-.095,-.02),.030,.02,(1.2,1,1),op=1)                             # throat
for a,b in(((.066,-.040,.085),Jw((.066,-.080,.085))),):                          # cheek skin at the corner of the mouth
    add('head',H(a),.016,b,.016,.03)
h((0,-.10,-.06),.085,(0,-.06,-.12),.10,.05)
# WINGS
# ---------------------------------------------------------------- wing arms and fingers, own fine mesh
PW=[]; w=lambda *a,**k: add(*a,where=PW,mirror=False,**k)
S,E_,W_=[V(*L[n][0]) for n in('wa','wb','wc')]; w('waL',tuple(E_),.070,tuple(E_+V(-.02,0,.01)),.070,k=.02); lerp=lambda a,b,t:tuple(a+(b-a)*t)
m_=lambda *a,**k: add(*a,**k)
m_('waL',(.18,1.70,.12),.140,lerp(S,E_,.35),.118,k=.07); m_('waL',lerp(S,E_,.35),.118,lerp(S,E_,.75),.080,k=.04); m_('waL',lerp(S,E_,.75),.078,tuple(E_),.070,k=.03)
m_('waL',(.27,1.82,.20),.090,tuple(V(*lerp(S,E_,.62))+V(0,.05,.04)),.045,k=.05); m_('waL',(.24,1.66,-.06),.100,tuple(V(*lerp(S,E_,.72))+V(0,-.045,-.05)),.045,k=.05)
m_('chest',(.10,1.76,.22),.10,(.30,1.80,.12),.09,k=.08); m_('chest',(.24,1.38,.20),.12,(.33,1.68,.10),.10,k=.09); m_('spine',(.10,1.72,-.30),.08,(.42,1.80,-.02),.06,k=.09)
m_('waL',tuple(E_+V(.02,0,-.02)),.044,tuple(E_+V(.03,.02,-.14)),.012,k=.03)
w('wbL',tuple(E_),.082,lerp(E_,W_,.22),.094,k=.03); w('wbL',lerp(E_,W_,.22),.094,lerp(E_,W_,.75),.062,k=.03); w('wbL',lerp(E_,W_,.75),.062,tuple(W_),.068,k=.02)
w('wbL',tuple(E_+V(.05,.03,.10)),.052,tuple(V(*lerp(E_,W_,.62))+V(0,.025,.02)),.030,k=.03); w('wbL',tuple(E_+V(.10,-.03,.0)),.046,tuple(V(*lerp(E_,W_,.7))+V(0,-.02,-.02)),.024,k=.03)
w('wcL',tuple(W_),.060,tuple(W_+V(.06,.01,.02)),.052,k=.03); w('wcL',tuple(W_+V(-.01,.02,.03)),.032,tuple(W_+V(-.04,.05,.12)),.032,k=.015)
CLAWS.append(('wcL',W_+V(-.038,.048,.115),V(-.25,.55,1)/np.linalg.norm(V(-.25,.55,1)),.30,.034))
FC={}
for k,f in FING.items():
    c=crv(f,np.linspace(0,1,15)); FC[k]=c; r=np.interp(np.linspace(0,1,15),[0,.08,.45,.5,.55,1],[.060,.046,.033,.045,.031,.018]); 
    for i in range(14): w(f'f{k}{"a" if i<7 else "b"}L',tuple(c[i]),r[i],tuple(c[i+1]),r[i+1],k=.012)
# ---------------------------------------------------------------- distance field
def pack(P): return tuple(np.array(x,float) for x in zip(*[(q[1],q[3],(q[2],q[4],q[5]),q[6]) for q in P]))+(np.array([q[7] for q in P]),)
@nb.njit(fastmath=True)
def cone(px,py,pz,a,b,r,s):
    sx,sy,sz=s; ux=(px-a[0])/sx;uy=(py-a[1])/sy;uz=(pz-a[2])/sz; bx=(b[0]-a[0])/sx;by=(b[1]-a[1])/sy;bz=(b[2]-a[2])/sz
    # flattening is taken about the primitive's own axis position
    t=(ux*bx+uy*by+uz*bz)/(bx*bx+by*by+bz*bz+1e-12); t=0. if t<0 else(1. if t>1 else t)
    dx=ux-bx*t;dy=uy-by*t;dz=uz-bz*t; return (math.sqrt(dx*dx+dy*dy+dz*dz)-(r[0]+(r[1]-r[0])*t))*min(sx,1.)
@nb.njit(fastmath=True)
def fld(x,y,z,A,Bp,Rr,S,O):
    d=9.
    for i in range(len(A)):
        e=cone(x,y,z,A[i],Bp[i],Rr[i],S[i]); k=Rr[i,2]
        if O[i]==0:
            h=max(k-abs(d-e),0.)/k; d=min(d,e)-h*h*h*k/6
        else:
            h=max(k-abs(d+e),0.)/k; d=max(d,-e)+h*h*h*k/6
    return d
@nb.njit(parallel=True,fastmath=True)
def many(P,A,Bp,Rr,S,O):
    o=np.empty(len(P),np.float32)
    for i in nb.prange(len(P)): o[i]=fld(P[i,0],P[i,1],P[i,2],A,Bp,Rr,S,O)
    return o
@nb.njit(parallel=True,fastmath=True)
def volume(lo,h,n0,n1,n2,A,Bp,Rr,S,O,c):
    D=np.empty((n0,n1,n2),np.float32)
    for bi in nb.prange((n0+c-1)//c):
        for bj in range((n1+c-1)//c):
            for bk in range((n2+c-1)//c):
                i0,j0,k0=bi*c,bj*c,bk*c; x,y,z=lo[0]+(i0+c/2)*h,lo[1]+(j0+c/2)*h,lo[2]+(k0+c/2)*h; m=fld(x,y,z,A,Bp,Rr,S,O); far=abs(m)>c*h*1.6
                if not far:                                         # only the pieces close enough to shape this block
                    n=0; q=np.empty(len(A),np.int64)
                    for i in range(len(A)):
                        if cone(x,y,z,A[i],Bp[i],Rr[i],S[i])<abs(m)+c*h*1.9+Rr[i,2]*1.5: q[n]=i; n+=1
                    q=q[:n]; a_,b_,r_,s_,o_=A[q],Bp[q],Rr[q],S[q],O[q]
                for i in range(i0,min(n0,i0+c)):
                    for j in range(j0,min(n1,j0+c)):
                        for k in range(k0,min(n2,k0+c)): D[i,j,k]=m if far else fld(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h,a_,b_,r_,s_,o_)
    return D
def mesh(P,h,lo=None,hi=None):
    K=pack(P); pts=np.vstack([K[0],K[1]]); R=K[2][:,:2].max()+.04
    lo=pts.min(0)-R if lo is None else V(*lo); hi=pts.max(0)+R if hi is None else V(*hi); n=((hi-lo)/h).astype(int)+2
    D=volume(lo,h,*n,*K,8); v,f,_,_=marching_cubes(D,0,spacing=(h,)*3); return (v+lo).astype('f8'),f,K
set_eye()
if __name__=='__main__':
    import time,pickle,sys; t=time.time(); GR=float(sys.argv[1]) if len(sys.argv)>1 else .0085      # grid size: .013 for a quick draft
    v,f,K=mesh(PR,GR); print('body',len(v),len(f),v.min(0),v.max(0),time.time()-t)
    wv,wf,KW=mesh(PW,GR); print('wing',len(wv),len(wf),time.time()-t)
    np.savez('build/dragon/shape.npz',v=v,f=f,wv=wv,wf=wf); pickle.dump(dict(PR=PR,PW=PW,B=B,NAMES=NAMES,CLAWS=CLAWS,FC=FC,EYE=EYE),open('build/dragon/shape.pkl','wb'))
