"""Bake a Sculta frame in Blender for the existing village texture array.

From the repository root, with Sculta 0.4.7 and Blender 5.2:
sculta eval --scene --strict --out frame.glb tools/joinery/frame.sculta
blender --factory-startup --disable-autoexec --background --python-exit-code 1 --python tools/joinery/bake.py -- frame.glb

Only the generated point and index data ship with the preview.
"""
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
source = Path(sys.argv[sys.argv.index("--")+1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source),merge_vertices=False)
bpy.context.view_layer.update()
beams = sorted([o for o in bpy.context.scene.objects if o.type=='MESH'], key=lambda o:o.name)
if len(beams)!=8:
    raise RuntimeError("Expected eight frame members")

vertices = {}
faces = []


def vertex(x,y,z,u,v):
    # Millimetres about the window centre. Address the packed 512 px
    # village-v1 layer 2 directly in half-texels.
    row = (round(x*1000),round(y*1000),round(z*1000),round(2*u),round(2*v))
    return vertices.setdefault(row,len(vertices))


# The paper lattice is a narrow upright motif in the packed atlas.
# Use one strip per light with their join behind the central mullion.
for left,right in [(-.449,0.),(0.,.449)]:
    base=len(vertices)
    for x,y,u,v in [(left,-.594,212,229),(left,.548,212,143),
                    (right,.548,228,143),(right,-.594,228,229)]:
        vertex(x,y,-.078,u,v)
    faces.extend([(base,base+1,base+2),(base+2,base+3,base)])

for i,obj in enumerate(beams):
    world=obj.matrix_world
    points=[world@v.co for v in obj.data.vertices]
    lo=[min(p[k] for p in points) for k in range(3)]
    extent=[max(p[k] for p in points)-lo[k] for k in range(3)]
    grain=extent.index(max(extent))
    # Vertical timber at x=79..117 extends from y=257 to the bottom.
    # Keep the long axis parallel to the grain on every member.
    for tri in obj.data.loop_triangles:
        normal=world.to_3x3().inverted().transposed() @ tri.normal
        if normal.y>.999:
            continue
        n=max(range(3),key=lambda k:abs(normal[k]))
        along=grain if grain!=n else (n+1)%3
        across=3-n-along
        indices=[]
        for j in tri.vertices:
            p=points[j]
            u=82+(i*7)%15+15*(p[across]-lo[across])/extent[across]
            v=267+(i*19)%54+175*(p[along]-lo[along])/extent[along]
            indices.append(vertex(-.805*p.x,.805*(p.z-.835),.85*p.y-.055,u,v))
        if world.to_3x3().determinant()<0:
            indices.reverse()
        faces.append(tuple(indices))

if len(faces)>200 or any(len(set(tri))!=3 for tri in faces):
    raise RuntimeError("Invalid or oversized casement")
out=ROOT/'src/gpu/casement-data.js'
def rows(data,width):
    values=[str(n) for row in data for n in row]
    return ''.join('  '+','.join(values[i:i+width])+',\n' for i in range(0,len(values),width))
out.write_text('// Generated offline by tools/joinery/bake.py from frame.sculta.\n'
    +'export const frameVertices=[\n'+rows(vertices,15)+'];\n'
    +'export const frameIndices=[\n'+rows(faces,18)+'];\n',encoding='utf-8',newline='\n')
print(f'{len(beams)} beams, {len(vertices)} packed vertices, {len(faces)} triangles')
