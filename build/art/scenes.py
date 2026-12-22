# Hình 3D gốc của Dọn Dẹp. blender -b -P build/art/scenes.py -- <cảnh> <ra.png> <px> <mẫu>
import bpy, math, random, sys
from mathutils import Vector
name,out,px,smp=sys.argv[sys.argv.index('--')+1:][:4]; px=int(px); random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; C=bpy.context
def lin(h): return [((c/12.92) if c<=.04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in(0,2,4))]+[1]
mats={}
def M(h,rough=.38,coat=.25,top=None,z=(0,1)):
    k=(h,rough,top)
    if k in mats: return mats[k]
    m=bpy.data.materials.new(h); m.use_nodes=True; n=m.node_tree.nodes; p=n['Principled BSDF']; p.inputs['Base Color'].default_value=lin(h); p.inputs['Roughness'].default_value=rough; p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.15
    if top:
        l=m.node_tree.links; g=n.new('ShaderNodeNewGeometry'); s=n.new('ShaderNodeSeparateXYZ'); r=n.new('ShaderNodeMapRange'); r.inputs[1].default_value,r.inputs[2].default_value=z; x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.inputs[6].default_value=lin(h); x.inputs[7].default_value=lin(top)
        l.new(g.outputs['Position'],s.inputs[0]); l.new(s.outputs[2],r.inputs[0]); l.new(r.outputs[0],x.inputs[0]); l.new(x.outputs[2],p.inputs['Base Color'])
    mats[k]=m; return m
def fin(o,m,par=None,bev=0,seg=6):
    o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'
    for p in o.data.polygons: p.use_smooth=True
    o.data.use_auto_smooth=True; o.data.auto_smooth_angle=math.radians(50)
    if par: o.parent=par
    return o
def box(l,s,m,par=None,bev=.08,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=l,rotation=rot); o=C.object; o.scale=s; bpy.ops.object.transform_apply(location=False,rotation=False); return fin(o,m,par,bev)
def cyl(l,r,d,m,par=None,bev=.04,rot=(0,0,0),r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=96,radius1=r,radius2=r if r2 is None else r2,depth=d,location=l,rotation=rot); return fin(C.object,m,par,bev)
def ball(l,r,m,par=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r,location=l); return fin(C.object,m,par)
def tile(l,w,d,r,m,par=None,rot=(0,0,0),n=5,bev=.05):   # tấm bo góc liên tục, mặt hướng -Y
    v=[]; N=160
    for i in range(N):
        t=2*math.pi*i/N; c,s=math.cos(t),math.sin(t); v.append((w/2*math.copysign(abs(c)**(2/n),c),w/2*r*math.copysign(abs(s)**(2/n),s)))
    vs=[(x,-d/2,z) for x,z in v]+[(x,d/2,z) for x,z in v]
    f=[list(range(N)),list(range(2*N-1,N-1,-1))]+[[i,i+N,(i+1)%N+N,(i+1)%N] for i in range(N)]
    me=bpy.data.meshes.new('t'); me.from_pydata(vs,[],f); me.update(); o=bpy.data.objects.new('t',me); S.collection.objects.link(o); C.view_layer.objects.active=o; o.location=l; o.rotation_euler=rot; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return fin(o,m,par,bev,5)
def empty(l=(0,0,0),rot=(0,0,0),s=1):
    e=bpy.data.objects.new('e',None); S.collection.objects.link(e); e.location=l; e.rotation_euler=rot; e.scale=(s,)*3; return e
def tube(pts,r0,r1,m,par):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=3; s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=r0+(r1-r0)*i/(len(pts)-1)
    c.use_fill_caps=True; o=bpy.data.objects.new('c',c); S.collection.objects.link(o); c.materials.append(m); o.parent=par
BLUE,SKY,DEEP,WHITE,YEL,AMB,CORAL,WOOD='2E90FF','8FD0FF','1668E0','E8EEF6','FFC93C','F5A623','FF7A5C','F3C38B'
def broom(par):
    cyl((0,0,1.75),.105,2.7,M(WOOD),par,.05); cyl((0,0,3.02),.125,.28,M(CORAL),par,.05)
    cyl((0,0,.42),.36,.42,M(WHITE),par,.06,r2=.17); 
    a=[M(YEL,.5,.1),M(AMB,.5,.1),M('FFD766',.5,.1)]
    for ring,k in((1,54),(.72,38),(.4,20)):
        for i in range(k):
            t=2*math.pi*i/k+random.uniform(-.04,.04); c,s=math.cos(t),math.sin(t); L=random.uniform(-.05,.05); pts=[]
            for j in range(9):
                u=j/8; sp=.31+.53*u**.75; pts.append((c*sp*ring,s*sp*ring*.5,.26-u*1.28+L*u))
            tube(pts,.05,.062,random.choice(a),par)
    for z,q in((-.06,.535),(-.26,.62)):   # hai vòng chỉ buộc
        bpy.ops.mesh.primitive_torus_add(major_radius=q-.0,minor_radius=.04,location=(0,0,z),major_segments=96); o=C.object; o.scale=(1,.56,1); fin(o,M(CORAL),par)
