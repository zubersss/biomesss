"""Sculpt and pack 4 articulated astral guardians in Blender 5.2.

blender --background --factory-startup --python-exit-code 1 --python tools/guardians/astral.py -- /path/to/astrals.blend
Coordinates authored in engine space, in units of the 8.2 metre encounter height.
Each object in the Blender gallery has its origin on its in-game pivot.
"""
import base64
import json
from math import sin, cos, tau, sqrt
from pathlib import Path
import struct
import sys
import bpy
import bmesh
from mathutils import Vector as V

master = Path(sys.argv[sys.argv.index('--')+1]).resolve()
dest = Path(__file__).resolve().parents[2] / 'src/gpu/boss-astrals.js'
if not bpy.app.background or master.suffix != '.blend' or dest.parents[2] in master.parents:
    raise ValueError('Use Blender background mode and choose a .blend destination outside the game')
bpy.ops.wm.read_factory_settings(use_empty=True)
HEIGHT = 8.2
pack = {}


def xyz(p):
    x,y,z = p
    return V((x,-z,y))*HEIGHT


def game(v):
    return (v.x/HEIGHT,v.z/HEIGHT,-v.y/HEIGHT)


class Piece:
    def __init__(self,name,pivot,kind,parent=-1,side=0,order=0):
        self.name = name
        self.pivot = V(pivot)
        self.rig = [kind,*pivot,parent,side,round(order,6)]
        self.points,self.faces,self.inks = [],[],[]
        self.id = len(pieces)
        pieces.append(self)

    def ring(self,seq):
        ring = []
        for p in seq:
            ring.append(len(self.points))
            self.points.append(xyz(p-self.pivot))
        return ring

    def face(self,indices,ink):
        self.faces.append(indices)
        self.inks.append(ink)

    def join(self,a,b,ink):
        for i in range(len(a)):
            self.face([a[i-1],a[i],b[i],b[i-1]],ink[i] if isinstance(ink,list) else ink)

    def solid(self,line,widths,ink,n=7,axis=(1,0,0)):
        path=list(map(V,line))
        u=V(axis)
        for k,(p,r) in enumerate(zip(path,widths,strict=True)):
            t=(path[min(k+1,len(path)-1)]-path[max(k-1,0)]).normalized()
            if abs(u.dot(t))>.999:
                u=t.orthogonal()
            u=(u-t*u.dot(t)).normalized()
            v=t.cross(u)
            w,h=r if isinstance(r,tuple) else (r,r)
            row=self.ring(p+u*(w*cos(tau*i/n))+v*(h*sin(tau*i/n)) for i in range(n))
            if k:
                self.join(prev,row,ink[k-1] if isinstance(ink,list) else ink)
            else:
                self.face(row,ink[0] if isinstance(ink,list) else ink)
            prev=row
        self.face(row,ink[-1] if isinstance(ink,list) else ink)

    def oval(self,x,y,z,w,h,d,ink,n=8):
        ys=[-.99,-.64,0,.64,.99]
        self.solid([(x,y+h*a,z) for a in ys],[(w*sqrt(1-a*a),d*sqrt(1-a*a)) for a in ys],ink,n)

    def taper(self,a,b,width,ink,n=4):
        self.solid([a,b],[width,.0018],ink,n,axis=(0,0,1))

    def plaque(self,outline,centre,depth,colours):
        # An inset border, a second bevel and a raised main face.
        core=V(centre)
        for j,(scale,h) in enumerate([(1,0),(.88,.36),(.79,.67)]):
            row=self.ring(core+(V(v)-core)*scale+V((0,0,-depth*h)) for v in outline)
            if j:
                self.join(prev,row,colours[j-1])
            else:
                outer=row
            prev=row
        for rim,d,ink in [(row,-depth,colours[2]),(outer,depth,colours[3])]:
            top=self.ring([core+V((0,0,d))])[0]
            for k,b in enumerate(rim):
                self.face([top,rim[k-1],b],ink)


