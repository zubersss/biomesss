"""Model and bake the four giants in Blender 5.2.

blender --factory-startup --disable-autoexec --background --python-exit-code 1 \
  --python tools/guardians/forge.py -- ../guardians.blend

The editable file contains one collection per figure, with parented meshes
pivoting at their joints. Coordinates below are in units of standing height
with Y up and the face towards -Z. The Blender file is Z up, in metres.
"""
from base64 import b64encode
from pathlib import Path
import json
import math
import struct
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
BLEND = Path(sys.argv[sys.argv.index("--")+1]).resolve()
if not bpy.app.background or ROOT in BLEND.parents or BLEND.suffix != ".blend":
    raise ValueError("Choose an external .blend path and Blender background mode")
bpy.ops.wm.read_factory_settings(use_empty=True)
HEIGHT = 4.5
V = Vector
TAU = math.tau
SIGNS = (-1, 1)
forms = {}


def xyz(p):
    return V((p[0], -p[2], p[1])) * HEIGHT


def figure(place, name, inks):
    global group, palette, parts, origin, model
    model = place
    origin = V((6*(len(forms)-1.5),0,0))
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    parts, palette = [], []
    forms[place] = {'palette': inks, 'joints': []}
    for i,(color,glow) in enumerate(inks):
        mat = bpy.data.materials.new(f"{name} {i:02d}")
        tint = tuple((x/255)**2 for x in bytes.fromhex(color))+(1.,)
        mat.diffuse_color = tint
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = tint
        bsdf.inputs['Roughness'].default_value = .53
        bsdf.inputs['Emission Color'].default_value = tint
        bsdf.inputs['Emission Strength'].default_value = glow*2.8
        palette.append(mat)


def bone(name, kind, at, parent=-1, side=0, order=0):
    global current
    current = len(parts)
    parts.append((name,kind,at,parent,side,order,[]))
    return current


def surface(verts, faces, color, bevel=0):
    # Individual closed shells are kept separate so a folded plate can be
    # adjusted independently in Edit Mode. Face order is resolved by Blender.
    parts[current][6].append((verts,faces,color,bevel))


def skin(rings, color, bevel=0):
    n = len(rings[0])
    faces = [list(range(n-1,-1,-1))]
    for i in range(len(rings)-1):
        for k in range(n):
            a,b = i*n+k, i*n+(k+1)%n
            faces.append([a,b,b+n,a+n])
    faces.append(list(range(n*(len(rings)-1),n*len(rings))))
    surface([p for ring in rings for p in ring],faces,color,bevel)


def hull(sections, ink, n=8, phase=0):
    # y, x-radius, z-radius, z-centre, optional x-centre and turn.
    rings=[]
    for y,w,d,z,*rest in sections:
        x=rest[0] if rest else 0
        a=phase+(rest[1] if len(rest)>1 else 0)
        rings.append([(x+w*math.sin(a+k*TAU/n),y,z-d*math.cos(a+k*TAU/n)) for k in range(n)])
    skin(rings,ink)


def lump(x,y,z,w,h,d,ink,n=7):
    hull([(y-h,w*.59,d*.59,z,x),(y-h*.22,w,d,z,x,.2),
          (y+h*.56,w*.90,d*.92,z,x,-.07),(y+h,w*.52,d*.56,z,x,.23)],ink,n)


def tube(points,radii,ink,n=6):
    # Transport one radial vector along a bent horn or bough. This keeps
    # the tube connected and prevents ring flips on nearly vertical spans.
    pts=list(map(V,points))
    rings=[]
    for i,p in enumerate(pts):
        direction=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        if not i:
            ref=V((0,0,1)) if abs(direction.z)<.92 else V((1,0,0))
            side=direction.cross(ref).normalized()
        up=direction.cross(side).normalized()
        side=up.cross(direction).normalized()
        rings.append([p+radii[i]*(math.cos(k*TAU/n)*side+math.sin(k*TAU/n)*up) for k in range(n)])
    skin(rings,ink)


def slab(points,z,d,ink,bevel=0):
    skin([[(x,y,z+t) for x,y in points] for t in (0,d)],ink,bevel)


def gem(x,y,z,w,h,ink):
    surface([(x,y+h,z),(x+w,y,z),(x,y-h,z),(x-w,y,z),(x,y,z-.48*w),(x,y,z+.38*w)],
            [(i,(i+1)%4,k) for i in range(4) for k in (4,5)],ink)


def ray(a,b,w,ink,skew=0):
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    perp=axis.cross(V((0,0,1)) if abs(axis.z)<.92 else V((1,0,0))).normalized()
    top=perp.cross(axis).normalized()
    c=a.lerp(b,.37)+skew*perp
    surface([a,b,c+w*perp,c-w*perp,c+.54*w*top,c-.54*w*top],
            [(k,i,j) for k in (0,1) for i,j in [(2,4),(4,3),(3,5),(5,2)]],ink)


