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
# (format, points par unité de scène, tirages par point). `uv` installe ce que l'en-tête demande. Sur un Mac à puce
# Apple, la variante Metal de Mitsuba fait les tirages. Ailleurs, le processeur suffit : `VARIANTE=llvm_ad_rgb`, avec
# LLVM installé (`DRJIT_LIBLLVM_PATH` si Mitsuba ne le trouve pas) ; compter douze minutes par façade à dix fils.
# Mitsuba reste en 3.9.0, la 3.10 change Mesh. Les rendus bruts vont dans cartes/ ; `frontend/outils/cartes.py` en
# fait les images servies par le site. Aucune photo, aucune texture venue d'ailleurs : le crépi, les coulures et les
# feuilles sont calculés ici.
import os,sys,json,time
os.makedirs("cartes",exist_ok=True)
import numpy as np, mitsuba as mi
mi.set_variant(os.environ.get('VARIANTE','metal_ad_rgb'))
from geo import *
from shapely.geometry import LineString,Polygon,box as sbox
from shapely.affinity import rotate,scale,translate
from PIL import Image,ImageFilter
FORMAT=sys.argv[1]; QUAL=float(sys.argv[2]) if len(sys.argv)>2 else .5; SPP=int(sys.argv[3]) if len(sys.argv)>3 else 48
BUR=FORMAT=='bureau'
# --- mise en page, en pixels css de la zone sûre ---
# Une paire : un store, deux fenêtres. x et y : le coin de la première ouverture ; l : la largeur de chacune ;
# trumeau : le mur entre les deux ; toile : la hauteur des panneaux ; k : la taille du lambrequin.
if BUR:
    SW,SH=1440,900; MX,MT,MB=200,20,160; PPU=100.; TOIT=138; PIED=960
    CX,CY=SW/2,SH/2; CAMD=26.; DEB=11
    PAIRES=[dict(id='series',x=48,y=217,l=272,trumeau=34,toile=86,k=1.,prof=.88),dict(id='films',x=708,y=245,l=322,trumeau=40,toile=92,k=1.12,prof=.94),
            dict(id='animes',x=46,y=563,l=200,trumeau=20,toile=90,k=.92,prof=.80),dict(id='dessins-animes',x=510,y=636,l=200,trumeau=20,toile=90,k=.92,prof=.84),
            dict(id='spectacles',x=974,y=609,l=200,trumeau=20,toile=90,k=.92,prof=.80)]
else:
    # la page défile : le premier écran montre trois rangées, le reste vient sous le doigt
    SW,SH=390,844; MX,MT,MB=30,10,706; PPU=60.; TOIT=112; PIED=1372
    CX,CY=SW/2,640; CAMD=24.; DEB=6.5
    PAIRES=[dict(id='films',x=16,y=165,l=170,trumeau=18,toile=74,k=1.,prof=.88),dict(id='series',x=17,y=406,l=162,trumeau=16,toile=74,k=.94,prof=.80),
            dict(id='animes',x=33,y=641,l=162,trumeau=16,toile=74,k=.94,prof=.84),dict(id='dessins-animes',x=17,y=930,l=162,trumeau=16,toile=74,k=.94,prof=.80),
            dict(id='spectacles',x=33,y=1168,l=162,trumeau=16,toile=74,k=.94,prof=.84)]
U=[dict(id=p['id']+suite,cat=p['id'],x=p['x']+i*(p['l']+p['trumeau']),y=p['y'],w=p['l'],h=p['l']*9/16,rang=i,paire=p) for p in PAIRES for i,suite in enumerate(('','-2'))]
W,H=SW+2*MX,SH+MT+MB
X=lambda p:(p-CX)/PPU
Y=lambda p:(CY-p)/PPU
def proj(x,y,z):
    f=CAMD/(CAMD-z);return CX+x*PPU*f,CY-y*PPU*f
