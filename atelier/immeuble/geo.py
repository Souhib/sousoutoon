# Outils de géométrie : tout est ramené à des (sommets, faces, uv).
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, box as sbox
from shapely.ops import unary_union
import mapbox_earcut as earcut
rng=np.random.default_rng(7)

def fusion(ms):
    V=[];F=[];U=[];n=0
    for v,f,u in ms:
        V.append(v);F.append(f+n);U.append(u);n+=len(v)
    return np.concatenate(V),np.concatenate(F),np.concatenate(U)

def boite(x0,x1,y0,y1,z0,z1):
    c=np.array([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],float)
    q=[(4,5,6,7),(1,0,3,2),(0,4,7,3),(5,1,2,6),(7,6,2,3),(0,1,5,4)]
    V=[];F=[]
    for i,(a,b,d,e) in enumerate(q):
        V+= [c[a],c[b],c[d],c[e]]; F+=[[4*i,4*i+1,4*i+2],[4*i,4*i+2,4*i+3]]
    V=np.array(V);return V,np.array(F),V[:,:2].copy()

def extrude(poly,z0,z1):
    ps=list(poly.geoms) if isinstance(poly,MultiPolygon) else [poly]
    out=[]
    for p in ps:
        if p.is_empty: continue
        rings=[np.array(p.exterior.coords)[:-1]]+[np.array(r.coords)[:-1] for r in p.interiors]
        pts=np.concatenate(rings);ends=np.cumsum([len(r) for r in rings]).astype(np.uint32)
        t=earcut.triangulate_float64(pts,ends).reshape(-1,3).astype(int)
        a,b,c=pts[t[:,0]],pts[t[:,1]],pts[t[:,2]]
        e=b-a;h=c-a;s=(e[:,0]*h[:,1]-e[:,1]*h[:,0])<0; t[s]=t[s][:,::-1]
        n=len(pts)
        V=np.concatenate([np.c_[pts,np.full(n,z1)],np.c_[pts,np.full(n,z0)]])
        F=np.concatenate([t,t[:,::-1]+n])
        out.append((V,F,V[:,:2].copy()))
        for r in rings:
            m=len(r);r2=np.roll(r,-1,0)
            v=np.concatenate([np.c_[r,np.full(m,z0)],np.c_[r2,np.full(m,z0)],np.c_[r2,np.full(m,z1)],np.c_[r,np.full(m,z1)]])
            i=np.arange(m)
            f=np.concatenate([np.c_[i,i+m,i+2*m],np.c_[i,i+2*m,i+3*m]])
            out.append((v,f,v[:,:2].copy()))
    return fusion(out)

def tube(pts,r,k=7):
    pts=np.array(pts,float);n=len(pts)
    t=np.gradient(pts,axis=0);t/=np.linalg.norm(t,axis=1)[:,None]+1e-9
    ref=np.array([0,0,1.]) if abs(t[:,2]).mean()<.8 else np.array([0,1.,0])
    a=np.cross(t,ref);a/=np.linalg.norm(a,axis=1)[:,None]+1e-9
    b=np.cross(t,a)
    th=np.linspace(0,2*np.pi,k,endpoint=False)
    V=(pts[:,None]+r*(np.cos(th)[None,:,None]*a[:,None]+np.sin(th)[None,:,None]*b[:,None])).reshape(-1,3)
    F=[]
    for i in range(n-1):
        for j in range(k):
            p=i*k+j;q=i*k+(j+1)%k;F+=[[p,q,q+k],[p,q+k,p+k]]
    return V,np.array(F),V[:,:2].copy()

def revolution(profil,centre,axe,k=40):
    """profil: liste (rayon, hauteur le long de l'axe)."""
    axe=np.array(axe,float);axe/=np.linalg.norm(axe)
    ref=np.array([0,1.,0]) if abs(axe[1])<.9 else np.array([1.,0,0])
    a=np.cross(axe,ref);a/=np.linalg.norm(a);b=np.cross(axe,a)
    p=np.array(profil,float);n=len(p);th=np.linspace(0,2*np.pi,k,endpoint=False)
    V=(np.array(centre)+p[:,None,1:2]*axe+p[:,None,0:1]*(np.cos(th)[None,:,None]*a+np.sin(th)[None,:,None]*b)).reshape(-1,3)
    F=[]
    for i in range(n-1):
        for j in range(k):
            q=i*k+j;s=i*k+(j+1)%k;F+=[[q,s,s+k],[q,s+k,q+k]]
    return V,np.array(F),V[:,:2].copy()

def feuilles(P,taille,dirs=None,seed=1,etroit=.5):
    """Nuage de feuilles : chacune un losange plié le long de sa nervure."""
    g=np.random.default_rng(seed);n=len(P)
    d=g.normal(size=(n,3)); 
    if dirs is not None: d=d*.6+dirs
    d/=np.linalg.norm(d,axis=1)[:,None]
    s=np.cross(d,g.normal(size=(n,3)));s/=np.linalg.norm(s,axis=1)[:,None]
    u=np.cross(d,s)
    L=(taille*g.uniform(.6,1.25,n))[:,None];W=L*etroit
    b=P;t=P+d*L;m=P+d*L*.45-u*L*.08
    l=m+s*W*.5+u*L*.16;r=m-s*W*.5+u*L*.16
    V=np.stack([b,l,t,r,m],1).reshape(-1,3)
    i=np.arange(n)[:,None]*5
    F=np.concatenate([i+np.array([[0,4,1]]),i+np.array([[1,4,2]]),i+np.array([[2,4,3]]),i+np.array([[3,4,0]])])
    return V,F,V[:,:2].copy()