def wheel(x,y,z,radius,w,ink,n=16,begin=0,arc=TAU):
    # Four-sided bevel section swept around a medallion.
    rings=[]
    for i in range(n+1):
        a=begin+arc*i/n
        rings.append([(x+r*math.sin(a),y+r*math.cos(a),z+t) for r,t in
                      [(radius-w,0),(radius,-w),(radius+w,0),(radius,w)]])
    if arc==TAU:
        surface([p for r in rings[:-1] for p in r],
                [[i*4+j,i*4+(j+1)%4,((i+1)%n)*4+(j+1)%4,((i+1)%n)*4+j]
                 for i in range(n) for j in range(4)],ink)
    else:
        skin(rings,ink)


def pupils(y,z,gap,w,tilt):
    for s in SIGNS:
        ray((s*(gap-w),y-tilt,z),(s*(gap+w),y+tilt,z),.011,4)
        gem(s*gap,y,z-.008,.005,.01,5)


def bake():
    objects=[]
    total=0
    for i,(name,kind,at,parent,side,order,solids) in enumerate(parts):
        mesh=bpy.data.meshes.new(name)
        ob=bpy.data.objects.new(name,mesh)
        group.objects.link(ob)
        objects.append(ob)
        ob['pose']=kind
        if parent>=0:
            ob.parent=objects[parent]
            ob.location=xyz(at)-xyz(parts[parent][2])
        else:
            ob.location=origin+xyz(at)
        bm=bmesh.new()
        stream=bytearray()
        for coords,faces,color,bevel in solids:
            verts=[bm.verts.new(xyz(p)-xyz(at)) for p in coords]
            made=[bm.faces.new([verts[j] for j in f]) for f in faces]
            for f in made:
                f.material_index=color
            if bevel:
                # Restrict the bevel to selected outer armour shells.
                edges=dict.fromkeys(e for f in made for e in f.edges)
                bm.normal_update()
                bmesh.ops.bevel(bm,geom=list(edges),offset=bevel*HEIGHT,segments=1,
                                affect='EDGES',clamp_overlap=True,material=color)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        if any(not e.is_manifold for e in bm.edges):
            raise ValueError(f"Open shell in {name}")
        bm.to_mesh(mesh)
        bm.free()
        for mat in palette:
            mesh.materials.append(mat)
        mesh.update()
        mesh.calc_loop_triangles()
        # Preserve quads in the editable file. Split the GPU bake into
        # runs with byte-sized local indices and 1/4096 height coordinates.
        known={}
        faces=[]
        def flush():
            stream.extend(struct.pack('<BH',len(known),len(faces)))
            for vertex in known:
                stream.extend(struct.pack('<hhh',*vertex))
            for tri in faces:
                stream.extend(bytes(tri))
            known.clear()
            faces.clear()
        for tri in mesh.loop_triangles:
            if len(known)>252:
                flush()
            ids=[]
            for k in tri.vertices:
                v=(mesh.vertices[k].co+xyz(at))/HEIGHT
                p=tuple(round(t*4096) for t in (v.x,v.z,-v.y))
                ids.append(known.setdefault(p,len(known)))
            if len(set(ids))!=3:
                raise ValueError(f"Degenerate face in {name}")
            faces.append([*ids,tri.material_index])
            total+=1
        flush()
        forms[model]['joints'].append([kind,*at,parent,side,order,b64encode(stream).decode()])
    print(model, total, "triangles,",len(parts),"joints")
    if total>4608 or len(parts)>32:
        raise ValueError("Guardian exceeds mobile budget")


# Cinder Sentinel. A suspended blast furnace held together with forged
# collars. The embers burn behind a grille and between its basalt links.
figure('prairie','Cinder Sentinel',[
    ('201923',0),('42323a',0),('704441',0),('bf6837',.04),
    ('ff6222',.83),('ffde79',1),('ef3611',.38),('ff9f31',.72),
    ('322533',0),('925136',0),('c7a080',0)])
core=bone("Furnace",'body',(0,.54,0))
hull([(.31,.077,.078,0),(.45,.183,.126,0),(.622,.244,.151,0),
      (.708,.21,.13,.017),(.727,.153,.103,.036)],0,10)
for i in range(4):
    y=.29+i*.046
    w=.09+i*.03
    hull([(y,w-.009,w*.72,0),(y+.006,w,w*.74,0),
          (y+.026,w+.011,w*.8,.008)],1 if i%2 else 2,8)
    hull([(y+.026,w-.006,w*.72,0),(y+.041,w+.009,w*.76,0)],6,8)
    for s in SIGNS:
        ray((s*.012,y-.009,-w*.83),(s*w,y+.05,-w*.51),.015,3)
for s in SIGNS:
    slab([(s*.015,.655),(s*.152,.718),(s*.238,.685),
          (s*.172,.582),(s*.087,.567)],-.16,.088,2,.012)
    for i in range(3):
        x=.103+i*.035
        ray((s*x,.629,-.169),(s*(x+.033),.684-i*.007,-.169),.009,3)
    tube([(s*.125,.43,0),(s*.236,.469,.022),(s*.237,.616,0)],
         [.025,.028,.029],9)
    tube([(s*.144,.403,.026),(s*.206,.45,.077),(s*.202,.611,.11)],
         [.023,.025,.03],3)
