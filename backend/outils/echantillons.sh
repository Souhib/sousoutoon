#!/usr/bin/env bash
# Prélève des réponses réelles de Jellyfin (lecture seule), pour les étudier. Sur le serveur, avec ses
# réglages. À ranger hors du dépôt : elles décrivent toute la médiathèque.
#   echantillons.sh <dossier>      un dossier « echantillons » serait ignoré par git
# La clé est lue dans son fichier et passe par l'entrée standard de curl : ni argument de processus, ni
# copie sur disque.
set -euo pipefail
dossier=${1:?dossier requis}
source "$(dirname "${BASH_SOURCE[0]}")/../../deploy/reglages.sh"
mkdir -p "$dossier"; cd "$dossier"
bibliotheque() { sed -n "s/^SOUSOUTOON_BIBLIOTHEQUE_$1=//p" "$config/service.env"; }
jf() {
  { printf 'header = "Authorization: MediaBrowser Token=\\"'; tr -d '\r\n ' <"$CLE_JELLYFIN"; printf '\\""\n'; } |
    curl -fsS --max-time 90 -K - -o "$2" -w "$2 %{http_code} %{size_download} o %{time_total}s\n" "http://127.0.0.1:8096$1"
}
F="Fields=Overview,Genres,ProductionYear,ParentId,OriginalTitle,DateCreated"
q() { jf "/Items?ParentId=$(bibliotheque "$1")&IncludeItemTypes=$2&Recursive=true&$F&SortBy=SortName&StartIndex=$3&Limit=$4" "$5"; }
q SERIES Series 0 100 series.json
q ANIMES Series 0 100 animes.json
q DESSINS_ANIMES Series 0 100 dessins.json
q FILMS Movie 0 200 films_p0.json
q SPECTACLES Movie 0 200 spectacles.json
q DESSINS_ANIMES Episode 0 500 dessins_ep_p0.json
q SERIES Episode 0 500 series_ep_p0.json
q ANIMES Episode 0 500 animes_ep_p0.json
# Le catalogue entier, sans résumés pour les épisodes, par pages de 500.
F="Fields=ProductionYear,ParentId,DateCreated"
tout() { # bibliothèque type nom
  local i=0 page
  while :; do
    page=tout_$3_$(printf %05d "$i").json
    q "$1" "$2" "$i" 500 "$page"
    i=$((i + 500))
    if ((i >= $(jq .TotalRecordCount "$page"))); then break; fi
  done
}
tout SERIES Episode series
tout ANIMES Episode animes
tout DESSINS_ANIMES Episode dessins
F="Fields=Overview,Genres,ProductionYear,ParentId,DateCreated"
tout FILMS Movie films
tout SPECTACLES Movie spectacles