# l'inverse : où poser un objet de profondeur z pour qu'on le voie à ce pixel
vuX=lambda p,z:X(p)*(CAMD-z)/CAMD
vuY=lambda p,z:Y(p)*(CAMD-z)/CAMD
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
def clim(x,y,s=1.,tuyau=1.6):
    met('tole',boite(x-.42*s,x+.42*s,y-.29*s,y+.29*s,.1,.42))
    met('fer',revolution([(.0,.0),(.225*s,.0),(.225*s,.012),(0,.012)],[x-.1*s,y,.418],[0,0,1],30))
    for r in(.07,.13,.19): 
        t=np.linspace(0,6.283,30);met('tole',tube(np.c_[x-.1*s+np.cos(t)*r*s,y+np.sin(t)*r*s,np.full(30,.44)],.007))
    met('fer',boite(x-.36*s,x-.32*s,y-.36*s,y-.29*s,.0,.4),boite(x+.32*s,x+.36*s,y-.36*s,y-.29*s,0,.4))
    met('tole',tube([[x+.42*s,y-.12*s,.2],[x+.55*s,y-.14*s,.12],[x+.57*s,y-.5*s,.05],[x+.57*s,y-tuyau,.04]],.024))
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
FESTON=.075
def store(p):
    """Banne d'une paire : la pente rayée, puis le lambrequin uni où s'écrit le nom de la catégorie. Elle est placée
    comme on la voit : le feston s'arrête juste au-dessus des images, quelle que soit la hauteur de l'étage."""
    k,prof=p['k'],p['prof'];large=2*p['l']+p['trumeau']
    x0,x1=X(p['x']-DEB),X(p['x']+large+DEB);hl=.32*k*(1 if BUR else 1.18)
    image=proj(0,Y(p['y'])-.02,-.27)[1];yb=vuY(image-(3 if BUR else 2),prof)+hl
    top=vuY(proj(0,yb,prof)[1]-(25 if BUR else 17),.04)
    n=30;t=np.linspace(0,1,n);zz=.04+(prof-.04)*t;yy=top+(yb-top)*t-.035*np.sin(np.pi*t)
    V=np.concatenate([np.c_[np.full(n,x0),yy,zz],np.c_[np.full(n,x1),yy,zz]]);i=np.arange(n-1)
    F=np.concatenate([np.c_[i,i+n,i+n+1],np.c_[i,i+n+1,i+1]]);UV=np.c_[V[:,0],np.r_[t,t]]
    met('raye:'+p['id'],(V,F,UV))
    met('fer',tube([[x0,top,.05],[x1,top,.05]],.03),tube([[x0,yb,prof],[x1,yb,prof]],.014))
    for x in(x0+.03,X(p['x']+large/2),x1-.03): met('fer',tube([[x,Y(p['y'])+.05,.02],[x,(top+yb)/2-.09,prof*.55],[x,yb-.03,prof-.03]],.014))
    # lambrequin à festons, à peine ondulé
    fk=FESTON*k;nf=max(6,int(round((x1-x0)/(.30*k))));m=nf*10;xs=np.linspace(x0,x1,m+1)
    fe=np.abs(np.sin(np.linspace(0,np.pi*nf,m+1)))**.55*fk
    R=6;V=[]
    for r in range(R): 
        u=r/(R-1);V.append(np.c_[xs,yb-(hl-fk)*u-fe*u,prof+.012*np.sin(xs*9+1)*u+.01*np.sin(xs*23)*u])
    V=np.concatenate(V);F=[]
    for r in range(R-1):
        i=np.arange(m)+r*(m+1);F+=[np.c_[i,i+m+1,i+m+2],np.c_[i,i+m+2,i+1]]
    met('uni:'+p['id'],(V,np.concatenate(F),V[:,:2].copy()))
    met('chaux',tube(np.c_[xs,yb-(hl-fk)-fe,prof+.012*np.sin(xs*9+1)+.01*np.sin(xs*23)],.010*k))
    a=proj(x0,yb,prof);c=proj(x1,yb-(hl-fk),prof);return [a[0],a[1],c[0]-a[0],c[1]-a[1]]
def balcon(u):
    """La toile tendue sous une fenêtre : elle commence sous l'image, vue par la caméra."""
    p=u['paire'];prof=p['prof']-.02;bord=[DEB,p['trumeau']/2-(5 if BUR else 3.5)]
    x0,x1=X(u['x']-bord[u['rang']]),X(u['x']+u['w']+bord[1-u['rang']]);haut=u['y']+u['h']+(6 if BUR else 4.5)
    yt,yb=vuY(haut,prof),vuY(haut+p['toile'],prof);t='panneau:'+u['cat']
    met('beton',boite(x0-.03,x1+.03,yb-.13,yb,0,prof+.05))
    met(t,boite(x0,x1,yb,yt,prof-.03,prof),boite(x0,x0+.03,yb,yt,0,prof),boite(x1-.03,x1,yb,yt,0,prof))
    met('fer',tube([[x0-.02,yt+.02,prof-.015],[x1+.02,yt+.02,prof-.015]],.022))
    a=proj(x0,yt,prof);c=proj(x1,yb,prof);u['pied']=proj(0,yb-.13,0)[1]
    return [a[0],a[1],c[0]-a[0],c[1]-a[1]],(x0,x1,yt,yb,prof)