tube([(0,.545,-.121),(0,.545,-.188)],[.133,.125],6,16)
# Rear exhaust vents and the two copper heat exchangers.
slab([(-.076,.435),(-.112,.639),(0,.707),(.112,.639),(.076,.435)],
     .086,.075,8,.006)
for j in range(4):
    y=.475+j*.05
    u=.045+j*.009
    ray((-u,y,.162),(u,y,.162),.01,6)
    ray((-u-.012,y+.018,.168),(u+.012,y+.018,.168),.012,3)
for s in SIGNS:
    tube([(s*.124,.424,.062),(s*.137,.472,.129),
          (s*.154,.613,.135),(s*.118,.707,.073)],
         [.035,.026,.031,.019],9,6)
    ray((s*.109,.643,.132),(s*.013,.701,.157),.012,3)
wheel(0,.545,-.18,.141,.022,3,16)
wheel(0,.545,-.193,.122,.01,0,16)
gem(0,.545,-.191,.093,.127,7)
gem(0,.537,-.211,.054,.081,5)
for i in (-2,-1,1,2):
    x=i*.043
    h=math.sqrt(.124**2-x*x)
    tube([(x,.545+j*h,-.202-.021*(1-abs(j))) for j in (-1,0,1)],
         [.012,.008,.012],8,4)
for i in range(8):
    a=(i+.5)*TAU/8
    gem(.14*math.sin(a),.545+.14*math.cos(a),-.205,.009,.011,10)
for s in SIGNS:
    bone("Slag",'shard',(s*.106,.211,0),core,s,1+s)
    lump(s*.106,.211,0,.047,.052,.061,1)
    gem(s*.106,.211,-.059,.011,.028,4)
for i in range(3):
    y=.051+.076*i
    w=.02+i*.018
    bone("Suspended coal",'shard',(0,y,0),core,1-2*(i%2),i*.78)
    lump(0,y,0,w,w,w,8 if i%2 else 2)
    gem(0,y,-w,w*.42,w*.82,7)

bone("Visor",'neck',(0,.71,-.062),core)
hull([(.658,.057,.059,-.092),(.707,.097,.088,-.098),
      (.825,.094,.085,-.079),(.869,.048,.063,-.066)],8)
for s in SIGNS:
    tube([(s*.058,.787,-.067),(s*.131,.793,-.055),
          (s*.163,.864,-.038),(s*.15,.94,-.056)],
         [.056,.044,.026,.004],2,7)
    slab([(0,.751),(s*.109,.798),(s*.063,.833),(0,.817)],-.19,.065,2,.007)
    ray((s*.011,.761,-.199),(s*.107,.8,-.197),.009,3)
    slab([(s*.008,.651),(s*.084,.698),(s*.091,.73),(s*.009,.705)],-.19,.045,2)
ray((-.078,.753,-.193),(.078,.753,-.193),.016,4)
gem(0,.747,-.202,.013,.019,5)
for s in SIGNS:
    arm=bone("Chimney",'arm',(s*.24,.65,0),core,s)
    lump(s*.268,.644,0,.13,.124,.137,2,8)
    for i in range(3):
        y=.499+i*.046
        x=s*(.314-i*.015)
        hull([(y,.071,.082,0,x),(y+.035,.079,.083,0,x)],8)
        hull([(y-.012,.069,.073,0,x),(y,.071,.08,0,x)],4)
    hull([(.669,.106,.118,.018,s*.278),(.749,.101,.113,.024,s*.284),
          (.797,.072,.08,.033,s*.29)],8)
    for y,w in [(.684,.121),(.765,.104),(.813,.092)]:
        hull([(y,w,w,.029,s*.29),(y+.022,w-.003,w-.003,.029,s*.29)],3)
    for i in range(3):
        bone("Pitch flame",'flare',(s*.29,.815,.03),arm,s,2*s+i*2)
        x=s*(.244+.045*i)
        h=[.936,1.018,.96][i]
        tube([(x,.812,.03),(x,.86,.047),(x+s*.02,h-.052,.016),
              (x-s*.01,h,.044)],[.047,.034,.022,.003],4,5)
        ray((x,.812,-.022),(x+s*.012,h-.039,.008),.022,7)
    bone("Clinker fist",'forearm',(s*.32,.46,-.03),arm,s)
    x=s*.358
    hull([(.231,.117,.119,-.084,x),(.369,.134,.132,-.057,x),
          (.471,.086,.094,-.021,s*.318)],1)
    for y,z,w in [(.303,-.075,.136),(.435,-.043,.119)]:
        hull([(y,w,w,z,x),(y+.021,w-.004,w-.005,z,x)],3)
        hull([(y-.014,w-.015,w-.015,z,x),(y,w-.014,w-.014,z,x)],4)
    for i in range(-1,3):
        u=x+s*(i-.5)*.055
        lump(u,.238,-.149,.034,.066-.008*abs(i),.055,2 if i%2 else 8,5)
        gem(u,.246,-.201,.011,.023,6)
    lump(x-s*.099,.276,-.136,.05,.066,.064,8,6)