def moth():
    body=Piece('Velvet thorax',(0,.53,0),'body')
    body.oval(0,.54,0,.091,.161,.092,1,10)
    body.solid([(0,.48,0),(0,.40,.008),(0,.30,.027),(0,.19,.078),(0,.138,.126)],
               [.04,.065,.058,.035,.005],[0,2,1,0],9)
    for i in range(4):
        body.oval(0,.415-.053*i,.005+.015*i,.069-.007*i,.025,.068-.007*i,3 if i%2 else 6)
    head=Piece('Death mask',(0,.62,0),'neck',body.id)
    head.oval(0,.657,-.024,.086,.087,.074,1,9)
    head.taper((0,.647,-.109),(0,.53,-.115),.029,8,6)
    body.oval(0,.548,-.089,.033,.059,.018,4,6)
    for s in [-1,1]:
        head.oval(s*.05,.679,-.077,.033,.04,.024,4)
        head.oval(s*.048,.687,-.095,.012,.013,.009,5,5)
        head.solid([(s*.031,.695,-.012),(s*.059,.777,-.024),(s*.122,.85,-.045),(s*.199,.872,-.023)],
                   [.011,.009,.007,.002],8,5)
        for k in range(5):
            head.taper((s*(.065+.013*k),.782+.015*k,-.028),(s*(.054+.015*k),.815+.016*k,-.056),.006,3)
        wing=Piece('Forewing',(s*.052,.57,0),'mothwing',body.id,s)
        def outline(coords):
            return [(s*x,y,.132*x) for x,y in coords]
        wing.plaque(outline([(.035,.572),(.181,.733),(.41,.879),(.612,.94),(.739,.953),
                             (.65,.856),(.633,.777),(.591,.768),(.565,.692),(.526,.691),
                             (.471,.614),(.42,.621),(.331,.558),(.224,.52),(.048,.51)]),
                    (s*.347,.7,.045),.042,[0,3,2,1])
        # The eclipse eye on each forewing is repeated on its dorsal side.
        for dz in [-1,1]:
            z=.05+dz*.043
            wing.oval(s*.408,.735,z,.101,.086,.018,6,11)
            wing.oval(s*.407,.735,z+dz*.012,.075,.066,.015,0,10)
            wing.oval(s*.426,.737,z+dz*.023,.036,.037,.011,4,8)
            wing.oval(s*.441,.742,z+dz*.032,.014,.014,.006,5,6)
        for x,y in [(.62,.877),(.565,.8),(.50,.709),(.43,.65),(.352,.617)]:
            wing.oval(s*x,y,.132*x-.023,.017,.013,.012,8,5)
        for x,y in [(.42,.84),(.335,.72),(.35,.632),(.242,.557)]:
            wing.taper((s*.065,.558,-.018),(s*x,y,.132*x-.056),.012,0)
        wing=Piece('Swallowtail',(s*.049,.498,.026),'mothwing',body.id,s,1)
        wing.plaque([(s*x,y,z) for x,y,z in [
            (.026,.497,.048),(.186,.562,.091),(.371,.565,.079),(.487,.495,.11),
            (.43,.451,.11),(.44,.383,.12),(.365,.36,.117),(.328,.289,.14),
            (.293,.32,.12),(.21,.265,.107),(.145,.319,.083),(.08,.38,.062)]],
            (s*.26,.448,.096),.049,[0,6,1,2])
        wing.oval(s*.279,.441,.053,.072,.067,.019,3,9)
        wing.oval(s*.279,.441,.039,.052,.048,.018,0)
        wing.oval(s*.267,.455,.028,.024,.025,.015,5,7)
        wing.solid([(s*.302,.374,.114),(s*.296,.254,.153),(s*.34,.132,.143),(s*.416,.066,.065),
                    (s*.43,.031,.003)],[(.038,.012),(.033,.008),(.016,.006),(.024,.009),(.003,.003)],
                   [2,3,4,5],5)
        for i in range(3):
            body.solid([(s*.044,.562-.046*i,-.01),(s*(.154-.017*i),.534-.072*i,-.106),
                        (s*(.205-.04*i),.421-.07*i,-.124)],[.014,.009,.002],[1,8],4)


