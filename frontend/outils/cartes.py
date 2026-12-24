# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0"]
# ///
"""Des rendus bruts de la façade aux images servies par le site.

    uv run frontend/outils/cartes.py atelier/immeuble/cartes

Entrée : les fichiers écrits par `atelier/immeuble/scene.py` et `pres.py` (voir leur en-tête). Sortie :
`frontend/public/immeuble/*.webp` et `frontend/src/immeuble/mondes.json`, qui dit au moteur où est quoi.

Une carte de lumière est grise : la couleur vient de la lampe, à l'exécution. Le moteur range donc plusieurs
cartes dans les canaux d'une même texture. On ne les range pas ici, dans un seul WebP en couleurs : sa
chrominance est en demi-définition et mélange les canaux, une télé éteinte laisserait sa trace sur le mur. Des
fichiers gris, un par carte, ne mélangent rien ; le moteur les empile au chargement (`rendu-webgl.ts`).
"""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RACINE = Path(__file__).resolve().parents[1]
IMAGES = RACINE / "public" / "immeuble"
MONDES = RACINE / "src" / "immeuble" / "mondes.json"

CHAINES = ["series", "animes", "dessins-animes", "films", "spectacles"]
# Une ligne par texture : les cartes de ses canaux, et par combien on divise la définition. La lumière des
# télés et des lampes est douce ; celles du ciel et du soleil portent le grain du crépi.
FACADE = [(["ciel", "soleil"], 1), (["series", "animes", "dessins-animes", "films"], 2), (["spectacles", "lampes"], 2)]
PRES = [(["tv", "ciel", "lampes"], 1)]
QUALITE = {"fond": 78, "alpha": 82, "ciel": 62, "soleil": 60, "lampes": 70} | dict.fromkeys(CHAINES, 74)
# Vue de près, chaque carte porte tout le grain du mur : c'est là que les octets se perdent.
QUALITE_PRES = {"fond": 78, "alpha": 82, "tv": 58, "ciel": 46, "lampes": 42}