bake()

# Sun Colossus

# An elongated jackal silhouette. Overlapping pleats on the robe repeat
# the fine sweeping feathers on one side of the sun disk.
figure('desert','Sun Colossus',[
    ('171729',0),('213551',0),('227b87',0),('dfa555',.04),
    ('ffb537',.72),('fff3a8',.97),('f7dfb2',0),('a86c36',0),
    ('663242',0),('71d7c8',.08),('f7c666',.06)])
core=bone("Pectoral",'body',(0,.414,0))
hull([(.351,.099,.07,0),(.471,.069,.057,0),(.59,.128,.08,0),
      (.644,.173,.082,0),(.678,.061,.049,0)],1,10)
hull([(.168,.147,.084,.018),(.207,.151,.099,.018),
      (.37,.111,.079,0),(.401,.088,.068,0)],6,12)
for s in SIGNS:
    for i in range(4):
        x=.02+i*.027
        u=.033+i*.036
        slab([(s*x,.402),(s*(x+.026),.393),(s*(u+.028),.174+i*.009),
              (s*u,.141+i*.012)],-.089+i*.009,.041,6 if i%2 else 10)
    slab([(s*.048,.407),(s*.132,.372),(s*.193,.129),(s*.109,.202)],
         .009,.036,2)
    for i in range(4):
        x=.067+i*.017
        ray((s*.038,.47+i*.027,-.074),(s*x,.551+i*.025,-.064),.014,7)
# Layered collar and a narrow lapis panel over the ivory kilt.
for i in range(4):
    h=.49+i*.036
    w=.131+i*.012
    slab([(-w,.639),(-.072,h+.035),(0,h),(.072,h+.035),(w,.639),
          (w,.655),(-w,.655)],-.086-i*.009,.062,[3,2,10,1][i])
    for s in SIGNS:
        ray((0,h,-.096-i*.009),(s*.076,h+.038,-.096-i*.009),.006,10)
slab([(-.102,.43),(.102,.43),(.12,.381),(-.12,.381)],-.084,.13,3,.005)
slab([(-.044,.406),(.044,.406),(.047,.12),(0,.076),(-.047,.12)],-.115,.034,3)
slab([(-.033,.395),(.033,.395),(.033,.13),(0,.096),(-.033,.13)],-.12,.02,1)
for i in range(5):
    y=.172+i*.046
    for s in SIGNS:
        ray((0,y,-.124),(s*.032,y+.022,-.124),.007,2 if i%2 else 10)
for y in (.58,.402):
    gem(0,y,-.128,.045,.057,3)
    gem(0,y,-.135,.032,.042,9)
    gem(0,y,-.15,.011,.021,4)
wheel(0,.776,.123,.195,.012,3,26)
# Sun disk, harness and woven rear panel. Keep the disk open behind
# the ears to preserve the head's silhouette from a distance.
tube([(0,.605,.021),(0,.605,.11)],[.093,.082],2,10)
wheel(0,.605,.114,.077,.009,3,12)
gem(0,.605,.124,.036,.072,10)
gem(0,.605,.136,.018,.042,4)
slab([(-.042,.427),(.042,.427),(.063,.171),(0,.109),(-.063,.171)],
     .044,.084,1)
for s in SIGNS:
    ray((s*.112,.422,.058),(s*.027,.585,.111),.023,3)
    ray((s*.04,.406,.13),(s*.058,.164,.13),.012,10)
    for i in range(5):
        y=.16+i*.047
        ray((0,y,.135),(s*.052,y+.033,.135),.007,10 if i%2 else 2)
for i in range(-6,7):
    a=i*.21
    ray((.194*math.sin(a),.776+.194*math.cos(a),.123),
        (.227*math.sin(a),.776+.227*math.cos(a),.123),.013,10)
for s in SIGNS:
    bone("Sandals",'hip',(s*.066,.35,0),core,s)
    x=s*.091
    tube([(s*.066,.339,0),(x,.156,-.01),(x,.04,.012)],[.055,.042,.026],0)
    for j in range(4):
        y=.054+j*.024
        hull([(y,.042,.043,0,x),(y+.016,.041,.042,0,x)],3 if j%2 else 2)
    lump(x,.031,-.038,.044,.031,.094,7)
    ray((x,.045,-.127),(x,.067,.012),.025,10)

bone("Jackal",'neck',(0,.656,0),core)
hull([(.649,.045,.057,0),(.724,.082,.093,-.012),
      (.807,.091,.091,-.006),(.846,.049,.048,.006)],0,9)
tube([(0,.752,-.044),(0,.728,-.122),(0,.719,-.184)],
     [.062,.041,.024],1,8)
