"""Blender 5.2 headless mesh bakery. Game-space +Y up, +Z toward player.
Bevel & triangulate with BMesh. Batch by pivot, bake gradient vertex colors,
write indexed glTF 2.0 with named transform animation channels.
"""
import bpy,bmesh,struct,json,math,random
from math import sin,cos,pi,tau
from mathutils import Vector,Euler
from functools import lru_cache
from pathlib import Path
from collections import defaultdict
root=Path(__file__).resolve().parents[1]/'apps/client/public/art'
root.mkdir(exist_ok=True)
K='211833';D='403554';W='fff5de';Y='ffc33c';T='50e8ef';P='ff6795';O='ff713f';M='70f2ac';L='9370ee';B='4181e6';R='ec3056';A='aa5a44';H='ffc580'
palette='ed3152 ffa732 7260bf 36cebe 523a85 18abbc f23457 763247 78cdd9 c74075 b06446 516ad1 4f8dbe 923e39 32ab90 fa4766 ff8531 4ed4ec 478fee ff4984 f9ae3b 48bfc6 ca693c 9880f4 38445f 71d8c0 cbd9f3 ffad29 e43242 353450 26e1f6 ff602f 9252e8 3de699'.split()
names='vend microwave tv toaster speaker arcade robot piano fridge sofa desk bed locker shelf bin vacuum racer drone fan balloon chair washer clock mirror camera pc printer lamp extinguisher traffic spark blaze shade mint manor mall school factory void'.split()
pair=(-1,1)
@lru_cache(None)
def rgb(c):
 return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
@lru_cache(None)
def form(kind,w,h,d,r):
 bm=bmesh.new()
 if kind=='box':
  bmesh.ops.create_cube(bm,size=1)
  bmesh.ops.scale(bm,vec=(w,h,d),verts=list(bm.verts))
  if r:bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(w*.44,h*.44,d*.44,r),segments=3 if r>.08 else 2,affect='EDGES',profile=.5)
 elif kind=='ball':
  bmesh.ops.create_uvsphere(bm,u_segments=24 if w>.44 or (.1<w<.2) else 12,v_segments=16 if w>.44 else 10,radius=1)
  bmesh.ops.scale(bm,vec=(w,h,d),verts=list(bm.verts))
 else:
  bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=24,radius1=w,radius2=r,depth=h)
  if d:
   edges=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<.001]
   bmesh.ops.bevel(bm,geom=edges,offset=min(.025,h*.24,w*.21),segments=2,affect='EDGES')
 bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.normal_update();bm.verts.index_update()
 if kind=='box' and not r:
  vs=[(v.co.copy(),f.normal.copy()) for f in bm.faces for v in f.verts]
  fs=list(range(len(vs)))
 else:
  vs=[(v.co.copy(),v.normal.copy()) for v in bm.verts]
  fs=[v.index for f in bm.faces for v in f.verts]
 bm.free()
 return vs,fs
def part(key='Shell',pivot=(0,0,0)):
 global group
 group=key
 if key not in groups:groups[key]=[Vector(pivot),[],[]]
def mesh(c,vs,fs,x,y,z,rot=0):
 p,V,I=groups[group]
 m=Euler(rot if type(rot)==tuple else (0,0,rot)).to_matrix()
 offset=Vector((x,y,z))-p
 start=len(V);I.extend(i+start for i in fs)
 col=rgb(c)
 for v,n in vs:
  a=m@v;b=m@n
  f=min(1,.91+.09*b.y+.06*a.y)
  V.append((*list(a+offset),*b,*(round(min(1,t*f)*255) for t in col),255))
def box(c,x,y,z,w,h,d,r=.06,rot=0):mesh(c,*form('box',w,h,d,r),x,y,z,rot)
def ball(c,x,y,z,w,h=None,d=None,rot=0):mesh(c,*form('ball',w,h or w,d or w,0),x,y,z,rot)
def cyl(c,x,y,z,r,h,top=None,front=False):
 mesh(c,*form('cyl',r,h,1,r if top==None else top),x,y,z,0 if front else (-pi/2,0,0))
def disc(c,x,y,z,r,h=.05):cyl(c,x,y,z,r,h,front=True)
def tube(c,points,r):
 for a,b in zip(points,points[1:]):
  v=Vector(b)-Vector(a);mid=(Vector(b)+Vector(a))*.5
  mesh(c,*form('cyl',r,round(v.length,4),0,r),*mid,tuple(v.to_track_quat('Z','Y').to_euler()))
 for a in points:ball(c,*a,r)
def loop(c,x,y,z,rad,r,front=True,n=28):
 vs=[];fs=[]
 for i in range(n):
  a=tau*i/n
  for j in range(6):
   b=tau*j/6;v=Vector((cos(a)*cos(b),sin(a)*cos(b),sin(b)))
   vs.append((Vector((rad*cos(a),rad*sin(a),0))+r*v,v))
   k=i*6+j;l=i*6+(j+1)%6
   fs.extend([k,(k+6)%(n*6),l,l,(k+6)%(n*6),(l+6)%(n*6)])
 mesh(c,vs,fs,x,y,z,0 if front else (-pi/2,0,0))
