"""La main qui dessine : des formes pleines, une ombre en crachis, un bord qui tremble un peu.

Chaque fonction rend un morceau de SVG. Les définitions (dégradés, découpes, filtres) se rangent toutes seules dans
`DEFINITIONS`, que `planche` vide à chaque image.
"""

import hashlib
import math
import random
from functools import lru_cache
from pathlib import Path

from PIL import ImageFont

POLICES = Path(__file__).resolve().parents[3] / "atelier" / "immeuble" / "polices"

ENCRE = "#17110e"
CHAUX = "#f6ead3"

DEFINITIONS: dict[str, str] = {}
hasard = random.Random(7)


def _definir(balise: str) -> str:
    nom = "d" + hashlib.sha256(balise.encode()).hexdigest()[:10]
    DEFINITIONS[nom] = balise.replace("NOM", nom, 1)
    return nom


def _attributs(k: dict) -> str:
    return "".join(f' {n.replace("_", "-")}="{v}"' for n, v in k.items() if v is not None)


# --- les tracés : des listes de points qui deviennent des chemins


def poly(points, ferme=True):
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + ("Z" if ferme else "")


def lisse(points, ferme=True, tension=1.0):
    """Une courbe qui passe par tous les points."""
    p, n = list(points), len(points)
    tours = range(n if ferme else n - 1)
    pris = (lambda i: p[i % n]) if ferme else (lambda i: p[min(max(i, 0), n - 1)])
    d = f"M{p[0][0]:.1f} {p[0][1]:.1f}"
    for i in tours:
        a, b, c, e = (pris(i + k) for k in (-1, 0, 1, 2))
        k = tension / 6
        d += (
            f"C{b[0] + (c[0] - a[0]) * k:.1f} {b[1] + (c[1] - a[1]) * k:.1f} "
            f"{c[0] - (e[0] - b[0]) * k:.1f} {c[1] - (e[1] - b[1]) * k:.1f} {c[0]:.1f} {c[1]:.1f}"
        )
    return d + ("Z" if ferme else "")


def ovale(x, y, rx, ry=None, angle=0.0):
    ry = rx if ry is None else ry
    dx, dy = rx * math.cos(math.radians(angle)), rx * math.sin(math.radians(angle))
    arc = f"A{rx} {ry} {angle} 0 1"
    return f"M{x - dx:.1f} {y - dy:.1f}{arc} {x + dx:.1f} {y + dy:.1f}{arc} {x - dx:.1f} {y - dy:.1f}Z"


def bloc(x, y, l, h, r=0.0):
    if not r:
        return f"M{x} {y}h{l}v{h}h{-l}Z"
    return (
        f"M{x + r} {y}h{l - 2 * r}a{r} {r} 0 0 1 {r} {r}v{h - 2 * r}a{r} {r} 0 0 1 {-r} {r}"
        f"h{-(l - 2 * r)}a{r} {r} 0 0 1 {-r} {-r}v{-(h - 2 * r)}a{r} {r} 0 0 1 {r} {-r}Z"
    )


def _le_long(points, pas=14):
    """Une courbe lissée, découpée en petits segments : (x, y, normale) de place en place."""
    p, q = list(points), []
    for i in range(len(p) - 1):
        a, b = p[max(i - 1, 0)], p[i]
        c, e = p[i + 1], p[min(i + 2, len(p) - 1)]
        for k in range(pas):
            t = k / pas
            q.append(
                tuple(
                    0.5
                    * (
                        2 * b[j]
                        + (c[j] - a[j]) * t
                        + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t
                        + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t**3
                    )
                    for j in (0, 1)
                )
            )
    q.append(p[-1])
    suite = []
    for i, (x, y) in enumerate(q):
        u, v = q[max(i - 1, 0)], q[min(i + 1, len(q) - 1)]
        dx, dy = v[0] - u[0], v[1] - u[1]
        l = math.hypot(dx, dy) or 1
        suite.append((x, y, -dy / l, dx / l))
    return suite


def fuseau(points, *epaisseurs):
    """Un membre, une queue, un tentacule : l'épaisseur varie le long du chemin."""
    s = _le_long(points)
    n, m = len(s) - 1, len(epaisseurs) - 1

    def e(i):
        u = i / n * m
        k = min(int(u), m - 1)
        return epaisseurs[k] + (epaisseurs[k + 1] - epaisseurs[k]) * (u - k)

    gauche = [(x + nx * e(i) / 2, y + ny * e(i) / 2) for i, (x, y, nx, ny) in enumerate(s)]
    droite = [(x - nx * e(i) / 2, y - ny * e(i) / 2) for i, (x, y, nx, ny) in enumerate(s)]
    return poly(gauche + droite[::-1])


