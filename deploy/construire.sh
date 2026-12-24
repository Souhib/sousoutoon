#!/usr/bin/env bash
# Sur le serveur, dans une copie propre du dépôt : fabrique une release.
#   construire.sh <release> <identifiant>
set -Eeuo pipefail
release=${1:?release requise} id=${2:?identifiant requis}
export PATH="$HOME/.blood/bin:$PATH"
cd "$(dirname "${BASH_SOURCE[0]}")/.."
source deploy/reglages.sh
partiel=$release.partiel
trap 'rm -rf "$partiel"' EXIT
rm -rf "$partiel"; mkdir -p "$partiel/bin"

# Les parties de jeu passent avant. Tout ce que lance ce script hérite de sa
# priorité ; tant que quelqu'un joue, il tient sur les fils de COEURS_EN_PARTIE.
# Revu avant chaque étape : une partie peut commencer.
renice -n 10 $$ >/dev/null; ionice -c 3 -p $$
etape() {
    local coeurs
    coeurs=0-$(($(nproc --all) - 1))
    if [[ -n "$COEURS_EN_PARTIE" ]] && partie_en_cours; then coeurs=$COEURS_EN_PARTIE; fi
    taskset -cp "$coeurs" $$ >/dev/null
    echo "==> $1 (cœurs $coeurs)"
}

etape "Backend : dépendances et tests"
cd backend
# fetch ne va sur le réseau que si un paquet manque au cache.
blood pkg fetch
blood check
blood test --release
etape "Backend : exécutable"
# --release : en mode dev, Blood 0.0.19 ne se lie pas avec tous les ld.
# --frozen (après check, qu'il exige) refuse tout écart avec package.lock.
blood build --release --frozen antenne.main -o "$partiel/bin/sousoutoon"
cd ../frontend
etape "Site : dépendances"
npm ci --no-audit --no-fund
etape "Site : contrôles"
npm run check
etape "Site : construction"
npm run build
cd ..

cp -R frontend/dist "$partiel/web"
cp -R deploy "$partiel/deploy"
printf '%s\n' "$id" >"$partiel/REVISION"
# Précompression ici, une fois : pas de commande brotli sur la machine, mais
# Node la contient.
node - "$partiel/web" <<'JS'
const { readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const z = require("node:zlib");
for (const e of readdirSync(process.argv[2], { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || !/\.(js|css|html|svg|json|webmanifest|txt)$/.test(e.name)) continue;
  const chemin = join(e.parentPath, e.name), b = readFileSync(chemin);
  if (b.length < 1024) continue;
  writeFileSync(chemin + ".br", z.brotliCompressSync(b));
  writeFileSync(chemin + ".gz", z.gzipSync(b, { level: 9 }));
}
JS
[[ -x "$partiel/bin/sousoutoon" && -f "$partiel/web/index.html" && -d "$partiel/web/assets" ]]
mv -T "$partiel" "$release"
echo "Release prête : $release"
