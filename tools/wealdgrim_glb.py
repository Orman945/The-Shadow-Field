"""Wealdgrim for the browser: reads the approved .blend, thins the moss, and writes assets/wealdgrim.glb with small number types.
   python export_glb.py <Wealdgrim.blend> <out.glb>"""
import bpy,numpy as np,json,struct,sys,io
from PIL import Image
SRC,OUT=sys.argv[1:3]; rg=np.random.default_rng(5)
bpy.ops.wm.read_homefile(use_empty=True)
with bpy.data.libraries.load(SRC) as (a,b): b.scenes=['Wealdgrim']
arm=bpy.data.objects['Wealdgrim_rig']; BN=[b.name for b in arm.data.bones]; g=lambda p:np.stack([p[...,0],p[...,2],-p[...,1]],-1)
head=np.array([g(np.array(b.head_local)) for b in arm.data.bones]); par=[BN.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]; tail=np.array([g(np.array(b.tail_local)) for b in arm.data.bones])
buf=bytearray(); J=dict(asset=dict(version='2.0',generator='The Shadow Field'),extensionsUsed=['KHR_mesh_quantization','EXT_texture_webp'],extensionsRequired=['KHR_mesh_quantization','EXT_texture_webp'],scene=0,scenes=[dict(nodes=[0])],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],textures=[],images=[],skins=[],buffers=[])
def view(b,target=None,stride=None):
    while len(buf)%4: buf.append(0)
    v=dict(buffer=0,byteOffset=len(buf),byteLength=len(b)); target and v.update(target=target); stride and v.update(byteStride=stride); buf.extend(b); J['bufferViews'].append(v); return len(J['bufferViews'])-1
CT={'f':5126,'H':5123,'h':5122,'B':5121,'b':5120,'I':5125}
def acc(a,norm=False,target=34962,mm=False):
    a=np.asarray(a); n=1 if a.ndim==1 else a.shape[1]; t={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[n]; w=a.itemsize*n; s=(w+3)//4*4; b=a
    if target==34962 and s!=w: b=np.zeros((len(a),s//a.itemsize),a.dtype); b[:,:n]=a
    d=dict(bufferView=view(b.tobytes(),target,s if target==34962 else None),componentType=CT[a.dtype.char],count=len(a),type=t)
    if norm: d['normalized']=True
    if mm: d.update(min=np.atleast_1d(a.min(0)).tolist(),max=np.atleast_1d(a.max(0)).tolist())
    J['accessors'].append(d); return len(J['accessors'])-1
S=5.2                                                            # positions are 16-bit numbers over +-S metres; the bones carry the scale
def image(n,size,q,alpha=False):
    im=bpy.data.images[n]; w,h=im.size; p=np.array(im.pixels[:],'f').reshape(h,w,4)[::-1]; 
    o=Image.fromarray((np.clip(p,0,1)*255+.5).astype('u1')).convert('RGBA' if alpha else 'RGB').resize(size,Image.LANCZOS); f=io.BytesIO(); o.save(f,'WEBP',quality=q); J['images'].append(dict(bufferView=view(f.getvalue()),mimeType='image/webp',name=n)); J['textures'].append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(J['images'])-1)))); print(n,size,len(f.getvalue())//1024,'KB'); return len(J['textures'])-1
J['samplers']=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)]
def rough_image():                                               # glTF keeps roughness in green
    im=bpy.data.images['Wealdgrim_roughness']; w,h=im.size; p=np.array(im.pixels[:],'f').reshape(h,w,4)[::-1]; o=np.zeros((h,w,3),'u1'); o[...,1]=np.clip(p[...,0],0,1)*255; o[...,0]=255; f=io.BytesIO(); Image.fromarray(o).resize((1024,1024)).save(f,'WEBP',quality=80); J['images'].append(dict(bufferView=view(f.getvalue()),mimeType='image/webp')); J['textures'].append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(J['images'])-1)))); return len(J['textures'])-1
def islands(n,f):
    p=np.arange(n)
    def find(i):
        while p[i]!=i: p[i]=p[p[i]]; i=p[i]
        return i
    for q in f:
        a=find(q[0])
        for k in q[1:]: b=find(k); p[b]=a
    return np.array([find(i) for i in range(n)])
