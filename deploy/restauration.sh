#!/usr/bin/env bash
# Remet une sauvegarde en service. La base actuelle est renommée, pas effacée.
#   restauration.sh <fichier.dump> [<racine>]
set -Eeuo pipefail
fichier=${1:?fichier .dump requis}
racine=${2:-$HOME/sousoutoon}
conteneur=${SOUSOUTOON_CONTENEUR:-sousoutoon-postgres}
unite=${SOUSOUTOON_UNITE-sousoutoon.service}
ici=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
marque=$(date -u +%Y%m%d%H%M%S)
sql() { docker exec "$conteneur" psql -U sousoutoon -d postgres -v ON_ERROR_STOP=1 -qAtc "$1"; }

docker exec -i "$conteneur" pg_restore --list <"$fichier" >/dev/null
bash "$ici/sauvegarde.sh" "$racine" avant-restauration
# On remplit une base à côté : si la sauvegarde est mauvaise, rien n'a bougé.
sql "CREATE DATABASE sousoutoon_$marque OWNER sousoutoon TEMPLATE template0"
trap 'sql "DROP DATABASE IF EXISTS sousoutoon_$marque" || true; echo "Restauration ratée, base en service inchangée." >&2' ERR
docker exec -i "$conteneur" pg_restore -U sousoutoon -d "sousoutoon_$marque" --no-owner --exit-on-error <"$fichier"

if [[ -n "$unite" ]]; then sudo systemctl stop "$unite"; fi
trap 'if [[ -n "$unite" ]]; then sudo systemctl start "$unite"; fi' EXIT
trap 'echo "Échange raté : regarder \"docker exec $conteneur psql -U sousoutoon -l\"." >&2' ERR
sql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('sousoutoon', 'sousoutoon_$marque') AND pid <> pg_backend_pid()" >/dev/null
docker exec -i "$conteneur" psql -U sousoutoon -d postgres -v ON_ERROR_STOP=1 -q --single-transaction <<SQL
ALTER DATABASE sousoutoon RENAME TO sousoutoon_avant_$marque;
ALTER DATABASE sousoutoon_$marque RENAME TO sousoutoon;
SQL
echo "Restauré. L'ancienne base s'appelle sousoutoon_avant_$marque ; à supprimer à la main une fois tout vérifié."
