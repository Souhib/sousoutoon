"""Confronte les vraies réponses rangées par client.py aux types du site (frontend/src/api/types.ts).

    rsync -a serveur:essai-sousoutoon/exemples/ <dossier>/
    python3 -I confronter.py <dossier>      sur le poste où sont les outils du site

Chaque réponse devient un littéral typé : TypeScript refuse un champ en trop, un champ absent ou un autre genre.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
# Le type d'un fichier est le début de son nom, jusqu'au premier tiret ; le contrat ne nomme pas les autres.
SANS_NOM = {"Programmes": "{ passages: T.Passage[] }", "Statut": "unknown",
            "EvenementFixe": "{ chaine: T.ChaineId; fixe: T.Fixe }", "EvenementChaine": "T.Chaine"}


def principal() -> int:
    lignes = [f"import type * as T from {json.dumps(str(FRONTEND / 'src/api/types'))};"]
    for i, f in enumerate(sorted(Path(sys.argv[1]).glob("*.json"))):
        nom = f.stem.split("-")[0]
        lignes.append(f"// {f.name}\nexport const x{i}: {SANS_NOM.get(nom, 'T.' + nom)} = {json.dumps(json.loads(f.read_text()), ensure_ascii=False)};")
        print(f.name)
    with tempfile.TemporaryDirectory() as d:
        source = Path(d, "exemples.ts")
        source.write_text("\n".join(lignes))
        return subprocess.run([FRONTEND / "node_modules/.bin/tsc", "--noEmit", "--strict", "--skipLibCheck", "--ignoreConfig",
                               "--module", "esnext", "--moduleResolution", "bundler", source]).returncode


if __name__ == "__main__":
    sys.exit(principal())