total=0
def add(name):
    global total
    o=bpy.data.objects[name]; me=o.data; me.calc_loop_triangles(); n=len(me.vertices); co=np.empty(n*3,'f'); me.vertices.foreach_get('co',co); co=g(co.reshape(-1,3)); no=np.empty(n*3,'f'); me.vertex_normals.foreach_get('vector',no); no=g(no.reshape(-1,3))
    T=len(me.loop_triangles); tl=np.empty(T*3,'i'); me.loop_triangles.foreach_get('loops',tl); tv=np.empty(T*3,'i'); me.loop_triangles.foreach_get('vertices',tv); tm=np.empty(T,'i'); me.loop_triangles.foreach_get('material_index',tm)
    W=np.zeros((n,len(BN)),'f'); gi=[BN.index(x.name) for x in o.vertex_groups]
    for i,v in enumerate(me.vertices):
        for x in v.groups: W[i,gi[x.group]]=x.weight
    ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True); wq=np.round(w*255).astype('i'); wq[:,0]+=255-wq.sum(1); ix[wq==0]=0
    uv=None
    if 'UV' in me.uv_layers: uv=np.empty(len(me.loops)*2,'f'); me.uv_layers['UV'].uv.foreach_get('vector',uv); uv=uv.reshape(-1,2); uv=np.c_[uv[:,0],1-uv[:,1]]
    col=None
    if 'Col' in me.color_attributes: col=np.empty(n*4,'f'); me.color_attributes['Col'].data.foreach_get('color',col); col=col.reshape(-1,4)[:,:3]
    prims=[]
    for mi,mat in enumerate(me.materials):
        s=np.repeat(tm==mi,3)
        if not s.any(): continue
        v,l=tv[s],tl[s]
        if mat.name.endswith('_mail'):                           # whole cloth again: the game tears it link by link, from the hem's share kept in blue
            v=[]; l=None; b0=int(tv[s].min()); b1=int(tv[s][tv[s]>=b0+442].min())
            for b in(b0,b1):
                for i in range(12):
                    for j in range(33): a=b+i*34+j; v+=[a,a+1,a+35,a,a+35,a+34]
                col[b:b+442,2]=np.repeat(np.arange(13)/12,34)
            v=np.array(v,'i')
        if 'moss' in name:                                       # single blades stay whole; body tufts are thinned and widened, and all are shuffled so that he can grow them bit by bit
            I=islands(n,v.reshape(-1,3).tolist()); u,first,inv=np.unique(I,return_index=True,return_inverse=True); cen=np.stack([np.bincount(inv,co[:,k]) for k in range(3)],1)/np.bincount(inv)[:,None]; sz=np.bincount(inv); onhead=cen[:,1]>3.85
            keep=(sz>5)|onhead|(rg.random(len(u))<.55); thin=~((sz>5)|onhead); print('blades',len(u),'kept',keep.sum(),'sizes',np.unique(sz,return_counts=True))
            grow=np.where(thin[inv],1.28,1.)[:,None]; ce=cen[inv]
            axis=np.zeros_like(co); order=np.argsort(inv,kind='stable'); st=np.r_[0,np.cumsum(sz)[:-1]]; a0=co[order[st]]; a1=co[order[st+sz-1]]; ax=a1-a0; ax/=np.linalg.norm(ax,axis=1,keepdims=True)+1e-9; d=co-ce; al=(d*ax[inv]).sum(1,keepdims=True)*ax[inv]; co=ce+al+(d-al)*grow
            rank=rg.permutation(len(u)); ti=inv[v.reshape(-1,3)[:,0]]; ok=keep[ti]; tri=v.reshape(-1,3)[ok]; tri=tri[np.argsort(rank[ti[ok]],kind='stable')]; v=tri.ravel(); l=None
        key=v.astype('i8') if (uv is None or l is None) else None
        if key is None: q=np.round(uv[l]*8192).astype('i8'); key=v.astype('i8')*(1<<34)+(q[:,0]+40000)*(1<<17)+(q[:,1]+40000)
        _,f0,inv2=np.unique(key,return_index=True,return_inverse=True); order=np.argsort(f0); rk=np.empty_like(order); rk[order]=np.arange(len(order)); idx=rk[inv2]; pick=f0[order]; vi=v[pick]
        A=dict(POSITION=acc(np.round(co[vi]/S*32767).astype('i2'),True,mm=True),NORMAL=acc(np.round(np.clip(no[vi],-1,1)*127).astype('i1'),True),JOINTS_0=acc(ix[vi].astype('u1')),WEIGHTS_0=acc(wq[vi].astype('u1'),True))
        if uv is not None and l is not None and mat.name.split('_',1)[1] in('hide','tabard','cape','amber_eye','teeth'):
            t=uv[l[pick]]; A['TEXCOORD_0']=acc(np.round(np.clip(t,0,1)*65535).astype('u2'),True) if t.min()>-.001 and t.max()<1.001 else acc(t.astype('f'))
        if col is not None: A['COLOR_0']=acc(np.round(np.clip(col[vi]*(1 if 'armor' in name else 2),0,1)*255).astype('u1'),True)
        m=dict(name=mat.name.replace('Wealdgrim_','')); mats[m['name']]=m; J['materials'].append(m); total+=len(idx)//3; print(name,m['name'],len(vi),'v',len(idx)//3,'t')
        prims.append(dict(attributes=A,indices=acc(idx.astype('u2' if len(vi)<65536 else 'u4'),target=34963),material=len(J['materials'])-1))
    J['meshes'].append(dict(name=name.replace('Wealdgrim_',''),primitives=prims))