lump(0,.719,-.184,.032,.019,.024,0,5)
for s in SIGNS:
    slab([(s*.024,.798),(s*.066,.889),(s*.128,1.004),(s*.119,.853),
          (s*.087,.792)],-.044,.081,3,.006)
    slab([(s*.038,.804),(s*.115,.976),(s*.099,.849),(s*.075,.811)],-.052,.03,0)
    slab([(s*.034,.828),(s*.092,.802),(s*.138,.716),
          (s*.118,.604),(s*.071,.663),(s*.066,.772)],-.044,.116,2)
    for j in range(6):
        y=.642+j*.027
        x=.075+.012*math.sin(j*.7)
        ray((s*x,y+.011,-.055),(s*(.124+.016*math.sin(j*.72)),y-.013,-.055),.01,10)
    ray((s*.005,.788,-.119),(s*.079,.812,-.078),.013,10)
    ray((s*.017,.722,-.18),(s*.065,.729,-.085),.006,3)
    ray((s*.012,.764,-.118),(s*.063,.78,-.093),.011,4)
    gem(s*.033,.772,-.114,.006,.009,5)
gem(0,.818,-.102,.027,.051,3)
gem(0,.817,-.114,.015,.026,9)

for s in SIGNS:
    bone("Sun crook" if s==1 else "Falcon mantle",'crook' if s==1 else 'mantle',
         (s*.156,.656,0),core,s)
    end=(.303,.491,-.136) if s==1 else (-.199,.352,-.063)
    elbow=(s*.219,.493,-.004)
    tube([(s*.142,.647,0),elbow,end],[.05,.037,.031],1,8)
    lump(s*.165,.625,0,.063,.07,.076,3)
    lump(*end,.04,.047,.04,0)
    for i in range(3):
        p=V(elbow).lerp(V(end),.23+i*.19)
        q=V(elbow).lerp(V(end),.37+i*.19)
        tube([p,q],[.046,.042],10 if i%2 else 3)
    if s<0:
        slab([(-.125,.633),(-.288,.695),(-.45,.651),(-.513,.312),(-.167,.507)],.031,.046,1)
        for i in range(10):
            x=-.166-.031*i
            y=.603+.062*math.sin(i*.299)
            u=x-.026-.035*math.sin(i*.214)
            v=.432-.022*i
            z=.021-i*.003
            slab([(x,y),(x-.055,y+.008),(u-.03,v+.047),
                  (u,v),(u+.014,v+.072)],z,.034,3)
            ray((x-.028,y,z-.014),(u,v+.027,z-.011),.026,[1,2,2,9][i%4])
        ray((-.134,.607,-.013),(-.319,.684,-.012),.038,3)
        ray((-.319,.684,-.012),(-.498,.609,-.017),.036,10)
        gem(-.302,.631,-.031,.041,.058,9)
        for i in range(8):
            x=-.186-i*.031
            ray((x,.632,.078),(x-.059,.491-.019*i,.078),
                .023,[2,3,1,2][i%4])
        ray((-.196,.559,.083),(-.482,.358,.083),.019,3)
        ray((-.172,.643,.084),(-.467,.533,.084),.021,10)
    else:
        tube([(.303,.064,-.136),(.303,.864,-.136)],[.012,.016],3,8)
        for i in range(8):
            y=.141+i*.083
            tube([(.303,y,-.136),(.303,y+.024,-.136)],[.016,.016],2)
        wheel(.385,.866,-.136,.082,.017,10,20,-TAU/4,TAU*.772)
        gem(.385,.872,-.137,.042,.065,4)
        gem(.385,.872,-.16,.013,.042,5)
        ray((.303,.712,-.136),(.303,.829,-.136),.033,10)
        ray((.303,.041,-.136),(.303,.163,-.136),.024,10)
bake()

# Rime Guardian
# A low, wide shield wall. The facets of the axe, ice spurs, beard and
# round shield share the same glacial blue accents and chipped edges.
figure('snow','Rime Guardian',[
    ('172738',0),('3c5671',0),('6e879e',0),('c3d6df',0),
    ('3ed6ff',.82),('cfffff',.96),('e7e7df',0),('467fa6',.01),
    ('7eceea',.11),('385564',0),('b59573',0)])
core=bone("Hauberk",'body',(0,.395,0))
hull([(.206,.153,.103,0),(.38,.199,.151,0),(.553,.229,.157,0),
      (.63,.221,.139,.02),(.671,.174,.105,.045)],0,10)
for s in SIGNS:
    tube([(s*.196,.617,.063),(s*.127,.582,.157),
          (s*-.09,.394,.153),(-s*.165,.331,.085)],
         [.034,.03,.029,.031],10,5)
    for i in range(5):
        x=.039+.046*i
        y=.718-i*.008
        ray((s*x,y,.121),(s*(x+.043),y-.167-.016*(i%2),.182),
            .043,3 if i%2 else 6)
        ray((s*x,y,.118),(s*(x-.014),y-.103,.195),.039,2)
gem(0,.471,.182,.071,.091,3)
gem(0,.471,.201,.046,.068,7)
gem(0,.471,.213,.021,.051,4)
for i in range(3):
    y=.224+i*.066
    w=.214-i*.011
    hull([(y,w,.16,0),(y+.06,w-.011,.149,0)],1 if i%2 else 2,10)
    for k in range(-2,3):
        x=k*.064
        z=-.168+.012*k*k
        gem(x,y+.015,z,.032,.042,1+(i+k)%2)
        gem(x,y+.019,z-.015,.007,.009,10)
