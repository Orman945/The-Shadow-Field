# Simulates a small real flame (hot gas rising, burning out and curling, in 3D) and saves it as a sheet of moving pictures.
#   python3 tools/fire/flame.py [frames] [out.webp]
import sys,time,numpy as np
from numba import njit,prange
from PIL import Image
FR=int(sys.argv[1]) if len(sys.argv)>1 else 80; OUT=sys.argv[2] if len(sys.argv)>2 else 'assets/castle/flame.webp'
NX,NY,NZ=96,176,56; DX=.55/NY; FPS=48; SUB=2; CONF=5.; BURN=3.6; BUOY=22.; COOL=1.6; WAVE=2.2; PULL=4.5; GUST=5.; DT=1/FPS/SUB; WARM=.9; COLS=10
S=(NX,NY,NZ); u,v,w,p=[np.zeros(S,np.float32) for _ in range(4)]; T=np.zeros(S,np.float32); v+=.35; Y=np.zeros(S,np.float32) # Y: 1 = just lit, 0 = burnt out
rng=np.random.default_rng(4)
@njit(fastmath=True)
def samp(f,x,y,z):
    nx,ny,nz=f.shape; x=min(max(x,0.),nx-1.001); y=min(max(y,0.),ny-1.001); z=min(max(z,0.),nz-1.001); i=int(x);j=int(y);k=int(z);a=x-i;b=y-j;c=z-k
    return ((f[i,j,k]*(1-a)+f[i+1,j,k]*a)*(1-b)+(f[i,j+1,k]*(1-a)+f[i+1,j+1,k]*a)*b)*(1-c)+((f[i,j,k+1]*(1-a)+f[i+1,j,k+1]*a)*(1-b)+(f[i,j+1,k+1]*(1-a)+f[i+1,j+1,k+1]*a)*b)*c
@njit(parallel=True,fastmath=True)
def adv(f,u,v,w,s): # carried by the wind, with a correction step that keeps the detail
    nx,ny,nz=f.shape; a=np.empty_like(f); o=np.empty_like(f)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz): a[i,j,k]=samp(f,i-u[i,j,k]*s,j-v[i,j,k]*s,k-w[i,j,k]*s)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                x=i-u[i,j,k]*s;y=j-v[i,j,k]*s;z=k-w[i,j,k]*s; r=a[i,j,k]+.5*(f[i,j,k]-samp(a,i+u[i,j,k]*s,j+v[i,j,k]*s,k+w[i,j,k]*s))
                I=min(max(int(x),0),nx-2);J=min(max(int(y),0),ny-2);K=min(max(int(z),0),nz-2);lo=1e9;hi=-1e9
                for d in range(8):
                    q=f[I+(d&1),J+((d>>1)&1),K+(d>>2)]; lo=min(lo,q);hi=max(hi,q)
                o[i,j,k]=min(max(r,lo),hi)
    return o
# speeds live on the faces between cells: u[i] is between i-1 and i. This keeps the gas smooth.
def back(a,x): return np.concatenate([a.take([0],x),a.take(range(a.shape[x]-1),x)],x)
def fore(a,x): return np.concatenate([a.take(range(1,a.shape[x]),x),a.take([-1],x)],x)
def mid(a,x): return .5*(a+fore(a,x))
def face(a,x): return .5*(a+back(a,x))
@njit(parallel=True,fastmath=True)
def curl(u,v,w,dx,conf): # u,v,w in the middle of the cells; gives back the push that keeps small whirls alive
    nx,ny,nz=u.shape; O=np.zeros((3,nx,ny,nz),np.float32);m=np.zeros_like(u);F=np.zeros((3,nx,ny,nz),np.float32);h=.5/dx
    for i in prange(1,nx-1):
        for j in range(1,ny-1):
            for k in range(1,nz-1):
                a=h*((w[i,j+1,k]-w[i,j-1,k])-(v[i,j,k+1]-v[i,j,k-1]));b=h*((u[i,j,k+1]-u[i,j,k-1])-(w[i+1,j,k]-w[i-1,j,k]));c=h*((v[i+1,j,k]-v[i-1,j,k])-(u[i,j+1,k]-u[i,j-1,k]))
                O[0,i,j,k]=a;O[1,i,j,k]=b;O[2,i,j,k]=c;m[i,j,k]=np.sqrt(a*a+b*b+c*c)
    for i in prange(1,nx-1):
        for j in range(1,ny-1):
            for k in range(1,nz-1):
                x=m[i+1,j,k]-m[i-1,j,k];y=m[i,j+1,k]-m[i,j-1,k];z=m[i,j,k+1]-m[i,j,k-1];e=conf*dx/(np.sqrt(x*x+y*y+z*z)+1.);a=O[0,i,j,k];b=O[1,i,j,k];c=O[2,i,j,k]
                F[0,i,j,k]=e*(y*c-z*b);F[1,i,j,k]=e*(z*a-x*c);F[2,i,j,k]=e*(x*b-y*a)
    return F
