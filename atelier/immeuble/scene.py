# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "mitsuba==3.9.0", "numpy==2.5.5", "shapely==2.2.0", "mapbox_earcut==2.1.0", "pillow==13.0.0", "fonttools==4.69.1",
# ]
# ///
# L'immeuble : géométrie, puis cartes de lumière. Une passe par lampe, la couleur se met à l'exécution.
#
#   cd atelier/immeuble
#   uv run scene.py bureau 1.35 256 && uv run scene.py mobile 2.4 256
#   uv run pres.py pres-bureau 1.35 256 && uv run pres.py pres-mobile 2.4 256
#
# (format, points par unité de scène, tirages par point). `uv` installe ce que l'en-tête demande. Il faut un Mac à
# puce Apple : la variante Metal de Mitsuba fait les tirages, en un quart d'heure environ. Mitsuba reste en 3.9.0,
# la 3.10 change Mesh. Les rendus bruts vont dans cartes/ ; `frontend/outils/cartes.py` en fait les images servies
# par le site. Aucune photo, aucune texture venue d'ailleurs : le crépi, les coulures et les feuilles sont calculés ici.
import os,sys,json,time
os.makedirs("cartes",exist_ok=True)
import numpy as np, mitsuba as mi
mi.set_variant('metal_ad_rgb')
from geo import *
from shapely.geometry import Polygon,box as sbox
from PIL import Image,ImageFilter
FORMAT=sys.argv[1]; QUAL=float(sys.argv[2]) if len(sys.argv)>2 else .5; SPP=int(sys.argv[3]) if len(sys.argv)>3 else 48
BUR=FORMAT=='bureau'
# --- mise en page, en pixels css de la zone sûre ---
if BUR:
    SW,SH=1440,900; MX,MT,MB=200,20,160; PPU=100.; TOIT=138
    U=[dict(id='series',x=62,y=214,w=322),dict(id='dessins-animes',x=62,y=555,w=322),
       dict(id='animes',x=458,y=262,w=322),dict(id='spectacles',x=458,y=607,w=322),
       dict(id='films',x=862,y=232,w=520)]
    AV,PA=62,68
else:
    SW,SH=390,844; MX,MT,MB=30,10,260; PPU=60.; TOIT=112
    U=[dict(id='films',x=18,y=160,w=354),dict(id='series',x=18,y=476,w=162),dict(id='animes',x=210,y=476,w=162),
       dict(id='dessins-animes',x=18,y=684,w=162),dict(id='spectacles',x=210,y=684,w=162)]
    AV,PA=38,56
W,H=SW+2*MX,SH+MT+MB
CX,CY=SW/2,SH/2 if BUR else 420
X=lambda p:(p-CX)/PPU
Y=lambda p:(CY-p)/PPU
CAMD=26. if BUR else 24.
def proj(x,y,z):
    f=CAMD/(CAMD-z);return CX+x*PPU*f,CY-y*PPU*f
# --- palette ---
def hx(h): 
    c=np.array([int(h[i:i+2],16)/255 for i in(1,3,5)]);return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
COUL={'series':'#8c3426','animes':'#2f5d49','dessins-animes':'#b9791f','films':'#255580','spectacles':'#6f2239'}
CREME='#eadfc8';FER='#23282b'
parts={}   # matière -> liste de maillages
def met(mat,*ms): parts.setdefault(mat,[]).extend(ms)
g=np.random.default_rng(11)
trous=[];ecrans={};ui={}
def fenetre(px,py,pw,ph,ep=.09):
    r=sbox(X(px),Y(py+ph),X(px+pw),Y(py));trous.append(r);return r.bounds
def cadre(b,larg=.055,z0=-.26,z1=-.16,mat='blanc',croix=None):
    x0,y0,x1,y1=b;q=sbox(*b).difference(sbox(x0+larg,y0+larg,x1-larg,y1-larg));met(mat,extrude(q,z0,z1))
    if croix:
        for c in croix: xx=x0+(x1-x0)*c;met(mat,boite(xx-larg*.5,xx+larg*.5,y0,y1,z0,z1))
def encadrement(b,m=.09,z=.035,mat='chaux'):
    x0,y0,x1,y1=b;met(mat,extrude(sbox(x0-m,y0-m,x1+m,y1+m).difference(sbox(*b)),-.01,z))
def linge(xa,xb,y,z,pieces,sag=.10,mat='linge'):
    xs=np.linspace(xa,xb,40);yy=y-sag*(1-((xs-(xa+xb)/2)/((xb-xa)/2))**2)
    met('corde',tube(np.c_[xs,yy,np.full(40,z)],.008))
    for k,(px,l,h,genre,coul) in enumerate(pieces):
        yy0=y-sag*(1-((px-(xa+xb)/2)/((xb-xa)/2))**2)
        masque={'t':lambda a,b:tshirt(a,b),'c':culotte}.get(genre)
        pin=[.27,.73] if genre=='t' else ([.03,.97] if l<.75 else ([.02,.5,.98] if l<1.6 else [.02,.34,.67,.98]))
        m=drap(l,h,pin,nx=int(26+l*26),ny=int(24+h*26),masque=masque,iters=420,seed=k+int(px*10)%97,ampl=.035,mou=.95)
        met(f'tissu:{coul}',deplace(m,px,yy0,z+.004))
        for p in pin:
            a=px+(p-.5)*l*.95;met('bois',boite(a-.012,a+.012,yy0-.06,yy0+.05,z-.018,z+.022))