mats={}
for x in('body','armor','cloth','moss','wood','eyes'): add('Wealdgrim_'+x)
T=lambda i,**k:dict(index=i,**k)
mats['hide'].update(pbrMetallicRoughness=dict(baseColorTexture=T(image('Wealdgrim_diffuse',(2048,2048),86)),metallicRoughnessTexture=T(rough_image()),metallicFactor=0),normalTexture=T(image('Wealdgrim_normal',(2048,2048),88)))
for k,s in(('tabard',(384,768)),('cape',(512,768))): mats[k].update(pbrMetallicRoughness=dict(baseColorTexture=T(image('wealdgrim_'+k,s,82,True)),metallicFactor=0,roughnessFactor=.95),alphaMode='MASK',doubleSided=True)
mats['amber_eye'].update(pbrMetallicRoughness=dict(baseColorTexture=T(image('wealdgrim_eye',(256,256),90)),metallicFactor=0,roughnessFactor=.15)); mats['teeth'].update(pbrMetallicRoughness=dict(baseColorTexture=T(image('wealdgrim_teeth',(256,64),90)),metallicFactor=0,roughnessFactor=.4))
N=J['nodes']; N.append(dict(name='Wealdgrim',children=[1+par.index(-1)]+[1+len(BN)+i for i in range(len(J['meshes']))]))
for i,b in enumerate(BN): N.append(dict(name=b,translation=(head[i]-(head[par[i]] if par[i]>=0 else 0)).tolist(),extras=dict(tail=(tail[i]-head[i]).round(4).tolist()))); c=[1+k for k in range(len(BN)) if par[k]==i]; c and N[-1].update(children=c)
ib=np.zeros((len(BN),16),'f'); ib[:,[0,5,10]]=S; ib[:,15]=1; ib[:,12:15]=-head                # undoes the 16-bit scale and moves to the joint
J['skins'].append(dict(joints=[1+i for i in range(len(BN))],inverseBindMatrices=acc(ib,target=None)))
for i,m in enumerate(J['meshes']): N.append(dict(name=m['name'],mesh=i,skin=0))
J['buffers']=[dict(byteLength=len(buf))]; J={k:v for k,v in J.items() if v!=[]}
js=json.dumps(J,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); buf.extend(b'\0'*(-len(buf)%4)); open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,12+8+len(js)+8+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf); print('triangles',total,'file',round((len(js)+len(buf))/1e6,2),'MB')