ortho=False; cam=(0,-13,3.6); aim=(0,0,1.15); lens=62
if name=='icon':
    ortho=True; cam=(0,-12,0); aim=(0,0,0)
    tile((0,0,0),8.24,.7,1,M('1B74F2',.32,.35,'63CCFF',(-4,4)),n=5,bev=.16)
    tile((0,-.36,0),7.5,.06,1,M('2A86F8',.4,.2,'7FD8FF',(-4,4)),n=5,bev=.02)
    e=empty((-.72,-1.45,-1.1),(math.radians(-6),math.radians(33),0),1.62); broom(e)
    for x,z,r in((.95,-2.55,.3),(1.75,-1.95,.2),(1.95,-2.75,.24),(2.62,-2.35,.15),(1.3,-1.45,.12)): ball((x,-.75,z),r,M(WHITE,.25))
elif name=='broom':
    e=empty((.15,0,1.0),(0,math.radians(24),0),.98); broom(e)
    # xẻng hốt rác
    p=empty((-1.45,-.35,.06),(0,0,math.radians(16)))
    box((0,0,.03),(1.6,1.35,.1),M(BLUE),p,.05); box((0,.64,.36),(1.6,.12,.72),M(BLUE),p,.05); box((-.76,.05,.24),(.1,1.25,.46),M(BLUE),p,.04); box((.76,.05,.24),(.1,1.25,.46),M(BLUE),p,.04)
    tube([(0,.66,.6),(0,.95,.95),(0,1.35,1.3)],.1,.1,M(WHITE),p)
    for x,y,r in((-.35,-.05,.2),(.15,.1,.24),(-.1,-.38,.13),(.45,-.25,.15)): ball((x,y,.08+r),r,M(random.choice([CORAL,SKY,WHITE])),p)
elif name=='junk':
    cyl((0,0,1.0),.84,1.9,M(BLUE,top='5DB4FF',z=(0,2)),None,.09,r2=1.06)
    for i in range(18):
        t=2*math.pi*i/18; tube([(math.cos(t)*.862,math.sin(t)*.862,.3),(math.cos(t)*1.035,math.sin(t)*1.035,1.72)],.035,.035,M(DEEP),None)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.07,minor_radius=.085,location=(0,0,1.95),major_segments=96); fin(C.object,M(WHITE))
    def paper(l,r,m):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=r,location=l); o=C.object
        for v in o.data.vertices: v.co*=random.uniform(.84,1.08)
        o.data.materials.append(m)
    for l,r,c in(((-.45,-.3,2.1),.44,WHITE),((.42,-.25,2.12),.42,YEL),((.02,.3,2.35),.46,'E9F4FF'),((1.55,-.6,.3),.32,WHITE),((-1.6,-.35,.26),.27,CORAL)): paper(l,r,M(c,.6,0))
    e=empty((.35,.25,3.05),(math.radians(4),math.radians(20),0)); cyl((0,0,0),1.14,.16,M(BLUE,top='5DB4FF',z=(2.6,3.4)),e,.07); cyl((0,0,.13),.3,.14,M(WHITE),e,.06)
elif name=='apps':
    g=empty((-.1,0,1.45),(0,0,math.radians(-20)))
    for i,(x,z,c,d) in enumerate(((-.78,.78,BLUE,WHITE),(.78,.78,YEL,WHITE),(-.78,-.78,WHITE,BLUE))):
        tile((x,0,z),1.4,.42,1,M(c),g,bev=.09)
        if i==0: ball((x,-.22,z),.33,M(d),g)
        if i==1:
            for k in(-1,0,1): box((x+k*.27,-.26,z-.13+abs(k-(-1))*.07),(.17,.12,.4+(k+1)*.15),M(d),g,.05)
        if i==2: tile((x,-.26,z),.66,.12,1,M(d),g,bev=.04)
    e=empty((1.12,-.55,-.62),(math.radians(8),math.radians(16),0)); e.parent=g; tile((0,0,0),1.4,.42,1,M(CORAL),e,bev=.09); box((0,-.27,0),(.72,.12,.19),M(WHITE),e,.055)