def le_long(points, nombre, debut=0.0, fin=1.0):
    """`nombre` points répartis sur la courbe, avec la direction en degrés."""
    s = _le_long(points)
    for i in range(nombre):
        x, y, nx, ny = s[round((debut + (fin - debut) * i / max(nombre - 1, 1)) * (len(s) - 1))]
        yield x, y, math.degrees(math.atan2(-nx, ny))


# --- la peinture

_SENS = {"b": (0, 1, 0, 0), "h": (0, 0, 0, 1), "g": (0, 0, 1, 0), "d": (1, 0, 0, 0)}
_SENS |= {"bd": (1, 1, 0, 0), "bg": (0, 1, 1, 0), "hd": (1, 0, 0, 1), "hg": (0, 0, 1, 1)}


def _crachis(couleur):
    """Un dégradé devient une pluie de points, comme à la bombe ou à la brosse à dents."""
    return _definir(
        '<filter id="NOM" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">'
        '<feTurbulence type="fractalNoise" baseFrequency="GRAIN" numOctaves="2" seed="4"/>'
        '<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0" result="b"/>'
        '<feComposite in="SourceAlpha" in2="b" operator="arithmetic" k2="1" k3="2" k4="-1"/>'
        '<feComponentTransfer result="p"><feFuncA type="linear" slope="2.6" intercept="-.8"/></feComponentTransfer>'
        # le hasard ne crache rien hors de la forme
        '<feComponentTransfer in="SourceAlpha" result="d"><feFuncA type="linear" slope="30"/></feComponentTransfer>'
        '<feComposite in="p" in2="d" operator="in" result="q"/>'
        f'<feFlood flood-color="{couleur}"/><feComposite in2="q" operator="in"/></filter>'
    )


def ombre(d, couleur, sens="b", force=0.75, jusqu=1.0):
    """Une ombre (ou une lumière) qui part d'un bord de la forme et s'éteint vers l'autre."""
    x1, y1, x2, y2 = _SENS[sens]
    g = _definir(
        f'<linearGradient id="NOM" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
        f'<stop stop-opacity="{force}"/><stop offset="{jusqu}" stop-opacity="0"/></linearGradient>'
    )
    return f'<path d="{d}" fill="url(#{g})" filter="url(#{_crachis(couleur)})"/>'


def forme(d, couleur, *ombres, trait=None, **k):
    """Une forme pleine ; `ombres` : (couleur, sens, force, jusqu'où) ; `trait` : (couleur, épaisseur)."""
    s = f'<path d="{d}" fill="{couleur}"{_attributs(k)}/>' + "".join(ombre(d, *o) for o in ombres)
    if trait:
        s += ligne(d, *trait)
    return s


def ligne(d, couleur, epaisseur, **k):
    if not isinstance(d, str):
        d = lisse(d, ferme=False)
    k = {"stroke_linecap": "round", "stroke_linejoin": "round"} | k
    return f'<path d="{d}" fill="none" stroke="{couleur}" stroke-width="{epaisseur}"{_attributs(k)}/>'


def groupe(*morceaux, t=None, dans=None, **k):
    """Un calque ; `t` : transformation ; `dans` : le chemin qui le découpe."""
    contenu = "".join(morceaux)
    if dans:
        decoupe = _definir(f'<clipPath id="NOM"><path d="{dans}"/></clipPath>')
        contenu = f'<g clip-path="url(#{decoupe})">{contenu}</g>'
    return f"<g{_attributs({'transform': t} | k)}>{contenu}</g>"


def halo(x, y, r, couleur, force=0.6):
    """La lueur d'une lampe dans l'air."""
    g = _definir(
        f'<radialGradient id="NOM"><stop stop-color="{couleur}" stop-opacity="{force}"/>'
        f'<stop offset=".45" stop-color="{couleur}" stop-opacity="{force * 0.3:.3f}"/>'
        f'<stop offset="1" stop-color="{couleur}" stop-opacity="0"/></radialGradient>'
    )
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#{g})"/>'


