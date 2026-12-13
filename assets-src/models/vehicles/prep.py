# Turns the downloaded CC-BY vehicles into film-ready GLBs:
# metres, wheels on z=0, front = -Y (glTF +Z), separate Wheel_* nodes, web-sized.
import bpy,bmesh,sys,os,math
from mathutils import Vector,Matrix
HERE=os.path.abspath('.'); OUT=os.path.join(HERE,'out'); os.makedirs(OUT,exist_ok=True)
only=sys.argv[sys.argv.index('--')+1:]
def load(n):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(HERE,n+'.glb'))
    ms=[]
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH' or not o.data.materials or (o.data.materials[0] and o.data.materials[0].name.startswith('Ground')): continue
        ms.append(o)
    for o in ms:
        mw=o.matrix_world.copy(); o.data=o.data.copy(); o.data.transform(mw); o.parent=None; o.matrix_world=Matrix.Identity(4)
        if mw.determinant()<0: o.data.flip_normals()
    for o in list(bpy.context.scene.objects):
        if o not in ms: bpy.data.objects.remove(o)
    return ms
def mat(name,col,rough=.5,metal=0,cc=0,alpha=1,emit=None,img=None,clip=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); i=b.inputs
    i['Base Color'].default_value=(*col,1); i['Roughness'].default_value=rough; i['Metallic'].default_value=metal
    i['Coat Weight'].default_value=cc; i['Coat Roughness'].default_value=.08; i['Alpha'].default_value=alpha
    if emit: i['Emission Color'].default_value=(*emit,1); i['Emission Strength'].default_value=1
    if img:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.join(HERE,img)); nt.links.new(t.outputs['Color'],i['Base Color']); nt.links.new(t.outputs['Alpha'],i['Alpha'])
    if alpha<1 or img: m.surface_render_method='BLENDED'
    m.use_backface_culling=not(alpha<1 or img) and False
    return m
def xform(ms,M):
    for o in ms: o.data.transform(M)
def bounds(ms):
    a=Vector((1e9,)*3); b=-a
    for o in ms:
        for v in o.data.vertices: a=Vector(map(min,a,v.co)); b=Vector(map(max,b,v.co))
    return a,b
def split(o,pred,name):
    """Move the faces for which pred(centre) holds into a new object."""
    bm=bmesh.new(); bm.from_mesh(o.data); sel=[f for f in bm.faces if pred(f.calc_center_median())]
    if not sel: bm.free(); return None
    keep=set(sel); nb=bm.copy(); nb.faces.ensure_lookup_table(); bm.faces.ensure_lookup_table(); idx={f.index for f in sel}
    bmesh.ops.delete(nb,geom=[f for f in nb.faces if f.index not in idx],context='FACES'); bmesh.ops.delete(bm,geom=sel,context='FACES')
    bm.to_mesh(o.data); bm.free(); me=o.data.copy(); me.name=name; nb.to_mesh(me); nb.free()
    n=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(n); return n
def islands_by(o,pred,name):
    """Like split, but decides per connected island (by its centre)."""
    bm=bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    d=bm.verts.layers.int.new('i'); w=bm.copy(); w.faces.ensure_lookup_table(); bmesh.ops.remove_doubles(w,verts=w.verts,dist=1e-4) if False else None
    seen=set(); idx=set()
    for f in bm.faces:
        if f.index in seen: continue
        st=[f]; isl=[]; seen.add(f.index)
        while st:
            g=st.pop(); isl.append(g)
            for v in g.verts:
                for h in v.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        c=Vector(); a=Vector((1e9,)*3); b=-a
        for g in isl:
            for v in g.verts: a=Vector(map(min,a,v.co)); b=Vector(map(max,b,v.co))
        if pred((a+b)/2,a,b): idx|={g.index for g in isl}
    bm.free(); w.free()
    if not idx: return None
    k=[-1]
    bm=bmesh.new(); bm.from_mesh(o.data); nb=bm.copy()
    bmesh.ops.delete(nb,geom=[f for f in nb.faces if f.index not in idx],context='FACES'); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.index in idx],context='FACES')
    bm.to_mesh(o.data); bm.free(); me=o.data.copy(); me.name=name; nb.to_mesh(me); nb.free()
    n=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(n); return n