def cloth(c,rows,wave=0):
 vs=[];fs=[];N=48
 for j,(y,r,dx,dz) in enumerate(rows):
  for i in range(N):
   a=i*tau/N
   v=Vector((r*cos(a)+dx,y+wave*sin(6*a)*max(0,1-j*.208),.89*r*sin(a)+dz))
   vs.append((v,Vector()))
   if j:
    k=j*N+i;l=j*N+(i+1)%N;fs.extend([k-N,k,l,k-N,l,l-N])
 for i in range(0,len(fs),3):
  a,b,c1=[vs[k][0] for k in fs[i:i+3]];n=(b-a).cross(c1-a).normalized()
  for k in fs[i:i+3]:vs[k][1].__iadd__(n)
 for v,n in vs:n.normalize()
 mesh(c,vs,fs,0,0,0)
def face(i,y,z,s=1):
 part('Spirit',(0,y,z))
 ghost=i>=30
 if not ghost:box(K,0,y,z,1.03*s,.56*s,.20,.11)
 for a in pair:
  x=a*.255*s;angle=a*(.21 if i in [6,31,32] else -.09)
  def eye(c,dx,dy,dz,w,h,d):ball(c,x+dx*s,y+dy*s,z+dz*s,w*s,h*s,d*s,angle)
  eye(K,0,.04,.095,.186,.249,.104)
  eye(W,0,.05,.161,.16,.211,.084)
  eye(K,-a*.014,.048,.203,.121,.183,.069)
  eye(['2b94db','ca305e','8355dd','21c38d'][(i-30)%4],-a*.014,-.021,.245,.096,.091,.031)
  eye('ffffff',-.047,.13,.267,.047,.054,.02)
  eye(W,.042,.001,.271,.024,.025,.014)
  eye(P,a*.135,-.151,.166,.079,.037,.036)
 ball(K,0,y-.125*s,z+.145*s,.101*s,.103*s,.052*s)
 ball('ff567b',0,y-.16*s,z+.189*s,.073*s,.048*s,.021*s)
 if i%3==0:cyl(W,.048*s,y-.096*s,z+.202*s,.004,.066*s,.028*s)
 part('Aura',(0,y,z))
 for a in pair:
  box(T,a*.51*s,y+.12*s,z+.095,.056*s,.186*s,.046,.02,-a*.35)
  box(Y,a*.552*s,y+.014*s,z+.09,.058*s,.058*s,.047,.01,.785)
 part()
def ghost(i,c):
 cloth(c,[(.29,.002,0,0),(.21,.51,0,0),(.22,.71,0,0),(.34,.796,0,0),(.49,.814,0,0),(.81,.84,0,0),(1.06,.884,0,0),(1.27,.87,0,0),(1.43,.828,0,0),(1.58,.751,0,0),(1.705,.661,0,0),(1.808,.527,0,0),(1.88,.368,0,0),(1.919,.227,0,0),(1.94,.001,0,0)],.164)
 for a in pair:
  ball(c,.83*a,.83,.055,.197,.367,.213,-a*.9)
  ball(W,.795*a,.92,.232,.045,.081,.03,-a*.9)
 ball('fff9eb',-.41,1.61,.456,.134,.058,.035,.59)
 face(i,1.09,.645,1.29)
 part('Motion',(0,1,0))
 if i==30:
  for a in pair:
   tube(Y,[(a*.47,1.73,0),(a*.77,2.04,0),(a*.55,2.01,0),(a*.74,2.34,0)],.061)
  tube(T,[(0,.41,-.3),(-.97,.31,-.35),(-.89,.63,-.39),(-1.46,.49,-.39),(-1.31,.94,-.41)],.077)
  for a in pair:box(W,a*1.14,1.49,.1,.1,.1,.1,.008,.785)
 if i==31:
  for x,h in [(-.53,.6),(.44,.76),(0,1.03)]:
   cloth(Y if not x else O,[(1.54,.24,x,0),(1.55+h*.37,.27,x+.07,0),(1.55+h*.71,.145,x-.025,0),(1.55+h,.001,x+.16,0)])
  for a in pair:ball(Y,a*1.04,1.56,.04,.067,.131,.064,-a*.34)
 if i==32:
  for a in pair:
   cyl(K,.54*a,1.86,-.1,.29,.69,.017)
   box(L,.54*a,1.96,.065,.12,.12,.12,.02,.785)
  part('Veil')
  cloth('6137a5',[(.05,1.12,0,-.31),(.43,.99,0,-.33),(.94,.81,0,-.24),(1.67,.42,0,-.23)],.17)
  part('Motion',(0,1,0));box(Y,0,.44,.716,.19,.19,.096,.03,.785)
 if i==33:
  loop(Y,0,2.06,0,.51,.048,False)
  for a in pair:ball(W,a*.94,.87,-.19,.225,.48,.15,-a*1.03)
  for r in [0,pi/2]:box(W,0,1.674,.622,.36,.117,.083,.04,r)