def vers_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def vers_lineaire(h):
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def octets(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def reduire(a, n):
    h, l = a.shape[0] // n * n, a.shape[1] // n * n
    return a[:h, :l].reshape(h // n, n, l // n, n).mean((1, 3))


def ecrire(nom, image, qualite):
    chemin = IMAGES / nom
    image.save(chemin, "WEBP", quality=qualite, method=6)
    empreinte = hashlib.sha256(chemin.read_bytes()).hexdigest()[:8]
    return f"{nom}?v={empreinte}"


def cadre(r):
    return {k: round(float(v), 2) for k, v in zip("xylh", r)}


class Brut:
    """Un rendu : le mur nu, ce qu'il cache, et ce que chaque lampe y pose."""

    def __init__(self, dossier, nom):
        self.geo = json.loads((dossier / f"{nom}.json").read_text())
        self.alpha = np.clip(np.load(dossier / f"{nom}-alpha.npy"), 0, 1)
        lumieres = np.load(dossier / f"{nom}-lum.npz")
        self.lumieres = {n: np.maximum(lumieres[n], 0) for n in lumieres.files if n != "horizon"}
        # La couleur du mur sans le vide des fenêtres, qui bordait les cadres de noir. Là où il n'y a rien,
        # un gris : la compression y a le moins à faire.
        fond = np.load(dossier / f"{nom}-albedo.npy") / np.maximum(self.alpha, 0.03)[..., None]
        self.fond = np.where((self.alpha < 0.03)[..., None], 0.3, fond)

    def monde(self, sortie, textures, qualites):
        g = self.geo
        h, l = self.alpha.shape
        m = {
            "l": g["SW"],
            "h": g["SH"],
            "margeX": g["MX"],
            "margeHaut": g["MT"],
            "margeBas": g["MB"],
            "fond": {
                "taille": [l, h],
                "couleurs": ecrire(f"{sortie}-fond.webp", Image.fromarray(octets(vers_srgb(self.fond))), qualites["fond"]),
                "alpha": ecrire(f"{sortie}-alpha.webp", Image.fromarray(octets(self.alpha)), qualites["alpha"]),
            },
            "lumieres": [],
        }
        for noms, division in textures:
            canaux = []
            for n in noms:
                v = reduire(self.lumieres[n], division)
                gain = float(np.percentile(v, 99.97))
                gris = octets(np.sqrt(np.minimum(v / gain, 1)))  # racine : les ombres gardent leurs nuances
                fichier = ecrire(f"{sortie}-{n}.webp", Image.fromarray(gris), qualites[n])
                canaux.append({"nom": n, "gain": round(gain, 4), "fichier": fichier})
            m["lumieres"].append({"taille": [l // division, h // division], "canaux": canaux})
        return m

    def fixe(self, sortie, dome, soleil, lampes):
        """L'immeuble éclairé une fois pour toutes, fenêtres et ciel à jour : le repli sans WebGL."""
        couleurs = {
            "ciel": vers_lineaire("#5488b8") * dome * 1.05,
            "soleil": vers_lineaire("#ffa066") * soleil * 3,
            "lampes": vers_lineaire("#ffa552") * lampes,
        }
        tele = np.array([1.05, 0.98, 0.9])
        e = sum(v[..., None] * couleurs.get(n, tele) for n, v in self.lumieres.items())
        rvb = vers_srgb(1 - np.exp(-self.fond * e * 2.25))
        g = self.geo
        rgba = Image.fromarray(octets(np.dstack([rvb, self.alpha])))
        rgba = rgba.resize((g["W"], g["H"]) if g["W"] > 1000 else (g["W"] * 2, g["H"] * 2), Image.LANCZOS)
        return ecrire(f"{sortie}.webp", rgba, 76)


def facade(brut, sortie):
    ui = brut.geo["ui"]
    m = brut.monde(sortie, FACADE, QUALITE)
    m["fenetres"] = {c: {k: cadre(ui[c][k]) for k in ("image", "store", "panneau")} for c in CHAINES}
    haut, milieu, toit = (78, 102, 128) if brut.geo["SW"] > brut.geo["SH"] else (34, 70, 108)
    m["horizon"] = {"haut": haut, "milieu": milieu, "toit": toit}
    m["fixes"] = {
        "jour": brut.fixe(f"{sortie}-jour", 2.3, 1.7, 0.05),
        "nuit": brut.fixe(f"{sortie}-nuit", 0.42, 0.0, 1.0),
    }
    return m


def pres(brut, sortie):
    ui = brut.geo["ui"]
    m = brut.monde(sortie, PRES, QUALITE_PRES)
    x0, y, x1, _ = ui["corde"]
    m |= {"image": cadre(ui["tv"]["image"]), "volet": cadre(ui["panneau"])}
    m["corde"] = cadre([x0, y, x1 - x0, brut.geo["SH"] - y])
    return m


def main():
    dossier = Path(sys.argv[1])
    IMAGES.mkdir(parents=True, exist_ok=True)
    for vieux in IMAGES.glob("*.webp"):
        vieux.unlink()
    mondes = {
        composition: {
            "facade": facade(Brut(dossier, nom), f"facade-{composition}"),
            "pres": pres(Brut(dossier, f"pres-{nom}"), f"pres-{composition}"),
        }
        for composition, nom in (("bureau", "bureau"), ("telephone", "mobile"))
    }
    MONDES.write_text(json.dumps(mondes, indent=2, ensure_ascii=False))
    subprocess.run(["npx", "prettier", "--write", MONDES], cwd=RACINE, check=True)  # comme le reste du dépôt
    for prefixe in ("facade-bureau", "facade-telephone", "pres-bureau", "pres-telephone"):
        tailles = {f.name: f.stat().st_size for f in sorted(IMAGES.glob(f"{prefixe}-*.webp"))}
        fixes = sum(t for n, t in tailles.items() if n.endswith(("-jour.webp", "-nuit.webp")))
        print(prefixe, sum(tailles.values()) - fixes, "octets, plus", fixes, "pour le repli")
        for n, t in tailles.items():
            print("  ", n, t)


if __name__ == "__main__":
    main()