def weld(o,d=1e-4):
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=d); bm.to_mesh(o.data); bm.free()
def dec(o,ratio):
    if ratio>=1: return
    weld(o); bpy.context.view_layer.objects.active=o; m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio; bpy.ops.object.modifier_apply(modifier='d')
def join(obs,name):
    obs=[o for o in obs if o and len(o.data.polygons)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name; return o
def hub(o):
    a,b=bounds([o]); c=(a+b)/2; o.data.transform(Matrix.Translation(-c)); o.location=c; return o
def smooth(o,ang=40):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(ang)) 
def tinybox(name,c,s,m,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c); o=bpy.context.object; o.name=name; o.data.transform(Matrix.Diagonal((*s,1))); 
    if bevel:
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=2; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.transform_apply(location=True); o.data.materials.append(m); return o
def decal(name,m,target,c,w,h,side,off=.006,n=(24,8)):
    """Image sticker wrapped on the body. side +1/-1 = flank at x=+/-; 'f' front; 'h' hood."""
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); g=[]
    for j in range(n[1]+1):
        for i in range(n[0]+1):
            u=i/n[0]; v=j/n[1]; a=(u-.5)*w; b=(v-.5)*h
            if side in(1,-1): p=(c[0],c[1]+side*a,c[2]+b)
            elif side=='f': p=(c[0]+a,c[1],c[2]+b)
            else: p=(c[0]+a,c[1]+b,c[2])
            g.append((bm.verts.new(p),u,v))
    for j in range(n[1]):
        for i in range(n[0]):
            q=[g[j*(n[0]+1)+i],g[j*(n[0]+1)+i+1],g[(j+1)*(n[0]+1)+i+1],g[(j+1)*(n[0]+1)+i]]
            f=bm.faces.new([x[0] for x in q])
            for l,x in zip(f.loops,q): l[uv].uv=(x[1],x[2])
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if target:
        import numpy as np
        from mathutils.bvhtree import BVHTree
        tm=bmesh.new(); tm.from_mesh(target.data); bv=BVHTree.FromBMesh(tm); tm.free()
        ax=0 if side in(1,-1) else (1 if side=='f' else 2); sg=side if side in(1,-1) else (-1 if side=='f' else 1); ua,va=[k for k in(0,1,2) if k!=ax]
        dr=Vector((0,0,0)); dr[ax]=-sg; P=[]; C=Vector(c)
        for v in me.vertices:
            h=bv.ray_cast(v.co,dr,.9)
            if h[0] is not None: P.append((v.co[ua]-C[ua],v.co[va]-C[va],h[0][ax]))
        P=np.array(P); A=lambda q:np.stack([np.ones(len(q)),q[:,0],q[:,1],q[:,0]**2,q[:,1]**2,q[:,0]*q[:,1]],1); w=np.ones(len(P))
        for _ in range(25):
            co=np.linalg.lstsq(A(P)*w[:,None],P[:,2]*w,rcond=None)[0]; r=P[:,2]-A(P)@co; w=1/np.maximum(np.abs(r),.002)**.5; w[np.abs(r)>.03]*=.02
        inl=np.abs(r)<.015; lift=max(0,(sg*r[inl]).max()) if inl.any() else 0
        print('OUTdecal',name,m.name,side,'hits',len(P),'inliers',int(inl.sum()),'lift mm',round(lift*1000,1))
        q=np.array([(v.co[ua]-C[ua],v.co[va]-C[va]) for v in me.vertices]); z=A(q)@co
        for v,k in zip(me.vertices,z): v.co[ax]=k+sg*(min(lift,.008)+off*.5)
    smooth(o,80); return o
def ground(ms):
    a,b=bounds(ms); xform(ms,Matrix.Translation((-(a.x+b.x)/2,-(a.y+b.y)/2,-a.z)))