bal={};ui['stores']={p['id']:store(p) for p in PAIRES};ui['fenetres']={}
for u in U:
    b=ecrans[u['id']]=fenetre(u['x'],u['y'],u['w'],u['h']);encadrement(b,.075,mat='cadre' if u['cat']=='animes' else 'chaux');cadre(b,.04)
    pan,bal[u['id']]=balcon(u)
    z=-.27;a=proj(b[0]+.02,b[3]-.02,z);q=proj(b[2]-.02,b[1]+.02,z)
    ui['fenetres'][u['id']]=dict(image=[a[0],a[1],q[0]-a[0],q[1]-a[1]],panneau=pan)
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
    met('voile',(V,np.concatenate(F),np.c_[np.tile(t*3,R),np.repeat(np.linspace(0,1,R),n)]))
    met('fer',tube([[x0,y1-.03,-.17],[x1,y1-.03,-.17]],.012))
# seulement aux grandes fenêtres : une petite image n'a rien à céder
if BUR: voilage('films',.0,.07,2);voilage('films-2',.935,1.,3);voilage('series',.0,.08,4)
# --- entre les deux fenêtres d'une paire, ce qui dit chez qui l'on est ---
def volets_replies(x,y0,y1,l):
    """Deux vantaux bleus repliés l'un contre l'autre."""
    for s in(-1,1):
        a,b=sorted((x+s*l*.04,x+s*l*.5));met('bleu',extrude(sbox(a,y0,b,y1).difference(sbox(a+.022,y0+.05,b-.022,y1-.05)),.05,.085))
        for yy in np.arange(y0+.07,y1-.05,.05): met('volet',boite(a+.02,b-.02,yy-.016,yy+.016,.052,.074))
def suspension(x,y,r,chute):
    met('fer',tube([[x,y+r*1.2,0],[x,y+r*1.2,.10]],.014),tube([[x+r*1.12*np.cos(t),y+r*.9,.05+r+r*1.12*np.sin(t)] for t in np.linspace(0,6.283,24)],.010))
    pot(x,y-r*.2,.05+r,r*.95,r*1.25,420,r*.62,forme='tombe',haut=chute,seed=31)
def poupee(x,haut,y,z,r):
    """Le petit fantôme de chiffon qu'on pend au store pour qu'il fasse beau demain."""
    met('corde',tube([[x,haut,z],[x,y,z]],.007))
    tete=[(r*np.sin(t),-r*np.cos(t)) for t in np.linspace(0,2.62,10)]
    jupe=[(r*.62,r*1.05),(r*.95,r*1.6),(r*1.22,r*2.3),(r*1.38,r*3.05),(r*1.2,r*3.)]
    met('tissu:#efe6d3',revolution(tete+jupe,[x,y-r,z],[0,-1,0],26))
    t=np.linspace(0,6.283,24);met('tissu:#b4452f',tube(np.c_[x+r*.66*np.cos(t),np.full(24,y-r*1.98),z+r*.66*np.sin(t)],r*.15))
    for s in(-1,1): met('ombre',boite(x+s*r*.36-r*.1,x+s*r*.36+r*.1,y-r*1.18,y-r*.86,z+r*.88,z+r*1.02))
def moulinet(x,bas,y,z,r):
    met('bois',tube([[x,bas,z],[x,y,z]],r*.07))
    for i,c in enumerate(('#b4452f','#e7dcc4','#2f6a8c','#d99a2b')):
        a=np.pi/2*i+.35;q=Polygon([(0,0),(r*np.cos(a),r*np.sin(a)),(r*1.02*np.cos(a+.62),r*1.02*np.sin(a+.62)),(r*.42*np.cos(a+1.25),r*.42*np.sin(a+1.25))])
        met(f'tissu:{c}',extrude(translate(q,x,y),z+.03+.004*i,z+.045+.004*i))
    met('bois',revolution([(0,.0),(r*.13,.0),(r*.13,.05),(0,.05)],[x,y,z+.03],[0,0,1],14))
