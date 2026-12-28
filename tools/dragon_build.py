"""Dragon, stage 2: light mesh, UVs, painted scales, horns, wing skin, saddle, skeleton. python3 tools/dragon_build.py [texture size]"""
import sys,time,pickle,math; sys.path.insert(0,'tools')
from kit import *
import dragon_shape as ds, numba as nb, xatlas
from scipy.spatial import cKDTree
from PIL import Image
T0=time.time(); say=lambda *a:print(f'[{time.time()-T0:5.0f}s]',*a,flush=True)
TS=int(sys.argv[1]) if len(sys.argv)>1 else 2048; LITE=len(sys.argv)>2; OUT='build/dragon_lite/' if LITE else 'build/dragon/'; rg=np.random.default_rng(7)
D=np.load(OUT+'shape.npz'); K=pickle.load(open(OUT+'shape.pkl','rb')); NAMES=K['NAMES']; BI={n:i for i,n in enumerate(NAMES)}; PRk=ds.pack(K['PR'])
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
b2g=lambda p:np.stack([p[...,0],p[...,2],-p[...,1]],-1); nrm=lambda a:a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12)
def fast(n,v,f,m=None):
    me=bpy.data.meshes.new(n); me.vertices.add(len(v)); me.vertices.foreach_set('co',g2b(v).ravel().astype('f')); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index',np.asarray(f).ravel().astype('i')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,len(f)*3,3)); me.update(calc_edges=True); me.validate(); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new(n,me); S.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def geo(o):
    me=o.data; n=len(me.vertices); c=np.empty(n*3); me.vertices.foreach_get('co',c); q=np.empty(n*3); me.vertices.foreach_get('normal',q); f=np.empty(len(me.polygons)*3,'i'); me.loops.foreach_get('vertex_index',f); return b2g(c.reshape(-1,3)),b2g(q.reshape(-1,3)),f.reshape(-1,3)
def smooth(v,f,it,keep):
    n=len(v); a=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); a=np.concatenate([a,a[:,::-1]]); cnt=np.bincount(a[:,0],minlength=n)[:,None]
    for i in range(it):
        for l in(.55,-.57):
            m=np.stack([np.bincount(a[:,0],v[a[:,1],c],n) for c in range(v.shape[1])],1)/cnt; v=v+(m-v)*l*keep
    return v
def deci(v,f,target,wt=None):
    o=fast('t',v,f); m=o.modifiers.new('d','DECIMATE'); m.ratio=target/len(f); apply(o); r=geo(o); bpy.data.objects.remove(o); return r
v,f=D['v'],D['f']; hd=np.clip((v[:,2]-1.75)/.25,0,1)*(v[:,1]>2.2); v=smooth(v,f,14,(1-hd*.93)[:,None])
fh=(hd[f].mean(1)>.5); v1,n1,f1=deci(v,f,28500 if LITE else 64000); wv,wn,wf=deci(smooth(D['wv'],D['wf'],3,1),D['wf'],4600 if LITE else 7500); say('decimated',len(f1),len(wf))
# ---- one skin: body + both wing arms
PWk=ds.pack(K['PW']); mir=lambda n:n[:-1]+'R'
def rules(P,Kp,pts):                                                      # bone weights and "towards the tail/toe" direction from the sculpt primitives
    n=len(pts); W=np.zeros((n,len(NAMES))); F=np.zeros((n,3)); FW=np.zeros(n)+1e-9
    for i,q in enumerate(P):
        if q[7]: continue
        d=cones(pts,*[Kp[j][i] for j in range(4)]); nm=NAMES[q[0]]; wid=.030 if nm in('head','jaw') else (.016 if nm[0]=='f' and nm[1] in'1234t' or nm[:2]=='ht' else .045)
        w=np.exp(-np.maximum(d,-.02)/wid); W[:,q[0]]=np.maximum(W[:,q[0]],w)
        a=q[3]-q[1]; a=a/(np.linalg.norm(a)+1e-9)
        if nm.startswith('neck'): a=-a if a[1]>0 else a
        elif nm in('head','jaw'): a=V([0,.2,-1.])
        elif nm in('chest','spine','root'): a=V([0,-.06,-1.])
        ww=np.exp(-np.maximum(d,0)/.03); F+=ww[:,None]*a; FW+=ww
    return W,F/FW[:,None]
