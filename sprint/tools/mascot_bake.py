"""Read the project's original Blender mascot. Never save into the artist's file.

Run blender -b --factory-startup --python sprint/tools/mascot_bake.py. meshoptimizer
runs offline; native clients only need to decode two compact index buffers.
"""
from pathlib import Path
import json,subprocess,math,tempfile
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import numpy as np

home=Path(__file__).resolve().parent.parent
source=home.parent/'concept/design/mascot.blend'
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
scene=bpy.context.scene
scene.frame_set(1)
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
basis=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
names=['marmalade','pale','rust','ruby','lemon','melon','pink','cherry','cocoa','ink','snow','iris','eye','glint','gold','bronze','mint','carmine','blue']
# Canonical joint-local positions. Two mirrored paws/eyes share the same
# sculpted source, while the asymmetry of the face, tufts and cape is kept.
targets={
 'Orange mochi':2580, 'Vanilla bib':1260,'Cheek tuft':168,'Ear outer':439,'Ear blossom':252,
 'Mochi cheeks':360,'Nose':188,'Nose glint':52,'Smile':195,'Tongue':144,'Fang':75,
 'Eye white':348,'Eye liner':242,'Amber iris':310,'Pupil':392,'Eye sparkle':91,
 'Blush':142,'Blush stripe':28,'Brows':145,'Whiskers':37,'Whisker smile':62,
 'Marmalade stripes':168,'Stripes':78,
 'Body':556,'Belly':306,'Silk collar':180,'Necklace':120,'Flying cape':541,'Gold trim':340,
 'Snow boot':170,'Toe':50,'Leg':144,'Sleeve':183,'Tiger tail':252,'Tail ring':68,'Tail tip':106,
 'Golden seal':112,'Stamp':102,'Badge':128,'Mitten':302,'Toes':164,'Beans':112,
 'Polished gold crown':1200,'Crown tip':111,'Jewel':102,'Sparkle':34,'Setting':76,
 'Royal lining':214,'Edge':236,
}
def anchor(n):return basis@bpy.data.objects[n].matrix_world@basis.inverted()
def offset(x,y,z):return Matrix.Translation((x,y,z))
pivots=[Matrix.Identity(4),anchor('Head'),anchor('Ear'),anchor('Ear.001'),anchor('Eye'),anchor('Eye.001'),
       anchor('Pupil'),anchor('Pupil.002'),anchor('Eye')@offset(0,.263,.151),anchor('Eye.001')@offset(0,.263,.151),
       anchor('Crooked crown'),anchor('Paw'),anchor('Paw.001'),anchor('Sleeve'),anchor('Sleeve.001'),
       offset(-.34,.144,-.114),offset(.34,.284,.326),anchor('Leg'),anchor('Leg.001'),offset(-.32,.5,-.265),
       offset(0,1.24,-.27),anchor('Head')@offset(0,-.30,0),offset(0,1.058,.66),anchor('Head')@offset(0,-.206,0)]
def joint(o,word):
    parents=[]
    q=o.parent
    while q:
        parents.append(q.name)
        q=q.parent
    if 'Crooked crown' in parents:return 10
    if 'Paw' in parents:return 11
    if 'Paw.001' in parents:return 12
    if 'Ear' in parents:return 2
    if 'Ear.001' in parents:return 3
    if 'Eye' in parents or 'Eye.001' in parents:
        i=int('Eye.001' in parents)
        if word=='Brows':return 8+i
        if 'Pupil' in parents or 'Pupil.002' in parents:return 6+i
        return 4+i
    if word in ('Smile','Tongue','Fang'):return 21
    if word in ('Mochi cheeks','Whisker smile'):return 23
    if 'Head' in parents:return 1
    if word=='Sleeve':return 13+int(o.matrix_world.translation.x>0)
    if word in ('Toe','Snow boot'):return 15+int(o.matrix_world.translation.x>0)
    if word=='Leg':return 17+int(o.matrix_world.translation.x>0)
    if word in ('Tiger tail','Tail ring','Tail tip'):return 19
    if word in ('Flying cape','Gold trim'):return 20
    if word in ('Golden seal','Stamp','Badge'):return 22
    return 0
def raw(mesh,attribute,dims):
    out=np.empty(len(mesh)*dims,dtype=np.float32 if attribute!='vertices' else np.int32)
    mesh.foreach_get(attribute,out)
    return out.reshape(-1,dims)
def transform(v,m,normal=False):
    array=np.asarray(m)[:3,:3]
    if normal:
        n=v@np.linalg.inv(array)
        return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
    return v@array.T+np.asarray(m)[:3,3]
