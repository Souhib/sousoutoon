#!/usr/bin/env bash
# Réduit les deux polices aux caractères utiles (français complet, chiffres, ponctuation).
#   uv run --with 'fonttools[woff]' bash outils/polices.sh
set -Eeuo pipefail
cd "$(dirname "$0")/.."
sources=../atelier/immeuble/polices
# Latin de base et accents, œ Œ Ÿ, tirets, guillemets et apostrophes, points de suspension, espace fine.
utiles='U+0020-007E,U+00A0-00FF,U+0152,U+0153,U+0178,U+2010-2014,U+2018-201D,U+2026,U+202F'
mkdir -p src/polices
for nom in Lalezar Beiruti; do
  pyftsubset "$sources/$nom.ttf" --unicodes="$utiles" --flavor=woff2 \
    --layout-features='kern,liga,calt,ccmp,locl,mark,mkmk,tnum,lnum' \
    --output-file="src/polices/$nom.woff2"
done
# Les points de suspension de Lalezar n'ont qu'un point : « La suite au prochain épisode… » s'arrêtait net. La licence
# (OFL, jointe) permet de les corriger sous le même nom : aucune des deux polices n'a de nom réservé.
python3 - src/polices/Lalezar.woff2 <<'PY'
import sys
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

police = TTFont(sys.argv[1])
noms, chasses = police.getBestCmap(), police["hmtx"]
point, suspension = noms[ord(".")], noms[ord("…")]
pas = chasses[point][0] - 24
plume = TTGlyphPen(police.getGlyphSet())
for i in range(3):
    plume.addComponent(point, (1, 0, 0, 1, i * pas, 0))
police["glyf"][suspension] = plume.glyph()
chasses[suspension] = (2 * pas + chasses[point][0], chasses[point][1])
police.save(sys.argv[1])
PY
ls -l src/polices