appliques=[]
def lanterne(x,y,s):
    """Une lanterne de théâtre : elle s'allume avec les réverbères."""
    z=.16*s+.05;met('fer',tube([[x,y+.30*s,0],[x,y+.33*s,z*.6],[x,y+.26*s,z],[x,y+.2*s,z]],.012*s),revolution([(0,.20*s),(.03*s,.19*s),(.115*s,.12*s),(.115*s,.105*s),(0,.105*s)],[x,y,z],[0,1,0],4))
    met('verre',boite(x-.055*s,x+.055*s,y-.09*s,y+.11*s,z-.055*s,z+.055*s));met('fer',boite(x-.07*s,x+.07*s,y-.115*s,y-.09*s,z-.07*s,z+.07*s))
    for a in(-1,1):
        for b in(-1,1): met('fer',boite(x+a*.06*s-.007,x+a*.06*s+.007,y-.10*s,y+.12*s,z+b*.06*s-.007,z+b*.06*s+.007))
    appliques.append((x,y,z+.17*s))
def trumeau(ident):
    p=next(p for p in PAIRES if p['id']==ident);px=p['x']+p['l']+p['trumeau']/2;b=ecrans[ident];e=p['trumeau']/PPU;h=b[3]-b[1]
    if ident=='series': volets_replies(X(px),b[1]+.02,b[3]-.02,e*.74)
    if ident=='films': suspension(vuX(px,.15),b[1]+h*.60,e*.27,h*.50)
    if ident=='animes': poupee(vuX(px,.5),b[3]+.12,b[3]-h*.20,.5,e*.34)
    if ident=='dessins-animes': moulinet(vuX(px,.6),b[1]-.10,b[1]+h*.25,.6,e*.60)
    if ident=='spectacles': lanterne(vuX(px,.2),b[1]+h*.56,1. if BUR else 1.25)
# --- le toit et l'enseigne ---
ytoit=Y(TOIT);XG,XD=X(-MX)-1,X(SW+MX)+1;YB=Y(SH+MB)-1
met('chaux',boite(XG,XD,ytoit-.02,ytoit+.10,-.4,.12)); met('chaux',boite(XG,XD,ytoit-.16,ytoit-.10,-.1,.06))
hl=.56 if BUR else .445
gl,larg=glyphes('polices/Lalezar.ttf','sousoutoon+',hl,.012)
x0e=X(66) if BUR else X(24); 
ui['enseigne']=[*proj(x0e,ytoit+.34+hl*1.4,0),larg*PPU,hl*PPU*1.4]
for p in gl: met('lettre',extrude(translate(p,x0e,ytoit+.34),-.16,-.02))
for xx in np.arange(x0e+.1,x0e+larg,.62): met('fer',tube([[xx,ytoit,-.2],[xx,ytoit+.34+hl*.9,-.2]],.016),tube([[xx,ytoit+.1,-.75],[xx,ytoit+.34+hl*.8,-.2]],.012))
met('fer',tube([[x0e,ytoit+.33,-.17],[x0e+larg,ytoit+.33,-.17]],.018),tube([[x0e,ytoit+.34+hl*.55,-.19],[x0e+larg,ytoit+.34+hl*.55,-.19]],.012))
def rateau(x,h,s=1.):
    met('fer',tube([[x,ytoit,-.5],[x,ytoit+h,-.5]],.014),tube([[x-.35*s,ytoit+h*.95,-.5],[x+.45*s,ytoit+h*.95,-.5]],.010))
    for i,t in enumerate(np.linspace(-.3,.42,7)): met('fer',tube([[x+t*s,ytoit+h*.95-(.17-.012*i)*s,-.5],[x+t*s,ytoit+h*.95+(.17-.012*i)*s,-.5]],.006,5))
def chat(x,s):
    """Il surveille la rue, la queue dans le vide."""
    E=lambda x,y,rx,ry:Polygon([(x+rx*np.cos(t),y+ry*np.sin(t)) for t in np.linspace(0,6.28,40)])
    q=unary_union([E(-.02,.25,.215,.27),E(.045,.46,.135,.20),E(.075,.70,.135,.115),Polygon([(-.05,.74),(-.045,.91),(.05,.80)]),Polygon([(.095,.80),(.185,.91),(.20,.73)]),
        E(.07,.03,.16,.05),LineString([(-.10,.06),(-.24,.03),(-.31,-.08),(-.31,-.30),(-.25,-.42),(-.17,-.44)]).buffer(.034)])
    met('ombre',extrude(translate(scale(q.buffer(.025).buffer(-.025),s,s,origin=(0,0)),x,ytoit+.10),.125,.16))