def parabole(x,y,z,r,sens=(-.62,.42,.66)):
    a=np.array(sens);a/=np.linalg.norm(a);c=np.array([x,y,z])
    prof=[(r*t,r*.28*t*t) for t in np.linspace(0,1,9)]+[(r*1.03,r*.27),(r*1.0,r*.25)]
    met('tole',revolution(prof,c,a,36))
    foyer=c+a*r*.95-np.array([0,r*.25,0])
    bas=c+np.array([0,-r*.93,0])+a*r*.22
    met('fer',tube([bas,foyer],.014),tube([c,c-a*.12,[x,y-.02,.0]],.022))
    met('tole',boite(foyer[0]-.035,foyer[0]+.035,foyer[1]-.03,foyer[1]+.05,foyer[2]-.03,foyer[2]+.04))
def pot(x,y,z,r,h,n,taille,mat='feuille',coul='terre',forme='boule',seed=1,haut=None):
    met(coul,revolution([(0,0),(r*.72,0),(r,h),(r*1.1,h),(r*1.1,h*1.12),(r*.9,h*1.12),(r*.85,h*.9),(0,h*.9)],[x,y,z],[0,1,0],24))
    q=np.random.default_rng(seed);H=haut or r*2.4
    if forme=='boule':
        d=q.normal(size=(n,3));d/=np.linalg.norm(d,axis=1)[:,None];d[:,1]=np.abs(d[:,1])*.9-.15
        P=np.array([x,y+h*1.1+H*.35,z])+d*np.array([r*1.5,H*.62,r*1.4])*q.uniform(.55,1,(n,1))**.5
        met(mat,feuilles(P,taille,d*.9,seed))
    elif forme=='tombe':
        t=q.uniform(0,1,n);br=q.integers(0,9,n);an=br/9*np.pi*2
        P=np.c_[x+np.cos(an)*r*(1+.55*t)+q.normal(0,.03,n),y+h*1.15+.12*np.sin(t*3.1)-t**1.6*H,z+np.abs(np.sin(an))*r*(1+.5*t)+q.normal(0,.03,n)]
        met(mat,feuilles(P,taille,np.tile([0,-.7,.3],(n,1)),seed))
    else: # lames (sansevieria, dracaena)
        for k in range(n):
            a=q.uniform(0,6.28);e=q.uniform(.1,.5);hh=H*q.uniform(.6,1.1);t=np.linspace(0,1,9)
            C=np.c_[x+np.cos(a)*e*r*2*t**1.8,y+h+hh*t-(e*.6*hh)*t**3,z+np.sin(a)*e*r*2*t**1.8]
            w=taille*np.sin(np.clip(t*2.9+.25,0,3.1))[:,None];s=np.array([-np.sin(a),0,np.cos(a)])[None]
            V=np.concatenate([C-s*w,C+s*w]);i=np.arange(8)
            F=np.concatenate([np.c_[i,i+1,i+10],np.c_[i,i+10,i+9]]);met(mat,(V,F,V[:,:2].copy()))
def clim(x,y,s=1.):
    met('tole',boite(x-.42*s,x+.42*s,y-.29*s,y+.29*s,.1,.42))
    met('fer',revolution([(.0,.0),(.225*s,.0),(.225*s,.012),(0,.012)],[x-.1*s,y,.418],[0,0,1],30))
    for r in(.07,.13,.19): 
        t=np.linspace(0,6.283,30);met('tole',tube(np.c_[x-.1*s+np.cos(t)*r*s,y+np.sin(t)*r*s,np.full(30,.44)],.007))
    met('fer',boite(x-.36*s,x-.32*s,y-.36*s,y-.29*s,.0,.4),boite(x+.32*s,x+.36*s,y-.36*s,y-.29*s,0,.4))
    met('tole',tube([[x+.42*s,y-.12,.2],[x+.55*s,y-.14,.12],[x+.57*s,y-.5,.05],[x+.57*s,y-1.6,.04]],.024))
def ferronnerie(x0,x1,y0,y1,z,pas=.17,volute=True,r=.011):
    met('fer',tube([[x0,y1,z],[x1,y1,z]],r*1.8),tube([[x0,y0,z],[x1,y0,z]],r*1.4))
    n=max(2,int(round((x1-x0)/pas)));h=y1-y0
    for i in range(n+1):
        x=x0+(x1-x0)*i/n;t=np.linspace(0,1,14)
        met('fer',tube(np.c_[np.full(14,x),y0+h*t,z+.13*np.sin(np.pi*np.clip(t*1.25,0,1))*(1-t*.3)],r))   # une grille à ventre, comme au bord de la Méditerranée
        if volute and i<n:
            xm=x+(x1-x0)/n/2;a=np.linspace(0,1,26)
            for sg in(1,-1):
                th=a*4.6;rr=pas*.27*(1-.72*a)
                met('fer',tube(np.c_[xm+sg*(rr*np.cos(th)-pas*.27+pas*.24),y0+h*.52+sg*(rr*np.sin(th)+pas*.18),np.full(26,z+.115)],r*.75,5))
