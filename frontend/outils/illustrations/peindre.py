# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "pillow==13.0.0", "resvg-py==0.6.0"]
# ///
"""Peint les images des programmes du faux serveur : fonds, plans et affiches, toutes dessinées ici.

    uv run frontend/outils/illustrations/peindre.py             tout
    uv run frontend/outils/illustrations/peindre.py films-0     une seule, le temps de la mettre au point
    uv run frontend/outils/illustrations/peindre.py mires       les mires de `src/decor`, pour un programme sans image

Une illustration est une fonction `scene(plan)` qui rend le dessin en 1600 x 900 et, si elle veut, une fonction
`affiche()` en 800 x 1200. Sortie : `../exemples/*.webp`, et dans `programmes.json` la couleur moyenne de chaque
plan, celle que la télé jette sur le mur.
"""

import io
import json
import re
import sys
from pathlib import Path

import numpy as np
import resvg_py
import trait
from PIL import Image

import animes, dessins, films, series, spectacles  # noqa: E401

EXEMPLES = Path(__file__).resolve().parents[1] / "exemples"
DECOR = Path(__file__).resolve().parents[2] / "src" / "decor"
CHAINES = {
    "series": series,
    "animes": animes,
    "dessins-animes": dessins,
    "films": films,
    "spectacles": spectacles,
}
POLICES = [str(trait.POLICES / f"{n}.ttf") for n in ("Lalezar", "Beiruti")]


def papier(l, h):
    """Le grain du papier, et des aplats qui ne sont jamais tout à fait unis."""
    r = np.random.default_rng(12)

    def bruit(pas):
        petit = (r.random((h // pas + 2, l // pas + 2)) * 255).astype(np.uint8)
        return np.asarray(Image.fromarray(petit).resize((l, h), Image.BICUBIC)) / 255 - 0.5

    return 1 + 0.045 * bruit(2) + 0.05 * bruit(9) + 0.06 * bruit(70)


def ecrire(nom, svg, l, h):
    octets = resvg_py.svg_to_bytes(
        svg_string=svg, width=l * 2, height=h * 2, skip_system_fonts=True, font_files=POLICES
    )
    image = Image.open(io.BytesIO(octets)).convert("RGB").resize((l, h), Image.LANCZOS)
    a = np.asarray(image) * papier(l, h)[..., None]
    image = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    image.save(EXEMPLES / nom, "WEBP", quality=70, method=6)
    return [round(float(c)) for c in np.asarray(image).reshape(-1, 3).mean(0)]


def chiffres():
    """La bande « 0123456789: » que le faux serveur découpe pour écrire la position dans l'image."""
    signes = "".join(trait.lettres(c, i * 44 + 22, 50, 50, trait.CHAUX) for i, c in enumerate("0123456789:"))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 484 64"><path fill="#0b0f13" d="M0 0h484v64H0z"/>{signes}</svg>'


def main():
    voulues = sys.argv[1:]
    fichier = EXEMPLES / "programmes.json"
    chaines = json.loads(fichier.read_text())
    couleurs = {}
    EXEMPLES.mkdir(exist_ok=True)
    if not voulues:
        bande = resvg_py.svg_to_bytes(svg_string=chiffres(), skip_system_fonts=True, font_files=POLICES)
        Image.open(io.BytesIO(bande)).convert("RGB").save(EXEMPLES / "chiffres.png", optimize=True)
    for id_, module in CHAINES.items():
        if not voulues or "mires" in voulues:
            mire = f"mire-{id_}.webp"
            couleurs[mire] = ecrire(mire, (DECOR / f"mire-{id_}.svg").read_text(), 960, 540)
        for i, oeuvre in enumerate(module.OEUVRES):
            nom = f"{id_}-{i}"
            if voulues and nom not in voulues and id_ not in voulues:
                continue
            for sortie, (svg, l, h) in oeuvre.images(nom).items():
                couleurs[sortie] = ecrire(sortie, svg(), l, h)
                print(sortie, (EXEMPLES / sortie).stat().st_size // 1024, "Ko", couleurs[sortie])
    for c in chaines:
        for p in c["programmes"]:
            p["plans"] = [[f, couleurs.get(f, ancienne)] for f, ancienne in p["plans"]]
    lignes = json.dumps(chaines, indent=1, ensure_ascii=False)
    # une couleur tient sur une ligne
    lignes = re.sub(r"\[\s+(\d+),\s+(\d+),\s+(\d+)\s+\]", r"[\1, \2, \3]", lignes)
    fichier.write_text(lignes + "\n")


if __name__ == "__main__":
    main()