@nb.njit(parallel=True)
def cones(P,a,b,r,s):
    o=np.empty(len(P))
    for i in nb.prange(len(P)): o[i]=ds.cone(P[i,0],P[i,1],P[i,2],a,b,r,s)
    return o
W1,F1=rules(K['PR'],PRk,v1); W2,F2=rules(K['PW'],PWk,wv); W1/=W1.sum(1,keepdims=True)+1e-12; W2/=W2.sum(1,keepdims=True)+1e-12
W1=np.clip(smooth(W1,f1,1,0)*1,0,1)
def soft(W,f,it):
    n=len(W); a=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); a=np.concatenate([a,a[:,::-1]]); import scipy.sparse as sp; M=sp.csr_matrix((np.ones(len(a)),(a[:,0],a[:,1])),(n,n)); M=sp.diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1))@M
    for i in range(it): W=.5*W+.5*(M@W)
    return W
W1=soft(W1,f1,7); W2=soft(W2,wf,4)
W3=W2.copy()
for n in NAMES:
    if n[-1]=='L' and mir(n) in BI: W3[:,BI[mir(n)]]=W2[:,BI[n]]; W3[:,BI[n]]=0
X=V([-1,1,1]); vv=np.vstack([v1,wv,wv*X]); nn=nrm(np.vstack([n1,wn,wn*X])); FL=np.vstack([F1,F2,F2*X]); WW=np.vstack([W1,W2,W3]); ff=np.vstack([f1,wf+len(v1),wf[:,::-1]+len(v1)+len(wv)]); part=np.r_[np.zeros(len(v1)),np.ones(len(wv)*2)]
# ---- spine curve: arc length, belly side
tl=ds.crv(ds.TAIL,np.linspace(1,0,120)); nk=ds.crv(ds.NECK,np.linspace(0,1,90)); hdp=np.array([ds.H((0,-.02,z)) for z in np.linspace(.03,.5,30)]); SP=np.vstack([tl,nk,hdp]); g=np.r_[0,np.cumsum(np.linalg.norm(np.diff(SP,axis=0),axis=1))]; ss=np.linspace(0,g[-1],900); SP=np.stack([np.interp(ss,g,SP[:,i]) for i in range(3)],1); TG=nrm(np.gradient(SP,axis=0)); UP=nrm(np.cross(TG,V([1.,0,0]))); UP*=np.sign(UP[:,1:2]+1e-9)
arc_i=cKDTree(SP).query(vv)[1]; arc=ss[arc_i]
limb=np.array([1. if (n[-1] in'LR') else 0. for n in NAMES]); LB=np.clip(WW@limb*1.4,0,1)
dn=-(nn*UP[arc_i]).sum(1); rel=vv-SP[arc_i]; low=-(rel*UP[arc_i]).sum(1); arc=arc+np.clip((rel*TG[arc_i]).sum(1),-.02,.02)-.75*np.clip(low-.20,0,1)
rad=np.linalg.norm(rel,axis=1)+1e-6; belly=np.clip((np.where(rel[:,1]>-9,low/rad,0)-.60)/.16,0,1)*np.clip((dn-.35)/.25,0,1)*(1-LB)*(1-np.clip((WW[:,BI['head']]+WW[:,BI['jaw']])*1.6-.2,0,1))
back=np.clip((-low/rad+.1)/.9,0,1)*(1-LB)
# head-local coordinates, mouth lining
def unH(p): q=p-ds.HO; c,s=math.cos(ds.HP),math.sin(ds.HP); return np.stack([q[:,0]/ds.HX,q[:,1]*c+q[:,2]*-s*-1*0+0,q[:,2]],1)
c_,s_=math.cos(ds.HP),math.sin(ds.HP); RH=np.array([[1,0,0],[0,c_,s_],[0,-s_,c_]])                 # local->game is (x, y c - z s, z c + y s)
toH=lambda p:np.stack([p[:,0]/ds.HX,p[:,1]*c_+p[:,2]*s_,-p[:,1]*s_+p[:,2]*c_],1)
hp=toH(vv-ds.HO)/ds.HS; hn=toH(nn); cj,sj=math.cos(ds.JA),math.sin(ds.JA); jp=hp-V(ds.JO); jp=np.stack([jp[:,0],jp[:,1]*cj+jp[:,2]*sj,-jp[:,1]*sj+jp[:,2]*cj],1)+V(ds.JO); jn=np.stack([hn[:,0],hn[:,1]*cj+hn[:,2]*sj,-hn[:,1]*sj+hn[:,2]*cj],1)
st=lambda a,b,x:np.clip((x-a)/(b-a),0,1)
near=(WW[:,BI['head']]+WW[:,BI['jaw']])>.45
gw=np.interp(hp[:,2],[0,.1,.3,.47,.5],[.075,.066,.050,.030,.012]); up_in=st(.05,.35,-hn[:,1])*st(0,.012,gw-np.abs(hp[:,0]))*st(-.030,-.052,hp[:,1])*(hp[:,2]>-.04)*st(.49,.46,hp[:,2])
lo_in=st(.05,.35,jn[:,1])*st(-.004,.008,gw*.98-np.abs(jp[:,0]))*st(-.004,-.05,jp[:,1])*(jp[:,2]>-.02)
isj=WW[:,BI['jaw']]>WW[:,BI['head']]; mouth=np.where(near,np.where(isj,lo_in,up_in),0); mouth=np.maximum(mouth,near*((np.abs(hp[:,0])<.045)&(hp[:,2]>-.06)&(hp[:,2]<.09)&(hp[:,1]<-.03)&(hn[:,2]>.3)&(dn<.9)&(hp[:,1]>-.12)))
mouth=soft(mouth[:,None].astype(float),ff,2)[:,0]
# scale size
def rad_of(vv):
    r=np.zeros(len(NAMES))+.034
    for n,i in BI.items():
        r[i]=dict(head=.0165,jaw=.0145,chest=.048,spine=.046,root=.046).get(n,r[i])
        if n.startswith('neck'): r[i]=.029+.0036*(5-int(n[4]))
        if n.startswith('tail'): r[i]=.044-.0034*int(n[4])
        b=n[:-1]
        if n[-1] in'LR': r[i]={'fu':.037,'hu':.041,'fl':.029,'hl':.031,'ff':.022,'hf':.023,'ft':.014,'ht':.014,'wa':.026,'wb':.020,'wc':.015}.get(b,.0105)
    return r