def store(px,py,pw,mat,deb=.14,prof=.88,k=1.):
    """Banne : la pente rayée, puis le lambrequin uni où s'écrit le nom de la chaîne."""
    x0,x1=X(px)-deb,X(px+pw)+deb;top=Y(py-AV);b=Y(py-6*k)
    hl=.32*k*(1 if BUR else 1.18);yb=b+hl
    n=30;t=np.linspace(0,1,n);zz=.04+(prof-.04)*t;yy=top+(yb-top)*t-.035*np.sin(np.pi*t)
    V=np.concatenate([np.c_[np.full(n,x0),yy,zz],np.c_[np.full(n,x1),yy,zz]]);i=np.arange(n-1)
    F=np.concatenate([np.c_[i,i+n,i+n+1],np.c_[i,i+n+1,i+1]]);UV=np.c_[V[:,0],np.r_[t,t]]
    met('raye:'+mat,(V,F,UV))
    met('fer',tube([[x0,top,.05],[x1,top,.05]],.03),tube([[x0,yb,prof],[x1,yb,prof]],.014))
    for x in(x0+.03,x1-.03): met('fer',tube([[x,Y(py)+.02,.02],[x,(top+yb)/2-.05,prof*.55],[x,yb,prof]],.014))
    # lambrequin à festons, à peine ondulé
    nf=max(6,int(round((x1-x0)/(.30*k))));m=nf*10;xs=np.linspace(x0,x1,m+1)
    fe=np.abs(np.sin(np.linspace(0,np.pi*nf,m+1)))**.55*.075*k
    R=6;V=[]
    for r in range(R): 
        u=r/(R-1);V.append(np.c_[xs,yb-(hl-.075*k)*u-fe*u,prof+.012*np.sin(xs*9+1)*u+.01*np.sin(xs*23)*u])
    V=np.concatenate(V);F=[]
    for r in range(R-1):
        i=np.arange(m)+r*(m+1);F+=[np.c_[i,i+m+1,i+m+2],np.c_[i,i+m+2,i+1]]
    met('uni:'+mat,(V,np.concatenate(F),V[:,:2].copy()))
    met('chaux',tube(np.c_[xs,yb-(hl-.075*k)-fe,prof+.012*np.sin(xs*9+1)+.01*np.sin(xs*23)],.010*k))
    a=proj(x0,yb,prof);c=proj(x1,yb-(hl-.075*k),prof);return [a[0],a[1],c[0]-a[0],c[1]-a[1]]
def balcon(px,py,pw,ph,ident,deb=.13,prof=.86,hpa=PA):
    x0,x1=X(px)-deb,X(px+pw)+deb;bas=py+ph
    yt=Y(bas)-.07 if Y(bas)>0 else Y(bas)-.02;yb=yt-(hpa/PPU)
    met('beton',boite(x0-.03,x1+.03,yb-.13,yb,0,prof+.05))
    met('panneau:'+ident,boite(x0,x1,yb,yt,prof-.03,prof))
    met('panneau:'+ident,boite(x0,x0+.03,yb,yt,0,prof),boite(x1-.03,x1,yb,yt,0,prof))
    met('fer',tube([[x0-.02,yt+.02,prof-.015],[x1+.02,yt+.02,prof-.015]],.022))
    a=proj(x0,yt,prof);c=proj(x1,yb,prof);return [a[0],a[1],c[0]-a[0],c[1]-a[1]],(x0,x1,yt,yb,prof)
k=1. if BUR else .92
bal={}
for u in U:
    u['h']=u['w']*9/16;b=fenetre(u['x'],u['y'],u['w'],u['h']);encadrement(b,.075);cadre(b,.04)
    ecrans[u['id']]=b
    big=u['id']=='films' and BUR
    lam=store(u['x'],u['y'],u['w'],u['id'],k=1.12 if big else k)
    pan,bal[u['id']]=balcon(u['x'],u['y'],u['w'],u['h'],u['id'],hpa=PA+(8 if big else 0))
    z=-.27;p=proj(b[0]+.02,b[3]-.02,z);q=proj(b[2]-.02,b[1]+.02,z)
    ui[u['id']]=dict(ouverture=[u['x'],u['y'],u['w'],u['h']],image=[p[0],p[1],q[0]-p[0],q[1]-p[1]],store=lam,panneau=pan)
def voilage(i,f0,f1,seed,serre=1.):
    x0,y0,x1,y1=ecrans[i];l=x1-x0;a,b=x0+l*f0,x0+l*f1;n=110;R=14
    q=np.random.default_rng(seed);t=np.linspace(0,1,n);V=[]
    for r in range(R):
        u=r/(R-1);xs=a+(b-a)*t;pli=np.sin(t*np.pi*2*(5+3*q.random()*0+4)+.5*np.sin(u*3+seed))
        ec=(1+.16*np.sin(u*2.6+seed))if abs(b-a)>0 else 1
        base=a if f0<.5 else b
        V.append(np.c_[base+(xs-base)*ec,np.full(n,y1-(y1-y0)*u),-.17+.045*pli+.02*np.sin(u*5)*t])
    V=np.concatenate(V);F=[]
    for r in range(R-1):
        k=np.arange(n-1)+r*n;F+=[np.c_[k,k+n,k+n+1],np.c_[k,k+n+1,k+1]]
    met('voile',(V,np.concatenate(F),np.c_[np.tile(t*(4 if i=='films' else 3),R),np.repeat(np.linspace(0,1,R),n)]))
    met('fer',tube([[x0,y1-.03,-.17],[x1,y1-.03,-.17]],.012))