def prop(i,c):
 def feet(x=.46,z=.32,y=.13):
  for a in pair:
   for b in pair:box(K,x*a,y/2,z*b,.178,y,.176)
 def base(w=1.32,h=1.42,d=1):
  feet(w*.36,d*.32)
  box(c,0,h/2+.07,0,w,h-.08,d,.128)
  box(D,0,.16,0,w+.012,.116,d+.008)
 def screen(y,w,h,z=.53):
  box(K,0,y,z,w,h,.17,.084)
  box('377999',0,y,z+.063,w-.118,h-.112,.106,.051)
  box(T,0,y+.026,z+.095,w-.21,h-.227,.064,.032)
  box(W,-w*.17,y+.081,z+.131,.068,h*.46,.014,.005,-.55)
 def hinge(y,z=.5):part('Motion',(0,y,z))
 def vents(y,n=4,x=0,z=.514):
  for j in range(n):box(K,x+(j-(n-1)/2)*.106,y,z,.053,.103,.04,.018)
 def wheel(x,y,z,r):
  disc(K,x,y,z,r,.187);disc(D,x,y,z+.096,r*.75);disc(Y,x,y,z+.121,r*.39)
 def legs():
  for a in pair:
   for b in pair:
    box(A,a*.49,.41,b*.36,.146,.821,.15,.035,-a*.109)
    box(K,a*.524,.076,b*.36,.154,.133,.16)
 fy,fz,s=1,.57,1
 if i==0:
  base(1.39,2.12)
  box(W,0,1.48,.51,1.202,1.045,.113)
  box(K,0,1.49,.561,1.11,.86,.061)
  for j in range(5):
   for k in range(2):
    x=(j-2)*.202;y=1.31+k*.392
    cyl([T,O,R,M,Y][(j+k)%5],x,y,.606,.082,.269)
    cyl(W,x,y+.122,.606,.081,.036)
    box(W,x,y,.684,.105,.065,.018,.006,.33)
  box(D,0,.43,.51,1.02,.303,.06);vents(.807,3,-.37)
  box(Y,.411,.807,.523,.23,.103,.054)
  hinge(.44);box(K,0,.44,.59,.877,.166,.068)
  fy,fz=.89,.662
 elif i==1:
  base(1.63,1.12);box(K,-.169,.621,.52,1.148,.871,.12,.103)
  box('663447',-.163,.621,.574,.958,.694,.05)
  for a in pair:disc(Y,.569,.62+a*.226,.577,.141,.111);box(K,.569,.62+a*.226,.64,.031,.133,.014,.01,.42)
  hinge(.6);box(W,.274,.616,.689,.099,.619,.153)
  fy,fz=.62,.685
 elif i==2:
  base(1.55,1.33);screen(.727,1.339,.973)
  hinge(1.33,0)
  for a in pair:
   tube(K,[(0,1.31,0),(a*.491,1.863,0)],.031);ball(Y,a*.491,1.863,0,.078)
   disc(Y,a*.449,.204,.567,.067)
  fy,fz=.764,.684
 elif i==3:
  base(1.45,.94,.91)
  for a in pair:box(K,0,.94,.198*a,1.176,.059,.205)
  disc(R,.51,.318,.481,.067)
  hinge(.94,0)
  for a in pair:
   box('bd632c',0,1.067,.198*a,1,.594,.148,.073)
   box(H,0,1.087,.198*a+.046,.898,.507,.091)
   for j in pair:ball(H,j*.222,1.31,.198*a+.034,.267,.11,.07)
  fy,fz=.572,.476
 elif i==4:
  base(1.19,1.927);hinge(.731)
  for y,r in [(.705,.48),(1.53,.268)]:
   for j,col in enumerate([K,L,D,K,Y]):disc(col,0,y,.532+j*.04,r*(1-j*.18))
  fy,fz=1.26,.671
 elif i==5:
  base(1.36,2.03);screen(1.378,1.162,.787)
  box(P,0,1.944,.537,1.26,.194,.148)
  for j in range(5):box(Y,(j-2)*.21,1.947,.619,.09,.09,.028,.01,.785)
  box(K,0,.837,.584,1.422,.224,.554)
  for j in range(3):cyl([P,Y,T][j],j*.21,.982,.733,.083,.083)
  disc(K,0,.419,.534,.153)
  hinge(.96,.74);cyl(W,-.427,1.069,.74,.052,.227);ball(R,-.427,1.205,.74,.123)
  fy,fz=1.41,.681
 elif i==6:
  base(.866,1.24,.742);box(W,0,1.454,0,1.328,.732,.943,.168);screen(1.451,1.19,.589,.453)
  cyl(K,0,1.94,0,.037,.242);ball(R,0,2.108,0,.117)
  for a in pair:
   box(D,a*.292,.204,.084,.419,.314,.944);ball(Y,a*.616,1.413,0,.15)
  hinge(.981,0)
  for a in pair:ball(D,a*.652,.974,0,.269);box(c,a*.767,.774,.183,.473,.612,.702,.183);disc(Y,a*.768,.748,.538,.126)
  fy,fz=1.45,.606
 elif i==7:
  base(1.824,1.529);box(A,0,1.594,0,1.932,.135,1.077)
  box(Y,0,1.031,.529,1.708,.055,.094)
  for a in pair:box(A,.834*a,.49,.631,.121,1,.336)
  hinge(.84)
  for j in range(-5,6):
   box(W,j*.145,.795,.721,.134,.135,.44,.02)
   if j%7 not in [2,6]:box(K,j*.145+.069,.881,.637,.071,.098,.288,.016)
  fy,fz=1.318,.553
 elif i in (8,12):
  base(1.236,2.104)
  if i==8:
   box(D,0,1.401,.502,1.217,.053,.048)
   for a in pair:box(P if a>0 else Y,a*.298,1.8,.542,.21,.184,.058,.02,.27*a)
  else:
   for j in range(4):box(K,0,1.637+j*.085,.508,.673,.051,.06)
   vents(.44,6)
  hinge(1)
  box(W,-.466,.978,.572,.099,.57,.134)
  disc(Y,-.465,.544,.566,.078)
  fy,fz=1.255,.563
 elif i==9:
  base(1.856,.531,1.221)
  for a in pair:
   box('ff688f',.433*a,.934,-.345,.866,.94,.536,.181)
   box(c,.849*a,.686,0,.376,.676,1.331,.175)
   ball(Y,a*.433,1.094,-.062,.071)
  hinge(.607,0)
  for a in pair:box('ed5384',a*.336,.625,.195,.663,.256,.833,.122)
  fy,fz=.837,.55
 elif i==10:
  legs();box(A,0,.907,0,1.824,.317,1.099);box(H,0,1.137,0,1.956,.173,1.205)
  box(M,-.463,1.267,0,.599,.077,.7,.028,(0,.19,0))
  hinge(.91)
  for a in pair:box(H,.438*a,.889,.563,.777,.226,.087);disc(Y,.438*a,.89,.637,.067)
  fy,fz=.933,.679
 elif i==11:
  feet(.596,.675,.421);box(A,0,.443,0,1.531,.223,1.884)
  box(W,0,.655,0,1.484,.296,1.87,.136);box(c,0,.761,.309,1.552,.286,1.309,.129)
  box(P,0,.873,-.273,1.551,.115,.244)
  box('433478',0,.643,.918,1.53,.813,.144)
  hinge(.926,-.588);box(W,0,.929,-.595,1.28,.329,.553,.156)
  fy,fz=.758,1
 elif i==13:
  base(1.673,2.017);box(K,0,1.138,.5,1.47,1.638,.06)
  for j in range(3):
   box(H,0,.306+j*.527,.591,1.623,.086,.184)
   for k in range(7):
    h=.297+(k+2*j)%3*.055
    x=(k-3)*.191;y=.353+h/2+j*.527
    if j==2 and k==5:hinge(y)
    box([P,B,Y,M,L][(j+k)%5],x,y,.577,.173,h,.275,.014)
    box(W,x,y+.064,.718,.138,.046,.02,.004)
    part()
  fy,fz=1.11,.751
 elif i==14:
  cyl(c,0,.599,0,.456,1.187,.602)
  for j in range(12):
   a=j*tau/12;box('268473',.53*cos(a),.639,.53*sin(a),.07,.866,.073)
  hinge(1.221,0);cyl(D,0,1.263,0,.681,.161);cyl(c,0,1.379,0,.551,.109)
  box(D,0,1.489,0,.416,.167,.213);fy,fz=.818,.59
 elif i==15:
  ball(c,-.196,.566,0,.65,.537,.565)
  for a in pair:wheel(a*.401-.179,.28,.377,.244)
  tube(D,[(0,.905,-.22),(.311,1.393,-.26),(.755,1.318,.23),(.718,.319,.561)],.104)
  hinge(.178,.603);box(D,.651,.126,.708,.878,.219,.551);vents(.169,5,.651,.981)
  fy,fz,s=.749,.556,.917
 elif i==16:
  base(1.868,.629,.95);box(c,0,.803,0,1.165,.529,.887,.213)
  box('244572',0,.815,.4,1.032,.385,.124)
  for a in pair:
   disc(W,.766*a,.519,.485,.106)
   box(Y,.131*a,.756,0,.104,.69,.89)
  hinge(.305,0)
  for a in pair:
   for b in pair:wheel(a*.597,.297,b*.48,.287)
  fy,fz,s=.748,.509,.883
 elif i==17:
  ball(c,0,.689,0,.664,.363,.563);disc(D,0,.666,.529,.222)
  for a in pair:
   tube(D,[(a*.36,.633,0),(a*.441,.203,0),(a*.645,.203,0)],.065)
   for b in pair:
    tube(D,[(0,.673,0),(a*.694,.741,b*.514)],.078)
    cyl(W,a*.694,.811,b*.514,.132,.224)
  hinge(.976,0)
  for a in pair:
   for b in pair:
    loop(K,a*.694,.969,b*.514,.389,.029,False)
    ball(D,a*.694,.969,b*.514,.342,.034,.079)
  fy,fz,s=.683,.608,.862
 elif i in (18,19,22,23,27):
  if i!=19:
   cyl(D,0,.093,0,.464,.169,.396);cyl(c,0,.56,0,.092,.98)
  x=0;fy=1.233
  if i==18:
   disc(c,0,1.226,0,.728,.24);loop(W,0,1.226,.203,.69,.05)
   hinge(1.226,.166)
   for j in range(5):
    a=j*tau/5;ball(B,-sin(a)*.36,1.226+cos(a)*.36,.178,.135,.309,.063,a)
   disc(W,0,1.226,.256,.181);fz=.319
  if i==19:
   tube(H,[(0,.019,0),(-.102,.272,0),(.071,.562,0)],.024)
   cyl(c,0,.511,0,.103,.142,.041)
   ball(c,0,1.273,0,.678,.802,.664)
   hinge(1.27,0)
   ball(W,-.321,1.687,.452,.154,.088,.047,.721)
   ball(W,-.413,1.52,.48,.054);fz=.607
  if i==22:
   disc(A,0,1.194,0,.759,.298);disc(W,0,1.194,.16,.667)
   loop(Y,0,1.194,.195,.669,.034)
   for j in range(12):
    a=j*tau/12;box(D,-sin(a)*.548,1.194+cos(a)*.548,.203,.034,.09,.023,.01,a)
   hinge(1.194,.25)
   for a in [-.88,.653]:box(K,-sin(a)*.211,1.194+cos(a)*.211,.231,.049,.459,.028,.014,a)
   disc(R,0,1.194,.263,.077);fy,fz=1.194,.289
  if i==23:
   ball(L,0,1.287,0,.72,.961,.137);ball('bceaff',0,1.28,.061,.619,.864,.101)
   for a in pair:ball(Y,.682*a,1.291,0,.11)
   hinge(1.296,.178)
   for a in pair:box(W,a*.194,1.281,.164,.098,.938,.031,.013,-.431)
   fz=.19
  if i==27:
   ball(Y,0,1.13,0,.269)
   hinge(1.327,0)
   cyl(c,0,1.42,0,.691,.812,.342)
   loop(W,0,1.042,0,.679,.045,False)
   loop(P,0,1.814,0,.34,.03,False)
   for j in range(9):box(W,.573*cos(tau*j/9),1.261,.573*sin(tau*j/9),.093,.093,.093,.013,.785)
   fy,fz=1.352,.615
 elif i==20:
  legs();box(A,0,.796,0,1.26,.168,1.013);box(c,0,.938,0,1.216,.219,.983,.108)
  for a in pair:box(A,.522*a,1.269,-.412,.154,1.171,.162)
  hinge(1.411,-.378);box(c,0,1.583,-.387,1.251,.641,.246,.11)
  for a in pair:disc(H,.427*a,1.571,-.25,.062)
  fy,fz=1.361,-.078
 elif i==21:
  base(1.384,1.636);disc(D,0,.733,.537,.553);disc('30669c',0,.733,.581,.454)
  loop(W,0,.733,.609,.49,.06);vents(1.416,5,-.251)
  disc(T,.416,1.416,.516,.112)
  hinge(.733,.618)
  for j in range(9):
   a=j*tau/9;ball(T if j%2 else W,.322*cos(a),.733+.322*sin(a),.63,.076)
  fy,fz=.956,.702
 elif i==24:
  base(1.578,1.08,.763);box(D,0,1.113,0,.624,.241,.612)
  box(W,0,1.136,.311,.446,.127,.061)
  cyl(R,.57,1.144,0,.121,.092)
  for a in pair:box(K,a*.645,.498,.413,.176,.614,.123)
  hinge(.536,.56)
  for j,col in enumerate([K,Y,D,'27517e',K]):disc(col,0,.555,.424+.069*j,.462-.064*j,.137)
  ball(W,-.095,.627,.787,.066);fy,fz=.617,.817
 elif i==25:
  base(1.435,1.396,.853);screen(.89,1.299,.921,.438);vents(.264,4,-.271,.432);disc(P,.403,.244,.443,.055)
  hinge(.099,.728);box(D,0,.123,.711,1.379,.157,.516)
  for a in pair:
   for j in range(9):box(T if j%4 else P,(j-4)*.135,.217,.743+.102*a,.106,.055,.131,.012)
  fy,fz=.913,.591
 elif i==26:
  base(1.578,.951);box(D,0,.597,.546,1.354,.218,.099)
  box(D,0,1.022,-.335,1.332,.561,.182)
  box(W,0,1.317,-.29,1.012,.711,.041)
  for j in range(3):box(B,0,1.482-j*.092,-.26,.676,.037,.024)
  hinge(.519,.69);box(W,0,.482,.692,.952,.033,.729)
  fy,fz=.846,.595
 elif i==28:
  cyl(c,0,.819,0,.458,1.441);cyl(K,0,.102,0,.479,.174)
  ball(c,0,1.496,0,.458,.251,.458)
  box(W,0,.858,.443,.619,.799,.059)
  for a in [0,pi/2]:box(R,0,.79,.49,.414,.14,.041,.016,a)
  cyl(D,0,1.803,0,.176,.231);box(D,.198,1.958,0,.829,.105,.254,.041,.143)
  hinge(1.781,0);tube(K,[(-.081,1.811,0),(-.66,1.73,0),(-.726,1,0)],.076)
  cyl(K,-.726,.885,0,.145,.37,.067)
  fy,fz,s=1.31,.494,.843
 elif i==29:
  base(1.004,2.165,.774)
  for j in range(3):
   disc(K,0,.493+j*.627,.421,.308,.203);disc([M,Y,R][j],0,.493+j*.627,.535,.238)
  hinge(1.12,.574)
  for j in range(3):ball(W,-.077,.579+j*.627,.561,.069,.041,.024,.542)
  fy,fz,s=1.134,.614,.91
 face(i,fy,fz,s)
