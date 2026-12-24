# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "mitsuba==3.9.0", "numpy==2.5.5", "shapely==2.2.0", "mapbox_earcut==2.1.0", "pillow==13.0.0", "fonttools==4.69.1",
# ]
# ///
# Les petits objets de la corde : quatre draps, le lambrequin des stores, la pince, la poulie.
#
#   cd atelier/immeuble && uv run sprites.py
#
# Chaque objet est rendu dans sprites/ puis réduit pour le site, dans frontend/src/decor/. Les draps et le lambrequin
# sont gris : la page les multiplie par l'affiche ou par la couleur de la chaîne.
import numpy as np, mitsuba as mi
mi.set_variant('metal_ad_rgb')
from geo import *
from PIL import Image
# largeur servie par le site, en points
SITE={'drap-l1':560,'drap-l2':560,'pince':72,'poulie':130}
def hx(h): 
    c=np.array([int(h[i:i+2],16)/255 for i in(1,3,5)]);return list(np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))
def mesh(m,c,lisse=True):
    v,f,u=m;p=mi.Properties();p['b']=mi.load_dict({'type':'twosided','b':{'type':'diffuse','reflectance':{'type':'rgb','value':c if isinstance(c,list) else hx(c)}}})
    k=mi.Mesh('m',len(v),len(f),has_vertex_normals=lisse,props=p);t=mi.traverse(k);t['vertex_positions']=v.astype(np.float32).ravel();t['faces']=f.astype(np.uint32).ravel();t.update()
    if lisse:k.recompute_vertex_normals()
    return k
def vue(objs,x0,x1,y0,y1,px,nom,key=(-.75,-.55,-.62),kf=2.1,amb=.42,spp=256,gris=False):
    w=x1-x0;h=y1-y0;W=int(px);H=int(round(px*h/w))
    T=mi.ScalarTransform4f()
    cam={'type':'orthographic','near_clip':.01,'far_clip':100,'to_world':T.look_at(origin=[(x0+x1)/2,(y0+y1)/2,10],target=[(x0+x1)/2,(y0+y1)/2,0],up=[0,1,0])@mi.ScalarTransform4f().scale([w/2,w/2,1]),
      'film':{'type':'hdrfilm','width':W,'height':H,'pixel_format':'rgba','rfilter':{'type':'gaussian'}},'sampler':{'type':'independent'}}
    d={'type':'scene','integrator':{'type':'path','max_depth':5,'hide_emitters':True},'sensor':cam,'e':{'type':'constant','radiance':{'type':'rgb','value':amb}},'k':{'type':'directional','direction':list(key),'irradiance':{'type':'rgb','value':kf}}}
    for i,o in enumerate(objs):d[f'o{i}']=o
    a=np.array(mi.render(mi.load_dict(d),spp=spp));al=np.clip(a[...,3:],0,1);c=a[...,:3]/np.maximum(al,1e-3)
    if gris: c=np.repeat(c.mean(-1,keepdims=True),3,-1);c=(c/np.percentile(c[al[...,0]>.9],93)).clip(0,1)**1.7
    c=np.clip(c,0,1);c=np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
    im=Image.fromarray((np.concatenate([c,al],-1)*255).astype(np.uint8));im.save(f'sprites/{nom}.png');l=SITE.get(nom,W)
    im.resize((l,round(H*l/W)),Image.LANCZOS).save(f'../../frontend/src/decor/{nom}.webp',quality=76,alpha_quality=80,method=6);print(nom,W,H)
BL=[.75,.75,.75]
for nom,l,h,pin,seed,amp in [('drap-l1',1.62,1.0,[.03,.36,.68,.97],3,.05),('drap-l2',1.40,1.0,[.03,.5,.97],9,.06),('drap-p1',.72,1.08,[.05,.95],5,.05),('drap-p2',.72,1.08,[.05,.95],14,.055)]:
    m=drap(l,h,pin,nx=int(70*l),ny=80,iters=700,seed=seed,ampl=amp,mou=.968);v=m[0]
    print(nom,v.min(0),v.max(0));vue([mesh(m,BL)],-l*.5,l*.5,v[:,1].min()-.012,.03,620 if l>1 else 340,nom,gris=True)
    print({'l':l,'h':.03-(v[:,1].min()-.012)})
# lambrequin : un segment de toile, bas festonné
n=6;M=n*24;xs=np.linspace(0,n*.3,M+1);fe=np.abs(np.sin(np.linspace(0,np.pi*n,M+1)))**.55*.085;R=14;V=[]
for r in range(R):
    u=r/(R-1);V.append(np.c_[xs,-(.36*u)-fe*u,.03*u*np.sin(xs*8+1)+.022*u*np.sin(xs*21+2)])
V=np.concatenate(V);F=np.concatenate([np.concatenate([np.c_[np.arange(M)+r*(M+1),np.arange(M)+r*(M+1)+M+1,np.arange(M)+r*(M+1)+M+2],np.c_[np.arange(M)+r*(M+1),np.arange(M)+r*(M+1)+M+2,np.arange(M)+r*(M+1)+1]]) for r in range(R-1)])
vue([mesh((V,F,V[:,:2]),BL)],0,n*.3,-.46,0,720,'lambrequin',gris=True,key=(-.5,-.6,-.6))
# pince à linge
def lame(s):
    from shapely.geometry import Polygon
    from shapely.affinity import rotate,scale
    p=Polygon([(.012,.50),(.062,.47),(.085,.30),(.088,.0),(.080,-.36),(.060,-.50),(.020,-.50),(.010,-.36),(.022,-.30),(.022,-.24),(.008,-.18),(.008,.02),(.016,.10)]).buffer(.012).buffer(-.006)
    p=rotate(p,-3,origin=(.04,-.1)) 
    return scale(p,s,1,origin=(0,0))
O=[mesh(extrude(lame(1),-.05,.05),'#c79a63',False),mesh(extrude(lame(-1),-.05,.05),'#bb8d57',False)]
t=np.linspace(0,1,40)
for z in(.056,.075): O.append(mesh(tube(np.c_[-.10+.2*t,.03+.012*np.sin(t*3.14),np.full(40,z)],.010),'#9aa0a3'))
O.append(mesh(revolution([(0,-.075),(.030,-.075),(.030,.09),(0,.09)],[0,.045,0],[0,0,1],20),'#8d9396'))
vue(O,-.14,.14,-.54,.54,96,'pince',spp=512)
# poulie
O=[mesh(revolution([(0,-.05),(.30,-.05),(.36,-.07),(.38,-.06),(.31,0),(.38,.06),(.36,.07),(.30,.05),(.10,.05),(.10,.075),(0,.075)],[0,0,0],[0,0,1],64),'#8f9698'),mesh(extrude(__import__('shapely.geometry',fromlist=['box']).box(-.07,-.12,.07,.62),.085,.11),'#4b5254',False),mesh(revolution([(0,0),(.05,0),(.05,.03),(0,.03)],[0,0,.11],[0,0,1],24),'#b9bdbd')]
vue(O,-.42,.42,-.42,.62,160,'poulie',spp=512)