if BUR:
    parabole(X(905),ytoit+.52,-.3,.36);met('fer',tube([[X(905),ytoit,-.35],[X(905),ytoit+.5,-.35]],.022))
    parabole(X(968),ytoit+.40,-.45,.26);met('fer',tube([[X(968),ytoit,-.5],[X(968),ytoit+.4,-.5]],.02))
    rateau(X(1040),.95);rateau(X(835),.72,.7);parabole(X(1540),ytoit+.5,-.3,.36);rateau(X(-60),.9)
    met('chaux',boite(X(1100),X(1168),ytoit,ytoit+.62,-1.2,-.5),boite(X(1093),X(1175),ytoit+.62,ytoit+.70,-1.25,-.45))
    for q in(1115,1134,1153): met('terre',revolution([(.06,0),(.055,.16),(.07,.17)],[X(q),ytoit+.70,-.85],[0,1,0],14))
    chat(X(772),.44)
else:
    rateau(X(372),1.05,.5);chat(X(350),.46)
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
    E=lambda x,y,rx,ry,rot=0:rotate(Polygon([(x+rx*np.cos(t),y+ry*np.sin(t)) for t in np.linspace(0,6.28,40)]),rot)
    tete=unary_union([E(.0,.47,.118,.15,-8),E(.035,.39,.085,.10),Polygon([(.10,.47),(.15,.415),(.105,.39)])])
    cou=Polygon([(-.075,.42),(.045,.36),(.06,.18),(-.09,.18)])
    corps=Polygon([(-.38,-.7),(-.36,-.05),(-.31,.07),(-.20,.145),(-.08,.21),(.05,.21),(.17,.15),(.28,.08),(.335,-.03),(.36,-.7)])
    G=unary_union([tete,cou,corps])
    if cheveux=='chignon': G=unary_union([G,E(-.105,.61,.075,.07),E(-.03,.50,.125,.135)])
    if cheveux=='foulard': G=unary_union([G,E(-.012,.47,.145,.18,-6),Polygon([(-.15,.45),(.10,.32),(.17,.13),(-.21,.12)])])
    if cheveux=='boucles': G=unary_union([G]+[E(.135*np.cos(a)-.02,.49+.14*np.sin(a),.06,.06) for a in np.linspace(-.4,3.9,14)])
    G=unary_union([G,Polygon([(.20,.10),(.33,.02),(.27,.20),(.185,.375),(.13,.40),(.10,.35),(.155,.30),(.17,.18)])]);G=G.buffer(.022).buffer(-.022)
    return translate(scale(G,s*(-1 if tourne else 1),s,origin=(0,0)),cx,base)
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
for p in PAIRES: trumeau(p['id'])
def surbal(i,px,*a,**k):
    """Un pot sur l'appui d'un balcon, à px pixels de son bord : jamais devant une image."""
    x0,x1,yt,yb,pr=bal[i];pot((x0 if px>0 else x1)+px/PPU,yt-.02,pr-.14,*a,**k)
def descente(P,r):
    met('tole',tube(np.array(P,float),r,12))
def cable(P,r=.011): 
    P=np.array(P,float);t=np.linspace(0,1,len(P));tt=np.linspace(0,1,60)
    met('fer',tube(np.c_[[np.interp(tt,t,P[:,i]) for i in range(3)]].T,r,5))