def serpent():
    body=Piece('Sandglass coil',(0,.43,0),'body')
    path=[]
    for i in range(21):
        a=.42+i*.278
        path.append((.294*cos(a),.292+.213*sin(a),.096*sin(a+.5)))
    path += [(.333,.342,.053),(.30,.46,.087),(.204,.56,.103),(.055,.587,.046),(0,.623,-.05)]
    widths=[.013+.074*min(i/11,1) for i in range(21)]+[.094,.10,.106,.105,.087]
    body.solid(path,widths,1,10,(0,0,1))
    for i in range(1,23):
        a=V(path[i])
        t=(V(path[i+1])-V(path[i-1])).normalized()
        n=t.cross(V((0,0,1))).normalized()
        r=widths[i]
        # Gold belly plates, interrupted by a thin ember seam.
        body.solid([a-t*.026,a,a+t*.024],[(r*1.025,r*1.015),(r*1.125,r*1.115),(r*1.04,r*1.04)],
                   [3 if i%3 else 4,2],7,(0,0,1))
        body.taper(a+n*(r*.74),a+n*(r*1.65)-t*.043,.031 if i>5 else .017,8,5)
    sun=Piece('Sun wheel',(0,.289,0),'orbit',body.id,1,0)
    sun.oval(0,.289,-.017,.117,.117,.057,4,14)
    sun.oval(0,.289,-.038,.094,.094,.056,0,12)
    for k in range(16):
        a=tau*k/16
        sun.taper((.099*sin(a),.289+.099*cos(a),-.045),(.142*sin(a+.12),.289+.142*cos(a+.12),-.045),
                  .016,5 if k%2 else 6)
    head=Piece('Hooded crown',(0,.616,-.035),'neck',body.id)
    head.oval(0,.699,-.123,.135,.132,.128,1,10)
    head.oval(0,.65,-.222,.121,.056,.102,2,10)
    jaw=Piece('Forked tongue',(0,.65,-.135),'jaw',head.id)
    jaw.oval(0,.554,-.194,.101,.036,.112,1,9)
    for s in [-1,1]:
        hood=Piece('Cobra hood',(s*.068,.69,-.05),'fan',head.id,s)
        hood.plaque([(s*x,y,z) for x,y,z in [(.032,.742,-.048),(.128,.865,.02),(.292,.874,.078),(.381,.80,.104),
            (.378,.691,.113),(.311,.589,.079),(.198,.54,.031),(.066,.495,.024)]],
            (s*.183,.71,.016),.087,[3,0,2,1])
        for k in range(5):
            hood.taper((s*.072,.693,-.109),(s*(.177+.159*sin(.24+.665*k)),.71+.137*cos(.21+.665*k),.008),.023,3 if k%2 else 0)
        hood.oval(s*.241,.735,-.059,.051,.073,.021,0,7)
        hood.oval(s*.241,.735,-.075,.022,.049,.013,4,6)
        head.solid([(s*.072,.782,-.135),(s*.14,.836,-.091),(s*.161,.943,.036),(s*.124,.998,.077)],
                   [.052,.043,.022,.002],[3,8,5],6)
        head.oval(s*.069,.726,-.225,.045,.029,.021,4,7)
        head.oval(s*.071,.728,-.247,.008,.021,.005,0,5)
        head.taper((s*.012,.749,-.245),(s*.163,.802,-.153),.032,3,5)
        head.taper((s*.081,.624,-.269),(s*.06,.53,-.296),.021,5,6)
        head.oval(s*.055,.663,-.311,.012,.008,.006,0,5)
        jaw.solid([(0,.57,-.225),(0,.571,-.334),(s*.027,.54,-.411)],[.009,.006,.002],4,4)
    head.taper((0,.725,-.222),(0,.907,-.103),.046,8,6)
    head.oval(0,.789,-.217,.018,.037,.015,4,6)



