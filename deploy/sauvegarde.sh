#!/usr/bin/env bash
# Sauvegarde de la base, relue avant d'être gardée : 14 jours, ou 90 pour celles
# d'avant un déploiement.
#   sauvegarde.sh [<racine>] [<étiquette>]
set -Eeuo pipefail
racine=${1:-$HOME/sousoutoon}
etiquette=${2:-quotidienne}
conteneur=${SOUSOUTOON_CONTENEUR:-sousoutoon-postgres}
dossier=$racine/shared/sauvegardes
umask 077
mkdir -p "$dossier"
fichier=$dossier/$(date -u +%Y%m%dT%H%M%SZ)-$etiquette.dump
trap 'rm -f "$fichier.partiel"' EXIT

docker exec "$conteneur" pg_dump -U sousoutoon -Fc sousoutoon >"$fichier.partiel"
# Un fichier tronqué a un sommaire illisible : pg_restore le dit ici, pas le
# jour où on en a besoin.
docker exec -i "$conteneur" pg_restore --list <"$fichier.partiel" >/dev/null
sync "$fichier.partiel"
mv "$fichier.partiel" "$fichier"
# On ne supprime les vieilles qu'après une réussite : une panne qui dure n'use
# pas la réserve. Celles d'avant restauration ne sont jamais supprimées.
find "$dossier" -maxdepth 1 -name '*-quotidienne.dump' -mtime +14 -delete
find "$dossier" -maxdepth 1 -name '*-avant-deploiement.dump' -mtime +90 -delete
echo "Sauvegarde : $fichier ($(stat -c %s "$fichier") octets)."