voilage('films',.0,.075,2);voilage('films',.93,1.,3);voilage('series',.0,.10,4);voilage('spectacles',.885,1.,5);voilage('animes',.90,1.,6)
# --- le toit et l'enseigne ---
ytoit=Y(TOIT);XG,XD=X(-MX)-1,X(SW+MX)+1;YB=Y(SH+MB)-1
met('chaux',boite(XG,XD,ytoit-.02,ytoit+.10,-.4,.12)); met('chaux',boite(XG,XD,ytoit-.16,ytoit-.10,-.1,.06))
hl=.56 if BUR else .445
gl,larg=glyphes('polices/Lalezar.ttf','sousoutoon+',hl,.012)
from shapely.affinity import translate
x0e=X(66) if BUR else X(24); 
ui['enseigne']=[*proj(x0e,ytoit+.34+hl*1.4,0),larg*PPU,hl*PPU*1.4]
for p in gl: met('lettre',extrude(translate(p,x0e,ytoit+.34),-.16,-.02))
for xx in np.arange(x0e+.1,x0e+larg,.62): met('fer',tube([[xx,ytoit,-.2],[xx,ytoit+.34+hl*.9,-.2]],.016),tube([[xx,ytoit+.1,-.75],[xx,ytoit+.34+hl*.8,-.2]],.012))
met('fer',tube([[x0e,ytoit+.33,-.17],[x0e+larg,ytoit+.33,-.17]],.018),tube([[x0e,ytoit+.34+hl*.55,-.19],[x0e+larg,ytoit+.34+hl*.55,-.19]],.012))
def rateau(x,h,s=1.):
    met('fer',tube([[x,ytoit,-.5],[x,ytoit+h,-.5]],.014),tube([[x-.35*s,ytoit+h*.95,-.5],[x+.45*s,ytoit+h*.95,-.5]],.010))
    for i,t in enumerate(np.linspace(-.3,.42,7)): met('fer',tube([[x+t*s,ytoit+h*.95-(.17-.012*i)*s,-.5],[x+t*s,ytoit+h*.95+(.17-.012*i)*s,-.5]],.006,5))
if BUR:
    parabole(X(905),ytoit+.52,-.3,.36);met('fer',tube([[X(905),ytoit,-.35],[X(905),ytoit+.5,-.35]],.022))
    parabole(X(968),ytoit+.40,-.45,.26);met('fer',tube([[X(968),ytoit,-.5],[X(968),ytoit+.4,-.5]],.02))
    rateau(X(1040),.95);rateau(X(835),.72,.7);parabole(X(1540),ytoit+.5,-.3,.36);rateau(X(-60),.9)
    met('chaux',boite(X(1100),X(1168),ytoit,ytoit+.62,-1.2,-.5),boite(X(1093),X(1175),ytoit+.62,ytoit+.70,-1.25,-.45))
    for q in(1115,1134,1153): met('terre',revolution([(.06,0),(.055,.16),(.07,.17)],[X(q),ytoit+.70,-.85],[0,1,0],14))
else:
    rateau(X(372),1.05,.5)
# --- les voisins sans télé, et ce qui pend aux murs ---
lampes=[]
def voisin(px,py,pw,ph,lum=1.,volet=0.,perso=None,fer=False,rideau=0,croix=(.5,)):
    b=fenetre(px,py,pw,ph);encadrement(b,.06);cadre(b,.035,mat='bleu',croix=croix)
    met('mur2',boite(b[0]-.2,b[2]+.2,b[1]-.2,b[3]+.2,-1.25,-1.2))
    lampes.append((b,lum))
    if volet:
        yv=b[3]-(b[3]-b[1])*volet;n=int((b[3]-yv)/.055)
        for i in range(n): met('volet',boite(b[0]+.03,b[2]-.03,b[3]-(i+.92)*.055,b[3]-i*.055,-.15,-.11-.012*(i%2)))
    if rideau:
        xs=np.linspace(b[0],b[0]+(b[2]-b[0])*rideau,60);z=-.42+.035*np.sin(xs*42)
        V=np.concatenate([np.c_[xs,np.full(60,b[1]),z],np.c_[xs,np.full(60,b[3]),z]]);i=np.arange(59)
        met('tissu:#d9c7a4',(V,np.concatenate([np.c_[i,i+1,i+61],np.c_[i,i+61,i+60]]),V[:,:2].copy()))
    if perso:
        q=perso(b);met('ombre',extrude(q,-.36,-.33))
    if fer: ferronnerie(b[0]-.05,b[2]+.05,b[1]-.05,b[1]+(b[3]-b[1])*fer,.06)
    return b