def drap(larg,haut,pinces,nx=70,ny=50,masque=None,iters=900,seed=3,mou=.93,vent=.0,ampl=.05):
    """Tissu pendu : intégration de Verlet avec contraintes de longueur (Jacobi). pinces = fractions en x."""
    g=np.random.default_rng(seed)
    xs=np.linspace(0,larg,nx);ys=np.linspace(0,-haut,ny)
    X,Y=np.meshgrid(xs,ys);cx=larg/2
    P=np.stack([cx+(X-cx)*mou,Y,np.zeros_like(X)],-1)
    ph=g.uniform(0,6.28,6);fr=g.uniform(1.5,6,6)
    P[...,2]=sum(ampl*np.sin(f*X/larg*3.14*1.3+p+Y*g.uniform(-.8,.8)) for f,p in zip(fr,ph))/2.2
    m=np.ones((ny,nx),bool) if masque is None else masque(X/larg,-Y/haut)
    pi=[int(round(p*(nx-1))) for p in pinces]
    fixe=np.zeros((ny,nx),bool)
    for i in pi: 
        j=np.argmax(m[:,i]); fixe[j,max(0,i-1):i+2]=True
    P0=P.copy();Q=P.copy();dx=larg/(nx-1);dy=haut/(ny-1);dd=np.hypot(dx,dy)
    liens=[((0,1),dx,1.),((1,0),dy,1.),((1,1),dd,.35),((1,-1),dd,.35),((0,2),2*dx,.12),((2,0),2*dy,.12)]
    for it in range(iters):
        vel=(P-Q)*.985;Q=P.copy()
        P=P+vel;P[...,1]-=haut*3e-5
        if vent: P[...,2]+=vent*1e-4*np.sin(X*3+it*.02)
        for _ in range(6):
            D=np.zeros_like(P);C=np.zeros((ny,nx,1))
            for (a,b),L,k in liens:
                A=(slice(0,ny-a),slice(0,nx-b) if b>=0 else slice(-b,nx))
                B=(slice(a,ny),slice(b,nx) if b>=0 else slice(0,nx+b))
                ok=(m[A]&m[B])[...,None]
                e=P[B]-P[A];l=np.linalg.norm(e,axis=-1,keepdims=True)+1e-9
                c=e*(l-L)/l*.5*k*ok
                D[A]+=c;D[B]-=c;C[A]+=k*ok;C[B]+=k*ok
            P=P+D/np.maximum(C,1)*1.6
            P[fixe]=P0[fixe]
    V=P.reshape(-1,3);V[:,0]-=larg/2
    idx=np.arange(nx*ny).reshape(ny,nx)
    ok=m[:-1,:-1]&m[1:,:-1]&m[:-1,1:]&m[1:,1:]
    a,b,c,d=idx[:-1,:-1][ok],idx[:-1,1:][ok],idx[1:,1:][ok],idx[1:,:-1][ok]
    F=np.concatenate([np.c_[a,d,c],np.c_[a,c,b]])
    U=np.stack([X/larg,1+Y/haut],-1).reshape(-1,2)
    return V,F,U

def deplace(m,dx=0,dy=0,dz=0,s=1.,ry=0.):
    v,f,u=m;v=v*s
    if ry: c,n=np.cos(ry),np.sin(ry);v=np.c_[v[:,0]*c+v[:,2]*n,v[:,1],-v[:,0]*n+v[:,2]*c]
    return v+np.array([dx,dy,dz]),f,u

def tshirt(x,y):
    corps=(x>.24)&(x<.76)
    manche=(y>.68)&(y<1.0)&(np.abs(x-.5)<.5-(1-y)*.35)
    col=((x-.5)**2/.012+(y-1)**2/.006)<1
    return (corps|manche)&~col
def culotte(x,y):
    return (y<.35)|((np.abs(x-.5)>.03))

def glyphes(police,texte,haut,esp=0.):
    """Contours d'une police -> polygones shapely, hauteur d'x normalisée sur la capitale."""
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    f=TTFont(police);gs=f.getGlyphSet();cm=f.getBestCmap();upm=f['head'].unitsPerEm
    x=0;polys=[]
    for ch in texte:
        n=cm[ord(ch)];pen=DecomposingRecordingPen(gs);gs[n].draw(pen)
        cont=[];cur=[]
        for op,a in pen.value:
            if op=='moveTo':cur=[a[0]]
            elif op=='lineTo':cur.append(a[0])
            elif op=='qCurveTo':
                pts=list(a);p0=cur[-1]
                for i in range(len(pts)-1):
                    c=pts[i];e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2)
                    for t in np.linspace(0,1,7)[1:]:cur.append(((1-t)**2*p0[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*p0[1]+2*t*(1-t)*c[1]+t*t*e[1]))
                    p0=e
            elif op=='curveTo':
                p0=cur[-1];c1,c2,e=a
                for t in np.linspace(0,1,9)[1:]:cur.append(tuple((1-t)**3*p0[k]+3*t*(1-t)**2*c1[k]+3*t*t*(1-t)*c2[k]+t**3*e[k] for k in(0,1)))
            elif op in('closePath','endPath'):cont.append(cur)
        G=None
        for c in cont:
            p=Polygon([(x+q[0],q[1]) for q in c]).buffer(0)
            G=p if G is None else G.symmetric_difference(p)
        if G is not None and not G.is_empty: polys.append(G)
        x+=gs[n].width+esp*upm
    from shapely.affinity import scale
    b=[p.bounds for p in polys];k=haut/np.median([q[3]-q[1] for q in b])
    return [scale(p,k,k,origin=(0,0)) for p in polys],x*k