def finish(n,body,wheels,extra=()):
    tot=0
    for o in bpy.context.scene.objects:
        if o.type=='MESH': o.data.calc_loop_triangles(); tot+=len(o.data.loop_triangles)
    print('OUT',n,'tris',tot,[ (w.name,[round(v,2) for v in w.location]) for w in wheels])
    for im in bpy.data.images:
        lim=1024 if im.name.startswith(('hunter_0','dec_l200')) else 512
        if im.size[0]>lim: im.scale(lim,max(1,int(im.size[1]*lim/im.size[0])))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,n+'.glb'),export_format='GLB',export_yup=True,export_apply=False,export_image_format='WEBP',export_image_quality=86,export_animations=False)
def pick(ms,*names): return [o for o in ms if any(m and m.name in names for m in o.data.materials)]

def uaz469():
    ms=load('uaz469'); xform(ms,Matrix.Scale(.00975,4)); ground(ms)
    w=[o for o in ms if o.name.startswith('wheel')]; body=join([o for o in ms if o not in w],'Body')
    for o in w:
        a,b=bounds([o]); c=(a+b)/2; o.name='Wheel_'+('F' if c.y<0 else 'R')+('L' if c.x>0 else 'R'); hub(o)
    finish('uaz_469',body,w)
def hunter():
    ms=load('uaz_hunter'); a,b=bounds(pick(ms,'UV_Chassis')); print('OUTraw',a,b); xform(ms,Matrix.Translation(Vector((-110.39,-207.05,-4.66))-a)); yaw=math.atan2(5.1,163); pit=math.atan2(3.2,247)
    xform(ms,Matrix.Scale(.0098,4)@Matrix.Rotation(-pit,4,'X')@Matrix.Rotation(-yaw,4,'Z'))
    ch=pick(ms,'UV_Chassis')[0]; rest=[o for o in ms if o is not ch]; R=Matrix.Scale(.0098,4)@Matrix.Rotation(-pit,4,'X')@Matrix.Rotation(-yaw,4,'Z')
    H={'FL':(88.2,-140.6,33.1),'FR':(-74.8,-145.7,33.1),'RL':(77.6,106.3,36.3),'RR':(-84.7,99.7,36.3)}; H={k:R@Vector(v) for k,v in H.items()}
    print('OUThubs',{k:[round(x,3) for x in v] for k,v in H.items()}); mx=sum(v.x for v in H.values())/4; lo=sum(v.z for v in H.values())/4-.372
    T=Matrix.Translation((-mx,0,-lo)); xform(ms,T); ws=[]
    for k,v in H.items():
        v=T@v; ws.append(split(ch,lambda c,v=v:abs(c.x-v.x)<.15 and math.hypot(c.y-v.y,c.z-v.z)<.385,'Wheel_'+k))
    for im,fn in (('Image_0','hunter_0.png'),('Image_3','hunter_3.png')):
        new=bpy.data.images.load(os.path.join(HERE,fn))
        for m in bpy.data.materials:
            for nd in (m.node_tree.nodes if m.node_tree else []):
                if nd.type=='TEX_IMAGE' and nd.image and nd.image.name==im: nd.image=new
    for o,r in ((ch,.5),(pick(rest,'UV_Interior')[0],.38),(pick(rest,'UV_Details')[0],.6)): dec(o,r)
    print('OUTw',[w and len(w.data.polygons) for w in ws],[round(x,2) for x in bounds([ch])[0]],[round(x,2) for x in bounds([ch])[1]])
    for w in ws: hub(w)
    body=join(rest+[ch],'Body'); finish('uaz_hunter',body,ws)
