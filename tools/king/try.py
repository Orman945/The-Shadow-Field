import sys; sys.path.insert(0, 'tools/king'); import bpy, scene as k
bpy.ops.wm.read_homefile(use_empty=True); S, R, O = k.build('build/king', bpy.context.scene); k.lights(S); which = sys.argv[1:]
if 'pose' in which: k.pose(R, k.FIGHT)
V = dict(front=((0, 2.2, 15), (0, 2.75, 0), 40), face=((.9, 3.6, 4.2), (0, 3.55, 0), 55), side=((11, 3, 7), (0, 2.8, 0), 42), back=((-5, 4, -12), (0, 2.8, 0), 40), hand=((-4.5, 2.6, 4.5), (-2.3, 1.7, 0), 50))
for n in which:
    if n in V: a, l, f = V[n]; k.shot(S, f'//{n}.jpg' if 0 else __import__('os').path.abspath(f'build/king/r_{n}.jpg'), a, l, f, (900, 675), 12)