for s in SIGNS:
    lump(s*.194,.612,.004,.135,.143,.185,2)
    for i in range(6):
        x=s*(.082+i*.046)
        y=.704-.007*i-.005*i*i
        z=-.154+.017*i
        ray((x,y,z),(x+s*.066,y-.192+.018*(i%3),z-.046),.052,3 if i%2 else 6)
        ray((x,y+.022,z+.039),(x+s*.089,y-.114,z-.057),.056,6)
    for i in range(4):
        x=.162+.04*i
        y=.653-i*.015
        h=.971-i*.069
        u=.217+i*.055
        a=(s*x,y,.042)
        b=(s*u,h,.089)
        ray(a,b,.071,7 if i%2 else 2)
        ray((s*x,y+.014,-.008),(s*u,h,.086),.048,8 if i%2 else 3)
    bone("Quilted thigh",'hip',(s*.136,.293,0),core,s)
    leg=current
    tube([(s*.132,.303,.019),(s*.158,.181,-.038)],[.093,.084],1,7)
    bone("Sabatons",'knee',(s*.158,.181,-.038),leg,s)
    x=s*.158
    hull([(.034,.09,.09,-.012,x),(.098,.076,.072,.006,x),(.178,.091,.087,-.023,x)],2)
    hull([(.107,.089,.081,0,x),(.154,.094,.094,-.015,x)],0)
    lump(x,.174,-.092,.064,.069,.054,3)
    gem(x,.179,-.144,.039,.047,7)
    hull([(0,.104,.143,-.052,x),(.047,.112,.152,-.054,x),
          (.091,.089,.102,-.026,x)],1)
    for i in range(-1,2):
        ray((x+.052*i,.071,-.128),(x+.058*i,.012,-.225+.021*abs(i)),.032,3)
    current=core

bone('Tusked helm','neck',(0,.619,-.072),core)
lump(0,.69,-.109,.123,.143,.112,0,9)
hull([(.712,.139,.132,-.108),(.773,.134,.135,-.107),
      (.835,.089,.093,-.096),(.865,.047,.055,-.082)],2,10)
hull([(.77,.146,.145,-.106),(.793,.141,.142,-.105)],10,10)
for s in SIGNS:
    tube([(s*.095,.752,-.095),(s*.157,.783,-.088),
          (s*.191,.856,-.043),(s*.167,.927,.003)],
         [.048,.041,.023,.003],3,7)
    slab([(0,.712),(s*.126,.756),(s*.136,.702),
          (s*.102,.598),(s*.087,.686),(0,.698)],-.238,.113,1,.006)
    ray((s*.004,.703,-.238),(s*.118,.745,-.233),.016,3)
    # Mammoth tusks curving past the cheeks.
    tube([(s*.069,.583,-.168),(s*.102,.523,-.238),(s*.157,.52,-.282),
          (s*.205,.559,-.291),(s*.232,.627,-.268),(s*.238,.683,-.224)],
         [.043,.041,.035,.025,.014,.003],6,7)
    tube([(s*.073,.58,-.185),(s*.095,.539,-.222)],[.047,.045],10,7)
    for i in range(4):
        x=.034+i*.019
        y=.623+i*.012
        ray((s*x,y,-.207),(s*x*1.13,.381+i*.039,-.241-.028*(i%2)),
            .029,8 if i%2 else 3)
pupils(.684,-.241,.052,.032,.009)
gem(0,.737,-.254,.027,.121,3)
gem(0,.774,-.27,.014,.039,7)
ray((0,.618,-.209),(0,.352,-.262),.044,6)
ray((0,.616,-.233),(0,.434,-.28),.028,8)

for s in SIGNS:
    bone("Runic aegis" if s==1 else "Crescent axe",'shield' if s==1 else 'axe',
         (s*.219,.594,0),core,s)
    elbow=(s*.336,.427,-.015)
    hand=(.295,.447,-.172) if s==1 else (-.343,.42,-.193)
    tube([(s*.207,.566,0),elbow,hand],[.081,.069,.056],1,7)
    tube([V(elbow).lerp(V(hand),.21),V(elbow).lerp(V(hand),.75)],[.086,.075],2,7)
    lump(*hand,.067,.069,.065,0)
    if s==1:
        x,y,z=.278,.447,-.226
        tube([(x,y,z+.04),(x,y,z-.011),(x,y,z-.046)],[.216,.231,.089],1,16)
        wheel(x,y,z-.018,.227,.015,3)
        wheel(x,y,z-.049,.088,.012,8,12)
        for i in range(8):
            a=i*TAU/8
            def rune(r,t=0):
                return (x+r*math.sin(a+t),y+r*math.cos(a+t),z-.067+.15*r)
            ray(rune(.056),rune(.214),.018,3)
            for s2 in SIGNS:
                ray(rune(.119),rune(.169,s2*.23),.011,4)
            gem(*rune(.223,TAU/16),.012,.016,10)
        gem(x,y,z-.071,.066,.088,7)
        gem(x,y,z-.096,.04,.061,4)
        gem(x,y,z-.116,.012,.038,5)
    else:
        tube([(-.343,.159,-.193),(-.343,.838,-.193)],[.016,.023],0,8)
        for j in range(5):
            y=.214+j*.088
            tube([(-.343,y,-.193),(-.343,y+.022,-.193)],[.023,.023],10)
        for t in SIGNS:
            def blade(r,h):
                return (-.343+t*r,h)
            slab([blade(0,.737),blade(.073,.777),blade(.149,.887),
                  blade(.179,.764),blade(.158,.649),blade(.092,.57),
                  blade(.097,.67),blade(0,.692)],-.226,.066,7,.005)
            slab([blade(.149,.888),blade(.201,.76),blade(.173,.636),
                  blade(.091,.569),blade(.144,.667),blade(.163,.757)],-.232,.077,3)
            ray((-.343,.718,-.241),(-.343+t*.145,.769,-.241),.012,4)
        gem(-.343,.716,-.232,.034,.056,8)
        ray((-.343,.756,-.193),(-.343,.915,-.193),.041,8)