def smooth_normals(pos,tri):
    # Blend area weighted face normals in joint coordinates.
    out=np.zeros_like(pos)
    f=pos[tri]
    n=np.cross(f[:,1]-f[:,0],f[:,2]-f[:,0])
    for i in range(3):np.add.at(out,tri[:,i],n)
    lens=np.linalg.norm(out,axis=1,keepdims=True)
    assert np.all(lens>1.e-10)
    return out/lens

def spindle(rows,sides,point):
    # Capped closed rings. Both tips are single vertices to preserve the
    # outline when the gaze or the base of the ear moves under a touch.
    vertices=[point(0,0)]
    faces=[]
    for j in range(1,rows):
        t=.5-.5*math.cos(math.pi*j/rows)
        base=len(vertices)
        for i in range(sides):
            vertices.append(point(t,math.tau*i/sides))
            a=base+i;b=base+(i+1)%sides
            if j==1:faces.append([0,b,a])
            else:faces.extend([[a-sides,b-sides,a],[a,b-sides,b]])
    end=len(vertices)
    for i in range(sides):faces.append([end,base+i,base+(i+1)%sides])
    vertices.append(point(1,0))
    pos=np.asarray(vertices)
    tri=np.asarray(faces,dtype=np.int32)
    f=pos[tri]
    if np.einsum('ij,ij->',np.cross(f[:,0],f[:,1]),f[:,2])<0:tri=tri[:,::-1]
    return pos,smooth_normals(pos,tri),tri

def sculpt_ears(inside,sgn):
    # Preserve the original joint, silhouette and dimensions, but replace
    # the box extrusion with a plump shell and a curved inner blossom.
    def profile(t):
        b=math.sqrt(min(1,max(0,1-((max(0,.247-t))/.247)**2)))
        top=max(0,1-t)
        w=.525*b*top**.855
        d=.288*b*top**.621
        y=-.276+.812*t
        x=sgn*(.025-.061*t+.056*t*t+.029*t**4)
        z=-.015-.063*math.sin(math.pi*t)+.078*t*t*t
        return x,y,z,w,d
    def vertex(u,a):
        t=.127+.692*u if inside else u
        x,y,z,w,d=profile(t)
        if inside:
            bulge=math.sqrt(max(0,4*u*(1-u)))
            f=.738*bulge*math.sin(a)
            x+=w*f
            z+=d*math.sqrt(1-f*f)+.006+.036*bulge*math.cos(a)
        else:
            x+=w*math.sin(a)
            z+=d*math.cos(a)
        return x,y,z
    return spindle(18,18,vertex)

def sculpt_tuft(p):
    # Rounded cheek fur, tucked into the head at the root with a turned tip.
    lo,hi=p.min(0),p.max(0);sign=1 if hi[0]>0 else -1
    def vertex(t,a):
        dx=min(abs(lo[0]),abs(hi[0]))+(hi[0]-lo[0])*t
        r=math.sqrt(max(0,4*t*(1-t)))
        v=(lo[1]+hi[1])/2+.088*t*t-.027
        return sign*dx,v+r*(.135-.066*t)*math.sin(a),.19+.07*t+r*(.207-.109*t)*math.cos(a)
    return spindle(11,10,vertex)

def sculpt_brows(sign):
    def vertex(t,a):
        u=2*t-1
        r=math.sqrt(max(0,1-u*u))
        return .235*u,sign*u*.091+.031*(1-u*u)+r*.085*math.sin(a),-.023*u*u+r*.069*math.cos(a)
    return spindle(10,11,vertex)

worldPos=[];worldNormals=[];worldTriangles=[]
meshes=[];vertices=0
for o in scene.objects:
    if o.type not in ('MESH','CURVE','FONT','SURFACE') or o.hide_render:continue
    ob=o.evaluated_get(dg)
    mesh=ob.to_mesh()
    mesh.calc_loop_triangles()
    xyz=raw(mesh.vertices,'co',3)
    normals=raw(mesh.vertices,'normal',3)
    tris=raw(mesh.loop_triangles,'vertices',3)
    word=o.name.split('.')[0]
    name=ob.active_material.name
    bone=joint(o,word)
    m=basis@ob.matrix_world
    if m.determinant()<0:tris[:,[0,2]]=tris[:,[2,0]]
    local=pivots[bone].inverted()@m
    p=transform(xyz,local);norm=transform(normals,local,True)
    original=len(tris)
    if word in ('Ear outer','Ear blossom'):
        p,norm,tris=sculpt_ears(word=='Ear blossom',1 if bone==3 else -1)
    if word=='Cheek tuft':p,norm,tris=sculpt_tuft(p)
    if word=='Brows':p,norm,tris=sculpt_brows(1 if bone==9 else -1)
    w=transform(p,pivots[bone]);n=transform(norm,pivots[bone],True)
    worldPos.extend(w.tolist());worldNormals.extend(n.tolist());worldTriangles.extend((vertices+tris).tolist())
    meshes.append(dict(name=o.name,original=original,group=bone,mat=names.index(name),pos=p,norm=norm,indices=tris,start=vertices,target=targets[word]))
    vertices+=len(p)
    if word=='Beans' and bone==12:
        # The source pose only ever showed the right palm. Reuse its soft
        # three toes and raised pad when the left hand turns out in play.
        w=transform(p,pivots[11]);n=transform(norm,pivots[11],True)
        worldPos.extend(w.tolist());worldNormals.extend(n.tolist());worldTriangles.extend((vertices+tris).tolist())
        meshes.append(dict(name='Left '+o.name,original=0,group=11,mat=names.index(name),pos=p,norm=norm,
                           indices=tris,start=vertices,target=88))
        vertices+=len(p)
    ob.to_mesh_clear()