def buste(cx,base,s,cheveux='court',tourne=0.):
    """Silhouette à la fenêtre, accoudée. Contours tracés à la main, pas des ronds."""
    E=lambda x,y,rx,ry,rot=0:__import__('shapely.affinity',fromlist=['rotate']).rotate(Polygon([(x+rx*np.cos(t),y+ry*np.sin(t)) for t in np.linspace(0,6.28,40)]),rot)
    tete=unary_union([E(.0,.47,.118,.15,-8),E(.035,.39,.085,.10),Polygon([(.10,.47),(.15,.415),(.105,.39)])])
    cou=Polygon([(-.075,.42),(.045,.36),(.06,.18),(-.09,.18)])
    corps=Polygon([(-.38,-.7),(-.36,-.05),(-.31,.07),(-.20,.145),(-.08,.21),(.05,.21),(.17,.15),(.28,.08),(.335,-.03),(.36,-.7)])
    G=unary_union([tete,cou,corps])
    if cheveux=='chignon': G=unary_union([G,E(-.105,.61,.075,.07),E(-.03,.50,.125,.135)])
    if cheveux=='foulard': G=unary_union([G,E(-.012,.47,.145,.18,-6),Polygon([(-.15,.45),(.10,.32),(.17,.13),(-.21,.12)])])
    if cheveux=='boucles': G=unary_union([G]+[E(.135*np.cos(a)-.02,.49+.14*np.sin(a),.06,.06) for a in np.linspace(-.4,3.9,14)])
    G=unary_union([G,Polygon([(.20,.10),(.33,.02),(.27,.20),(.185,.375),(.13,.40),(.10,.35),(.155,.30),(.17,.18)])]);G=G.buffer(.022).buffer(-.022)
    from shapely.affinity import scale as sc,translate as tr
    return tr(sc(G,s*(-1 if tourne else 1),s,origin=(0,0)),cx,base)
def bougainvillier(pied,gauche,droite,sommet,brins,longueur):
    P=[];Bq=[]
    for b in range(brins):
        x,y=pied+g.normal(0,.13),YB+.3;a=np.pi/2+g.normal(0,.12);L=int(g.uniform(40,longueur))
        for s in range(L):
            a+=g.normal(0,.10)+(np.pi/2-a)*.05;x+=np.cos(a)*.05;y+=np.sin(a)*.05
            x=min(max(x,gauche(y)),droite)
            if y>sommet:break
            if g.random()<.92:P.append([x+g.normal(0,.07),y+g.normal(0,.04),.08+abs(g.normal(0,.12))])
            if g.random()<.30+.25*(s/L):Bq.append([x+g.normal(0,.09),y,.18+abs(g.normal(0,.09))])
    met('feuille',feuilles(np.array(P),.12,seed=21,etroit=.62));met('bougain',feuilles(np.array(Bq),.10,seed=22,etroit=.8))
FEN={}
if BUR:
    voisin(406,205,34,62,.7,.35,croix=());voisin(803,330,36,64,.55,0,croix=())
    FEN['n1']=voisin(884,690,116,170,1.,.0,lambda b:buste((b[0]+b[2])/2-.12,b[1]+.62,.95,'chignon'),fer=.42,rideau=.26)
    voisin(1262,708,112,128,.0,.62,croix=(.5,))
    voisin(1452,250,120,170,.8,.3,fer=.4);voisin(1452,560,120,170,0,.8);voisin(-140,300,130,170,.85,.0,lambda b:buste((b[0]+b[2])/2+.1,b[1]+.6,1,'foulard'),fer=.42,rideau=.3);voisin(-140,640,130,170,0,.9)
    linge(X(1022),X(1392),Y(672),.62,[(X(1072),.62,.66,'t','#d9d2c4'),(X(1141),.56,.62,'t','#b4452f'),(X(1222),.86,.92,'','#e7dcc4'),(X(1306),.50,.58,'t','#2f6a8c'),(X(1358),.36,.62,'','#d99a2b')],.07)
    linge(X(66),X(388),Y(893),.70,[(X(120),.55,.6,'t','#e3d8c2'),(X(190),.7,.8,'','#4d7f8f'),(X(262),.42,.5,'','#c8573a'),(X(330),.55,.6,'t','#d8c08a')],.05)
    parabole(X(424),Y(420),.42,.30);parabole(X(1424),Y(470),.42,.34);parabole(X(815),Y(560),.42,.30);parabole(X(40),Y(505),.4,.24)
    clim(X(1210),Y(880));clim(X(420),Y(720),.62)
    # descente d'eau et câbles
    met('tole',tube([[X(836),ytoit,.10],[X(836),YB,.10]],.05,12))
    for yy in range(180,1000,150): met('fer',tube([[X(836)-.07,Y(yy),.1],[X(836)+.07,Y(yy),.1]],.02))
    def cable(P,r=.011): 
        P=np.array(P,float);t=np.linspace(0,1,len(P));tt=np.linspace(0,1,60)
        met('fer',tube(np.c_[[np.interp(tt,t,P[:,i]) for i in range(3)]].T,r,5))
    cable([[X(905),ytoit+.1,.05],[X(845),ytoit-.05,.13],[X(847),Y(400),.12],[X(843),Y(540),.12],[X(815),Y(566),.2]])
    cable([[X(424),Y(425),.2],[X(434),Y(470),.03],[X(436),Y(560),.03],[X(440),YB,.03]]);cable([[X(1424),Y(480),.2],[X(1412),Y(560),.03],[X(1412),YB,.03]])
    # plantes sur les balcons
    def surbal(i,fx,*a,**k): x0,x1,yt,yb,pr=bal[i];pot(x0+(x1-x0)*fx,yt-.02,pr-.14,*a,**k)
    surbal('series',.045,.085,.13,420,.07,forme='boule',seed=3);surbal('animes',.05,.07,.11,9,.02,forme='lames',haut=.42,seed=5)
    surbal('films',.965,.11,.16,700,.075,forme='boule',seed=8,haut=.36);surbal('spectacles',.975,.08,.12,520,.06,forme='tombe',haut=.62,seed=9)
    surbal('dessins-animes',.045,.075,.12,260,.07,forme='boule',seed=12,coul='tissu:#2f6a8c')
    # bougainvillier : il monte le long du mur de droite, jusqu'au store
    bougainvillier(X(1415),lambda y:X(1398)-.3*(y<Y(640)),X(1475),Y(180),120,175)