if BUR:
    voisin(648,296,28,54,.7,.0,croix=())
    # au pied de l'écran, la voisine du dessous : sa fenêtre continue hors champ
    voisin(64,814,112,168,1.,.0,lambda b:buste((b[0]+b[2])/2-.10,b[1]+.78,.95,'chignon'),fer=.42,rideau=.26)
    voisin(640,922,112,128,.0,.62,croix=(.5,));voisin(1060,922,112,128,.8,.0,rideau=.3)
    voisin(1452,250,120,170,.8,.3,fer=.4);voisin(1452,560,120,170,0,.8);voisin(-140,300,130,170,.85,.0,lambda b:buste((b[0]+b[2])/2+.1,b[1]+.6,1,'foulard'),fer=.42,rideau=.3);voisin(-140,640,130,170,0,.9)
    linge(X(196),X(498),Y(808),.62,[(X(236),.52,.56,'t','#d9d2c4'),(X(293),.44,.52,'t','#b4452f'),(X(357),.70,.70,'','#e7dcc4'),(X(420),.44,.52,'t','#2f6a8c'),(X(466),.32,.52,'','#d99a2b')],.06)
    parabole(X(498),Y(530),.42,.25);parabole(X(958),Y(884),.42,.27)
    clim(X(598),Y(524),.62,.42);clim(X(1236),Y(880),.8)
    # descente d'eau : elle contourne le balcon de Films, puis passe entre deux stores
    descente([[X(686),ytoit,.10],[X(686),Y(543),.10],[X(689),Y(549),.10],[X(696),Y(551),.10],[X(938),Y(555),.10],[X(946),Y(557),.10],[X(949),Y(564),.10],[X(949),YB,.10]],.05)
    for yy in(210,330,450): met('fer',tube([[X(686)-.07,Y(yy),.1],[X(686)+.07,Y(yy),.1]],.02))
    for xx in(740,900): met('fer',tube([[X(xx),Y(552)-.07,.1],[X(xx),Y(552)+.07,.1]],.02))
    cable([[X(905),ytoit+.1,.05],[X(700),ytoit-.05,.13],[X(697),Y(400),.12],[X(700),Y(536),.12],[X(560),Y(542),.05],[X(498),Y(536),.2]])
    cable([[X(498),Y(540),.2],[X(488),Y(580),.03],[X(486),Y(700),.03],[X(490),YB,.03]]);cable([[X(958),Y(890),.2],[X(968),Y(930),.03],[X(966),YB,.03]])
    surbal('series',16,.085,.13,420,.07,forme='boule',seed=3);surbal('animes',15,.065,.10,9,.02,forme='lames',haut=.40,seed=5)
    surbal('films-2',-17,.09,.14,560,.07,forme='boule',seed=8,haut=.30);surbal('spectacles-2',-15,.075,.11,260,.065,forme='boule',seed=12,coul='tissu:#2f6a8c')
    # bougainvillier : il monte le long du mur de droite, jusqu'au store
    bougainvillier(X(1415),lambda y:X(1402)-1.1*np.clip((Y(838)-y)/.5,0,1),X(1475),Y(180),130,175)
else:
    # Séries et Dessins animés sont calés à gauche, Animés et Spectacles à droite : le mur respire tantôt d'un
    # côté, tantôt de l'autre. La descente d'eau tient la marge de gauche, le bougainvillier celle de droite.
    descente([[X(8),ytoit,.10],[X(8),YB,.10]],.045)
    for yy in(380,612,868,1140): met('fer',tube([[X(8)-.07,Y(yy),.1],[X(8)+.07,Y(yy),.1]],.02))
    cable([[X(372),ytoit,.05],[X(381),Y(300),.05],[X(380),Y(470),.03],[X(384),Y(620),.03],[X(382),Y(880),.03]])
    parabole(X(379),Y(470),.30,.24)
    linge(X(12),X(384),Y(836),.62,[(X(52),.62,.66,'t','#d9d2c4'),(X(104),.52,.62,'t','#b4452f'),(X(172),.98,.66,'','#e7dcc4'),(X(243),.56,.62,'t','#2f6a8c'),(X(292),.40,.66,'','#d99a2b'),(X(341),.56,.60,'t','#cbb68a')],.11)
    voisin(40,1392,104,150,1.,0,lambda b:buste((b[0]+b[2])/2-.12,b[1]+.8,1.2,'chignon'),fer=.42,rideau=.26)
    bougainvillier(X(376),lambda y:X(330)+.90*np.clip((y-Y(1410))/1.,0,1),X(424),Y(900),70,220)
    linge(X(196),X(384),Y(1376),.6,[(X(232),.72,.8,'t','#c8573a'),(X(288),.75,.9,'','#4d7f8f'),(X(340),.7,.75,'t','#d8c08a')],.06)
