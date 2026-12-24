import sys; sys.path.insert(0,'tools')
from kit import *
import sys
d=np.load('build/dragon/shape.npz'); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
m=mat('c',(.35,.33,.31),0,.55)
def fast(n,v,f):
    me=bpy.data.meshes.new(n); me.vertices.add(len(v)); me.vertices.foreach_set('co',g2b(v).ravel().astype('f')); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index',f.ravel().astype('i')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,len(f)*3,3)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',[True]*len(f)); me.materials.append(m); o=bpy.data.objects.new(n,me); S.collection.objects.link(o)
fast('b',d['v'],d['f']); fast('w',d['wv'],d['wf']); w2=d['wv']*[-1,1,1]; fast('w2',w2,d['wf'][:,::-1])
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.4,.5,1)
l=bpy.data.lights.new('s','SUN'); l.energy=3.5; o=bpy.data.objects.new('s',l); o.rotation_euler=(.9,0,-.6); S.collection.objects.link(o)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co
S.render.engine='CYCLES'; S.cycles.samples=16; S.cycles.use_denoising=True; S.render.resolution_x=900; S.render.resolution_y=600; S.render.image_settings.file_format='JPEG'
def shot(n,p,t,lens):
    p,t=Vector(g2b(V(p,float))),Vector(g2b(V(t,float))); co.location=p; co.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler(); c.lens=lens; S.render.filepath=f'build/dragon/{n}.jpg'; bpy.ops.render.render(write_still=True)
shot('c1',(-8,2.2,.2),(0,1.4,-1),40); shot('c2',(3.2,2.0,4.6),(0,1.5,.3),32); shot('c3',(.95,2.85,2.95),(0,2.6,2.12),50); shot('c4',(-1.2,2.55,2.25),(0,2.57,2.15),45)