bake()

# Moss Titan
# Roots twine through sunken terraces. Low cantilevered branches carry
# orchids and pendant vines, with a raised crown on the western trunk.
figure('jungle','Moss Titan',[
    ('172e27',0),('415444',0),('988762',0),('ebba5d',.05),
    ('c1ff57',.75),('fbffad',.92),('5d4135',0),('286549',0),
    ('5ba341',0),('98c959',0),('ed633d',.09),('fcac4e',.16),
    ('452e24',0),('82a898',0)])


def orchid(x,y,z,r):
    for i in range(6):
        a=i*TAU/6
        ray((x,y,z),(x+r*math.sin(a),y+r*math.cos(a),z-.011),r*.36,10+i%2)
    gem(x,y,z-.012,r*.22,r*.25,3)


def tuft(x,y,z,w,h,d,shade):
    hull([(y-.7*h,w*.48,d*.52,z,x),(y,w,d,z,x,.22),
          (y+.67*h,.77*w,.79*d,z,x+.025,-.09),
          (y+.92*h,.39*w,.41*d,z+.012,x+.012)],shade,7)


core=bone('Sunken shrine','body',(0,.393,0))
hull([(.223,.13,.093,0),(.392,.159,.094,0),(.533,.184,.125,0),
      (.629,.128,.104,.044)],12,8)
for s in SIGNS:
    tube([(s*.062,.241,.061),(s*.138,.396,.068),(s*.051,.565,.12),
          (s*.141,.757,.097)], [.03,.032,.039,.016],6,6)
    for i in range(3):
        x=.031+.043*i
        y=.531+.028*i
        ray((s*x,y,.143),(s*(x+.047),y-.13,.158),.037,8 if i%2 else 7)
    tuft(s*.194,.721,.117,.137,.072,.085,7)
    for i in range(3):
        x=.17+i*.039
        ray((s*x,.716,.177),(s*(x-.02),.588-.031*i,.163),.031,8+i%2)
orchid(-.046,.521,.192,.066)
orchid(.114,.594,.212,.043)
for s in SIGNS:
    for j in range(4):
        x=.04+j*.034
        tube([(s*x,.226,.014),(s*(x-.043),.321,-.049),
              (s*(x+.033),.457,-.096),(s*(x+.058),.563,-.072)],
             [.026,.038,.028,.035],6 if j%2 else 2,5)
    tube([(s*.108,.593,.04),(s*.168,.681,.034),
          (s*.233,.743,.058),(s*.287,.792,.032)],
         [.054,.049,.038,.023],6)
    tube([(s*.156,.672,.032),(s*.151,.799,.037),
          (s*.094,.86,.069)], [.041,.033,.012],12)
    # Suspended roots that surround the stepped plinth.
    for k in range(2):
        x=s*(.121+k*.04)
        tube([(x,.373,-.071),(x+s*.034,.278,-.12),
              (x-s*.018,.149+k*.067,-.138)],[.018,.012,.002],7,4)
# Broad asymmetrical canopy and trailing leaves.
for i,(x,y,z,w,h,d) in enumerate([
    (-.297,.813,.036,.235,.095,.193),(-.114,.869,.027,.202,.125,.16),
    (.142,.842,.052,.196,.086,.167),(.32,.77,.05,.132,.079,.124),
    (-.164,.961,.008,.14,.055,.132),(.01,.942,.103,.128,.049,.116),
    (.088,.864,-.073,.116,.056,.096),(-.353,.86,-.037,.136,.064,.121)]):
    tuft(x,y,z,w,h,d,[7,8,7,8,9,8,8,8][i])
    for j in range(3):
        u=x+(j-1)*w*.4
        ray((u,y,z-d*.72),(u-.019,y-.093+.02*(j%2),z-d),.024,8 if j%2 else 7)
for x,y,z,r in [(-.31,.84,-.161,.059),(-.236,.873,-.149,.04),
                (.176,.844,-.142,.039),(-.062,.977,-.12,.037)]:
    orchid(x,y,z,r)