def truck():
    ms=load('truck'); S=1.33; xform(ms,Matrix.Scale(S,4)); a,b=bounds(pick(ms,'M_dump_truck_E_01')); xform(ms,Matrix.Translation((-(a.x+b.x)/2,0,-a.z)))
    white=mat('WhitePaint',(.86,.87,.87),.35,0,.6); dark=mat('DarkTrim',(.035,.037,.04),.6)
    cab=pick(ms,'M_dump_truck_D_01')[0]; bed=pick(ms,'M_dump_truck_A_01')[0]; wh=pick(ms,'M_dump_truck_E_01')[0]
    a,b=bounds([bed]); bpy.data.objects.remove(bed); ms.remove(bed)
    for c in ms:
        k=c.data.materials[0].name
        if k in('M_dumb_truck_B_01.1','M_dumb_truck_B_01','M_dump_truck_D_01'): print('OUTcab',k,c.name,[round(x,2) for x in bounds([c])[0]],[round(x,2) for x in bounds([c])[1]])
        if k.startswith('M_dumb') or k=='M_dump_truck_D_01': c.data.materials.clear(); c.data.materials.append(white); c.data.materials.append(dark)
        if k=='M_dumb_truck_B_01.1':
            bm=bmesh.new(); bm.from_mesh(c.data); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,1.36),plane_no=(0,0,1)); bm.to_mesh(c.data); bm.free()
            for p in c.data.polygons: p.material_index=0 if p.center.z>1.36 else 1
        elif k!='M_dump_truck_E_01' and (k.startswith('M_dumb') or k=='M_dump_truck_D_01'):
            for p in c.data.polygons: p.material_index=1
    ws=[]
    for k,y0 in (('F',-1.79),('M',.72),('R',1.885)):
        for sx in(1,-1):
            f=lambda c,sx=sx,y0=y0*S if False else y0: c.x*sx>0 and abs(c.y-y0*S)<.8
            ws.append(split(wh,f,'Wheel_'+k+('L' if sx>0 else 'R')))
    for w in ws: hub(w)
    # tall ribbed box, as on the truck in the photo
    y0,y1,z0,z1,hw=-1.42,3.78,1.24,3.5,1.24; parts=[tinybox('box',(0,(y0+y1)/2,(z0+z1)/2),(hw*2,y1-y0,z1-z0),white,.03)]
    n=16
    for i in range(n+1):
        y=y0+.06+(y1-y0-.12)*i/n
        for s in(1,-1): parts.append(tinybox('r',(s*(hw+.02),y,(z0+z1)/2),(.05,.07 if i%n else .12,z1-z0-.04),white,.012))
    for s in(1,-1):
        for z in(z0+.06,z1-.05): parts.append(tinybox('rail',(s*(hw+.035),(y0+y1)/2,z),(.07,y1-y0+.04,.12),white,.015))
        for x in(.35,.9): parts.append(tinybox('bar',(s*x,y1+.03,(z0+z1)/2),(.04,.04,z1-z0-.1),dark))
    for i in range(7): parts.append(tinybox('fr',(-hw+.15+i*(2*hw-.3)/6,y0-.02,(z0+z1)/2),(.08,.05,z1-z0-.06),white,.012))
    parts.append(tinybox('sub',(0,(y0+y1)/2,z0-.08),(1.0,y1-y0,.16),dark))
    rc=mat('RedCrescentText',(1,1,1),.5,img='dec_rc_text.png'); ro=mat('RedCrescent',(1,1,1),.5,img='dec_crescent.png')
    body=join([o for o in ms if o not in(wh,)]+([wh] if len(wh.data.polygons) else [])+parts,'Body'); 
    D=[]
    for s in(1,-1):
        D.append(decal('d',rc,None,(s*(hw+.052),1.2,2.5),2.6,.82,s)); D.append(decal('d',ro,body,(s*1.6,-2.95,1.78),.4,.4,s))
    D.append(decal('d',ro,body,(.5,-4.2,1.72),.3,.3,'f')); D.append(decal('d',ro,body,(-.5,-4.2,1.72),.3,.3,'f'))
    join(D,'Decals'); finish('relief_truck',body,ws)
