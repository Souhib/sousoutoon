# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "mitsuba==3.9.0", "numpy==2.5.5", "shapely==2.2.0", "mapbox_earcut==2.1.0", "pillow==13.0.0", "fonttools==4.69.1",
# ]
# ///
# La fenêtre vue de près : le mur, l'encadrement à la chaux, le volet bleu, l'appui, le pot de basilic.
# Bureau : fenêtre, volet ouvert à droite. Téléphone : l'image va d'un bord à l'autre de l'écran, il n'y a
# donc de cadre qu'au-dessus et au-dessous, et le moteur étire le volet selon la hauteur de l'écran.
import sys
src=open('scene.py').read()
tete=src[:src.index("k=1. if BUR else .92")];queue=src[src.index("# --- textures peintes"):src.index("if __name__")]
F0=sys.argv[1];sys.argv[1]='bureau' if F0=='pres-bureau' else 'mobile'
exec(tete)
FORMAT=F0
if BUR:
    SW,SH=1440,900;MX,MT,MB=200,20,160;PPU=262.;OUV=(72,84,832,468)
else:
    SW,SH=390,844;MX,MT,MB=30,10,160;PPU=196.;FILM=(0,86,390,219.375)
W,H=SW+2*MX,SH+MT+MB;CX,CY=SW/2,SH/2 if BUR else 420;CAMD=9.;ecrans={};ui={}
z=-.17
if not BUR:
    # l'ouverture qui montre exactement FILM ; ses montants tombent hors de l'écran
    f=(CAMD-z)/CAMD;haut=CY-(CY-FILM[1])*f-.008*PPU;bas=CY-(CY-FILM[1]-FILM[3])*f+.008*PPU;OUV=(-60,haut,510,bas-haut)
b=fenetre(*OUV);ecrans['tv']=b;x0,y0,x1,y1=b
encadrement(b,.10 if BUR else .06,.03);cadre(b,.022,-.16,-.10,'blanc')
p=proj(x0+.008,y1-.008,z);q=proj(x1-.008,y0+.008,z)
ui['tv']=dict(ouverture=list(OUV),image=[p[0],p[1],q[0]-p[0],q[1]-p[1]] if BUR else list(FILM))
XG,XD,YH,YB=X(-MX)-.5,X(SW+MX)+.5,Y(-MT)+.5,Y(SH+MB)-.5
# appui de fenêtre
met('beton',boite(x0-.13,x1+(.23 if BUR else .13),y0-.115,y0-.04,-.05,.16))
def volet(xa,xb,ya,yb,z=.05,nb=4):
    e=.035;f=.075 if BUR else .05
    met('bleu',boite(xa,xb,ya,yb,z-.03,z))
    met('bleu',extrude(sbox(xa,ya,xb,yb).difference(sbox(xa+f,ya+f,xb-f,yb-f)),z,z+.022))
    for i in range(1,nb): 
        xx=xa+f+(xb-xa-2*f)*i/nb;met('joint',boite(xx-.0025,xx+.0025,ya+f,yb-f,z-.001,z+.0012))
    for yy in(ya+(yb-ya)*.17,yb-(yb-ya)*.17): met('fer',boite(xa-.05,xa+.16,yy-.012,yy+.012,z+.02,z+.03),revolution([(0,0),(.014,0),(.014,.05),(0,.05)],[xa-.045,yy-.03,z+.03],[0,1,0],12))
if BUR:
    r=[968,70,408,496];volet(X(r[0]),X(r[0]+r[2]),Y(r[1]+r[3]),Y(r[1]));ui['panneau']=r
    volet(X(-400),X(8),Y(566),Y(70))
    pot(x1+.15,y0-.04,.055,.068,.11,1300,.052,forme='boule',seed=8,haut=.21) # à côté de l'image, jamais devant
    ui['corde']=[26,604,1414,604]
else:
    r=[0,334,390,256];xa,xb=X(-34),X(424);volet(xa,xb,Y(r[1]+r[3]),Y(r[1]),.10,7);ui['panneau']=r
    ui['corde']=[-10,640,400,640]
met('mur',extrude(sbox(XG,YB,XD,YH).difference(unary_union(trous)),-.24,0.))
TOIT=-500;U=[]
queue=queue.replace("'mur2':","'joint':'#16324f','mur2':").replace("W/PPU/2.4,H/PPU/2.4","W/PPU/1.15,H/PPU/1.15").replace(".022*(1 if BUR else 1.4)",".009")
queue=queue.replace("yy>(SH+ (60 if BUR else 20))","yy>1e9") # pas de soubassement à cette hauteur
exec(queue)
def lampes_():
    d={'tv':rect_em(b,-.18,[5,0,0])};A=(x1-x0)*(y1-y0);n=48;qq=np.random.default_rng(2)
    for k in range(n): d[f'p{k}']={'type':'point','position':[x0+(x1-x0)*((k*.618034)%1),y0+(y1-y0)*(k+.5)/n,.40+.45*qq.random()],'intensity':{'type':'rgb','value':[A*1.5/n,0,0]}}
    ci=np.zeros((32,64,3));v=np.linspace(0,1,32)[:,None];ci[...,1]=np.where(v<.5,1-1.*v,.15)
    d['env']={'type':'envmap','bitmap':mi.Bitmap(ci.astype(np.float32))}
    d['l']={'type':'sphere','center':[X(1250) if BUR else X(330),Y(-90),1.3],'radius':.07,'emitter':{'type':'area','radiance':{'type':'rgb','value':[0,0,60.]}}}
    return d
q=QUAL;out='cartes/'+FORMAT
d=scene(True,{'env':env([1,1,1])},noir=True);d['integrator']={'type':'path','max_depth':6};d['sensor']=capteur(q)
np.save(out+'-alpha.npy',(1-np.clip(tirer(mi.load_dict(d),64)[...,0],0,1)).astype(np.float32))
d=scene(False,{'env':env([1,1,1])});d['integrator']={'type':'aov','aovs':'alb:albedo'};d['sensor']=capteur(q)
np.save(out+'-albedo.npy',tirer(mi.load_dict(d),64)[...,-3:].astype(np.float32))
if len(sys.argv)>4: sys.exit()
r=rend(scene(True,lampes_()),q,SPP);np.savez(out+'-lum.npz',tv=r[...,0],ciel=r[...,1],lampes=r[...,2])
json.dump(dict(W=W,H=H,MX=MX,MT=MT,MB=MB,SW=SW,SH=SH,ui=ui),open(out+'.json','w'),indent=1,default=float);print('fini',r.shape)