for j in range(3):
    y=.264+j*.038
    w=.114+j*.023
    slab([(-w,y),(-w-.017,y+.042),(w+.017,y+.042),(w,y)],-.161,.217,1+j%2)
    gem(0,y+.013,-.18,.022,.028,3)

bone("Terrace mask",'neck',(0,.5,-.08),core)
slab([(-.085,.358),(-.169,.484),(-.152,.621),
      (.152,.621),(.169,.484),(.085,.358)],-.164,.136,1,.009)
for i in range(3):
    y=.584+i*.043
    w=.242-i*.049
    slab([(-w+.019,y),(-w,y+.046),(w,y+.046),(w-.019,y)],
         -.197+i*.032,.227-i*.026,1+i%2,.004)
    ray((-w,y+.037,-.205+i*.032),(w,y+.037,-.205+i*.032),.012,3)
for s in SIGNS:
    slab([(s*.018,.49),(s*.075,.476),(s*.142,.499),(s*.135,.567),
          (s*.018,.553)],-.19,.032,0)
    slab([(0,.511),(s*.127,.569),(s*.167,.598),(0,.588)],-.209,.049,2)
    ray((s*.023,.5,-.21),(s*.144,.557,-.21),.013,3)
    gem(s*.072,.503,-.205,.032,.021,4)
    gem(s*.072,.503,-.219,.007,.014,5)
    ray((s*.028,.431,-.193),(s*.115,.468,-.187),.022,2)
    gem(s*.153,.491,-.19,.024,.081,3)
    wheel(s*.163,.422,-.16,.038,.009,3,8)
    for j in range(3):
        x=s*(.152+.035*j)
        ray((x,.626,-.177),(x+s*.036,.543,-.235),.023,7+j)
    orchid(s*.183,.614,-.208,.044)
for i in range(-2,3):
    x=i*.029
    ray((x,.427,-.178),(x,.312+.031*abs(i),-.203),.021,13 if i%2 else 2)
gem(0,.476,-.207,.031,.076,2)
gem(0,.601,-.222,.041,.053,3)
gem(0,.601,-.236,.022,.033,4)

for s in SIGNS:
    leg=bone("Root",'hip',(s*.089,.31,0),core,s)
    tube([(s*.069,.315,0),(s*.141,.206,.036),(s*.134,.163,-.009)],
         [.086,.079,.065],6,7)
    bone("Buttress",'knee',(s*.134,.163,-.009),leg,s)
    for i in range(-1,2):
        x=.164+.068*i
        tube([(s*.131,.193,-.033*i),(s*(.144+.033*i),.072,.019*i),
              (s*x,.026,-.046),(s*(x+.023*i),.009,-.15+.046*abs(i))],
             [.059,.043,.029,.005],12 if i else 6,5)
    tuft(s*.149,.139,-.063,.083,.056,.057,7)
    arm=bone("Sacred fig",'bough',(s*.187,.545,.028),core,s)
    tube([(s*.151,.535,.028),(s*.269,.596,.037),(s*.356,.495,.014),
          (s*.381,.284,-.061),(s*.425,.16,-.107)],
         [.096,.089,.064,.078,.06],6,7)
    for j in SIGNS:
        tube([(s*.181,.551,.052*j),(s*.286,.567,-.023+j*.074),
              (s*(.363+j*.051),.392,-.079),(s*(.418-.049*j),.216,-.095)],
             [.035,.031,.027,.021],2 if j==1 else 12,5)
    for j in range(3):
        x=s*(.427+.044*(j-1))
        tube([(s*.411,.197,-.099),(x,.115,-.113),
              (x+s*.025,.068,-.176),(x,.063,-.218)],
             [.03,.028,.018,.003],12 if j%2 else 6,5)
    for i in range(2):
        y=.306+i*.053
        x=s*(.385-.019*i)
        hull([(y,.096,.103,-.057,x),(y+.036,.101,.108,-.054,x)],1 if i else 2,6)
        gem(x,y+.017,-.154,.018,.024,3)
    tuft(s*.292,.625,-.005,.158,.083,.139,7)
    tuft(s*.326,.656,-.053,.119,.061,.099,8)
    orchid(s*.335,.63,-.156,.044)
    for i in range(2):
        x=.376+.038*i
        y=.62-.014*i
        bone("Liana",'vine',(s*x,y,-.092),arm,s,i)
        tube([(s*x,y,-.092),(s*(x+.031),y-.107,-.131),
              (s*(x+.014),y-.193,-.158),(s*(x+.038),y-.239-i*.061,-.151)],
             [.011,.009,.008,.006],7,4)
        for j in range(3):
            a=(s*(x+.024),y-.071-j*.056,-.146)
            ray(a,(a[0]+.029*(-1)**j,a[1]-.066,-.159),.018,9 if i else 8)
        gem(s*(x+.038),y-.239-i*.061,-.151,.013,.025,3)
bake()

bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND),compress=True)
out=ROOT/'src/gpu/boss-forge.js'
out.write_text('// Generated in Blender by tools/guardians/forge.py\nexport const greatForms='
               +json.dumps(forms,separators=(',',':'))+';\n',encoding='utf8',newline='\n')