def arena(i):
 # Entire playable deck 40x28 m, plus out-of-bounds scenery. Separate wall modules.
 floor=['514366','284960','31515e','513847','242051'][i]
 line=['97769d','40dfe4','ffe2a2','e47947','9160f0'][i]
 trim=['ffb957','fa61bd','88e6ce','ffb435','42f2ff'][i]
 dark=['2c2247','152841','1a3047','2e2237','151137'][i]
 box(dark,0,-.394,0,40,.718,28,0)
 for j in range(20):
  for k in range(14):
   x=j*2-19;z=k*2-13
   v=1+((j+k)%2)*.055
   col=''.join('%02x'%int(int(floor[n:n+2],16)*v) for n in (0,2,4))
   box(col,x,-.058,z,1.982,.107,1.982,0)
   if i==0:
    box(dark,x,-.005,z+(j%2)*.34,1.97,.014,.024,0)
    if j%3==k%3:box('756287',x+.57,.002,z-.55,.19,.012,.19,0,(0,.785,0))
   if i==4 and (j+k)%3==0:box(line,x+.94,.003,z+.94,.102,.013,.102,0)
 for a in pair:
  for b in pair:
   x=11*a;z=8*b
   if i==0:
    for k,w in enumerate([11,10.8,10.6]):box(['4b2c50','c37f62','743455'][k],x,.003+k*.004,z,w,.006,w*.645,0)
    for j in range(-3,4):box('af576f',x+j*1.26,.018,z,.539,.01,.539,0,(0,.785,0))
   if i==1:
    for k in range(3):box(line if k%2 else '4c92ae',x,.006,z+k*.284,11,.009,.094,0)
   if i==2:
    box('9a674d',x,.005,z,12,.008,7,0)
    for k in range(-5,6):box('7c503f',x+k,.011,z,.023,.008,7,0)
    for k in pair:box('ebc58d',x,.018,z+2.79*k,10,.008,.076,0)
    loop(H,x,.018,z,1.89,.035,False)
   if i==3:
    for k in range(-6,7):box('bd7156',x+k*.774,.01,z,.42,.018,1.3,0,(0,.46,0))
   if i==4:
    for k in range(4):
     box(line,x+.8*k,.007,z,.041,.016,5-k*.65,0)
     cyl(trim,x+.8*k,.009,z-2.5+k*.325,.119,.024)
  for j in range(-4,5):
   x=j*4.39;z=15.3*a
   if i==0:
    box(dark,x,.488,z,4.33,2.54,2,.15)
    for dx in pair:
     box('67468c',x+dx*1.7,.822,z,.588,3.248,2.51,.148)
     cyl('392759',x+dx*1.7,2.976,z,.752,1.253,.048)
     ball(Y,x+dx*1.7,3.604,z,.093)
    box('b46585',x,1.821,z,2.64,.27,1.91)
    for k in range(-1,2):
     box(trim,x+k*.631,.875,z-a*.976,.443,1.182,.16)
     box(dark,x+k*.631,.881,z-a*1.064,.482,.107,.059)
   if i==1:
    box(dark,x,.79,z,4.272,2.576,2.08)
    for k in range(5):
     box([P,T,Y,L][(k+j)%4],x+(k-2)*.788,1.914,z-a*.411,.788,.297,1.471,.108)
     box('3577a1',x+(k-2)*.788,.84,z-a*1.06,.644,1.487,.083)
    box(trim,x,2.249,z,2.56,.475,.882)
   if i==2:
    box('356069',x,.83,z,4.394,2.84,2)
    box('183643',x,1.185,z-a*1.006,3.299,1.474,.149)
    for k in range(6):box(H,x+(k-2.5)*.525,1.165,z-a*1.11,.378,1.282,.103)
    box('b27753',x,2.237,z,4.371,.391,2.44)
    box(M,x,2.419,z,3.48,.06,.178)
   if i==3:
    for k in pair:
     h=1.8+(j%3)*.56
     cyl('805066',x+k,h/2-.393,z,.886,h)
     for y in [h-.52,.32]:cyl(trim,x+k,y,z,.933,.194)
     cyl(dark,x+k,h-.387,z,.72,.05)
    box('c56443',x,.527,z-a*.824,4.42,.367,.433)
   if i==4:
    for k in range(3):
     h=1.42+1.03*cos(j*3+k)
     box('4a3981',x+k*1.317-1.3,h/2,z,1.239,h,1.77,.106)
     box([L,T,P][k],x+k*1.317-1.3,h,z,1.223,.068,1.752)
  for j in range(-6,7):
   x=21.412*a;z=j*2.14
   box(dark,x,.036,z,2.798,1.67,2.069,.129)
   box(line,x,.929,z,2.49,.223,1.832,.071)
   box(trim,x-a*.94,1.06,z,.113,.076,1.219)
   if j%2==0:
    if i==0:
     for k in range(3):
      cyl(W,x,.987,z+.48*(k-1),.146,1.43+.207*k)
      ball(Y,x,1.91+.1*k,z+.48*(k-1),.109,.217,.108)
    elif i==1:
     for k in range(3):box(P if k%2 else T,x,1.257+k*.178,z,1.41,.134,.749)
    elif i==2:
     for k in range(5):box([B,M,R,W,Y][k],x+.239*(k-2),1.477,z,.178,.829,.671)
    elif i==3:
     cyl(D,x,1.713,z,.673,1.493);loop(O,x,2.481,z,.584,.067,False)
    else:box(T,x,1.762,z,.81,.81,.81,.027,(.781,.482,.741))
 # Flush architectural details stay below the players' feet.
 if i==0:
  for a in pair:
   for b in pair:
    for j in range(4):
     box('e39667',11*a+b*(4.58-.23*j),.024,8*b+2.51*a,.106,.008,.106,0,(0,.785,0))
    for j in range(9):
     box('b2786f',11*a+(j-4)*1.19,.024,8*b+3.53*a,.189,.008,.27,0)
  for k in range(3):
   loop(['9b6da7','cb9a97','815289'][k],0,.016,0,3.17+.14*k,.024,False,48)
  for j in range(8):
   a=j*tau/8;box('bb8894',2.86*cos(a),.021,2.86*sin(a),.219,.011,.219,0,(0,.785,0))
 if i==1:
  for a in pair:
   for j in range(-9,10):
    x=2*j;z=a*1.283
    box('1a3044',x,.008,z,1.972,.025,.183,0)
    box(T,x+.1,.029,z,1.325,.018,.054,0)
    box('36627b',x,.01,10*a,1.775,.012,.725,0)
   for k in range(3):loop(['5086a8','4fb8c3','b65e99'][k],a*11,.014,a*5,1.45+.17*k,.019,False)
 if i==2:
  for a in pair:
   for j in range(4):
    box('9bcfb8',a*4,.014,j*1.15-1.73,.096,.013,.572,0)
  loop('8ccdaf',0,.021,0,3,.042,False,48)
  box('8ccdaf',0,.015,0,.098,.011,25,0)
 if i==3:
  for a in pair:
   box('2f293c',0,.015,a*1.453,40,.018,.246,0)
   for x in range(-19,20):
    box('cc8434',x,.028,a*1.453,.421,.019,.249,0,(0,.29,0))
   for b in pair:
    for j in range(5):box('796373',a*9+.336*(j-2),.015,b*4,.118,.025,1.227,0)
 if i==4:
  for a in pair:
   for k in range(-6,7):
    z=k*2;box('4c398a',a*12,.008,z,16,.01,.052,0)
    cyl(line,a*(5+k%3),.018,z,.137,.021)
    box('524693',a*17,.014,z,.047,.009,1.93,0)
 part('Motion',(0,0,0))
 for a in pair:
  for j in range(19):box(trim,(j-9)*2.106,.209,14.062*a,.572,.145,.156,.017)
 # hidden templates, instanced to match actual server obstacles
 for key in ['Barricade','Crate']:
  part(key)
  box(dark,0,.473,0,.994,.934,.988,.048)
  box(line,0,.93,0,1,.136,1,.041)
  if key=='Crate':
   box(floor,0,1.01,0,.832,.057,.825,.023)
   if i==0:
    for a in pair:box(H,a*.316,1.04,0,.068,.066,.924,.012)
    box(Y,0,.977,.482,.179,.252,.071)
   if i==1:
    box(P,0,1.06,0,.228,.08,1)
    box(P,0,1.06,0,1,.08,.228)
    for a in pair:ball(Y,.136*a,1.183,0,.163,.13,.115)
   if i==2:
    for j in range(5):box([W,B,Y,R,M][j],.02*j,1.08+j*.058,0,.469,.072,.628,.015,(0,.25*sin(j),0))
   if i==3:
    for j in range(8):
     a=j*tau/8;box(trim,.237*cos(a),1.081,.237*sin(a),.144,.089,.089,.014,(0,-a,0))
    loop(H,0,1.087,0,.186,.046,False)
   if i==4:box(T,0,1.23,0,.29,.32,.29,.013,(.62,.49,.71))
  else:
   box(floor,0,.98,0,.962,.056,.754,.021)
   for a in pair:
    box(trim,a*.432,1,0,.031,.055,.86,.007)
    box(line,a*.457,.511,.499,.033,.764,.021,.006)
   if i==0:
    for j in range(9):box(['a76873','5c447d','93608a'][j%3],(j-4)*.096,1.019,0,.087,.054,.61,.014)
   if i==1:box(P,0,1.032,0,.667,.022,.159,.01)
   if i==2:
    for j in range(5):box(H,(j-2)*.166,1.028,0,.158,.06,.71,.017)
   if i==3:
    for j in range(10):box(trim,(j-4.5)*.082,1.02,0,.04,.031,.51,.003,(0,.105,0))
   if i==4:
    for j in range(4):box(T,0,1.027,(j-1.5)*.177,.666,.025,.036,.005)
 # Pickup and heist geometry are shared by each board's game modes.
 part('Relic')
 cloth('cf83ff',[(.37,.01,0,0),(.55,.277,0,0),(.81,.355,0,0),(.994,.265,0,0),(1.151,.095,.042,0),(1.369,.002,.178,0)])
 for a in pair:ball(K,.113*a,.816,.278,.048,.077,.036)
 loop(Y,0,1.302,0,.224,.025,False,14)
 part('Vault')
 box('713653',0,.632,0,2,1.245,1.544,.134)
 box('9e4d42',0,1.276,0,1.999,.767,1.541,.287)
 for a in pair:
  box(Y,.714*a,.832,0,.19,1.686,1.579,.079)
  box('542348',0,.788,.764*a,2,.128,.051)
  box(Y,0,.912,.828*a,.416,.532,.084)
  disc(K,0,.959,.882*a,.096)
  box(K,0,.862,.884*a,.085,.189,.039)
 for j in range(4):
  box(H,0,1.681,(j-1.5)*.261,1.196,.043,.211,.018)