SR=WW@rad_of(vv)*(1-.25*(1-back)*(1-LB)); SR=np.where(near,SR*np.interp(hp[:,2],[-.1,.05,.2,.5],[1.25,1.15,.9,.72]),SR)
# ---- ambient occlusion from the distance field
allk=tuple(np.concatenate([PRk[j],PWk[j]*(1 if j>1 else 1)]) for j in range(4))+(np.concatenate([PRk[4],PWk[4]]),)
ao=np.ones(len(vv))
for d,w in((.03,.35),(.08,.4),(.2,.45)): ao*=1-w*np.clip(1-ds.many(vv*np.where(vv[:,:1]*0+part[:,None]>0,np.sign(vv[:,:1])*V([1,0,0])+V([0,1,1]),1)+nn*d,*allk)/d,0,1)
# ---- UVs
at=xatlas.Atlas(); at.add_mesh(vv.astype('f4'),ff.astype('u4'),nn.astype('f4')); co=xatlas.ChartOptions(); co.max_iterations=1; co.max_cost=3.0; po=xatlas.PackOptions(); po.resolution=2048; po.padding=5; po.bilinear=True; at.generate(co,po); vm,fi,uv=at[0]; say('uv charts',at.chart_count,'use',at.utilization)
sz=uv.max(0).max(); uv=uv/sz; print(uv.min(0),uv.max(0))
A={k:a[vm] for k,a in dict(p=vv,n=nn,fl=FL,arc=arc[:,None],be=belly[:,None],ba=back[:,None],mo=mouth[:,None],sr=SR[:,None],ao=ao[:,None],lb=LB[:,None],hp=np.where(near[:,None],hp,9),wing=part[:,None]).items()}
keys=list(A); Wd=[A[k].shape[1] for k in keys]; AT=np.hstack([A[k] for k in keys]).astype('f4'); off=np.r_[0,np.cumsum(Wd)]
@nb.njit(parallel=True)
def raster(uv,fi,AT,N):
    I=np.full((N,N),-1,np.int32); 
    for t in range(len(fi)):
        a,b,c=uv[fi[t,0]]*N-.5,uv[fi[t,1]]*N-.5,uv[fi[t,2]]*N-.5; den=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if den==0: continue
        for y in range(max(0,int(min(a[1],b[1],c[1]))-1),min(N,int(max(a[1],b[1],c[1]))+3)):
            for x in range(max(0,int(min(a[0],b[0],c[0]))-1),min(N,int(max(a[0],b[0],c[0]))+3)):
                w1=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/den; w2=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/den; w0=1-w1-w2; e=-.75/max(1.,math.sqrt(abs(den)))
                if w0>=0 and w1>=0 and w2>=0: I[y,x]=t
                elif I[y,x]<0 and w0>e and w1>e and w2>e: I[y,x]=t
    return I
