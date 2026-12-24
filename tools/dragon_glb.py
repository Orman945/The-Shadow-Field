"""Game asset: python3 tools/dragon_glb.py (after dragon_build.py 2048 lite and dragon_parts.py 2048 lite)"""
import bpy
bpy.ops.wm.open_mainfile(filepath='build/dragon_lite/dragon.blend')
for i in bpy.data.images:
    if i.name.startswith('wing_'):
        if i.packed_file: i.unpack(method='REMOVE')
        i.filepath='//'+i.name.split('.')[0]+'.png'; i.reload()
# the glTF exporter wants plain links: colour, normal, roughness (G), emission
bpy.ops.export_scene.gltf(filepath='assets/dragon.glb',export_format='GLB',export_yup=True,export_animations=False,export_image_format='JPEG',export_image_quality=86,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_active_vertex_color_when_no_material=True)
# The exporter blanks the red channel of the roughness picture; the game reads the wing's thinness there, so put the real one back.
import io,json,struct
from PIL import Image
P='assets/dragon.glb'; b=open(P,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); bin_=b[28+n:]
w=io.BytesIO(); Image.open('build/dragon_lite/wing_orm.png').convert('RGB').save(w,'JPEG',quality=88,subsampling=0); new={i['bufferView']:w.getvalue() for i in j['images'] if i['name']=='wing_orm'}; assert new
out=bytearray()
for k,v in enumerate(j['bufferViews']):
    d=new.get(k) or bin_[v.get('byteOffset',0):][:v['byteLength']]; v['byteOffset']=len(out); v['byteLength']=len(d); out+=d; out+=b'\0'*(-len(out)%4)
j['buffers'][0]['byteLength']=len(out); js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(P,'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(out))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(out),0x004E4942)+out)