else:
    def surbal(i,fx,*a,**k): x0,x1,yt,yb,pr=bal[i];pot(x0+(x1-x0)*fx,yt-.02,pr-.14,*a,**k)
    # aucune plante devant les images : sur un téléphone, les fenêtres vont d'un bord à l'autre
    surbal('spectacles',.97,.08,.12,360,.07,forme='tombe',haut=.5,seed=9)
    met('tole',tube([[X(195),Y(446),.10],[X(195),YB,.10]],.045,12))
    FEN['n1']=voisin(40,888,104,150,1.,0,lambda b:buste((b[0]+b[2])/2-.12,b[1]+.8,1.2,'chignon'),fer=.42,rideau=.26)
    bougainvillier(X(368),lambda y:X(322)+(y-Y(1100))*.16,X(424),Y(930),80,110)
    linge(X(200),X(384),Y(872),.6,[(X(238),.8,.8,'t','#d9d2c4'),(X(296),.75,.9,'','#b4452f'),(X(350),.7,.75,'t','#2f6a8c')],.06)
# --- le mur, percé ---
mur=sbox(XG,YB,XD,ytoit).difference(unary_union(trous));met('mur',extrude(mur,-.34,0.))
# --- textures peintes à la main du calcul ---
TW,TH=int(W*1.5),int(H*1.5)
def bruit(h,w,oct,seed,pers=.55):
    q=np.random.default_rng(seed);o=np.zeros((h,w))
    for i,n in enumerate(oct):
        s=q.random((max(2,int(n*h/w)+2),n+2));im=Image.fromarray((s*255).astype(np.uint8)).resize((w,h),Image.BICUBIC);o+=np.asarray(im)/255.*pers**i
    return o/sum(pers**i for i in range(len(oct)))