def l200():
    ms=load('l200'); xform(ms,Matrix.Scale(.34,4)); ground(ms)
    brown=mat('GraphiteBrown',(.052,.043,.041),.28,.55,.9); chrome=mat('Chrome',(.75,.76,.78),.18,1); glass=mat('Glass',(.05,.08,.09),.05,0,0,.55)
    alu=mat('Alloy',(.62,.63,.65),.28,.9); black=mat('Plastic',(.02,.021,.022),.65); tyre=mat('Tyre',(.018,.018,.018),.9); red=mat('TailRed',(.45,.01,.012),.15,0,.6,1,(.10,0,0)); lens=mat('Headlight',(.85,.88,.9),.08,.2,1,.6)
    inner=mat('Interior',(.045,.045,.048),.8); orange=mat('Indicator',(.7,.22,.03),.2); plate=mat('Plate',(.85,.85,.85),.5,img='plate.png')
    M=dict(Body=brown,Body_gris=black,Chrome=chrome,Dessous=black,Disk=chrome,Feux_chrome=chrome,Feux_rouge=red,Interieur=inner,Jante=alu,Mecanique=black,Metal_alu=alu,Miroir=chrome,Partie_noir=black,Phare=chrome,Phare_orange=orange,Phare_vitre=lens,Plaque=plate,Plastique_noir=black,Pneu=tyre,Siege=inner,Vitre=glass)
    shell=None; ws={}
    for o in ms:
        k=o.data.materials[0].name
        if k=='Body': shell=o
    parts=[]
    for o in list(ms):
        k=o.data.materials[0].name; o.data.materials.clear(); o.data.materials.append(M[k])
        if k in('Pneu','Jante','Disk'):
            for sy in(-1,1):
                for sx in(1,-1):
                    w=split(o,lambda c,sx=sx,sy=sy:c.x*sx>0 and c.y*sy>0,'w')
                    if w: ws.setdefault(('F' if sy<0 else 'R')+('L' if sx>0 else 'R'),[]).append(w)
            ms.remove(o); bpy.data.objects.remove(o)
        else: smooth(o,38)
    W=[hub(join(v,'Wheel_'+k)) for k,v in ws.items()]
    for w in W: smooth(w,35)
    t=mat('WaterServiceText',(1,1,1),.5,img='dec_l200.png'); b=mat('AdseaBadge',(1,1,1),.5,img='dec_adsea.png')
    D=[]
    P=[o.matrix_world@v.co for o in ms if o.data.materials[0].name.startswith('Plate') for v in o.data.vertices]; F=[p for p in P if p.y<0]; print('OUT plate',len(P),len(F))
    z0,z1=min(p.z for p in F),max(p.z for p in F); x0,x1=min(p.x for p in F),max(p.x for p in F)
    y0=min((o.matrix_world@v.co).y for o in ms for v in o.data.vertices if x0-.01<(o.matrix_world@v.co).x<x1+.01 and z0-.005<(o.matrix_world@v.co).z<z1+.005)
    print('OUT plate box',x0,x1,z0,z1,y0,min(p.y for p in F))
    me=bpy.data.meshes.new('pl'); me.from_pydata([(x0,y0-.004,z0),(x1,y0-.004,z0),(x1,y0-.004,z1),(x0,y0-.004,z1)],[],[(0,1,2,3)]); uv=me.uv_layers.new(name='UVMap')
    for i,c in enumerate(((0,0),(1,0),(1,1),(0,1))): uv.data[i].uv=c
    me.materials.append(plate); q=bpy.data.objects.new('pl',me); bpy.context.scene.collection.objects.link(q); D.append(q)
    for s in(1,-1):
        D.append(decal('d',t,shell,(s*1.3,.16,.80),1.36,.37,s,n=(40,14))); D.append(decal('d',b,shell,(s*1.3,-.70,.83),.25,.25,s))
    join(D,'Decals'); body=join(ms,'Body'); finish('l200_water',body,W)