def manta():
    body=Piece('Ice keel',(0,.565,0),'body')
    body.solid([(0,.569,-.399),(0,.607,-.299),(0,.61,-.158),(0,.584,.084),(0,.536,.281),(0,.502,.389)],
               [(.053,.018),(.162,.071),(.201,.121),(.175,.103),(.092,.044),(.022,.025)],[1,2,1,0,1],12)
    body.solid([(0,.687,-.18),(0,.717,-.004),(0,.839,.169),(0,.711,.135),(0,.614,.197)],
               [(.033,.028),(.042,.109),(.004,.009),(.019,.037),(.039,.099)],[2,3,4,1],6)
    body.oval(0,.547,-.314,.067,.042,.049,0,8)
    body.oval(0,.547,-.349,.038,.024,.021,4,7)
    for s in [-1,1]:
        # A continuously lofted fin, with a second joint behind the outer cuff.
        fin=Piece('Pectoral sail',(s*.119,.592,-.056),'rayfin',body.id,s)
        tip=Piece('Fin tip',(s*.491,.641,.026),'rayfin',fin.id,s,1)
        rows=[(.091,.586,-.304,.292,.071),(.235,.57,-.24,.245,.062),
              (.348,.575,-.172,.231,.042),(.504,.646,-.099,.191,.029),
              (.628,.72,.009,.205,.022),(.751,.811,.136,.261,.011),(.838,.817,.306,.316,.004)]
        for part,base in [(fin,0),(tip,3)]:
            for index,(x,y,l,r,h) in enumerate(rows[base:base+4]):
                if index==0 and base:
                    x-=.023
                    y-=.009
                    h*=1.21
                # The leading edge and luminescent ventral ribbons run
                # continuously over the shoulder and across the tapered wing.
                row=part.ring(V((s*x,y+h*sin(tau*i/14),l+(r-l)*(.5-.5*cos(tau*i/14)))) for i in range(14))
                if index:
                    part.join(prev,row,[4,3,2,1,2,1,3,4,3,1,4,2,1,3])
                else:
                    part.face(row,1)
                prev=row
            part.face(row,2)
        for k,(x,y,z,r,h) in enumerate(rows[1:5]):
            part=fin if k<3 else tip
            part.oval(s*x,y,z,.019,.018,.022,5,5)
            for i in range(2):
                part.oval(s*x,y-h+.006,z+(r-z)*(.35+i*.32),.021,.012,.021,4,5)
        body.solid([(s*.137,.594,-.176),(s*.209,.563,-.323),(s*.24,.508,-.43),(s*.194,.465,-.55),
                    (s*.105,.49,-.596)],[.067,.059,.037,.018,.002],[2,3,4,5],7)
        body.oval(s*.129,.604,-.30,.044,.039,.041,0,7)
        body.oval(s*.129,.604,-.334,.029,.024,.018,4,7)
        body.oval(s*.129,.604,-.348,.011,.016,.013,5,5)
        for i in range(5):
            z=-.232+.051*i
            body.taper((s*.019,.491,z),(s*.163,.548,z+.053),.011,4 if i%2 else 3)
        # The central keel and paired lateral lines remain readable when
        # the ice ray banks away from the player.
        body.solid([(s*.036,.633,-.363),(s*.112,.675,-.235),(s*.152,.675,-.066),
                    (s*.119,.667,.054),(s*.034,.561,.292)],
                   [.005,.009,.012,.008,.004],[4,3,4,3],5)
        for k in range(4):
            body.oval(s*(.067-.005*k),.707-.006*k,-.163+.055*k,.013,.011,.021,5,5)
        # The baleen and streamers catch light from below as the ray swims.
        for i in range(3):
            x=.047+i*.049
            veil=Piece('Aurora streamer',(s*x,.525,.055),'tendril',body.id,s,i*1.35)
            line=[(s*x,.525,.055),(s*(x+.032),.398,.06),(s*(x+.126),.266+.042*i,.132),
                  (s*(x+.16),.168+.057*i,.21),(s*(x+.105),.043+.071*i,.336)]
            veil.solid(line,[(.021,.021),(.029,.014),(.022,.009),(.013,.007),(.002,.002)],[1,2,3,4],5)
            veil.oval(*line[-1],.014,.026,.017,4,5)
    parent=body.id
    path=[(0,.532,.251),(0,.502,.451),(0,.518,.648),(0,.572,.812),(0,.671,.967)]
    for i in range(4):
        piece=Piece('Barbed tail',path[i],'tail',parent,0,i)
        piece.solid(path[i:i+2],[.037-.006*i,.031-.006*i],2 if i%2 else 3,7)
        parent=piece.id
        if i==3:
            for s in [-1,1]:
                piece.taper((0,.634,.919),(s*.082,.748,.929),.021,4)
            piece.taper((0,.649,.935),(0,.807,1.093),.029,5)