def texmur():
    n1=bruit(TH,TW,[5,11,24,50,110],1);n2=bruit(TH,TW,[60,140,320],2);n3=bruit(TH,TW,[3,7,15],4)
    base=hx('#cfa988');clair=hx('#dec4a8');sale=hx('#7f6250')
    m=np.clip((n1-.42)*3.2,0,1)[...,None];c=base*(1-m)+clair*m
    # rustines d'un autre enduit
    r=(n3>.60)&(n1>.45);c=np.where(r[...,None],c*.86+hx('#bfae96')*.18,c)
    yy=(np.arange(TH)/1.5-MT);xx=(np.arange(TW)/1.5-MX)
    # coulures sous les dalles, les appuis et la corniche
    q=np.random.default_rng(5);col=np.interp(np.arange(TW),np.linspace(0,TW,TW//3),q.random(TW//3))**3
    col=np.convolve(col,np.ones(3)/3,'same');S_=np.zeros((TH,TW))
    def coule(xa,xb,y0,lon,f):
        mx=((xx>xa)&(xx<xb))[None];d=np.clip((yy-y0)/lon,0,1)[:,None];S_[:]=np.maximum(S_,np.where((yy>y0)[:,None]&mx,(1-d)**1.4*f*(.25+col[None]*1.8),0))
    coule(-MX,W,TOIT,150,.62)
    for u in U: coule(u['x']-14,u['x']+u['w']+14,u['y']+u['h']+PA,120,.8);coule(u['x']-26,u['x']-4,u['y']+20,160,.35)
    S_=np.clip(S_*(.6+.8*n2),0,.85)[...,None];c=c*(1-S_)+sale*S_
    c*=(.86+.28*n2)[...,None]
    sou=yy>(SH+ (60 if BUR else 20));c=np.where(sou[:,None,None],c*.5+hx('#5d3a30')*.35,c)
    return np.clip(c,0,1)
def texcrepi(n=1024,seed=3):
    q=np.random.default_rng(seed);a=q.random((n,n))
    def lisse(a,s):
        f=np.fft.fft2(a);k=np.fft.fftfreq(n);r=np.hypot(*np.meshgrid(k,k));return np.fft.ifft2(f*np.exp(-(r*s)**2*2)).real
    h=np.zeros((n,n))
    for s,w in((5,1.),(11,.9),(26,.6),(80,.5)):
        z=lisse(a,s);z=(z-z.mean())/z.std();h+=w*np.maximum(z,-.3);a=q.random((n,n))
    h-=h.min();return h/h.max()
def bitmap(arr,raw=True,wrap='repeat',tr=None,filt='bilinear'):
    d={'type':'bitmap','bitmap':mi.Bitmap(arr.astype(np.float32)),'raw':raw,'wrap_mode':wrap,'filter_type':filt}
    if tr is not None:d['to_uv']=tr
    return d
T=mi.ScalarTransform3f if hasattr(mi,'ScalarTransform3f') else None
CREPI=texcrepi()[...,None]
_p=np.linspace(0,1,128,endpoint=False);_o=.30+.62*np.clip(np.sin(_p*np.pi*2)*.5+.32*np.sin(_p*np.pi*4+1)+.45,0,1)**1.5
OPV=bitmap(np.repeat(_o[None,:,None],4,0))
def maillage(nom,ms,bsdf):
    v,f,u=fusion(ms);m=mi.Mesh(nom,len(v),len(f),has_vertex_texcoords=True,props=_props(bsdf))
    p=mi.traverse(m);p['vertex_positions']=v.astype(np.float32).ravel();p['faces']=f.astype(np.uint32).ravel();p['vertex_texcoords']=u.astype(np.float32).ravel();p.update();return m
def _props(b):
    p=mi.Properties();p['mesh_bsdf']=mi.load_dict(b);return p
PLAT={'blanc':'#ddd6c6','chaux':'#e6dcc8','fer':FER,'tole':'#b9b6ab','beton':'#8d8276','corde':'#d8cbb0','bois':'#a97c4b','bleu':'#2c5f8c','volet':'#5f7f8f','terre':'#a4553a','feuille':'#4c6a35','bougain':'#b02a68','ombre':'#0d0a0a','lettre':'#f1e2c0','mur2':'#c9a06a','voile':'#b5a98f'}
def matiere(nom,gris):
    k,_,a=nom.partition(':');G={'type':'rgb','value':.6}
    if k=='mur':
        # uv = mètres ; texture du mur étalée sur la scène
        refl=G if gris else bitmap(texmur()[::-1].copy(),wrap='clamp')
        b={'type':'diffuse','reflectance':refl}
        return b
    if k=='voile':
        return {'type':'mask','opacity':OPV,'b':{'type':'twosided','b':{'type':'diffuse','reflectance':G if gris else {'type':'rgb','value':list(hx(PLAT[k]))}}}}
    if k=='ombre': r={'type':'rgb','value':.01} 
    elif gris: r=G if k not in('fer',) else {'type':'rgb','value':.35}
    elif k=='raye':
        s=np.zeros((4,256,3));c=hx(COUL[a]);l=hx(CREME);n=np.arange(256)
        s[:]=np.where((n%64<32)[None,:,None],c,l*.92);r=bitmap(s,filt='nearest')
        r['to_uv']=mi.ScalarTransform4f().scale([.8,1,1])
    elif k in('uni','panneau'): r={'type':'rgb','value':list(hx(COUL[a])*(.74 if k=='uni' else .30 if a=='dessins-animes' else .46))}
    elif k=='tissu': r={'type':'rgb','value':list(hx(a))}
    else: r={'type':'rgb','value':list(hx(PLAT[k]))}
    return {'type':'twosided','b':{'type':'diffuse','reflectance':r}}
def scene(gris,emetteurs,noir=False):
    d={'type':'scene'}
    for i,(nom,ms) in enumerate(sorted(parts.items())):
        if noir:
            b={'type':'twosided','b':{'type':'diffuse','reflectance':{'type':'rgb','value':0.}}}
            if nom=='voile': b={'type':'mask','opacity':OPV,'b':b}
        else: b=matiere(nom,gris)
        if nom=='mur':
            v,f,u=fusion(ms);u=np.c_[(u[:,0]-X(-MX))/(W/PPU),(u[:,1]-Y(SH+MB))/(H/PPU)]
            if not noir:
                b={'type':'bumpmap','arbitrary':bitmap(CREPI,tr=mi.ScalarTransform4f().scale([W/PPU/2.4,H/PPU/2.4,1])),'scale':.022*(1 if BUR else 1.4),'bsdf':b}
                b={'type':'twosided','b':b}
            ms=[(v,f,u)]
        elif nom in('beton','chaux','lettre') and not noir:
            b={'type':'twosided','b':{'type':'bumpmap','arbitrary':bitmap(CREPI),'scale':.005,'bsdf':b['b']}}
        d[f'm{i}']=maillage(nom.replace(':','_').replace('#',''),ms,b)
    d.update(emetteurs);return d
def capteur(q):
    fov=2*np.degrees(np.arctan((W/PPU/2)/CAMD))
    # la zone n'est pas centrée verticalement : on décale le point principal
    cy=(SH+MB+(-MT))/2; dy=(cy-CY)/H
    return {'type':'perspective','fov':fov,'fov_axis':'x','principal_point_offset_y':dy,'to_world':mi.ScalarTransform4f().look_at(origin=[0,0,CAMD],target=[0,0,0],up=[0,1,0]),
        'film':{'type':'hdrfilm','width':int(W*q),'height':int(H*q),'pixel_format':'rgba','rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
RVB=[[1,0,0],[0,1,0],[0,0,1]]
def rect_em(b,z,val,dz=1):
    cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2
    t=mi.ScalarTransform4f().translate([cx,cy,z]).scale([(b[2]-b[0])/2,(b[3]-b[1])/2,1])
    return {'type':'rectangle','to_world':t,'emitter':{'type':'area','radiance':{'type':'rgb','value':list(val)}}}
def tele(i,c):
    b=ecrans[i];d={f'e_{i}':rect_em(b,-.29,np.array(c)*5.)}
    n=5;A=(b[2]-b[0])*(b[3]-b[1])
    for k in range(n):   # la lueur qui déborde : ce que l'air et les rideaux renvoient sur le mur
        d[f'p_{i}_{k}']={'type':'point','position':[b[0]+(b[2]-b[0])*(k+.5)/n,(b[1]*.42+b[3]*.58),.72],'intensity':{'type':'rgb','value':list(np.array(c)*A*1.9/n)}}
    return d
def env(c): return {'type':'constant','radiance':{'type':'rgb','value':list(c)}}
def rend(d,q,spp,depth=5):
    d['integrator']={'type':'path','max_depth':depth,'hide_emitters':True};d['sensor']=capteur(q)
    return tirer(mi.load_dict(d),spp)
def tirer(s,spp,paquet=8):
    """Par petits paquets : en une fois, la pleine définition ne tient pas dans la mémoire de la carte."""
    n=max(1,spp//paquet);acc=0.
    for k in range(n): acc=acc+np.array(mi.render(s,spp=paquet,seed=k))
    return acc/n
if __name__=='__main__':
    q=QUAL;out='cartes/'+FORMAT;t0=time.time()
    # alpha : tout en noir devant un fond blanc visible
    d=scene(True,{'env':env([1,1,1])},noir=True);d['integrator']={'type':'path','max_depth':6};d['sensor']=capteur(q)
    al=1-np.clip(tirer(mi.load_dict(d),64)[...,0],0,1);np.save(out+'-alpha.npy',al.astype(np.float32));print('alpha',time.time()-t0)
    d=scene(False,{'env':env([1,1,1])});d['integrator']={'type':'aov','aovs':'alb:albedo'};d['sensor']=capteur(q)
    a=tirer(mi.load_dict(d),64);print('aov',a.shape,time.time()-t0);np.save(out+'-albedo.npy',a[...,-3:].astype(np.float32))
    if len(sys.argv)>4: sys.exit()
    ids=[u['id'] for u in U];L={}
    r=rend(scene(True,{**tele(ids[0],RVB[0]),**tele(ids[1],RVB[1]),**tele(ids[2],RVB[2])}),q,SPP)
    for k in range(3):L[ids[k]]=r[...,k]
    # lampes : appartements, pied de l'enseigne, réverbère ; ciel ; dernier soleil
    em={**tele(ids[3],RVB[0]),**tele(ids[4],RVB[1])}
    for k,(b,l) in enumerate(lampes):
        if l>0: em[f'l{k}']={'type':'point','position':[(b[0]+b[2])/2,b[1]+(b[3]-b[1])*.8,-.8],'intensity':{'type':'rgb','value':[0,0,3.*l]}}
    n=5 if BUR else 3
    for k in range(n): em[f's{k}']={'type':'point','position':[x0e+larg*(k+.5)/n,ytoit+.16,.42],'intensity':{'type':'rgb','value':[0,0,1.15 if BUR else 1.35]}}
    for k,xx in enumerate((X(-90),X(800),X(1500)) if BUR else (X(-80),X(440))): em[f'r{k}']={'type':'sphere','center':[xx,Y(SH+150),2.6],'radius':.16,'emitter':{'type':'area','radiance':{'type':'rgb','value':[0,0,42. if BUR else 60.]}}}
    r=rend(scene(True,em),q,SPP*2);L[ids[3]],L[ids[4]],L['lampes']=r[...,0],r[...,1],r[...,2]
    # ciel : dôme plus fort en haut ; soleil rasant venu de la gauche
    ci=np.zeros((32,64,3));v=np.linspace(0,1,32)[:,None];ci[...,0]=np.where(v<.5,1-.5*v*2,.12);
    ph=np.linspace(0,1,64)[None];ci[...,2]=np.exp(-((v-.46)/.10)**2)*np.where(True,1.,0)
    em={'env':{'type':'envmap','bitmap':mi.Bitmap(ci.astype(np.float32)),'to_world':mi.ScalarTransform4f().rotate([0,1,0],0)},
        'sol':{'type':'directional','direction':[.80,-.17,-.52],'irradiance':{'type':'rgb','value':[0,2.2,0]}}}
    r=rend(scene(True,em),q,SPP);L['ciel'],L['soleil'],L['horizon']=r[...,0],r[...,1],r[...,2]
    np.savez(out+'-lum.npz',**{k:v.astype(np.float32) for k,v in L.items()})
    json.dump(dict(W=W,H=H,MX=MX,MT=MT,MB=MB,SW=SW,SH=SH,ui=ui),open(out+'.json','w'),indent=1,default=float);print('fini',time.time()-t0,{k:float(v.mean()) for k,v in L.items()})