elif name=='large':
    def crate(l,s,c,rot=0,t=None):
        g=empty(l,(0,0,rot)); box((0,0,s/2),(s,s,s),M(c),g,.09); box((0,0,s/2),(s*.2,s*1.012,s*1.012),M(t or WHITE),g,.03); box((0,-s/2-.01,s*.27),(s*.44,.03,s*.24),M(WHITE),g,.012)
    crate((-.5,.2,0),1.9,BLUE,math.radians(-22),SKY); crate((1.3,-.35,0),1.15,YEL,math.radians(18),WHITE); crate((-.42,.2,1.9),1.05,CORAL,math.radians(12),WHITE); crate((-1.72,-1.0,0),.62,WHITE,math.radians(25),SKY)
elif name=='dupes':
    def photo(l,rot,sky,hill):
        g=empty(l,rot); box((0,0,0),(1.95,.12,2.3),M(WHITE),g,.055); box((0,-.065,.16),(1.65,.05,1.6),M(sky),g,.02)
        bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.24,depth=.05,location=(.38,-.105,.52),rotation=(math.pi/2,0,0)); fin(C.object,M(YEL),g,.015)
        for x,w,h_,c in((-.32,1.0,.86,hill),(.36,.92,.6,DEEP)):
            me=bpy.data.meshes.new('h'); y0,y1=(-.12,-.09) if c==hill else (-.15,-.1); P=[(x-w/2,-.64),(x+w/2,-.64),(x,-.64+h_)]; P=[(max(-.82,min(.82,a)),b) for a,b in P]
            me.from_pydata([(a,y0,b) for a,b in P]+[(a,y1,b) for a,b in P],[],[(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)]); o=bpy.data.objects.new('h',me); S.collection.objects.link(o); C.view_layer.objects.active=o; o.data.materials.append(M(c)); o.parent=g
    photo((.75,.75,1.42),(math.radians(-6),math.radians(13),math.radians(-16)),'BFE4FF',SKY); photo((-.6,-.3,1.25),(math.radians(-6),math.radians(-7),math.radians(-16)),'8FD0FF',BLUE)
    e=empty((1.45,-.95,.5),(0,0,math.radians(-10))); cyl((0,0,0),.42,.2,M(CORAL),e,.06,rot=(math.pi/2,0,0)); box((0,-.13,0),(.42,.08,.12),M(WHITE),e,.03)
elif name=='lock':
    box((0,0,1.0),(2.05,.85,1.75),M(BLUE,top='5DB4FF',z=(0,2)),None,.26); tube([(-.62,0,1.8)]+[(math.cos(t)*.62,0,2.35+math.sin(t)*.62) for t in[math.pi-math.pi*i/20 for i in range(21)]]+[(.62,0,1.8)],.15,.15,M(WHITE),None)
    cyl((0,-.44,1.12),.21,.1,M(WHITE),None,.03,rot=(math.pi/2,0,0)); box((0,-.44,.82),(.16,.1,.46),M(WHITE),None,.04)
    ball((1.55,-.5,.28),.28,M(YEL)); ball((-1.5,-.4,.18),.18,M(CORAL))
cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); S.collection.objects.link(co); S.camera=co; co.location=cam; co.rotation_euler=(Vector(aim)-Vector(cam)).to_track_quat('-Z','Y').to_euler()
if ortho: cd.type='ORTHO'; cd.ortho_scale=10.24
else: cd.lens=lens; aimz={'junk':1.5,'broom':1.75,'dupes':1.3,'large':1.4,'apps':1.45,'lock':1.4}[name]; co.rotation_euler=(Vector((0,0,aimz))-Vector(cam)).to_track_quat('-Z','Y').to_euler(); cd.lens=78 if name!='broom' else 70
def area(l,e,sz,c=(1,1,1)):
    d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=sz; d.color=c; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); o.location=l; o.rotation_euler=(-Vector(l)+Vector((0,0,1 if not ortho else 0))).to_track_quat('-Z','Y').to_euler()
if ortho: area((-5,-9,8),760,3); area((7,-9,2),260,6)
else: area((-5,-6,8),640,3.5); area((6,-5,4),170,5); area((0,6,6),300,4)
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.86,.93,1,1); W.node_tree.nodes['Background'].inputs[1].default_value=.62
if len(sys.argv)>1 and sys.argv[-1]=='shadow':
    for o in S.objects: o.visible_camera=False
    bpy.ops.mesh.primitive_plane_add(size=40,location=(0,0,0)); C.object.is_shadow_catcher=True
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=int(smp); S.cycles.use_denoising=False; S.cycles.max_bounces=5
S.view_settings.view_transform='Standard'; S.render.film_transparent=True; S.render.resolution_x=S.render.resolution_y=px; S.render.image_settings.color_mode='RGBA'; S.render.filepath=out; bpy.ops.render.render(write_still=True)