def orchid():
    body=Piece('Bulb',(0,.57,0),'body')
    body.oval(0,.583,.043,.168,.179,.157,7,9)
    body.solid([(0,.569,.056),(-.082,.41,.101),(-.028,.32,.108),(.046,.203,.101),(.032,.125,.057)],
               [.12,.084,.053,.03,.006],[7,9,7,9],7)
    for s in [-1,1]:
        for k in range(2):
            stem=[(s*.039,.468,.111),(s*(.113+.049*k),.348,.087+.096*k),
                  (s*(.134+.123*k),.232+.045*k,-.012+.157*k),(s*(.103+.224*k),.116+.10*k,-.126+.22*k),
                  (s*(.195+.209*k),.023+.232*k,-.152+.34*k)]
            parent=body.id
            for i in range(4):
                root=Piece('Thorn root',stem[i],'tendril',parent,s,i+3*k)
                root.solid(stem[i:i+2],[.044-.008*i,.034-.009*i],7 if i%2 else 9,6)
                p=V(stem[i+1])
                root.taper(p,p+V((s*.074,-.041,-.055)),.017,8)
                parent=root.id
        body.taper((s*.049,.399,.06),(s*.291,.275,-.006),.066,9,6)
    for i in range(7):
        a=tau*i/7
        # The distal lips turn back like orchids, not a flat pinwheel.
        scale=[.425,.453,.473,.368,.368,.473,.453][i]
        def polar(x,y,z):
            return (sin(a)*y+cos(a)*x,.59+cos(a)*y-sin(a)*x,z)
        pivot=polar(0,.082,.078)
        piece=Piece('Velvet petal',pivot,'petal',body.id,0,a)
        w=.178 if i in (1,6) else .146
        outline=[(-.18,.19,.076),(-.58,.43,.096),(-.94,.63,.018),(-1,.826,-.023),
                 (-.86,.954,-.004),(-.47,1,.071),(-.18,.933,.097),(.29,.996,.086),
                 (.74,.934,.064),(1,.84,-.021),(.82,.602,-.029),(.36,.375,.043),(.24,.199,.058)]
        piece.plaque([polar(w*x,scale*y,z) for x,y,z in outline],
                     polar(-.01,.648*scale,-.048),.058,[3,6,2,1])
        for j in [-1,0,1]:
            piece.taper(polar(.012*j,.132,-.073),polar(.076*j,scale*(.87-.098*abs(j)),-.088),.012,6)
            piece.oval(*polar(.065*j,scale*(.811-.065*abs(j)),-.085),.016,.016,.013,4 if j else 5,5)
        piece.taper(polar(.002,.142,.072),polar(-.14,scale*.996,.138),.044,9)
    # A ring of recurved teeth around a slit pupil in the blossom's throat.
    mouth=Piece('Snap trap',(0,.59,-.042),'neck',body.id)
    mouth.oval(0,.59,-.069,.185,.183,.104,0,13)
    mouth.oval(0,.59,-.157,.088,.088,.041,4,9)
    mouth.oval(0,.59,-.188,.03,.079,.019,0,7)
    mouth.oval(.022,.63,-.206,.014,.019,.009,5,6)
    for i in range(14):
        a=tau*(i+.5)/14
        def at(r,z):
            return (sin(a)*r,.59+cos(a)*r,z)
        mouth.solid([at(.15,-.098),at(.16,-.159),at(.13,-.228),at(.093,-.241)],
                    [.041,.031,.018,.002],[2,3,8 if i%2 else 5],5)
        mouth.oval(*at(.164,-.16),.022,.022,.021,6,5)