print('Runtime sculpt before reduction',vertices,len(worldTriangles),len(meshes),flush=True)
# Local visibility around each point keeps the soft clay corners and the
# contact between cheek, paws, ear inlay and fur in all four lighting themes.
tree=BVHTree.FromPolygons(worldPos,worldTriangles,all_triangles=True,epsilon=1.e-6)
def shade(point,normal):
    n=Vector(normal)
    c=Vector(point)+n*.004
    opening=0.;total=0.
    for r in rays:
       k=r.dot(n)
       if k<=0:continue
       total+=k
       _,_,_,d=tree.ray_cast(c,r,.236)
       opening+=k if d is None else k*(.06+.94*min(1,d/.236)**.7)
    return opening/max(.00001,total)
rays=[]
for i in range(38):
    y=(i+.5)/19-1
    a=i*2.3999632297
    x=math.sqrt(1-y*y)
    rays.append(Vector((x*math.sin(a),y,x*math.cos(a))))
ambient=np.array([shade(p,n) for p,n in zip(worldPos,worldNormals)])
# The arm and leg origins sit midway along each limb. Measure from the
# body-facing end, rather than a sphere inside the hollow middle of the mesh.
def compute_seam_weights(pos,bone,word):
    x,y,z=pos.T
    parent=0
    if bone==1 and word in ('Orange mochi','Vanilla bib'):
        # Tuck the nape under the collar. Keep the cheeks free to emote.
        f=(-y-.48)/.33 * np.clip((.72-np.hypot(x,z))/.32,0,1)
        amount=.42
    elif bone in (13,14,17,18):
        axial=(y-y.min())/(y.max()-y.min())
        f=1-axial/.42
        amount=.46
    elif bone in (11,12) and word=='Mitten':
        parent=bone+2
        f=(-y-.22)/.58
        amount=.16
    elif bone==19 and word=='Tiger tail':
        f=1-np.linalg.norm(pos,axis=1)/.42
        amount=.48
    else:
        return np.zeros((2,len(pos)),np.uint8)
    t=np.clip(f,0,1)
    w=np.rint(255*amount*t*t*(3-2*t)).astype(np.uint8)
    return np.full(len(pos),parent,np.uint8),w

data=[]
with tempfile.TemporaryDirectory(prefix='mochi-source-') as d:
    temp=Path(d)
    with (temp/'source.bin').open('wb') as f:
        for item in meshes:
            pos=item.pop('pos');normal=item.pop('norm');indices=item.pop('indices');a=item.pop('start')
            word=item['name'].split('.')[0]
            # The shader paints blush and tail stripes. The packer weaves the cape.
            if word in ('Blush','Blush stripe','Tail ring','Flying cape','Gold trim'):continue
            j2,w2=compute_seam_weights(pos,item['group'],word)
            item.update({'at':f.tell(),'nv':len(pos),'ni':indices.size})
            f.write(pos.astype('<f4').tobytes())
            f.write(normal.astype('<f4').tobytes())
            f.write(ambient[a:a+len(pos)].astype('<f4').tobytes())
            f.write(j2.tobytes())
            f.write(w2.tobytes())
            # Two uint8 streams can leave an odd vertex count half a word short.
            f.write(bytes(-f.tell()%4))
            f.write(indices.astype('<u4').tobytes())
            data.append(item)
    (temp/'source.json').write_text(json.dumps(dict(meshes=data,palette=names)))
    subprocess.run(['node','--import','tsx',str(home/'tools/mascot_pack.mjs'),str(temp)],check=True,cwd=home)