# --- le mur, percé ---
mur=sbox(XG,YB,XD,ytoit).difference(unary_union(trous));met('mur',extrude(mur,-.34,0.))
# la moulure du soubassement s'arrête aux fenêtres
met('chaux',extrude(sbox(XG,Y(PIED)-.035,XD,Y(PIED)+.035).difference(unary_union(trous).buffer(.065,join_style='mitre')),-.02,.05))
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
    for u in U: coule(u['x']-14,u['x']+u['w']+14,u['pied'],120,.8);coule(u['x']-26,u['x']-4,u['y']+20,160,.35)
    S_=np.clip(S_*(.6+.8*n2),0,.85)[...,None];c=c*(1-S_)+sale*S_
    c*=(.86+.28*n2)[...,None]
    sou=yy>PIED;c=np.where(sou[:,None,None],c*.5+hx('#5d3a30')*.35,c)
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
PLAT={'blanc':'#ddd6c6','chaux':'#e6dcc8','fer':FER,'tole':'#b9b6ab','beton':'#8d8276','corde':'#d8cbb0','bois':'#a97c4b','bleu':'#2c5f8c','volet':'#5f7f8f','terre':'#a4553a','feuille':'#4c6a35','bougain':'#b02a68','ombre':'#0d0a0a','lettre':'#f1e2c0','mur2':'#c9a06a','verre':'#f6e7c4','cadre':'#6d4a2f','voile':'#b5a98f'}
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
    # trois lampes par passe, une par couleur primaire
    ids=[u['id'] for u in U];L={}
    for i in range(0,9,3):
        r=rend(scene(True,{c:v for j in range(3) for c,v in tele(ids[i+j],RVB[j]).items()}),q,SPP)
        for j in range(3):L[ids[i+j]]=r[...,j]
        print(ids[i:i+3],time.time()-t0)
    # la dernière télé, et les lampes : appartements, pied de l'enseigne, lanterne, réverbères
    em=tele(ids[9],RVB[0])
    for k,(b,l) in enumerate(lampes):
        if l>0: em[f'l{k}']={'type':'point','position':[(b[0]+b[2])/2,b[1]+(b[3]-b[1])*.8,-.8],'intensity':{'type':'rgb','value':[0,0,3.*l]}}
    n=5 if BUR else 3
    for k in range(n): em[f's{k}']={'type':'point','position':[x0e+larg*(k+.5)/n,ytoit+.16,.42],'intensity':{'type':'rgb','value':[0,0,1.15 if BUR else 1.35]}}
    for k,o in enumerate(appliques): em[f'a{k}']={'type':'point','position':list(o),'intensity':{'type':'rgb','value':[0,0,.10]}}
    rues=[(X(xx),Y(SH+150)) for xx in((-90,800,1500) if BUR else (-80,440))]+([] if BUR else [(X(-80),Y(1560)),(X(440),Y(1560))])
    for k,(xx,yy) in enumerate(rues): em[f'r{k}']={'type':'sphere','center':[xx,yy,4.6],'radius':.16,'emitter':{'type':'area','radiance':{'type':'rgb','value':[0,0,130. if BUR else 150.]}}}
    # la rue renvoie un peu de clarté : sans elle, les toiles sont noires et l'on ne sait plus quelle chaîne est laquelle
    em['rue']={'type':'directional','direction':[.15,.35,-1],'irradiance':{'type':'rgb','value':[0,0,.16]}}
    r=rend(scene(True,em),q,SPP*2);L[ids[9]],L['lampes']=r[...,0],r[...,2];print('lampes',time.time()-t0)
    # ciel : dôme plus fort en haut ; soleil rasant venu de la gauche
    ci=np.zeros((32,64,3));v=np.linspace(0,1,32)[:,None];ci[...,0]=np.where(v<.5,1-.5*v*2,.12);
    ph=np.linspace(0,1,64)[None];ci[...,2]=np.exp(-((v-.46)/.10)**2)*np.where(True,1.,0)
    em={'env':{'type':'envmap','bitmap':mi.Bitmap(ci.astype(np.float32)),'to_world':mi.ScalarTransform4f().rotate([0,1,0],0)},
        'sol':{'type':'directional','direction':[.80,-.17,-.52],'irradiance':{'type':'rgb','value':[0,2.2,0]}}}
    r=rend(scene(True,em),q,SPP);L['ciel'],L['soleil'],L['horizon']=r[...,0],r[...,1],r[...,2]
    np.savez(out+'-lum.npz',**{k:v.astype(np.float32) for k,v in L.items()})
    json.dump(dict(W=W,H=H,MX=MX,MT=MT,MB=MB,SW=SW,SH=SH,ui=ui),open(out+'.json','w'),indent=1,default=float);print('fini',time.time()-t0,{k:float(v.mean()) for k,v in L.items()})
