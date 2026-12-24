"""The .blend file: one 'Dragon' collection, posed standing with folded wings, wing skin that lets light through."""
import sys; sys.argv=['x','8','40']; src=open('tools/dragon_shots.py').read(); exec(src[:src.index('# ---- knight in the saddle')]+src[src.index("TUCK="):src.index("bpy.context.view_layer.update()\nfor t in todo")])
import bpy
c=bpy.data.collections.new('Dragon'); S.collection.children.link(c)
for o in list(S.collection.objects): c.objects.link(o); S.collection.objects.unlink(o)
pose({**TUCK,'jaw':JAWSHUT}); GLOW.default_value=.16
bpy.data.materials['dragon_wing'].node_tree.nodes[p.name].label='Ember veins: raise Emission Strength to about 2.2 for the fire glow'
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath='build/dragon/dragon_5.3.1.blend',compress=True)