@njit(parallel=True,fastmath=True)
def project(u,v,w,p,Y,dx,puff,it):
    nx,ny,nz=u.shape; d=np.zeros_like(u)
    for i in prange(1,nx-1):
        for j in range(1,ny-1):
            for k in range(1,nz-1): d[i,j,k]=dx*(u[i+1,j,k]-u[i,j,k]+v[i,j+1,k]-v[i,j,k]+w[i,j,k+1]-w[i,j,k])-dx*dx*(puff if Y[i,j,k]>.75 else 0.)
    for n in range(it):
        for c in range(2):
            for i in prange(1,nx-1):
                for j in range(1,ny-1):
                    for k in range(1+((i+j+c)&1),nz-1,2): p[i,j,k]+=1.8*((p[i+1,j,k]+p[i-1,j,k]+p[i,j+1,k]+(p[i,j-1,k] if j>1 else p[i,j,k])+p[i,j,k+1]+p[i,j,k-1]-d[i,j,k])/6-p[i,j,k])
    h=1/dx
    for i in prange(1,nx):
        for j in range(1,ny):
            for k in range(1,nz):
                u[i,j,k]-=h*(p[i,j,k]-p[i-1,j,k]);w[i,j,k]-=h*(p[i,j,k]-p[i,j,k-1])
                if j>1: v[i,j,k]-=h*(p[i,j,k]-p[i,j-1,k])
@njit(parallel=True,fastmath=True)
def show(Y): # light comes from the thin skin where gas meets air, and a little from inside
    nx,ny,nz=Y.shape;o=np.zeros((nx,ny),np.float32)
    for i in prange(1,nx-1):
        for j in range(1,ny-1):
            q=0.
            for k in range(1,nz-1):
                y=(2*Y[i,j,k]+Y[i-1,j,k]+Y[i+1,j,k]+Y[i,j-1,k]+Y[i,j+1,k]+Y[i,j,k-1]+Y[i,j,k+1])/8
                if y>.02: q+=np.exp(-((y-.24)/.13)**2)*min(1.,y/.12)+.10*y
            o[i,j]=q
    return o/6
X,Zz=np.meshgrid((np.arange(NX)-NX/2)/NX,(np.arange(NZ)-NZ/2)/NX,indexing='ij')
spots=[(-.20+.067*q,rng.uniform(-.10,.10),rng.uniform(.045,.085),rng.uniform(0,6.28),rng.uniform(6,15)) for q in range(7)]
def burner(t): # a few restless spots along a plate, each lit most of the time
    f=np.zeros((NX,NZ),np.float32)
    for x,z,r,a,o in spots:
        r2=r*(.72+.42*np.sin(o*t+a)); f=np.maximum(f,np.clip(1.6-((X-x-.05*np.sin(o*.6*t+a*2))**2+(Zz-z)**2)/max(r2,.004)**2,0,1)*(r2>.004))
    return f