def tyre_mesh(m,c,R,rin,w,axis='x',lugs=44):
    prof=[(-.34,rin),(-.46,rin+(R-rin)*.25),(-.5,rin+(R-rin)*.55),(-.47,R*.945),(-.40,R*.975),(-.2,R*.982),(0,R*.982),(.2,R*.982),(.40,R*.975),(.47,R*.945),(.5,rin+(R-rin)*.55),(.46,rin+(R-rin)*.25),(.34,rin)]
    bm=bmesh.new(); N=lugs; rings=[]
    P=lambda u,r,t:Vector((u*w,r*math.cos(t),r*math.sin(t))) if axis=='x' else Vector((r*math.cos(t),u*w,r*math.sin(t)))
    for i in range(N): rings.append([bm.verts.new(P(u,r,2*math.pi*i/N)) for u,r in prof])
    for i in range(N):
        for j in range(len(prof)-1): bm.faces.new((rings[i][j],rings[(i+1)%N][j],rings[(i+1)%N][j+1],rings[i][j+1]))
    for i in range(N):
        for row,(u0,u1) in enumerate(((-.49,-.2),(-.16,.16),(.2,.49))):
            t0=2*math.pi*(i+(.5 if row==1 else 0))/N; dt=2*math.pi/N*.31; k=.02 if row==1 else 0
            q=[]
            for r in (R*.95,R):
                for (u,t) in ((u0,t0-dt),(u1,t0-dt+k),(u1,t0+dt+k),(u0,t0+dt)): q.append(bm.verts.new(P(u,r*(.985 if r==R and abs(u)>.45 else 1),t)))
            bm.faces.new(q[4:8])
            for a in range(4): b=(a+1)%4; bm.faces.new((q[a],q[b],q[4+b],q[4+a]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('tyre'); bm.to_mesh(me); bm.free(); me.transform(Matrix.Translation(c)); me.materials.append(m)
    o=bpy.data.objects.new('tyre',me); bpy.context.scene.collection.objects.link(o); return o
def lj():
    ms=load('lj70'); g=[o for o in ms if o.name.startswith(('rim01.003','rim01.005','rim01.006'))]
    white=mat('WhitePaint',(.86,.87,.87),.3,0,.8); black=mat('BlackTrim',(.02,.02,.022),.55); glass=mat('Glass',(.035,.05,.055),.05,0,0,.72); chrome=mat('Chrome',(.75,.76,.78),.2,1); steel=mat('Steel',(.55,.56,.58),.35,.9); tyre=mat('Tyre',(.018,.018,.018),.9)
    glass=mat('Glass',(.018,.026,.03),.06,.1,.5)
    R={'Material.008':glass,'Material.011':glass,'Material.001':white,'None.003':chrome,'Material.007':steel}
    for o in ms:
        k=o.data.materials[0].name if o.data.materials[0] else ''
        if k in R: o.data.materials[0]=R[k]
    for n in ('body.006_Material.002_0','body.005_Material.002_0','back.004_Material.002_0','back.005_Material.002_0'): 
        o=bpy.data.objects.get(n); print('win',n,bool(o))
    L=30.0; cut=38.0
    # side glass and rear glass are the black panes of the original
    for o in ms:
        if o in g: continue
        if o.name.startswith('Text') or 'number_plate' in (o.data.materials[0].name if o.data.materials[0] else ''): continue
    ws={}
    for o in g:
        ty=o.name.startswith('rim01.006')
        for sy in(-1,1):
            for sx in(1,-1):
                w=split(o,lambda c,sx=sx,sy=sy:c.x*sx>0 and c.y*sy>0,'w')
                if w and ty: bpy.data.objects.remove(w); continue
                if w:
                    if ty: w.data.materials.clear(); w.data.materials.append(tyre)
                    ws.setdefault(('F' if sy<0 else 'R')+('L' if sx>0 else 'R'),[]).append(w)
        ms.remove(o); bpy.data.objects.remove(o)
    W=[]
    for k,v in ws.items():
        for w in v:
            n=len(w.data.polygons); weld(w,1e-3); dec(w,min(1,(2600 if w.data.materials[0]==tyre else 2400)/n/1.0))
        w=join(v,'Wheel_'+k); dec(w,min(1,3000/max(1,len(w.data.polygons))))
        sx=1 if k[1]=='L' else -1; W.append(join([w,tyre_mesh(tyre,(sx*47.8,-73.8 if k[0]=='F' else 67.6,23.4),26.5,15.2,16.4)],'Wheel_'+k))
    for w in W:
        print(w.name,len(w.data.polygons),[round(x,1) for x in bounds([w])[0]],[round(x,1) for x in bounds([w])[1]])
        # an unused copy of the same wheel would only double the triangles
    for o in ms:
        n=len(o.data.polygons); big={'rim01.007_Material.007_0':1800,'Plane.003_None.003_0':1500}.get(o.name, (5200 if n>20000 else 2400 if n>8000 else 900) if o.data.materials[0]==white else (1100 if n>20000 else 420))
        if o.name.startswith('ami'): big=260
        if n>big: dec(o,big/n)
    for nm in('rim01.008_Material.002_0','rim01.008_Material.002_0.001'):
        o=bpy.data.objects.get(nm)
        if o and len(o.data.polygons)>400 and nm.endswith('_0'): ms.remove(o); bpy.data.objects.remove(o)
    ms.append(tyre_mesh(tyre,(-15.9,123.6,68.7),26.5,15.2,16.2,'y'))
    for o in ms+[w for w in W if w.name.startswith('Wheel_R')]:
        for v in o.data.vertices:
            if v.co.y>cut or o.name.startswith('Wheel_R'): v.co.y+=L
    S=.0163; allm=ms+W; xform(allm,Matrix.Scale(S,4)); a,_=bounds(W); xform(allm,Matrix.Translation((0,-.18,-a.z))); oy=-.18; oz=-a.z
    P=lambda x,y,z:(x*S,y*S+oy,z*S+oz)
    print('OUTparts',sorted([(len(o.data.polygons),o.name[:30]) for o in ms],reverse=True)[:24])
    print('body bounds',bounds(ms))
    globals()['LJ']=(ms,W,white,black,glass,chrome,steel,P,S)
    # rear side doors: window, frame line and handle in the added length
    ex=[]
    shell=join([o for o in ms if o.data.materials[0]==white],'Shell'); ms[:]=[o for o in bpy.context.scene.objects if o.type=='MESH' and o not in W]
    for s in(1,-1):
        for (y0,y1,zz0,zz1,mm,x,nm) in ((39.5,69.5,79.0,108.6,black,0,'frame'),(41.3,67.8,80.6,107.0,glass,0,'pane')):
            c=P(s*70,(y0+y1)/2,(zz0+zz1)/2); ex.append(decal(nm,mm,shell,c,(y1-y0)*S,(zz1-zz0)*S,s,off=.004 if nm=='frame' else .008,n=(4,6)))
        for (y0,y1,zz0,zz1) in ((37.6,38.1,33,110),(71.2,71.7,56,110)):
            ex.append(decal('gap',black,shell,P(s*70,(y0+y1)/2,(zz0+zz1)/2),(y1-y0)*S,(zz1-zz0)*S,s,off=.003,n=(1,20)))
        ex.append(decal('handle',chrome,shell,P(s*70,66,71.5),.14,.026,s,off=.012,n=(4,1)))
    # snorkel on the right-hand side, as on the car in the photo
    cu=bpy.data.curves.new('snorkel','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.038; cu.bevel_resolution=3; sp=cu.splines.new('POLY')
    pts=[P(-55,-52,70),P(-58.5,-44,74),P(-58.5,-31,79),P(-53,-16,98),P(-49.5,-6,112),P(-49.5,-6,122)]
    sp.points.add(len(pts)-1)
    for q,p in zip(sp.points,pts): q.co=(*p,1)
    so=bpy.data.objects.new('snorkel',cu); bpy.context.scene.collection.objects.link(so); bpy.ops.object.select_all(action='DESELECT'); so.select_set(True); bpy.context.view_layer.objects.active=so; bpy.ops.object.convert(target='MESH'); so=bpy.context.object; so.data.materials.clear(); so.data.materials.append(black); ex.append(so)
    hp=P(-49.5,-7.5,125); ex.append(tinybox('head',hp,(.12,.17,.13),black,.03))
    ro=mat('RedCrescent',(1,1,1),.5,img='dec_crescent.png'); rt=mat('RedCrescentText',(1,1,1),.5,img='dec_rc_text.png'); D=[]
    for s in(1,-1):
        D.append(decal('d',ro,shell,P(s*70,5,55),.36,.36,s)); D.append(decal('d',rt,shell,P(s*70,52,55),.62,.195,s))
    D.append(decal('d',ro,None,P(-20,-120.5,44),.5,.5,'f')); D.append(decal('d',ro,shell,P(0,-70,110),.5,.5,'h'))
    join(D,'Decals')
    for w in W: hub(w); smooth(w,35)
    body=join([o for o in bpy.context.scene.objects if o.type=='MESH' and o not in W and o.name!='Decals'],'Body'); smooth(body,35)
    finish('land_cruiser_70',body,W)
for n in only or ['uaz469','hunter','truck','l200','lj']: globals()[n]()