def export(i):
 data=bytearray();nodes=[dict(name='Doll',children=list(range(1,len(groups)+1)))]
 meshes=[];views=[];acc=[];animations=[]
 def view(blob,stride=0):
  while len(data)%4:data.append(0)
  v=dict(buffer=0,byteOffset=len(data),byteLength=len(blob))
  if stride:v['byteStride']=stride
  views.append(v);data.extend(blob);return len(views)-1
 def accessor(v,n,t,ty=5126,off=0,**kw):
  acc.append(dict(bufferView=v,componentType=ty,byteOffset=off,count=n,type=t,**kw))
  return len(acc)-1
 def bounds(arr):return dict(min=list(map(min,zip(*arr))),max=list(map(max,zip(*arr))))
 mats=[]
 for key,alpha,rough in [('Enamel',1,.46),('Glow',1,.29),('Wisp',.973,.34),('Veil',.59,.6)]:
  mat=dict(name=key,pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,alpha],metallicFactor=.046,roughnessFactor=rough))
  if alpha<1:mat.update(alphaMode='BLEND',doubleSided=True)
  if key=='Glow':mat['emissiveFactor']=[.14,.29,.27]
  mats.append(mat)
 for key,(p,V,I) in groups.items():
  assert len(V)>0 and len(I)>0,(i,key)
  idx=len(meshes);n=len(V)
  nodes.append(dict(name=key,mesh=idx,translation=list(p)))
  vv=view(b''.join(struct.pack('<6f4B',*v) for v in V),28)
  a=dict(POSITION=accessor(vv,n,'VEC3',**bounds([v[:3] for v in V])),NORMAL=accessor(vv,n,'VEC3',off=12),COLOR_0=accessor(vv,n,'VEC4',5121,24,normalized=True))
  small=n<65536
  ia=accessor(view(struct.pack('<%d%s'%(len(I),'H' if small else 'I'),*I)),len(I),'SCALAR',5123 if small else 5125)
  mat=3 if key=='Veil' else 2 if 30<=i<34 and key=='Shell' else 1 if key=='Aura' or i>=34 and key=='Motion' else 0
  meshes.append(dict(name=key+'Geo',primitives=[dict(attributes=a,indices=ia,material=mat)]))
 def floats(arr):
  flat=[x for row in arr for x in row]
  return accessor(view(struct.pack('<%df'%len(flat),*flat)),len(arr),{1:'SCALAR',3:'VEC3',4:'VEC4'}[len(arr[0])],**bounds(arr))
 for name,dur,amp,bounce,ang in [
 ('Idle', [1.83,1.46,2.14,2.32][i%4],.036,.102 if i>=30 else .018,.045),
 ('Move',.46,.103,.136,.147),('Attack',.29,.143,.053,.246),('Special',.55,.221,.247,.37),
 ('Ultimate',.82,.27,.441,.48),('Hit',.235,.17,.087,-.266),('Possess',.781,.27,.184,.315),
 ('Release',.48,.192,.195,-.436),('Break',.54,.36,.416,.7),('Victory',.92,.14,.397,.19),
 ('Defeat',1.84,.129,-.026,-.23)] if i<34 else [('Lights',2.75,.04,0,0)]:
  chan=[];sam=[]
  frames=17
  t=[j/(frames-1) for j in range(frames)]
  clock=floats([[f*dur] for f in t])
  def track(key,attr,values):
   node=next(k for k,v in enumerate(nodes) if v['name']==key)
   chan.append(dict(sampler=len(sam),target=dict(node=node,path=attr)))
   sam.append(dict(input=clock,output=floats(values),interpolation='LINEAR'))
  if i>=34:track('Motion','scale',[[1,.68+.32*cos(f*tau),1] for f in t])
  else:
   def quat(x,y,z):
    q=Euler((x,y,z)).to_quaternion();return [q.x,q.y,q.z,q.w]
   attack=name in ['Attack','Special','Ultimate']
   def pulse(f):
    if attack:return -sin(f*pi/.29)*.64 if f<.29 else sin((f-.29)*pi/.71)
    return sin(tau*f)
   spin=i in [17,18,21,22]
   track('Doll','scale',[[v*(1-amp*pulse(f)*.48),v*(1+amp*pulse(f)),v*(1-amp*pulse(f)*.45)] for f in t for v in [max(.025,(1-f)**.55) if name=='Break' else .14+.86*min(1,f*2.7) if name=='Possess' else 1]])
   track('Doll','translation',[[0,bounce*sin(f*pi)**2,-.16*pulse(f) if attack else 0] for f in t])
   track('Doll','rotation',[quat(ang*pulse(f) if attack else .26 if name=='Defeat' else 0,0,ang*(1 if name=='Defeat' else sin(f*tau))) for f in t])
   p=groups['Motion'][0]
   track('Motion','rotation',[quat(-.52*pulse(f) if attack and i in (0,7,10,14,20,26) else 0,tau*f if spin and i==17 else .44*pulse(f) if attack and i in (1,8,12,23) else 0,tau*f if spin and i!=17 else ang*sin(f*tau)*1.43) for f in t])
   track('Motion','translation',[[p.x,p.y+(amp*(2.64 if i in (3,26,31) else .62))*pulse(f),p.z+amp*pulse(f)*(.96 if attack else .32)] for f in t])
   track('Spirit','scale',[[1,max(.075,1-.94*max(0,sin(f*tau))**44) if name=='Idle' else .67 if name in ['Hit','Defeat'] else 1,1] for f in t])
  animations.append(dict(name=name,samplers=sam,channels=chan))
 while len(data)%4:data.append(0)
 obj=dict(asset=dict(version='2.0',generator='Panic Atelier / Blender '+bpy.app.version_string),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,meshes=meshes,materials=mats,buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=acc,animations=animations)
 js=json.dumps(obj,separators=(',',':')).encode()
 js+=b' '*(-len(js)%4)
 out=struct.pack('<4sIII4s',b'glTF',2,len(js)+len(data)+28,len(js),b'JSON')
 (root/(names[i]+'.glb')).write_bytes(out+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
 print(names[i],len(data),sum(len(x[2]) for x in groups.values())//3)
for i in range(39):
 groups={};part()
 if i<30:prop(i,palette[i])
 elif i<34:ghost(i,palette[i])
 else:arena(i-34)
 export(i)
(root/'index.json').write_text(json.dumps(names))
