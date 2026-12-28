import bpy, numpy as np, math
from mathutils import Vector
V=np.array
def g2b(p): p=np.asarray(p,float); return np.stack([p[...,0],-p[...,2],p[...,1]],-1)   # game(y up, +z fwd) -> blender
MATS={}
def mat(name,col=(.5,.5,.5),m=0,r=.6):
    if name not in MATS:
        a=bpy.data.materials.new(name)
        try: a.use_nodes=True
        except Exception: pass
        b=next(n for n in a.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value=(*col,1); b.inputs['Metallic'].default_value=m; b.inputs['Roughness'].default_value=r
        MATS[name]=a
    return MATS[name]
def obj(name,v,f,material,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in g2b(v)],[],[tuple(int(i) for i in q) for q in f]); me.validate(); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(material)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def grid_faces(n,m,wrap):
    f=[]
    for i in range(n-1):
        for j in range(m if wrap else m-1):
            k=(j+1)%m; f.append((i*m+j,i*m+k,(i+1)*m+k,(i+1)*m+j))
    return f
def spow(x,p): return np.sign(x)*np.abs(x)**p
def ring(c,rx,rz,th,ex=1.0,ridge=0,rw=.3,ty=0,tx=0,axis='y',wave=0):
    s,co=spow(np.sin(th),ex),spow(np.cos(th),ex)
    a=rx*s; b=rz*co+ridge*np.exp(-(th/rw)**2); h=ty*co+tx*s+wave*np.cos(th*2)
    c=V(c,float)
    if axis=='y': P=np.stack([a,h,b],-1)
    else: P=np.stack([a,b,h],-1)         # loft along z, theta 0 = up
    return c+P
def tube(name,pts,rad,material,seg=8,flat=1.0,base=True):
    pts=np.asarray(pts,float); n=len(pts); rad=np.broadcast_to(rad,(n,)); vs=[]
    T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
    up=V([0,1,0.]) if abs(T[0][1])<.9 else V([1.,0,0]); u=np.cross(T[0],up); u/=np.linalg.norm(u)
    for i in range(n):
        u=u-T[i]*u.dot(T[i]); u/=np.linalg.norm(u)+1e-9; w=np.cross(T[i],u)
        for j in range(seg):
            a=2*math.pi*j/seg; vs.append(pts[i]+rad[i]*(math.cos(a)*u+math.sin(a)*w*flat))
    f=grid_faces(n,seg,True); base and f.append(tuple(range(seg))[::-1]); f.append(tuple((n-1)*seg+j for j in range(seg)))
    return obj(name,vs,f,material)
def apply(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me; return o
def ellipsoid(name,c,r,material,seg=20):
    th=np.linspace(-math.pi,math.pi,seg,endpoint=False); R=[ring((c[0],c[1]-r[1]*math.cos(a),c[2]),r[0]*math.sin(a),r[2]*math.sin(a),th) for a in np.linspace(.05,math.pi-.05,seg//2+2)]
    v=np.concatenate(R); n=len(R); f=grid_faces(n,seg,True)+[tuple(range(seg))[::-1],tuple((n-1)*seg+j for j in range(seg))]
    return obj(name,v,f,material)
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name; return o