def export_piece(p):
    mesh=bpy.data.meshes.new(p.name)
    mesh.from_pydata(p.points,[],p.faces)
    for m in materials:
        mesh.materials.append(m)
    for face,k in zip(mesh.polygons,p.inks,strict=True):
        face.material_index=k
    bm=bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges), p.name
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm,faces=list(bm.faces),quad_method='BEAUTY')
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj=bpy.data.objects.new(p.name,mesh)
    gallery.objects.link(obj)
    p.obj=obj
    if p.rig[4]<0:
        obj.location=xyz(p.pivot)+V((offset,0,0))
    else:
        parent=pieces[p.rig[4]]
        obj.parent=parent.obj
        obj.location=xyz(p.pivot-parent.pivot)
    obj['joint_type']=p.rig[0]
    obj['parent_index']=p.rig[4]
    obj['side']=p.rig[5]
    obj['phase']=p.rig[6]
    # Small indexed runs keep indices at one byte even on complex joints.
    data=bytearray()
    indices={}
    faces=bytearray()
    def emit():
        data.extend(struct.pack('<BH',len(indices),len(faces)//4))
        for v in indices:
            data.extend(struct.pack('<hhh',*v))
        data.extend(faces)
        indices.clear()
        faces.clear()
    # Blender appends triangles created by splitting quads. Restore
    # locality before partitioning into runs to avoid duplicated vertices.
    for face in sorted(mesh.polygons,key=lambda f:min(f.vertices)):
        if len(indices)>252:
            emit()
        tri=[]
        for vi in face.vertices:
            pt=tuple(round(v*4096) for v in game(mesh.vertices[vi].co+xyz(p.pivot)))
            tri.append(indices.setdefault(pt,len(indices)))
        assert len(set(tri))==3, p.name
        faces.extend([*tri,face.material_index])
    emit()
    return data,len(mesh.polygons)


# Base, shadow, middle, rim, energy, highlights and four local accents.
specs = [
    ('prairie',moth,'Eclipse','110e21 222036 622b45 be4950 ff4119 ffe899 c34225 322343 e7a459 81506f'),
    ('desert',serpent,'Hollow Sun','27152b 512237 9f4932 e29848 ff7a12 fff3b8 e76013 843f27 fed266 ff9231'),
    ('snow',manta,'Aurora Wraith','131537 203967 4b60af 92a3ef 36f6da d5fff1 da67b0 43406b 22a29a 73f2ef'),
    ('jungle',orchid,'Orchid Void','160e26 442450 922568 e35f89 ff409a fff0b1 ff9b66 184338 ffcd7c 468757')]
glow=[0,0,0,.04,.75,.97,.25,0,.11,.01]
for index,(biome,factory,label,hexes) in enumerate(specs):
    offset=(index-1.5)*16
    palette=[int(s,16) for s in hexes.split()]
    pieces=[]
    gallery=bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(gallery)
    materials=[]
    for i,c in enumerate(palette):
        mat=bpy.data.materials.new(label+' %02d'%i)
        mat.diffuse_color=tuple(((c>>s&255)/255)**2 for s in (16,8,0))+(1.,)
        bsdf=mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value=mat.diffuse_color
        bsdf.inputs['Roughness'].default_value=.48
        bsdf.inputs['Emission Color'].default_value=mat.diffuse_color
        bsdf.inputs['Emission Strength'].default_value=glow[i]*2.8
        materials.append(mat)
    factory()
    joints=[]
    total=0
    for piece in pieces:
        data,count=export_piece(piece)
        joints.append([*piece.rig,base64.b64encode(data).decode('ascii')])
        total+=count
    print(label,len(pieces),'joints',total,'triangles')
    assert total<=4608 and len(pieces)<=32, label
    pack[biome]={'palette':list(zip(hexes.split(),glow,strict=True)),'joints':joints}

def compact(obj):
    return json.dumps(obj,separators=(',',':'))

bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True)
dest.write_text('// Blender gallery generated by tools/guardians/astral.py\n'
                'export const astrals={\n'+
                ''.join(f'  {k}:{compact(v)},\n' for k,v in pack.items())+'};\n',encoding='utf8',newline='\n')