def faisceau(points, couleur, force=0.5):
    """Un rai de lumière : plein au premier côté, éteint au bout."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = points
    g = _definir(
        f'<linearGradient id="NOM" gradientUnits="userSpaceOnUse" x1="{(ax + bx) / 2}" y1="{(ay + by) / 2}"'
        f' x2="{(cx + dx) / 2}" y2="{(cy + dy) / 2}"><stop stop-color="{couleur}" stop-opacity="{force}"/>'
        f'<stop offset="1" stop-color="{couleur}" stop-opacity="0"/></linearGradient>'
    )
    return f'<path d="{poly(points)}" fill="url(#{g})"/>'


def flou(rayon, *morceaux, **k):
    f = _definir(
        f'<filter id="NOM" x="-.3" y="-.3" width="1.6" height="1.6"><feGaussianBlur stdDeviation="{rayon}"/></filter>'
    )
    return groupe(*morceaux, filter=f"url(#{f})", **k)


def bandes(couleurs, haut, bas, l=1600, creux=26, graine=1):
    """Un ciel en papiers découpés : chaque bande mord sur la précédente d'un bord irrégulier."""
    r = random.Random(graine)
    pas = (bas - haut) / len(couleurs)
    s = f'<path d="{bloc(-40, -40, l + 80, 1300)}" fill="{couleurs[0]}"/>'
    for i, c in enumerate(couleurs[1:], 1):
        y = haut + i * pas
        bord = [(x * (l + 160) / 7 - 80, y + r.uniform(-creux, creux)) for x in range(8)]
        d = lisse(bord, ferme=False) + "V1260H-80Z"
        s += forme(d, c)
    return s


def nuage(x, y, l, couleur, *ombres, ventre=0.34, graine=3, **k):
    """Un cumulus : plat dessous, des bosses dessus."""
    r = random.Random(graine)
    n = 7
    d = f"M{x:.0f} {y:.0f}"
    prec = (x, y)
    for i in range(1, n + 1):
        u = i / n
        px = x + l * u
        py = y - l * ventre * math.sin(math.pi * u) * r.uniform(0.75, 1.15) if i < n else y
        rayon = math.hypot(px - prec[0], py - prec[1]) * r.uniform(0.52, 0.62)
        d += f"A{rayon:.0f} {rayon:.0f} 0 0 1 {px:.0f} {py:.0f}"
        prec = (px, py)
    return forme(d + "Z", couleur, *ombres, **k)


def etoiles(nombre, zone, couleur=CHAUX, graine=5, taille=(1.5, 4)):
    r = random.Random(graine)
    x, y, l, h = zone
    return "".join(
        f'<circle cx="{r.uniform(x, x + l):.0f}" cy="{r.uniform(y, y + h):.0f}" r="{r.uniform(*taille):.1f}"'
        f' fill="{couleur}" opacity="{r.uniform(0.45, 1):.2f}"/>'
        for _ in range(nombre)
    )


# --- les lettres


@lru_cache
def _police(nom):
    return ImageFont.truetype(str(POLICES / f"{nom}.ttf"), 200)


def largeur(texte, corps, nom="Lalezar"):
    return _police(nom).getlength(texte) * corps / 200


def lettres(texte, x, y, corps, couleur, nom="Lalezar", ancre="middle", **k):
    texte = texte.replace("&", "&amp;")
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{nom}" font-size="{corps:.1f}" fill="{couleur}"'
        f' text-anchor="{ancre}"{_attributs(k)}>{texte}</text>'
    )


def titre(lignes, couleur, bas=1120, l=640, x=400, maxi=190, serre=0.8, **k):
    """Le titre d'une affiche : chaque ligne prend toute la largeur, posée sur `bas`."""
    corps = [min(maxi, 100 * l / largeur(t, 100)) for t in lignes]
    s, y = [], bas
    for t, c in zip(reversed(lignes), reversed(corps)):
        s.append(lettres(t, x, y, c, couleur, **k))
        y -= c * serre
    return "".join(reversed(s))


def planche(l, h, *morceaux, cadre=None, sortie=960, bord=2.6):
    """
    Le SVG entier. `cadre` : (x, y, l, h) de ce qu'on garde, rendu sur `sortie` points de large : le crachis a le
    même grain dans un plan serré que dans un plan large. Le bord des formes tremble d'un cheveu.
    """
    x, y, cl, ch = cadre or (0, 0, l, h)
    grain = f"{0.95 * sortie / cl:.3f}"
    main = _definir(
        '<filter id="NOM" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">'
        '<feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="9" result="b"/>'
        f'<feDisplacementMap in="SourceGraphic" in2="b" scale="{bord * 3}" xChannelSelector="R" yChannelSelector="G"/>'
        "</filter>"
    )
    corps = "".join(morceaux)
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {cl} {ch}">'
        f"<defs>{''.join(DEFINITIONS.values()).replace('GRAIN', grain)}</defs>"
        f'<g filter="url(#{main})"><path d="M-40 -40H{l + 40}V{h + 40}H-40Z" fill="none"/>{corps}</g></svg>'
    )
    DEFINITIONS.clear()
    return svg
