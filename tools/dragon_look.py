import sys; sys.path.insert(0,'tools')
from kit import *
import pickle
d=pickle.load(open('build/dragon/skin.pkl','rb')); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
me=bpy.data.meshes.new('b'); v,f=d['p'],d['f']; me.vertices.add(len(v)); me.vertices.foreach_set('co',g2b(v).ravel().astype('f')); me.loops.add(len(f)*3); me.loops.foreach_set('vertex_index',f.ravel().astype('i')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,len(f)*3,3)); me.update(calc_edges=True)
u=me.uv_layers.new(); u.data.foreach_set('uv',d['uv'][f.ravel()].ravel().astype('f')); me.polygons.foreach_set('use_smooth',[True]*len(f)); me.normals_split_custom_set_from_vertices([tuple(x) for x in g2b(d['n'])])
o=bpy.data.objects.new('b',me); S.collection.objects.link(o); m=mat('c'); me.materials.append(m); N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']
def tex(n,c):
    t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load('build/dragon/'+n); 
    if not c: t.image.colorspace_settings.name='Non-Color'
    return t
L.new(tex('skin_col.png',1).outputs[0],p.inputs['Base Color']); nm=N.new('ShaderNodeNormalMap'); L.new(tex('skin_nrm.png',0).outputs[0],nm.inputs['Color']); L.new(nm.outputs[0],p.inputs['Normal']); sp=N.new('ShaderNodeSeparateColor'); L.new(tex('skin_orm.png',0).outputs[0],sp.inputs[0]); L.new(sp.outputs[1],p.inputs['Roughness'])
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.6,.75,1); w.node_tree.nodes['Background'].inputs[1].default_value=1
l=bpy.data.lights.new('s','SUN'); l.energy=5; l.color=(1,.9,.75); o=bpy.data.objects.new('s',l); o.rotation_euler=(.9,0,.6); S.collection.objects.link(o)
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); S.collection.objects.link(co); S.camera=co
S.render.engine='CYCLES'; S.cycles.samples=16; S.cycles.use_denoising=True; S.render.resolution_x=900; S.render.resolution_y=600; S.render.image_settings.file_format='JPEG'
def shot(n,p,t,lens):
    p,t=Vector(g2b(V(p,float))),Vector(g2b(V(t,float))); co.location=p; co.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler(); c.lens=lens; S.render.filepath=f'build/dragon/{n}.jpg'; bpy.ops.render.render(write_still=True)
shot('c1',(5.2,1.9,3.9),(0,1.5,-.4),32); shot('c2',(2.4,1.2,1.6),(0,1.5,.3),40); shot('c3',(1.2,2.75,2.95),(0,2.62,2.2),50); shot('c4',(.5,.7,3.0),(0,1.7,1.0),35)
from PIL import Image
o=Image.new('RGB',(1800,1200))
for i in range(4): o.paste(Image.open(f'build/dragon/c{i+1}.jpg'),(i%2*900,i//2*600))
o.save('build/dragon/look.jpg')