@nb.njit(parallel=True)
def interp(yx,I,uv,fi,AT,N):
    o=np.empty((len(yx),AT.shape[1]),np.float32)
    for i in nb.prange(len(yx)):
        y,x=yx[i]; t=I[y,x]; a,b,c=uv[fi[t,0]]*N-.5,uv[fi[t,1]]*N-.5,uv[fi[t,2]]*N-.5; den=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        w1=((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/den; w2=((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/den
        for k in range(AT.shape[1]): o[i,k]=AT[fi[t,0],k]*(1-w1-w2)+AT[fi[t,1],k]*w1+AT[fi[t,2],k]*w2
    return o
uv64=uv.astype('f8'); fi=fi.astype('i8'); I=raster(uv64,fi,AT,TS); yx=np.argwhere(I>=0); Q=interp(yx,I,uv64,fi,AT,TS); tx={k:Q[:,off[i]:off[i+1]] for i,k in enumerate(keys)}; tx={k:(a if a.shape[1]>1 else a[:,0]) for k,a in tx.items()}
ea=np.linalg.norm(np.cross(A['p'][fi[:,1]]-A['p'][fi[:,0]],A['p'][fi[:,2]]-A['p'][fi[:,0]]),axis=1); eu=uv64[fi]; eu=np.abs(np.cross(np.c_[eu[:,1]-eu[:,0],np.zeros(len(eu))],np.c_[eu[:,2]-eu[:,0],np.zeros(len(eu))])[:,2]); px=math.sqrt(ea.sum()/eu.sum())/TS; say('texels',len(yx),'texel mm',px*1000,'area m2',ea.sum()/2)
# ---- scatter scales over the skin, spacing varies by body region
P3=vv[ff]; ar=np.linalg.norm(np.cross(P3[:,1]-P3[:,0],P3[:,2]-P3[:,0]),axis=1); srf=SR[ff].mean(1); pr=ar/srf**2; M=int((pr.sum()/2)*4); t=rg.choice(len(ff),M,p=pr/pr.sum()); u=rg.random((M,2)); u=np.where(u.sum(1,keepdims=True)>1,1-u,u); bw=np.c_[1-u.sum(1),u]
cp=(P3[t]*bw[:,:,None]).sum(1); cr=(SR[ff[t]]*bw).sum(1); cn=nrm((nn[ff[t]]*bw[:,:,None]).sum(1))
@nb.njit
def pick(ptr,idx,rad,p):
    n=len(rad); ok=np.ones(n,np.uint8)
    for i in range(n):
        if ok[i]:
            for q in range(ptr[i],ptr[i+1]):
                j=idx[q]
                if j>i:
                    d=0.
                    for c in range(3): d+=(p[i,c]-p[j,c])**2
                    if d<(.66*(rad[i]+rad[j]))**2*.9: ok[j]=0
    return ok
nbh=cKDTree(cp).query_ball_point(cp,cr*1.75,workers=4); ptr=np.r_[0,np.cumsum([len(x) for x in nbh])]; idx=np.concatenate([np.asarray(x,'i8') for x in nbh]); ok=pick(ptr,idx,cr,cp)>0; cp,cr,cn=cp[ok],cr[ok],cn[ok]; jit=rg.random((len(cp),3)); say('scales',len(cp))
@nb.njit(parallel=True,fastmath=True)
def scales(p,n,fl,nbr,cp,cr,cn,jit):
    N=len(p); H=np.zeros(N,np.float32); ID=np.zeros(N,np.int32); ED=np.zeros(N,np.float32)
    for i in nb.prange(N):
        nx,ny,nz=n[i]; fx,fy,fz=fl[i]; d=fx*nx+fy*ny+fz*nz; fx-=d*nx;fy-=d*ny;fz-=d*nz; L=math.sqrt(fx*fx+fy*fy+fz*fz)+1e-6; fx/=L;fy/=L;fz/=L; sx=ny*fz-nz*fy;sy=nz*fx-nx*fz;sz=nx*fy-ny*fx
        best=-1.;bi=nbr[i,0];be=0.
        for q in range(nbr.shape[1]):
            j=nbr[i,q]
            if cn[j,0]*nx+cn[j,1]*ny+cn[j,2]*nz<.15: continue
            r=cr[j]; rx=p[i,0]-cp[j,0];ry=p[i,1]-cp[j,1];rz=p[i,2]-cp[j,2]; a=(rx*fx+ry*fy+rz*fz)/r; b=(rx*sx+ry*sy+rz*sz)/r
            taper=1.02-.34*max(a,0.)**1.5; rho=math.sqrt((a/1.38)**2+(b/max(taper,.2)/1.04)**2)
            if rho<1.:
                e=1-rho; rim=min(e/.16,1.); h=(.40+.42*a+.42*(jit[j,0]-.5))*(rim*(2-rim))+.26*math.exp(-(b/.17)**2)*rim*(1-.4*abs(a)); 
                if h>best: best=h;bi=j;be=rim
        H[i]=max(best,0.)*cr[bi]; ID[i]=bi; ED[i]=be if best>0 else 0.
    return H,ID,ED
kt=cKDTree(cp); nbr=np.concatenate([kt.query(tx['p'][s:s+400000],k=14,workers=4)[1] for s in range(0,len(yx),400000)]).astype('i4'); H_,ID,ED=scales(tx['p'].astype('f8'),tx['n'].astype('f8'),tx['fl'].astype('f8'),nbr,cp,cr,cn,jit); say('scales painted')
@nb.njit(parallel=True)
def fbm(p,f,o):
    out=np.zeros(len(p),np.float32)
    def hsh(a,b,c):
        h=(a*374761393+b*668265263+c*1274126177)&0xffffffff; h=((h^(h>>13))*1103515245)&0xffffffff; return ((h^(h>>16))&0xffff)/65535.
    for i in nb.prange(len(p)):
        s=0.;am=.5;ff=f
        for q in range(o):
            x,y,z=p[i,0]*ff+100,p[i,1]*ff+100,p[i,2]*ff+100; X=int(math.floor(x));Y=int(math.floor(y));Z=int(math.floor(z)); u=x-X;v=y-Y;w=z-Z; u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w); r=0.
            for dx in range(2):
                for dy in range(2):
                    for dz in range(2): r+=(u if dx else 1-u)*(v if dy else 1-v)*(w if dz else 1-w)*hsh(X+dx,Y+dy,Z+dz)
            s+=am*r;am*=.5;ff*=2.03
        out[i]=s/(1-.5**o)
    return out
p=tx['p'].astype('f8'); n1_=fbm(p,2.2,4); n2_=fbm(p,34.,4); n3_=fbm(p,170.,2); mix=lambda a,b,t:a+(b-a)*np.clip(t,0,1)[:,None]
# belly plates
pw=np.interp(tx['arc'],[0,3.0,4.6,5.6,7.4,8.2],[.035,.085,.125,.115,.060,.045]); 
ag=np.linspace(0,9,3000); cum=np.r_[0,np.cumsum(np.diff(ag)/np.interp(ag[:-1],[0,3.0,4.6,5.6,7.4,8.2],[.035,.085,.125,.115,.060,.045]))]; ph=np.interp(tx['arc'],ag,cum); fr=ph-np.floor(ph); pl=np.minimum(fr/.10,1)*np.minimum((1-fr)/.04,1); BH=(pl*(1.05-.55*fr)+.10*n2_)*pw*.11; pid=np.floor(ph).astype(int)%512
be=np.clip(tx['be']*1.0,0,1); be=be*be*(3-2*be); mo=np.clip(tx['mo']*1.3-.15,0,1); 
h_=H_*(.62+.30*n2_); h_=h_*(1-be)+BH*be; crk=np.clip(1-np.abs(fbm(p,9.,4)-.5)*22,0,1)*be; h_=h_-crk*.004+(n2_-.5)*.0034+(n3_-.5)*.0018; hz=tx['hp'][:,2]; h_=h_*(1-mo)+mo*(.0022*np.sin(hz*150)*(np.abs(hz)<1)+(n2_-.5)*.003)
# neck folds
# ---- colour (linear)
j1,j2=jit[ID,1],jit[ID,2]; ba=tx['ba']; lb=tx['lb']; C=mix(np.tile(V([.098,.070,.050]),(len(p),1)),V([.040,.035,.031]),ba*1.4-.15+(n1_-.5)*1.3); C=mix(C,V([.046,.039,.033]),lb*.75)
band=np.clip((np.sin(tx['arc']*7.5+n1_*5)-.25)*1.6,0,1)*ba*(1-lb); C=mix(C,V([.110,.060,.036]),band*.35); C=mix(C,V([.13,.055,.026]),np.clip((n1_-.58)*5,0,1)*.40*(1-ba*.6))
C=C*(.62+.85*j1)[:,None]; C=mix(C,V([.205,.165,.120]),(ED>.02)*np.clip((.62-ED)/.5,0,1)*.50*(.4+j2)); C=C*V([.92,.90,.90]); C=C*mix(np.full((len(p),1),.22),V([1.]),np.clip(ED*2.2,0,1))
CB=V([.285,.190,.115])*(.75+.5*rg.random(512)[pid])[:,None]*(.62+.6*n2_)[:,None]; CB=mix(CB,V([.17,.045,.022]),np.interp(tx['arc'],[5.4,6.4,7.8],[0,.35,.8])*.75); CB=CB*.80*(.22+.78*np.minimum(pl*1.3,1))[:,None]*(1-.55*crk)[:,None]; C=mix(C,CB,be)
hx=tx['hp']; hm=(np.abs(hx[:,2])<2)*1.; mz=hm*np.clip((hx[:,2]-.10)/.16,0,1)*np.clip((.075-hx[:,1])/.06,0,1); C=mix(C,V([.165,.068,.032])*(.6+.8*n2_)[:,None],mz*.62); C=mix(C,V([.030,.024,.022]),hm*np.clip((hx[:,2]-.40)/.10,0,1)*.6)
eyeD=np.sqrt((hx[:,1]-.044)**2+(hx[:,2]-.158)**2); C=mix(C,V([.012,.006,.005]),hm*np.clip((.052-eyeD)/.02,0,1)*.8)
C=C*(1+.10*hm)[:,None]; CM=mix(np.tile(V([.30,.055,.045]),(len(p),1)),V([.05,.008,.008]),np.clip((.16-hz)/.16,0,1)*(np.abs(hz)<1)); C=mix(C,CM*(.7+.6*n2_)[:,None],mo)
C=C*(.55+.45*tx['ao'])[:,None]*(.80+.4*n3_)[:,None]
RO=np.clip(.58+.26*(1-ED)+.16*(n2_-.5)+.10*j2,.2,1); RO=RO*(1-be)+be*.50; RO=RO*(1-mo)+mo*.26
# ---- to images
def img(vals,fill=0.):
    a=np.full((TS,TS)+vals.shape[1:],fill,'f4'); a[yx[:,0],yx[:,1]]=vals; return a
from scipy.ndimage import distance_transform_edt
ind=distance_transform_edt(I<0,return_distances=False,return_indices=True); dil=lambda a:a[ind[0],ind[1]]
HI=dil(img(h_)); m=I>=0
def grad(a,ax):
    f=np.roll(a,-1,ax);b=np.roll(a,1,ax);mf=np.roll(m,-1,ax);mb=np.roll(m,1,ax); return np.where(mf&mb,(f-b)/2,np.where(mf,f-a,np.where(mb,a-b,0)))/px
NX=-grad(HI,1); NY=-grad(HI,0); Z=np.ones_like(NX); NM=np.stack([NX,NY,Z],-1); NM/=np.linalg.norm(NM,axis=-1,keepdims=True); NM=dil(NM)          # row index grows with v
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055)
sv=lambda a,n:Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1')[::-1]).save(OUT+n)
cav=np.clip(.45+.55*np.clip(ED*1.6,0,1),0,1)*(1-be)+be*(.5+.5*pl); sv(dil(img(srgb(C))),'skin_col.png'); sv(NM*.5+.5,'skin_nrm.png'); sv(dil(img(np.stack([cav*tx['ao'],RO,np.zeros(len(RO))],1))),'skin_orm.png'); say('skin textures')
pickle.dump(dict(p=A['p'],n=A['n'],f=fi,uv=uv,W=WW[vm],SP=SP,UP=UP,TG=TG,ss=ss,px=px),open(OUT+'skin.pkl','wb')); say('done')