# the air around is drawn in from the sides and pulled up, which stretches the flames into tongues
A=PULL; SX=(-A/2*DX*(np.arange(NX)-NX/2)).astype(np.float32)[:,None,None]; SY=(A*DX*np.arange(NY)).astype(np.float32)[None,:,None]; SZ=(-A/2*DX*(np.arange(NZ)-NZ/2)).astype(np.float32)[None,None,:]
import scipy.ndimage as nd
def gust(): # a small random push that never repeats, so no two tongues are alike
    f=nd.zoom(rng.normal(size=(8,13,6)),(NX/8,NY/13,NZ/6),order=1).astype(np.float32); return f[:NX,:NY,:NZ]
gu,gw=gust(),gust()
t=0.;t0=time.time();shots=[];n=int((WARM+(FR+10)/FPS)/DT);s=DT/DX
for q in range(n):
    f=burner(t)
    for j in range(2,6): Y[:,j,:]=np.maximum(Y[:,j,:],f); T[:,j,:]=np.maximum(T[:,j,:],f); v[:,j,:]=v[:,j,:]*(1-f)+f*.45
    uc,vc,wc=mid(u,0),mid(v,1),mid(w,2); F=curl(uc,vc,wc,DX,CONF); jy=np.arange(NY)
    g=(np.sin(t*7+jy*.05)*WAVE+np.sin(t*17-jy*.09)*WAVE*.9)*np.linspace(0,1,NY)
    if q%8==0: gu,gw=.6*gu+.8*gust(),.6*gw+.8*gust()
    u+=DT*GUST*gu; w+=DT*GUST*gw
    u+=(DT*(face(F[0],0)+g[None,:,None])).astype(np.float32); v+=DT*(face(F[1],1)+BUOY*face(T,1)); w+=DT*face(F[2],2)
    project(u,v,w,p,Y,DX,4.,30); uc,vc,wc=mid(u,0)+SX,mid(v,1)+SY,mid(w,2)+SZ; ua,va,wa=u+SX,v+SY,w+SZ
    y2=adv(Y,uc,vc,wc,s);T=(adv(T,uc,vc,wc,s)*(1-COOL*DT)).astype(np.float32)
    un=adv(u,ua,face(vc,0),face(wc,0),s);vn=adv(v,face(uc,1),va,face(wc,1),s);wn=adv(w,face(uc,2),face(vc,2),wa,s);u,v,w=un,vn,wn
    Y=np.maximum(0,y2-DT*BURN*(.8+.5*(1-y2))).astype(np.float32); t+=DT
    for a in(u,v,w): # soft open sides
        a[:3]*=.92;a[-3:]*=.9;a[:,:,:3]*=.9;a[:,:,-3:]*=.9;a[:,-3:]*=.97
    if t>WARM and (q%SUB)==0: shots.append(show(Y))
print('simulated',len(shots),'frames in',round(time.time()-t0),'s; max',max(a.max() for a in shots),'top speed',v.max())
shots=np.array(shots[:FR+8]);L=shots[:FR].copy()
for i in range(8): b=(i+.5)/8; L[i]=shots[i]*b+shots[FR+i]*(1-b) # the end flows into the beginning
yy=np.arange(NY)/NY;L*=(np.clip(yy/.05,0,1)*np.clip((1-yy)/.10,0,1))[None,None,:];xx=np.minimum(np.arange(NX),NX-1-np.arange(NX))/8;L*=np.clip(xx,0,1)[None,:,None]
k=np.percentile(L[L>.02],99.3);I=np.clip(L/k,0,1)**.5 # stored as a square root, so that the thin edges keep their steps
rows=-(-FR//COLS);im=np.zeros((rows*NY,COLS*NX),np.uint8)
for i in range(FR): r,c=divmod(i,COLS); im[r*NY:(r+1)*NY,c*NX:(c+1)*NX]=(I[i].T[::-1]*255).astype(np.uint8)
Image.fromarray(im).convert('RGB').save(OUT,quality=88,method=6);np.save('build/fire/I.npy',I)
import os;print(im.shape,os.path.getsize(OUT)//1024,'KB','filled',round(float((I>.1).mean()),3))
